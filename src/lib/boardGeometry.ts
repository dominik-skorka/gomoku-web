import type { Cell } from "../game/rules";
import type { BoardLook } from "./boardLook";

/**
 * Where things are on the drawn board, in cell units from its corner.  A cell
 * (row, col) has its centre at `pad + col`, `pad + row` in both looks.
 */
export interface BoardGeometry {
  /** From the edge to the centres of the first row and column. */
  readonly pad: number;
  /** Width and height of the whole board. */
  readonly span: number;
  /** Where the lines are, across and down. */
  readonly lines: readonly number[];
  /** Centre of the coordinates, from the edge. */
  readonly label: number;
  readonly fontSize: number;
  /** Radius of the board's corners. */
  readonly corner: number;
}

export function boardGeometry(look: BoardLook, size: number): BoardGeometry {
  if (look === "wood") {
    const pad = 1;
    return {
      pad,
      span: size - 1 + 2 * pad,
      lines: Array.from({ length: size }, (_, i) => pad + i),
      label: pad / 2,
      fontSize: 0.34,
      corner: 0.35,
    };
  }
  // The coordinates lie outside the cells.  They and the margin shrink with a
  // small board, whose cells are large on the screen.
  const scale = Math.min(1, Math.max(0.3, size / 15));
  const margin = 0.62 * scale;
  return {
    pad: margin + 0.5,
    span: size + 2 * margin,
    lines: Array.from({ length: size + 1 }, (_, i) => margin + i),
    label: margin / 2,
    fontSize: 0.32 * scale,
    corner: 0.35 * scale,
  };
}

/** The cell at a point of the board, or null outside them. */
export function cellAtPoint(look: BoardLook, size: number, x: number, y: number): Cell | null {
  const { pad } = boardGeometry(look, size);
  const col = Math.floor(x - pad + 0.5);
  const row = Math.floor(y - pad + 0.5);
  if (row < 0 || col < 0 || row >= size || col >= size) return null;
  // Stones: only near an intersection, so the gaps between points stay "dead".
  if (look === "wood" && Math.hypot(x - pad - col, y - pad - row) > 0.5) return null;
  return { row, col };
}
