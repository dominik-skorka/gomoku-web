import { clsx } from "clsx";

/**
 * "The game is over, and who won."  Not a live region and hidden from screen
 * readers: they hear the result from the status line of the page.  `className`
 * places it where nothing on the page moves when it appears (see `App`).
 */
export function Result({ title, detail, className }: { title: string; detail: string; className?: string }) {
  return (
    <div
      aria-hidden="true"
      data-testid="result"
      className={clsx("fade-in rounded-2xl bg-fg px-5 py-2 text-center text-bg shadow-[var(--shadow)]", className)}
    >
      <p className="text-lg leading-6 font-extrabold tracking-tight">{title}</p>
      <p className="text-xs leading-4 font-semibold">{detail}</p>
    </div>
  );
}
