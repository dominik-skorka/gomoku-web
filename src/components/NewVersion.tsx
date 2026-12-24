import { t } from "../lib/i18n";
import { useNewVersion } from "../lib/version";
import { Button } from "./ui";

/**
 * Says that the server has a newer page and offers to load it.  Never by
 * itself: the page does not keep a game across a reload.  At the bottom, so
 * that its appearance does not move the board under the pointer (nor does the
 * scrollbar it may bring: `scrollbar-gutter` in index.css).
 */
export function NewVersion({
  script,
  hasGame,
  onLater,
}: {
  script: string;
  hasGame: boolean;
  /** "Later" was pressed by keyboard: the focused button is gone. */
  onLater: () => void;
}) {
  const { available, later } = useNewVersion(script);
  return (
    // Always there, so that screen readers announce what appears in it.
    <div role="status" className="sticky bottom-[env(safe-area-inset-bottom)] z-10 mx-auto w-full max-w-xl">
      {available && (
        <div className="m-3 flex flex-wrap items-center justify-end gap-2 rounded-2xl border border-line bg-surface-strong p-3 shadow-[var(--shadow)]">
          <div className="min-w-48 flex-1 px-1 text-sm">
            <p className="font-semibold">{t.newVersion}</p>
            {hasGame && <p className="text-muted">{t.newVersionGame}</p>}
          </div>
          <Button
            onClick={(e) => {
              later();
              // By keyboard only: moving the focus scrolls, which a tap must not do.
              if (e.detail === 0) onLater();
            }}
          >
            {t.later}
          </Button>
          <Button variant="primary" onClick={() => location.reload()}>
            {t.refresh}
          </Button>
        </div>
      )}
    </div>
  );
}
