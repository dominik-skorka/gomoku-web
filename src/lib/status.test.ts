import { describe, expect, it } from "vitest";
import { BLACK, WHITE } from "../game/rules";
import { type GameSettings, type GameState, initialState, type Outcome } from "../game/state";
import { resultText } from "./status";

const human = { kind: "human", preset: "hard" } as const;
const engine = { kind: "engine", preset: "hard" } as const;
const hve: GameSettings = { size: 9, winLength: 5, black: human, white: engine };
const hvh: GameSettings = { ...hve, white: human };

const over = (settings: GameSettings, outcome: Outcome | null): GameState => ({ ...initialState(settings), outcome });
const resign = (winner: typeof BLACK | typeof WHITE): Outcome => ({ kind: "resign", winner, spentMs: 0 });

describe("resultText", () => {
  it("is null while there is no result", () => {
    expect(resultText(over(hve, null))).toBeNull();
    expect(resultText(initialState(hve, 1, 0, false))).toBeNull();
  });

  it("names the result and says that the game is over", () => {
    const win = (winner: typeof BLACK | typeof WHITE): Outcome => ({ kind: "win", winner, line: [] });
    expect(resultText(over(hve, win(BLACK)))).toEqual({ title: "You won!", detail: "Game over" });
    expect(resultText(over(hve, win(WHITE)))).toEqual({ title: "The computer won", detail: "Game over" });
    expect(resultText(over(hvh, win(WHITE)))).toEqual({ title: "White wins", detail: "Game over" });
    expect(resultText(over(hve, { kind: "draw" }))?.title).toBe("Draw — the board is full");
  });

  it("names the winner of a resigned game, also where nobody is 'you'", () => {
    expect(resultText(over(hve, resign(WHITE)))?.title).toBe("You resigned — the computer wins");
    expect(resultText(over(hvh, resign(WHITE)))).toEqual({
      title: "White wins",
      detail: "Game over · Black resigned",
    });
  });
});
