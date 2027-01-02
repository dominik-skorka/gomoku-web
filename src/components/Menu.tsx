import { clsx } from "clsx";
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Button, DOUBLE_CLICK_MS } from "./ui";

export interface MenuItem {
  readonly id: string;
  readonly checked: boolean;
  readonly content: ReactNode;
  /** The language of its text, if not that of the page. */
  readonly lang?: string;
  /** Chosen, but it takes time. */
  readonly pending?: boolean;
  /** Returns whether the menu closes. */
  readonly onChoose: () => boolean | Promise<boolean>;
}

export interface MenuGroup {
  /** Shown above the entries; a menu with one group needs none. */
  readonly heading?: string;
  readonly items: readonly MenuItem[];
}

/**
 * A button with a menu of choices, one of each group.  The list hangs on the
 * nearest positioned ancestor, so that it fits a narrow phone.
 *
 * An invisible layer lies under the open menu: a press there only closes it
 * and does not play on the board.  It stays for a moment after a choice, for
 * the second click of a double click.
 */
export function Menu({
  label,
  buttonLabel,
  button: face,
  icon,
  className,
  groups,
  note,
  status,
  onOpen,
  onDismiss,
}: {
  /** What the menu chooses. */
  label: string;
  /** The same with the current choice, for screen readers. */
  buttonLabel: string;
  button: ReactNode;
  icon?: boolean;
  className?: string;
  groups: readonly MenuGroup[];
  /** About the entries, below them. */
  note?: ReactNode;
  /** An error, below the entries. */
  status?: ReactNode;
  onOpen?: () => void;
  /** Closed without a choice, or before a pending one was done. */
  onDismiss?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [layer, setLayer] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) menu.current?.querySelector<HTMLElement>("[aria-checked=true]")?.focus();
  }, [open]);
  useEffect(() => {
    if (open || !layer) return;
    const timer = setTimeout(() => setLayer(false), DOUBLE_CLICK_MS);
    return () => clearTimeout(timer);
  }, [open, layer]);

  const show = () => {
    onOpen?.();
    setLayer(true);
    setOpen(true);
  };
  const dismiss = () => {
    onDismiss?.();
    setLayer(false);
    setOpen(false);
  };
  const dismissToButton = () => {
    dismiss();
    button.current?.focus();
  };

  const choose = async (item: MenuItem) => {
    if (!(await item.onChoose())) return;
    setOpen(false);
    button.current?.focus();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") return dismissToButton();
    if (e.key === "Tab") return dismiss();
    if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    // Also keeps these keys from the navigation through the moves.
    e.preventDefault();
    const all = Array.from(menu.current?.querySelectorAll<HTMLElement>("[role=menuitemradio]") ?? []);
    const at = all.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: at + 1, ArrowUp: Math.max(at, 0) - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to !== undefined) all[(to + all.length) % all.length]?.focus();
  };

  const entries = (items: readonly MenuItem[]) =>
    items.map((item) => (
      <button
        key={item.id}
        type="button"
        role="menuitemradio"
        aria-checked={item.checked}
        tabIndex={-1}
        lang={item.lang}
        // The mouse moves the focus, so that it and the arrow keys share one highlight.
        // Only a movement: the entry under a mouse that rests must not take the focus.
        onMouseMove={(e) => e.currentTarget.focus()}
        onClick={() => void choose(item)}
        className={clsx(
          "flex min-h-11 w-full items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-left font-semibold",
          "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent",
          item.checked ? "bg-accent/10 focus:bg-accent/25" : "focus:bg-fg/10",
          item.pending && "svg-pulse",
        )}
      >
        {item.content}
        {item.checked && (
          <span aria-hidden="true" className="ml-auto pl-1 text-accent">
            ✓
          </span>
        )}
      </button>
    ));

  return (
    <>
      <Button
        ref={button}
        variant="ghost"
        icon={icon}
        className={className}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={buttonLabel}
        title={label}
        onClick={open ? dismiss : show}
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" || open) return;
          e.preventDefault();
          show();
        }}
      >
        {face}
      </Button>
      {/* Not a control: Escape does the same by keyboard. */}
      {layer && (
        <div
          aria-hidden="true"
          data-testid="menu-layer"
          className="fixed inset-0 z-20"
          onClick={open ? dismissToButton : undefined}
        />
      )}
      {open && (
        // biome-ignore lint/a11y/noStaticElementInteractions: only hands the keys of the menu inside on
        <div
          ref={menu}
          // Focusable, so that the keys still work after a press on the message.
          tabIndex={-1}
          onKeyDown={onKeyDown}
          className="absolute top-full right-0 z-30 mt-1 max-h-[calc(100dvh-5rem)] w-max min-w-64 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-line bg-surface-strong p-1.5 text-sm shadow-[var(--shadow)]"
        >
          <div
            role="menu"
            aria-label={label}
            aria-busy={groups.some((g) => g.items.some((item) => item.pending))}
            tabIndex={-1}
          >
            {groups.map(({ heading, items }) =>
              heading === undefined ? (
                entries(items)
              ) : (
                // biome-ignore lint/a11y/useSemanticElements: a fieldset is no child of a menu
                <div
                  key={heading}
                  role="group"
                  aria-label={heading}
                  className="not-first:mt-1.5 not-first:border-t not-first:border-line not-first:pt-1.5"
                >
                  <div aria-hidden="true" className="px-3 py-1 text-xs font-semibold text-muted">
                    {heading}
                  </div>
                  {entries(items)}
                </div>
              ),
            )}
          </div>
          {/* As wide as the entries make the menu: a long message wraps. */}
          {note && <p className="w-0 min-w-full px-3 py-2 text-xs text-muted">{note}</p>}
          <p role="status" className="w-0 min-w-full px-3 text-red-600 not-empty:py-2 dark:text-red-400">
            {status}
          </p>
        </div>
      )}
    </>
  );
}
