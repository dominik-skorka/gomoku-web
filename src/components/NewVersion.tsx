import { t } from "../lib/i18n";
import { useNewVersion } from "../lib/version";
import { Button } from "./ui";

/**
 * Says that the server has a newer page and offers to load it.  Never by
 * itself: the page does not keep a game across a reload.  At the bottom, so
 * that its appearance does not move the board under the pointer.
 */
export function NewVersion({ script, hasGame }: { script: string; hasGame: boolean }) {
  const { available, later } = useNewVersion(script);
  return (
    // Always there, so that screen readers announce what appears in it.
    <div role="status" className="sticky bottom-0 z-10 mx-auto w-full max-w-xl">
      {available && (
        <div className="m-3 flex flex-wrap items-center justify-end gap-2 rounded-2xl border border-line bg-surface-strong p-3 shadow-[var(--shadow)]">
          <div className="min-w-48 flex-1 px-1 text-sm">
            <p className="font-semibold">{t.newVersion}</p>
            {hasGame && <p className="text-muted">{t.newVersionGame}</p>}
          </div>
          <Button onClick={later}>{t.later}</Button>
          <Button variant="primary" onClick={() => location.reload()}>
            {t.refresh}
          </Button>
        </div>
      )}
    </div>
  );
}
