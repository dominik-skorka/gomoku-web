import { useState } from "react";
import { browserLanguage, cancelChange, changeLanguage, currentLanguage, LANGUAGES, type Lang, t } from "../lib/i18n";
import { Flag } from "./Flag";
import { Menu } from "./Menu";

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

/** Chooses the language of the page, or leaves it to the browser. */
export function LanguageMenu() {
  const [failed, setFailed] = useState(false);
  /** The choice whose texts are being read; undefined when none is. */
  const [loading, setLoading] = useState<Lang | null>();
  const { choice, lang } = currentLanguage();

  const choose = async (next: Lang | null) => {
    setFailed(false);
    setLoading(next);
    const result = await changeLanguage(next);
    if (result === "superseded") return false;
    setLoading(undefined);
    setFailed(result === "failed");
    return result === "changed";
  };

  const choices: { value: Lang | null; label: string; note?: string }[] = [
    { value: null, label: t.languageOfBrowser, note: nameOf(browserLanguage()) },
    ...LANGUAGES.map((l) => ({ value: l.code, label: l.name })),
  ];

  return (
    <Menu
      label={t.language}
      buttonLabel={`${t.language}: ${lang.toUpperCase()}, ${nameOf(lang)}`}
      button={
        <>
          <Flag lang={lang} />
          {lang.toUpperCase()}
        </>
      }
      className="gap-1.5 px-2"
      groups={[
        {
          items: choices.map(({ value, label, note }) => ({
            id: value ?? "browser",
            checked: choice === value,
            lang: value ?? undefined,
            pending: loading === value,
            onChoose: () => choose(value),
            content: (
              <>
                <span className="mr-1 flex w-5.25 justify-center">{value ? <Flag lang={value} /> : <GlobeIcon />}</span>
                {label}
                {value && (
                  // The name says it already.
                  <span aria-hidden="true" className="font-normal text-muted">
                    · {value.toUpperCase()}
                  </span>
                )}
                {note && <span className="font-normal text-muted">· {note}</span>}
              </>
            ),
          })),
        },
      ]}
      status={failed && t.languageFailed}
      onOpen={() => setFailed(false)}
      // Closed before the texts came: the change is given up, so nothing happens later behind the player's back.
      onDismiss={() => {
        cancelChange();
        setLoading(undefined);
      }}
    />
  );
}
