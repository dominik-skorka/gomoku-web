import { clsx } from "clsx";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { browserLanguage, cancelChange, changeLanguage, currentLanguage, LANGUAGES, type Lang, t } from "../lib/i18n";
import { Flag } from "./Flag";
import { Button, DOUBLE_CLICK_MS } from "./ui";

const nameOf = (lang: Lang) => LANGUAGES.find((l) => l.code === lang)?.name;

function GlobeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c4 4.5 4 13.5 0 18M12 3c-4 4.5-4 13.5 0 18" />
    </svg>
  );
}

/**
 * Chooses the language of the page, or leaves it to the browser.  The list
 * hangs on the nearest positioned ancestor, so that it fits a narrow phone.
 *
 * An invisible layer lies under the open menu: a press there only closes it
 * and does not play on the board.  It stays for a moment after a choice, for
 * the second click of a double click.
 */
export function LanguageMenu() {
  const [open, setOpen] = useState(false);
  const [layer, setLayer] = useState(false);
  const [failed, setFailed] = useState(false);
  /** The choice whose texts are being read; undefined when none is. */
  const [loading, setLoading] = useState<Lang | null>();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const { choice, lang } = currentLanguage();

  useEffect(() => {
    if (open) menu.current?.querySelector<HTMLElement>("[aria-checked=true]")?.focus();
  }, [open]);
  useEffect(() => {
    if (open || !layer) return;
    const timer = setTimeout(() => setLayer(false), DOUBLE_CLICK_MS);
    return () => clearTimeout(timer);
  }, [open, layer]);

  const show = () => {
    setFailed(false);
    setLayer(true);
    setOpen(true);
  };
  /** Closed before the texts came: the change is given up, so nothing happens later behind the player's back. */
  const dismiss = () => {
    cancelChange();
    setLoading(undefined);
    setLayer(false);
    setOpen(false);
  };
  const dismissToButton = () => {
    dismiss();
    button.current?.focus();
  };

  const choose = async (next: Lang | null) => {
    setFailed(false);
    setLoading(next);
    const result = await changeLanguage(next);
    if (result === "superseded") return;
    setLoading(undefined);
    if (result === "failed") return setFailed(true);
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

  const choices: { value: Lang | null; label: string; note?: string }[] = [
    { value: null, label: t.languageOfBrowser, note: nameOf(browserLanguage()) },
    ...LANGUAGES.map((l) => ({ value: l.code, label: l.name })),
  ];

  return (
    <>
      <Button
        ref={button}
        variant="ghost"
        className="gap-1.5 px-2"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${t.language}: ${lang.toUpperCase()}, ${nameOf(lang)}`}
        title={t.language}
        onClick={open ? dismiss : show}
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" || open) return;
          e.preventDefault();
          show();
        }}
      >
        <Flag lang={lang} />
        {lang.toUpperCase()}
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
          <div role="menu" aria-label={t.language} aria-busy={loading !== undefined} tabIndex={-1}>
            {choices.map(({ value, label, note }) => (
              <button
                key={value ?? "browser"}
                type="button"
                role="menuitemradio"
                aria-checked={choice === value}
                tabIndex={-1}
                lang={value ?? undefined}
                // The mouse moves the focus, so that it and the arrow keys share one highlight.
                // Only a movement: the entry under a mouse that rests must not take the focus.
                onMouseMove={(e) => e.currentTarget.focus()}
                onClick={() => void choose(value)}
                className={clsx(
                  "flex min-h-11 w-full items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-left font-semibold",
                  "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent",
                  choice === value ? "bg-accent/10 focus:bg-accent/25" : "focus:bg-fg/10",
                  loading === value && "svg-pulse",
                )}
              >
                <span className="mr-1 flex w-5.25 justify-center">{value ? <Flag lang={value} /> : <GlobeIcon />}</span>
                {label}
                {value && (
                  // The name says it already.
                  <span aria-hidden="true" className="font-normal text-muted">
                    · {value.toUpperCase()}
                  </span>
                )}
                {note && <span className="font-normal text-muted">· {note}</span>}
                {choice === value && (
                  <span aria-hidden="true" className="ml-auto pl-1 text-accent">
                    ✓
                  </span>
                )}
              </button>
            ))}
          </div>
          {/* As wide as the entries make the menu: a long message wraps. */}
          <p role="status" className="w-0 min-w-full px-3 text-red-600 not-empty:py-2 dark:text-red-400">
            {failed && t.languageFailed}
          </p>
        </div>
      )}
    </>
  );
}
