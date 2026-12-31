import { describe, expect, it } from "vitest";
import { BLACK, type Player, WHITE } from "../game/rules";
import { type GameSettings, type GameState, initialState, type Outcome } from "../game/state";
import { resultText } from "./status";

const human = { kind: "human", preset: "hard" } as const;
const engine = { kind: "engine", preset: "hard" } as const;
const hve: GameSettings = { size: 9, winLength: 5, black: human, white: engine };
const hvh: GameSettings = { ...hve, white: human };

const over = (settings: GameSettings, outcome: Outcome | null): GameState => ({ ...initialState(settings), outcome });
const win = (winner: Player): Outcome => ({ kind: "win", winner, line: [] });
const resign = (winner: Player): Outcome => ({ kind: "resign", winner, spentMs: 0 });

describe("resultText", () => {
  it("is null while there is no result", () => {
    expect(resultText(over(hve, null))).toBeNull();
  });

  it("speaks to the only human", () => {
    expect(resultText(over(hve, win(BLACK)))).toEqual({ title: "You won!", reason: "Five in a row" });
    expect(resultText(over(hve, win(WHITE)))).toEqual({ title: "The computer won", reason: "Five in a row" });
    expect(resultText(over(hve, resign(WHITE)))).toEqual({ title: "The computer won", reason: "By resignation" });
  });

  it("names the winning colour when nobody is 'you', also after a resignation", () => {
    expect(resultText(over(hvh, win(WHITE)))).toEqual({ title: "White wins", reason: "Five in a row" });
    expect(resultText(over(hvh, resign(BLACK)))).toEqual({ title: "Black wins", reason: "By resignation" });
  });

  it("tells a draw", () => {
    expect(resultText(over(hve, { kind: "draw" }))).toEqual({ title: "Draw", reason: "The board is full" });
  });
});
