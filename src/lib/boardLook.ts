import { useSyncExternalStore } from "react";

/**
 * How the board and the players' marks are drawn: wood with stones on the
 * intersections, or a grid with X (Black) and O (White) in its cells.  Only
 * the drawing and the names of the sides differ, never the game.  The choice
 * is remembered per browser.
 */
export const BOARD_LOOKS = ["wood", "grid"] as const;
export type BoardLook = (typeof BOARD_LOOKS)[number];

const KEY = "gomoku.board";

function read(): BoardLook {
  try {
    const saved = localStorage.getItem(KEY);
    return BOARD_LOOKS.find((l) => l === saved) ?? "wood";
  } catch {
    // storage blocked
    return "wood";
  }
}

let look = read();
const listeners = new Set<() => void>();

export const currentBoardLook = () => look;

export function chooseBoardLook(next: BoardLook) {
  look = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useBoardLook = () => useSyncExternalStore(subscribe, currentBoardLook);
