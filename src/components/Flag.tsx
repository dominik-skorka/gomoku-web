import type { ReactNode } from "react";
import type { Lang } from "../lib/i18n";

/** Drawn on 60 x 30, of which 45 x 30 show.  Not emoji: Windows shows letters instead of flags. */
const FLAGS: Readonly<Record<Lang, ReactNode>> = {
  en: (
    <>
      <path fill="#012169" d="M0 0h60v30H0z" />
      <path stroke="#fff" strokeWidth={6} d="m0 0 60 30M60 0 0 30" />
      <path
        fill="#c8102e"
        d="m30 15 30 15v-2.24L34.47 15zm0 0L0 0v2.24L25.53 15zm0 0L60 0h-4.47L30 12.76zm0 0L0 30h4.47L30 17.24z"
      />
      <path stroke="#fff" strokeWidth={10} d="M30 0v30M0 15h60" />
      <path stroke="#c8102e" strokeWidth={6} d="M30 0v30M0 15h60" />
    </>
  ),
  pl: (
    <>
      <path fill="#fff" d="M0 0h60v15H0z" />
      <path fill="#dc143c" d="M0 15h60v15H0z" />
    </>
  ),
};

/** The flag of a language, only as decoration: it stands for a country, so the name or the code is always beside it. */
export function Flag({ lang }: { lang: Lang }) {
  return (
    <svg
      viewBox="7.5 0 45 30"
      data-flag={lang}
      // The ring parts white from a light page.
      className="h-3.5 w-5.25 shrink-0 rounded-xs ring-1 ring-fg/25"
      aria-hidden="true"
    >
      {FLAGS[lang]}
    </svg>
  );
}
