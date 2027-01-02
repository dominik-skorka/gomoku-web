import type { ReactNode } from "react";
import { BLACK, WHITE } from "../game/rules";
import { BOARD_LOOKS, type BoardLook, chooseBoardLook, useChosenBoardLook } from "../lib/boardLook";
import { t } from "../lib/i18n";
import { THEMES, type ThemeChoice } from "../lib/theme";
import { Mark } from "./Mark";
import { Menu } from "./Menu";

function ThemeIcon({ choice }: { choice: ThemeChoice }) {
  const common = {
    className: "size-5",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  if (choice === "light")
    return (
      <svg viewBox="0 0 24 24" {...common} aria-hidden="true">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    );
  if (choice === "dark")
    return (
      <svg viewBox="0 0 24 24" {...common} aria-hidden="true">
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" {...common} aria-hidden="true">
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </svg>
  );
}

/** Two by two cells of the board. */
function LookIcon({ look }: { look: BoardLook }) {
  return (
    <svg viewBox="0 0 2 2" className="size-6 rounded-md ring-1 ring-line" aria-hidden="true">
      {look === "wood" ? (
        <>
          <rect width="2" height="2" fill="var(--board-a)" />
          <path d="M0 .6H2M0 1.4H2M.6 0V2M1.4 0V2" stroke="var(--grid)" strokeWidth="0.06" />
          <circle cx="0.6" cy="0.6" r="0.36" fill="#1d2028" />
          <circle cx="1.4" cy="1.4" r="0.36" fill="#f4f5f7" />
        </>
      ) : (
        <>
          <rect width="2" height="2" fill="var(--paper-a)" />
          <path d="M0 1H2M1 0V2" stroke="var(--paper-line)" strokeWidth="0.08" />
          <Mark player={BLACK} cx={0.5} cy={0.5} width={0.16} />
          <Mark player={WHITE} cx={1.5} cy={1.5} width={0.16} />
        </>
      )}
    </svg>
  );
}

/** Chooses the colours of the page and the look of the board. */
export function AppearanceMenu({
  theme,
  onTheme,
  lookNote,
}: {
  theme: ThemeChoice;
  onTheme: (theme: ThemeChoice) => void;
  /** Why the chosen board is not the one on view. */
  lookNote: string | null;
}) {
  const look = useChosenBoardLook();
  const themes = { system: t.themeSystem, light: t.themeLight, dark: t.themeDark };
  const looks = { wood: t.boardWood, grid: t.boardGrid };
  const entry = (picture: ReactNode, label: string) => (
    <>
      <span className="mr-1 flex w-6 justify-center">{picture}</span>
      {label}
    </>
  );
  return (
    <Menu
      label={t.appearance}
      buttonLabel={`${t.appearance}: ${themes[theme]}, ${looks[look]}`}
      button={<ThemeIcon choice={theme} />}
      icon
      note={lookNote}
      groups={[
        {
          heading: t.theme,
          items: THEMES.map((value) => ({
            id: value,
            checked: theme === value,
            content: entry(<ThemeIcon choice={value} />, themes[value]),
            onChoose: () => {
              onTheme(value);
              return true;
            },
          })),
        },
        {
          heading: t.boardLook,
          items: BOARD_LOOKS.map((value) => ({
            id: value,
            checked: look === value,
            content: entry(<LookIcon look={value} />, looks[value]),
            onChoose: () => {
              chooseBoardLook(value);
              return true;
            },
          })),
        },
      ]}
    />
  );
}
