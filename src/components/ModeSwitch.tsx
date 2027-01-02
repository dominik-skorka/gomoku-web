import { clsx } from "clsx";
import { GAME_MODES, type GameMode } from "../game/modes";
import { t } from "../lib/i18n";

/** Chooses the game, above the board. */
export function ModeSwitch({ mode, onMode }: { mode: GameMode; onMode: (mode: GameMode) => void }) {
  const names = { gomoku: t.modeGomoku, tictactoe: t.modeTicTacToe };
  return (
    <fieldset className="grid w-full grid-cols-2 gap-1 rounded-xl border border-line bg-surface p-1">
      <legend className="sr-only">{t.game}</legend>
      {GAME_MODES.map((m) => (
        <label
          key={m}
          className={clsx(
            "flex h-9 cursor-pointer items-center justify-center rounded-lg text-sm font-semibold transition",
            "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent",
            mode === m
              ? "bg-surface-strong text-accent shadow-sm ring-1 ring-accent/50 hover:bg-accent/20"
              : "text-muted hover:bg-hover",
          )}
        >
          <input type="radio" name="mode" className="sr-only" checked={mode === m} onChange={() => onMode(m)} />
          {names[m]}
        </label>
      ))}
    </fieldset>
  );
}
