import { clsx } from "clsx";
import { useEffect, useRef } from "react";
import { useLevels } from "../game/levels";
import { BLACK, type Player, WHITE } from "../game/rules";
import type { GameState } from "../game/state";
import { t } from "../lib/i18n";
import { colourName, resultText } from "../lib/status";
import { Avatar, playerOf } from "./PlayerBar";
import { Button, StoneIcon } from "./ui";

/** One of the two players: avatar (framed for the winner), name and colour. */
function Side({ state, player }: { state: GameState; player: Player }) {
  const { isEngine, name } = playerOf(state, player);
  const { outcome } = state;
  const won = outcome !== null && outcome.kind !== "draw" && outcome.winner === player;
  return (
    <div data-testid={`result-${player === BLACK ? "black" : "white"}`} className="flex min-w-0 flex-col items-center">
      <div className={clsx("rounded-2xl p-1 ring-3", won ? "ring-accent" : "ring-transparent")}>
        <Avatar player={player} engine={isEngine} large />
      </div>
      <p className="mt-2 text-sm font-semibold wrap-anywhere">{isEngine ? `${t.engineKind} · ${name}` : name}</p>
      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
        <StoneIcon stone={player} className="size-3" />
        {colourName(player)}
      </p>
      {won && (
        <span className="mt-1.5 rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-accent-fg">
          {t.winsBadge}
        </span>
      )}
    </div>
  );
}

/**
 * The end of a game: who won and how, who played whom, and what to do next.
 *
 * Its name is only "Game over": screen readers have usually just heard the
 * result from the page's status line.  If not (`heard`), it describes the window.
 */
export function ResultDialog({
  open,
  heard,
  state,
  onRematch,
  onNewGame,
  onClose,
}: {
  open: boolean;
  /** Screen readers could hear the result when the game ended. */
  heard: boolean;
  state: GameState;
  /** The same game with the colours swapped. */
  onRematch: () => void;
  onNewGame: () => void;
  /** Back to the board with the finished game. */
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // A level renamed or deleted in another tab shows here at once, as in the player bars.
  useLevels();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!open) {
      if (d.open) d.close();
      return;
    }
    // In a later task: the Escape that closed another dialog would close this one too.
    const timer = setTimeout(() => {
      if (!d.open) d.showModal();
      // Not a button: an Enter meant for the board must not start a game.
      d.focus();
    });
    return () => clearTimeout(timer);
  }, [open]);
  const result = resultText(state);

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      // The event comes in a later task: by then the dialog may be open again.
      onClose={(e) => !e.currentTarget.open && open && onClose()}
      onClick={(e) => e.target === ref.current && onClose()}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      aria-label={t.gameOver}
      aria-describedby={heard ? undefined : "result-text"}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(100vw-2rem,24rem)] rounded-3xl border border-line bg-surface-strong p-0 text-fg shadow-2xl outline-none"
    >
      {result && (
        <div className="flex flex-col gap-6 p-5 text-center sm:p-6">
          <div id="result-text">
            <h2 className="text-3xl font-extrabold tracking-tight">{result.title}</h2>
            <p className="mt-1 text-sm font-semibold text-muted">{result.reason}</p>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-2">
            <Side state={state} player={BLACK} />
            <span aria-hidden="true" className="mt-5 text-xl font-extrabold text-muted italic">
              {t.versus}
            </span>
            <Side state={state} player={WHITE} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="primary" className="col-span-2 h-12 text-base" onClick={onRematch}>
              {t.rematch}
            </Button>
            <Button className="px-2" onClick={onNewGame}>
              {t.newGame}
            </Button>
            <Button className="px-2" onClick={onClose}>
              {t.showBoard}
            </Button>
          </div>
        </div>
      )}
    </dialog>
  );
}
