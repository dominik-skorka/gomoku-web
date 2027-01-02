import { clsx } from "clsx";
import type { ComponentProps, ReactNode } from "react";
import type { Player } from "../game/rules";
import { useBoardLook } from "../lib/boardLook";
import { t } from "../lib/i18n";
import { colourName } from "../lib/status";
import { Mark } from "./Mark";

/** How long after a click opened or closed a dialog the next one can still be the second of a double click. */
export const DOUBLE_CLICK_MS = 500;

type Variant = "primary" | "secondary" | "ghost" | "danger";

/** The look of a button, also for a link. */
export function buttonClass(variant: Variant = "secondary", icon = false, className?: string) {
  return clsx(
    "inline-flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition",
    icon ? "w-10" : "px-4",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
    "disabled:cursor-not-allowed disabled:opacity-40 active:scale-[0.97]",
    variant === "primary" && "bg-accent text-accent-fg shadow-sm not-disabled:not-aria-disabled:hover:brightness-110",
    variant === "secondary" && "border border-line bg-surface-strong not-disabled:not-aria-disabled:hover:bg-hover",
    variant === "ghost" && "not-disabled:not-aria-disabled:hover:bg-hover",
    variant === "danger" && "bg-red-600 text-white shadow-sm hover:bg-red-700 dark:hover:bg-red-500",
    className,
  );
}

export function Button({
  variant,
  icon,
  className,
  ...props
}: ComponentProps<"button"> & { variant?: Variant; icon?: boolean }) {
  return <button type="button" className={buttonClass(variant, icon, className)} {...props} />;
}

/** The look of a link in a text, also for a button. */
export const linkClass =
  "rounded underline decoration-line underline-offset-4 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** Marks a link to another site: it opens a new tab, so that the game stays. */
export function NewTabIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-3 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label={t.newTab}
    >
      <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </svg>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={clsx("rounded-2xl border border-line bg-surface p-4 shadow-sm backdrop-blur-xl", className)}>
      {children}
    </div>
  );
}

/** A side: its mark and its name.  X and O say their name themselves, so there only screen readers get it. */
export function SideMark({ player, className }: { player: Player; className?: string }) {
  const grid = useBoardLook() === "grid";
  return (
    <>
      <StoneIcon stone={player} className={grid ? undefined : className} />
      <span className={clsx(grid && "sr-only")}>{colourName(player)}</span>
    </>
  );
}

/** The mark of a side, as on the board. */
export function StoneIcon({ stone, className }: { stone: 1 | 2; className?: string }) {
  if (useBoardLook() === "grid")
    return (
      <svg viewBox="0 0 1 1" aria-hidden="true" className={clsx("size-4 shrink-0", className)}>
        <Mark player={stone} cx={0.5} cy={0.5} r={0.38} width={0.19} />
      </svg>
    );
  return (
    <span
      aria-hidden="true"
      className={clsx(
        "inline-block size-4 shrink-0 rounded-full shadow",
        stone === 1
          ? "bg-[radial-gradient(circle_at_35%_30%,#6b7180,#1d2028_45%,#050608)]"
          : "bg-[radial-gradient(circle_at_35%_30%,#fff,#e9ebef_70%,#b9bec8)] ring-1 ring-black/10",
        className,
      )}
    />
  );
}
