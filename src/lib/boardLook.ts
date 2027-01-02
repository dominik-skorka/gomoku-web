import { useSyncExternalStore } from "react";

/**
 * How the board and the players' marks are drawn: wood with stones on the
 * intersections, or a grid with X (Black) and O (White) in its cells.  Only
 * the drawing and the names of the sides differ, never the game.  The choice
 * is remembered per browser.
 *
 * Tic-tac-toe is always drawn as a grid (`fixBoardLook`), whatever was chosen.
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

let chosen = read();
let fixed: BoardLook | null = null;
const listeners = new Set<() => void>();

/** How the board on view is drawn. */
export const currentBoardLook = () => fixed ?? chosen;
const chosenBoardLook = () => chosen;

const changed = () => {
  for (const listener of listeners) listener();
};

/** The game on view has a look of its own; null: the chosen one. */
export function fixBoardLook(look: BoardLook | null) {
  fixed = look;
  changed();
}

export function chooseBoardLook(next: BoardLook) {
  chosen = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
  changed();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useBoardLook = () => useSyncExternalStore(subscribe, currentBoardLook);
/** The choice of the player, for the menu. */
export const useChosenBoardLook = () => useSyncExternalStore(subscribe, chosenBoardLook);
