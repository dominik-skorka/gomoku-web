import { GAME_MODES, type GameMode, gameModeOf } from "./modes";
import {
  type GameAction,
  type GameSettings,
  type GameState,
  gameReducer,
  initialState,
  type LoadedGame,
} from "./state";

/**
 * One game per mode, and the mode on view.  Every action is for the game on
 * view; only a game from a file goes to the mode of its board, and shows it.
 *
 * A hidden game stands still: nobody can move in it, its engine is not asked
 * (`useGame`), and the time until it is on view again counts for nobody.
 */
export interface Games {
  readonly mode: GameMode;
  readonly games: Readonly<Record<GameMode, GameState>>;
  /** When each mode was last left (ms, `Date.now()` clock). */
  readonly leftAt: Readonly<Record<GameMode, number>>;
  /** Game numbers are unique over the modes, so a late reply reaches no other game. */
  readonly lastId: number;
}

export type GamesAction =
  | Exclude<GameAction, { type: "load" }>
  | { type: "load"; game: LoadedGame; at: number }
  | { type: "switch"; mode: GameMode; at: number };

export function initialGames(settings: Readonly<Record<GameMode, GameSettings>>, mode: GameMode, at: number): Games {
  const [gomoku, tictactoe] = GAME_MODES.map((m, i) => initialState(settings[m], i + 1, at, false)) as [
    GameState,
    GameState,
  ];
  return { mode, games: { gomoku, tictactoe }, leftAt: { gomoku: at, tictactoe: at }, lastId: GAME_MODES.length };
}

function show(all: Games, mode: GameMode, at: number): Games {
  if (mode === all.mode) return all;
  const game = all.games[mode];
  const hidden = Math.max(0, at - all.leftAt[mode]);
  return {
    ...all,
    mode,
    games: { ...all.games, [mode]: { ...game, turnStartedAt: game.turnStartedAt + hidden } },
    leftAt: { ...all.leftAt, [all.mode]: at },
  };
}

export function gamesReducer(all: Games, action: GamesAction): Games {
  if (action.type === "switch") return show(all, action.mode, action.at);
  const mode = action.type === "load" ? gameModeOf(action.game.settings) : all.mode;
  const before = all.games[mode];
  const after = gameReducer(before, action);
  if (after === before) return all;
  const isNew = after.gameId !== before.gameId;
  const lastId = isNew ? all.lastId + 1 : all.lastId;
  const game = isNew ? { ...after, gameId: lastId } : after;
  const next = { ...all, games: { ...all.games, [mode]: game }, lastId };
  return action.type === "load" ? show(next, mode, action.at) : next;
}
