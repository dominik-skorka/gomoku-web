import { useQueries, useQuery } from "@tanstack/react-query";
import { aboutRow, PAGE, type RowState, readEngine, readManifest } from "./about";
import { apiServers } from "./config";
import { t } from "./i18n";

export const stateText = (state: RowState): string =>
  ({
    same: t.aboutSame,
    differs: t.aboutDiffers,
    noCommit: t.aboutNoCommit,
    running: "",
    asking: t.aboutAsking,
    unreachable: t.aboutUnreachable,
    unnamed: t.aboutUnnamed,
  })[state];

/**
 * The manifest of the website, and a row for the page and for each server.
 * All are asked whenever `open` becomes true, so the rows say what is running
 * now, not what the manifest says should be.
 */
export function useVersions(open: boolean) {
  const servers = apiServers();
  // No question fails: "no answer" is an answer to show.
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
      // A name only tells several servers apart.
      return aboutRow(servers.length > 1 ? t.aboutServer(label) : t.aboutOnlyServer, running, manifest);
    }),
  ];
  // Compared only with an answer about the manifest: until then nothing differs.
  const rows = rowsWhile(manifestQuery.isFetching);
  return {
    manifest,
    rows,
    complete: rows.every((row) => row.state !== "asking"),
    /** What is known by now, without waiting for the manifest. */
    known: rowsWhile(false),
  };
}
