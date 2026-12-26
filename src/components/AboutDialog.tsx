import { useQueries, useQuery } from "@tanstack/react-query";
import { clsx } from "clsx";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  AUTHOR,
  aboutRow,
  aboutText,
  PAGE,
  type Row,
  type RowState,
  readEngine,
  readManifest,
  releaseUrl,
  reportUrl,
  versionText,
} from "../lib/about";
import { apiServers } from "../lib/config";
import { t } from "../lib/i18n";
import { Button, buttonClass, linkClass, NewTabIcon } from "./ui";

const stateText = (state: RowState): string =>
  ({
    same: t.aboutSame,
    differs: t.aboutDiffers,
    noCommit: t.aboutNoCommit,
    running: "",
    asking: t.aboutAsking,
    unreachable: t.aboutUnreachable,
    unnamed: t.aboutUnnamed,
  })[state];

function Link({ href, children }: { href: string | null; children: ReactNode }) {
  if (!href) return children;
  return (
    // Many small links in a list: a description instead of an icon on each.
    <a href={href} target="_blank" rel="noreferrer" title={t.newTab} className={linkClass}>
      {children}
    </a>
  );
}

function Component({ row }: { row: Row }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_fit-content(50%)] items-baseline gap-x-4 gap-y-0.5 py-3 wrap-anywhere">
      <span className="font-semibold">{row.label}</span>
      <span className="tabular-nums">
        <Link href={row.versionUrl}>{versionText(row)}</Link>
      </span>
      <span className={clsx("text-xs", row.state === "same" ? "text-muted" : "font-semibold")}>
        {stateText(row.state)}
      </span>
      <span className="font-mono text-xs text-muted">
        <Link href={row.commitUrl}>{row.commit}</Link>
      </span>
    </li>
  );
}

/**
 * Who made the website, where to report a problem, and the versions of the
 * website and of what it is made of.  Each server is asked
 * whenever the dialog opens, so it shows what is running now, not what the
 * manifest says should be.
 */
export function AboutDialog({
  open,
  report,
  onClose,
}: {
  open: boolean;
  /** Opened to report a problem: the focus starts there. */
  report: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const reportRef = useRef<HTMLAnchorElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState<"yes" | "refused" | null>(null);
  const servers = apiServers();

  // Neither question fails: "no answer" is an answer to show.
  const asked = { enabled: open, gcTime: 0, networkMode: "always", refetchOnWindowFocus: false } as const;
  const manifestQuery = useQuery({ queryKey: ["about", "manifest"], queryFn: () => readManifest(), ...asked });
  const engines = useQueries({
    queries: servers.map(({ id, base }) => ({
      queryKey: ["about", "engine", id],
      queryFn: () => readEngine(base),
      ...asked,
    })),
  });
  const manifest = manifestQuery.data ?? null;
  const rowsWhile = (waiting: boolean) => [
    aboutRow(
      t.aboutPage,
      waiting ? "asking" : { name: PAGE, version: __APP_VERSION__, revision: __GIT_SHA__ },
      manifest,
    ),
    ...servers.map(({ label }, i) => {
      const engine = engines[i];
      const running = waiting || !engine?.data || engine.isFetching ? "asking" : engine.data;
      return aboutRow(label ? t.aboutServer(label) : t.aboutOnlyServer, running, manifest);
    }),
  ];
  // Compared only with an answer about the manifest: until then nothing differs.
  const rows = rowsWhile(manifestQuery.isFetching);
  const complete = rows.every((row) => row.state !== "asking");
  const text = aboutText(manifest, rows, stateText);
  // A report does not wait for every server: one that is silent may be the
  // problem.  It says what is known by now.
  const reported = aboutText(manifest, rowsWhile(false), (state) =>
    state === "asking" ? t.aboutNoAnswerYet : stateText(state),
  );

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setCopied(null);
      d.showModal();
      // The browser would choose the first link; "Close" would scroll a low
      // window to the end.
      (report ? reportRef : titleRef).current?.focus();
    } else if (!open && d.open) d.close();
  }, [open, report]);

  // Without HTTPS a browser has no clipboard: the text is there to be copied by hand.
  useEffect(() => {
    if (copied === "refused") textRef.current?.select();
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("yes");
    } catch {
      setCopied("refused");
    }
  };

  return (
    <dialog
      ref={ref}
      // The event comes in a later task: by then the dialog may be open again.
      onClose={(e) => !e.currentTarget.open && onClose()}
      onClick={(e) => e.target === ref.current && onClose()}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      aria-labelledby="about-title"
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(100vw-2rem,28rem)] rounded-3xl border border-line bg-surface-strong p-0 text-fg shadow-2xl"
    >
      <div className="flex flex-col gap-4 p-5 text-sm sm:p-6">
        <div>
          <h2 ref={titleRef} tabIndex={-1} id="about-title" className="outline-none text-xl font-bold tracking-tight">
            {t.aboutTitle}
          </h2>
          {manifest && (
            <p data-testid="about-site" className="mt-1 text-muted">
              Gomoku <Link href={releaseUrl(manifest)}>{manifest.version}</Link>
              {manifest.date && ` · ${manifest.date}`}
            </p>
          )}
        </div>
        <section>
          <h3 className="font-semibold">{t.author}</h3>
          <p className="mt-1">
            {AUTHOR.name}
            <span className="text-muted"> · </span>
            <a
              href={AUTHOR.linkedIn}
              target="_blank"
              rel="noreferrer"
              className={`${linkClass} inline-flex items-center gap-1`}
            >
              {t.aboutLinkedIn} <NewTabIcon />
            </a>
          </p>
        </section>
        <section>
          <h3 className="font-semibold">{t.aboutProblem}</h3>
          <p className="mt-1 text-muted">{t.aboutProblemNote}</p>
          <a
            ref={reportRef}
            href={reportUrl(reported, navigator.userAgent)}
            target="_blank"
            rel="noreferrer"
            className={buttonClass("secondary", false, "mt-3")}
          >
            {t.aboutReport} <NewTabIcon />
          </a>
        </section>
        <h3 id="about-versions" className="-mb-2 font-semibold">
          {t.aboutVersions}
        </h3>
        <ul
          aria-labelledby="about-versions"
          aria-busy={!complete}
          className="divide-y divide-line border-y border-line"
        >
          {rows.map((row, i) => (
            // The page, then the servers; two of them may have the same label.
            <Component key={servers[i - 1]?.id ?? "/"} row={row} />
          ))}
        </ul>
        {copied === "refused" && (
          <textarea
            ref={textRef}
            readOnly
            rows={rows.length + 1}
            aria-label={t.aboutCopyByHand}
            value={text}
            className="w-full resize-none rounded-xl border border-line bg-surface p-2 font-mono text-xs"
          />
        )}
        <div className="flex items-center justify-end gap-2">
          <p role="status" className="mr-auto text-xs text-muted">
            {copied === "yes" && t.aboutCopied}
            {copied === "refused" && t.aboutCopyByHand}
          </p>
          <Button onClick={copy} disabled={!complete}>
            {t.aboutCopy}
          </Button>
          <Button variant="primary" onClick={onClose}>
            {t.close}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
