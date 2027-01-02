import { gameModeOf } from "../game/modes";
import type { LoadProblem } from "../game/recording";
import { BLACK, type Player } from "../game/rules";
import { type GameState, type SideSettings, sideSettings, sideToMove, soleHuman, turnKind } from "../game/state";
import type { EngineStatus } from "../game/useGame";
import { currentBoardLook } from "./boardLook";
import { t } from "./i18n";

/** The name of a side, as the board shows it: a colour of stones, or X and O. */
export function colourName(p: Player): string {
  if (currentBoardLook() === "grid") return p === BLACK ? t.crosses : t.noughts;
  return p === BLACK ? t.black : t.white;
}

/** Why the engine that plays `side` gave no move. */
export function errorText(engine: Extract<EngineStatus, { kind: "error" }>, side: SideSettings): string {
  switch (engine.error.kind) {
    case "rate_limited":
      return t.errorRateLimited;
    case "unavailable":
      return t.errorUnavailable;
    case "rejected":
      return side.file ? t.errorFileRejected : t.errorRejected;
  }
}

/** Why a file cannot be loaded. */
export function loadProblemText(problem: LoadProblem): string {
  switch (problem.kind) {
    case "size":
      return t.loadTooLarge;
    case "format":
      return t.loadNotGame;
    case "version":
      return t.loadVersion;
    case "move":
      return t.loadBadMove(problem.n);
    case "result":
      return t.loadBadResult;
  }
}

/**
 * One sentence describing the game, for screen readers (the player bars
 * show the same visually).  Against one engine it speaks to "you".
 */
export function statusText(state: GameState, engine: EngineStatus): string {
  const { outcome, settings } = state;
  if (!state.started) return t.notStarted;
  // In a loaded game nobody is "you": the file does not say who that was.
  const you = state.replay === null ? soleHuman(settings) : null;
  if (outcome?.kind === "win") {
    if (you === null) return t.wins(colourName(outcome.winner));
    return outcome.winner === you ? t.youWon : t.youLost;
  }
  if (outcome?.kind === "decided") return t.wins(colourName(outcome.winner));
  if (outcome?.kind === "resign") {
    const loser: Player = outcome.winner === BLACK ? 2 : BLACK;
    if (you === null) return t.resigned(colourName(loser));
    return outcome.winner === you ? t.youWon : t.youResigned;
  }
  if (outcome?.kind === "draw") return t.draw;
  if (state.replay !== null) return t.loadedGame;
  const side = sideToMove(state);
  if (engine.kind === "error") return errorText(engine, sideSettings(settings, side));
  if (turnKind(state) === "human") return you !== null ? t.yourTurn : t.toMove(colourName(side));
  if (engine.kind === "paused") return t.paused;
  return you !== null ? t.engineThinking : t.isThinking(colourName(side));
}

/**
 * The end of a game played here: who won, or a draw, and how it ended, which a
 * line of tic-tac-toe does not need to say.  Null while there is no result.
 */
export function resultText(state: GameState): { title: string; reason: string | null } | null {
  const { outcome, settings } = state;
  if (outcome === null) return null;
  if (outcome.kind === "draw") return { title: t.drawBadge, reason: t.endFull };
  const you = soleHuman(settings);
  const title = you === null ? t.wins(colourName(outcome.winner)) : outcome.winner === you ? t.youWon : t.youLost;
  const line = gameModeOf(settings) === "tictactoe" ? null : t.endLine;
  return { title, reason: outcome.kind === "resign" ? t.endResigned : line };
}
