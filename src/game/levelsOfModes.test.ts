import { describe, expect, it } from "vitest";
import en from "../../public/locales/en.json";
import pl from "../../public/locales/pl.json";
import { shipped } from "../lib/shippedLevels";
import { defaultLevel, hintLevel, levelById, levelOf, levels, levelText, TIC_TAC_TOE_LEVELS } from "./levels";

describe("the levels of tic-tac-toe", () => {
  it("are not among those of gomoku, which the settings edit and export", () => {
    const ids = new Set(levels().map((l) => l.id));
    for (const l of TIC_TAC_TOE_LEVELS) {
      expect(ids).not.toContain(l.id);
      expect(levelById(l.id)).toBe(l);
    }
  });

  it("have a name and a description in every language", () => {
    for (const { id } of TIC_TAC_TOE_LEVELS)
      for (const locale of [en, pl]) {
        const text = (locale.levels as Record<string, { label: string; description: string }>)[id];
        expect(text?.label).toBeTruthy();
        expect(text?.description).toBeTruthy();
      }
    expect(levelText(levelOf("tictactoe", "tictactoe-hard")).label).toBe("Hard");
  });

  it("stand in for an unknown level, each mode for its own", () => {
    expect(levelOf("tictactoe", "hard").overrides).toEqual({ strength: "medium" });
    expect(levelOf("gomoku", "gone").id).toBe(shipped.defaultLevel);
    expect(defaultLevel("gomoku")).toBe(shipped.defaultLevel);
    expect(hintLevel("tictactoe").overrides).toEqual({ strength: "hard" });
    expect(hintLevel("gomoku").id).toBe(shipped.defaultLevel);
  });
});
