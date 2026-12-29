import { useEffect, useRef } from "react";
import { aboutText, reportUrl } from "../lib/about";
import { t } from "../lib/i18n";
import { stateText, useVersions } from "../lib/useVersions";
import { Button, buttonClass, NewTabIcon } from "./ui";

/** Says that a report is public, and leads to the form on GitHub with the versions filled in. */
export function ReportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const { manifest, known } = useVersions(open);
  // A report does not wait for every server: one that is silent may be the
  // problem.  It says what is known by now.
  const versions = aboutText(manifest, known, (state) => (state === "asking" ? t.aboutNoAnswerYet : stateText(state)));

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // As in the other windows: the browser would choose the link.
      titleRef.current?.focus();
    } else if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      // The event comes in a later task: by then the dialog may be open again.
      onClose={(e) => !e.currentTarget.open && onClose()}
      onClick={(e) => e.target === ref.current && onClose()}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      aria-labelledby="report-title"
      className="m-auto w-[min(100vw-2rem,28rem)] rounded-3xl border border-line bg-surface-strong p-0 text-sm text-fg shadow-2xl"
    >
      <div className="flex flex-col gap-4 p-5 sm:p-6">
        <h2 ref={titleRef} tabIndex={-1} id="report-title" className="outline-none text-xl font-bold tracking-tight">
          {t.report}
        </h2>
        <p className="text-muted">{t.reportNote}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={onClose}>{t.close}</Button>
          <a
            href={reportUrl(versions, navigator.userAgent)}
            target="_blank"
            rel="noreferrer"
            className={buttonClass("primary")}
          >
            {t.reportOnGitHub} <NewTabIcon />
          </a>
        </div>
      </div>
    </dialog>
  );
}
