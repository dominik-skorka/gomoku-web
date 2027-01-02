import { describe, expect, it } from "vitest";
import { type Games, gamesReducer, initialGames } from "./games";
import { BLACK, WHITE } from "./rules";
import { clockMs, DEFAULT_SETTINGS, HUMAN_PLAYER, type LoadedGame, TIC_TAC_TOE_SETTINGS } from "./state";

const human = { kind: "human", preset: "hard" } as const;
const people = { ...DEFAULT_SETTINGS, white: human };
const start = () => initialGames({ gomoku: DEFAULT_SETTINGS, tictactoe: TIC_TAC_TOE_SETTINGS }, "gomoku", 0);
const shown = (all: Games) => all.games[all.mode];

const begin = (all: Games, at: number) =>
  gamesReducer(all, { type: "new", settings: all.mode === "gomoku" ? people : TIC_TAC_TOE_SETTINGS, at });
const play = (all: Games, row: number, col: number, at: number) => {
  const { gameId, moves } = shown(all);
  return gamesReducer(all, { type: "play", gameId, ply: moves.length, cell: { row, col }, player: HUMAN_PLAYER, at });
};
const switchTo = (all: Games, mode: Games["mode"], at: number) => gamesReducer(all, { type: "switch", mode, at });

const file = (size: number): LoadedGame => ({
  settings: { ...people, size, winLength: Math.min(size, 5) },
  players: { black: HUMAN_PLAYER, white: HUMAN_PLAYER },
  startedAt: 5,
  endedAt: null,
  moves: [],
  outcome: null,
});

describe("one game per mode", () => {
  it("keeps the hidden game, and its clock stands", () => {
    let all = play(begin(start(), 1000), 7, 7, 3000);
    all = switchTo(all, "tictactoe", 4000);
    expect(shown(all).settings.size).toBe(3);
    all = play(begin(all, 5000), 1, 1, 6000);
    all = switchTo(all, "gomoku", 64_000);
    expect(shown(all).moves).toHaveLength(1);
    expect(clockMs(shown(all), BLACK, 64_500, null)).toEqual({ ms: 2000, running: false });
    // One second before the change, half a second after the return.
    expect(clockMs(shown(all), WHITE, 64_500, null)).toEqual({ ms: 1500, running: true });
    all = play(all, 7, 8, 65_000);
    expect(shown(all).moves[1]?.spentMs).toBe(2000);
    expect(all.games.tictactoe.moves).toHaveLength(1);
  });

  it("gives every game its own number, so a late move reaches no other game", () => {
    let all = begin(start(), 0);
    const late = {
      type: "play",
      gameId: shown(all).gameId,
      ply: 0,
      cell: { row: 0, col: 0 },
      player: HUMAN_PLAYER,
      at: 9,
    } as const;
    all = begin(switchTo(all, "tictactoe", 1), 2);
    expect(shown(all).gameId).not.toBe(late.gameId);
    expect(gamesReducer(all, late)).toBe(all);
    const ids = new Set([all.games.gomoku.gameId, all.games.tictactoe.gameId]);
    for (const mode of ["gomoku", "tictactoe", "gomoku"] as const) {
      all = begin(switchTo(all, mode, 3), 4);
      expect(ids).not.toContain(shown(all).gameId);
      ids.add(shown(all).gameId);
    }
  });

  it("changes nothing when the mode stays", () => {
    const all = begin(start(), 0);
    expect(switchTo(all, "gomoku", 9)).toBe(all);
  });

  it("shows a file in the mode of its board, and the other game stays", () => {
    const gomoku = begin(start(), 0);
    const all = gamesReducer(gomoku, { type: "load", game: file(3), at: 10 });
    expect(all.mode).toBe("tictactoe");
    expect(shown(all).replay).not.toBeNull();
    expect(all.games.gomoku).toBe(gomoku.games.gomoku);
    expect(gamesReducer(all, { type: "load", game: file(15), at: 20 })).toBe(all);
  });
});
