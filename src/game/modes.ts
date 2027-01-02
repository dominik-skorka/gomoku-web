/** The games of the page.  Each keeps its own state (`games.ts`) and settings. */
export const GAME_MODES = ["gomoku", "tictactoe"] as const;
export type GameMode = (typeof GAME_MODES)[number];

/** Tic-tac-toe: three in a row on 3×3. */
export const TIC_TAC_TOE = { size: 3, winLength: 3 } as const;

/** The mode that plays on this board; gomoku starts at 5×5. */
export const gameModeOf = ({ size }: { readonly size: number }): GameMode =>
  size === TIC_TAC_TOE.size ? "tictactoe" : "gomoku";
