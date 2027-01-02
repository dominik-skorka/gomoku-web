import { describe, expect, it } from "vitest";
import { boardGeometry, cellAtPoint } from "./boardGeometry";

const SIZES = [3, 13, 15, 19, 25];

describe("the grid with X and O", () => {
  it.each(SIZES)("finds the cell at its centre and near its four corners, size %i", (size) => {
    const { pad } = boardGeometry("grid", size);
    for (const row of [0, 1, size - 1])
      for (const col of [0, 1, size - 1])
        for (const dy of [0, -0.49, 0.49])
          for (const dx of [0, -0.49, 0.49])
            expect(cellAtPoint("grid", size, pad + col + dx, pad + row + dy)).toEqual({ row, col });
  });

  it.each(SIZES)("has no cell on the coordinates and the margin, size %i", (size) => {
    const { label, span, pad } = boardGeometry("grid", size);
    for (const outside of [label, span - label]) {
      expect(cellAtPoint("grid", size, outside, pad)).toBeNull();
      expect(cellAtPoint("grid", size, pad, outside)).toBeNull();
    }
  });

  it.each(SIZES)("draws the cells between the lines and the coordinates outside them, size %i", (size) => {
    const { lines, pad, span, label, fontSize } = boardGeometry("grid", size);
    expect(lines).toHaveLength(size + 1);
    expect(lines[0]).toBeCloseTo(pad - 0.5);
    expect(lines.at(-1)).toBeCloseTo(pad + size - 0.5);
    expect(span - (lines.at(-1) ?? 0)).toBeCloseTo(lines[0] ?? 0);
    expect(label - fontSize / 2).toBeGreaterThan(0);
    expect(label + fontSize / 2).toBeLessThan(lines[0] ?? 0);
  });
});

describe("the wooden board", () => {
  it("has its lines through the stones", () => {
    expect(boardGeometry("wood", 15)).toMatchObject({ pad: 1, span: 16 });
    expect(boardGeometry("wood", 15).lines).toEqual(Array.from({ length: 15 }, (_, i) => 1 + i));
  });

  it("finds a point near its centre only", () => {
    expect(cellAtPoint("wood", 15, 1, 15)).toEqual({ row: 14, col: 0 });
    expect(cellAtPoint("wood", 15, 1.4, 1.2)).toEqual({ row: 0, col: 0 });
    expect(cellAtPoint("wood", 15, 1.45, 1.45)).toBeNull();
    expect(cellAtPoint("wood", 15, 0.4, 1)).toBeNull();
  });
});
