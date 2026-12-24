import { t } from "../lib/i18n";
import { useNewVersion } from "../lib/version";
import { Button } from "./ui";

/**
 * Says that the server has a newer page and offers to load it.  Never by
 * itself: the page does not keep a game across a reload.  At the bottom, so
 * that its appearance does not move the board under the pointer.  On a phone it
 * makes the page longer, so that everything can be scrolled clear of it.  The
 * wide layout fills the window exactly: there it lies over the footer instead,
 * because a scrollbar would push the board aside.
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
    <div
      role="status"
      className="sticky bottom-[env(safe-area-inset-bottom)] z-10 mx-auto w-full max-w-xl lg:h-0 lg:max-w-3xl"
    >
      {available && (
        <div className="m-3 flex flex-wrap items-center justify-end gap-2 rounded-2xl border border-line bg-surface-strong p-3 shadow-[var(--shadow)] lg:absolute lg:inset-x-0 lg:bottom-0 lg:m-2 lg:p-2">
          <div className="min-w-48 flex-1 px-1 text-sm">
            <p className="font-semibold">{t.newVersion}</p>
            {hasGame && <p className="text-muted">{t.newVersionGame}</p>}
          </div>
          <div className="flex gap-2">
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
        </div>
      )}
    </div>
  );
}
