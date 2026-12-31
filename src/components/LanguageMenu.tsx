import { clsx } from "clsx";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { browserLanguage, changeLanguage, currentLanguage, LANGUAGES, type Lang, t } from "../lib/i18n";
import { Button } from "./ui";

const nameOf = (lang: Lang) => LANGUAGES.find((l) => l.code === lang)?.name;

function GlobeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5"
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
 */
export function LanguageMenu() {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const { choice, lang } = currentLanguage();

  const items = () => Array.from(menu.current?.querySelectorAll<HTMLElement>("[role=menuitemradio]") ?? []);

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>("[aria-checked=true]")?.focus();
    const onPress = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!menu.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPress);
    return () => document.removeEventListener("pointerdown", onPress);
  }, [open]);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  const choose = async (next: Lang | null) => {
    setFailed(false);
    if (await changeLanguage(next)) close();
    else setFailed(true);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") close();
    else if (e.key === "Tab") setOpen(false);
    else {
      const all = items();
      const at = all.indexOf(document.activeElement as HTMLElement);
      const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[e.key];
      if (to === undefined) return;
      // Also keeps these keys from the navigation through the moves.
      e.preventDefault();
      all[(to + all.length) % all.length]?.focus();
    }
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
        onClick={() => {
          setFailed(false);
          setOpen(!open);
        }}
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" || open) return;
          e.preventDefault();
          setOpen(true);
        }}
      >
        <GlobeIcon />
        {lang.toUpperCase()}
      </Button>
      {open && (
        <div
          ref={menu}
          className="absolute top-full right-0 z-20 mt-1 max-h-[calc(100dvh-5rem)] w-64 overflow-y-auto rounded-2xl border border-line bg-surface-strong p-1.5 text-sm shadow-[var(--shadow)]"
        >
          <div role="menu" aria-label={t.language} tabIndex={-1} onKeyDown={onKeyDown}>
            {choices.map(({ value, label, note }) => (
              <button
                key={value ?? "browser"}
                type="button"
                role="menuitemradio"
                aria-checked={choice === value}
                tabIndex={-1}
                lang={value ?? undefined}
                onClick={() => void choose(value)}
                className={clsx(
                  "flex min-h-11 w-full items-center gap-1.5 rounded-xl px-3 text-left font-semibold hover:bg-surface",
                  "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent",
                  choice === value && "bg-accent/10",
                )}
              >
                {label}
                {note && <span className="font-normal text-muted">· {note}</span>}
                {choice === value && (
                  <span aria-hidden="true" className="ml-auto text-accent">
                    ✓
                  </span>
                )}
              </button>
            ))}
          </div>
          <p role="status" className="px-3 text-red-600 not-empty:py-2 dark:text-red-400">
            {failed && t.languageFailed}
          </p>
        </div>
      )}
    </>
  );
}
