import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import css from "../index.css?raw";

const KEY = "gomoku.board";

beforeEach(() => vi.resetModules());
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("the look of the board", () => {
  it.each([null, "marble", "", "{}"])("is wood when the browser has %j", async (saved) => {
    if (saved !== null) localStorage.setItem(KEY, saved);
    expect((await import("./boardLook")).currentBoardLook()).toBe("wood");
  });

  it("is remembered", async () => {
    (await import("./boardLook")).chooseBoardLook("grid");
    vi.resetModules();
    expect((await import("./boardLook")).currentBoardLook()).toBe("grid");
  });

  it("can be chosen for this page when storage is blocked", async () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
    const { chooseBoardLook, currentBoardLook } = await import("./boardLook");
    expect(currentBoardLook()).toBe("wood");
    chooseBoardLook("grid");
    expect(currentBoardLook()).toBe("grid");
  });

  it("is the grid while a game needs it, and then the chosen one again", async () => {
    const { chooseBoardLook, currentBoardLook, fixBoardLook } = await import("./boardLook");
    fixBoardLook("grid");
    expect(currentBoardLook()).toBe("grid");
    chooseBoardLook("wood");
    expect(currentBoardLook()).toBe("grid");
    expect(localStorage.getItem(KEY)).toBe("wood");
    fixBoardLook(null);
    expect(currentBoardLook()).toBe("wood");
  });

  it("names the sides", async () => {
    const { chooseBoardLook } = await import("./boardLook");
    const { colourName } = await import("./status");
    expect([colourName(1), colourName(2)]).toEqual(["Black", "White"]);
    chooseBoardLook("grid");
    expect([colourName(1), colourName(2)]).toEqual(["X", "O"]);
  });
});

/** WCAG contrast of two `#rrggbb` colours. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5]
      .map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [low = 0, high = 0] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

describe("the colours of X and O", () => {
  /** The values of a token: light, dark by the system, dark by choice. */
  const values = (token: string) => [...css.matchAll(new RegExp(`--${token}: (#[0-9a-f]{6});`, "g"))].map((m) => m[1]);

  it.each(["mark-x", "mark-o"])("%s stands out from every cell, in both themes", (mark) => {
    const marks = values(mark);
    expect(marks).toHaveLength(3);
    for (const cell of ["paper-a", "paper-b", "cell-last", "cell-won"]) {
      const cells = values(cell);
      expect(cells).toHaveLength(3);
      marks.forEach((m, i) => {
        expect(contrast(m ?? "", cells[i] ?? ""), `${mark} on ${cell}, ${i}`).toBeGreaterThanOrEqual(3);
      });
    }
  });

  it("are the same when the system and when the player chose dark", () => {
    for (const token of [
      "paper-a",
      "paper-b",
      "paper-line",
      "paper-label",
      "mark-x",
      "mark-o",
      "cell-last",
      "cell-won",
    ])
      expect(values(token)[1]).toBe(values(token)[2]);
  });
});
