import { apiClient, type EngineBuild } from "../api/client";

/**
 * What "About" shows: the versions that are running, joined with the manifest
 * of the website, `/config/release.json`.  The manifest belongs to
 * gomoku-deploy; a page without one (development, another deployment) shows
 * only what is running.
 */
export interface Manifest {
  readonly version: string;
  /** Day of the release; null between releases. */
  readonly date: string | null;
  readonly components: Readonly<Record<string, ManifestComponent>>;
}

export interface ManifestComponent {
  /** The last release at or before `revision`; 0.0.0 if there is none. */
  readonly version: string;
  readonly commitsAfter: number;
  readonly revision: string;
}

/** What a server says it is, or why that is not known. */
export type Running = EngineBuild | "asking" | "unreachable" | "unnamed";

export type RowState =
  /** The commit of the manifest. */
  | "same"
  /** Another commit, or the same one with local changes. */
  | "differs"
  /** Not built from a known commit, e.g. from a local checkout. */
  | "noCommit"
  /** There is no manifest to compare with. */
  | "running"
  | Exclude<Running, EngineBuild>;

export interface Row {
  readonly label: string;
  readonly state: RowState;
  /** Null if it is not known. */
  readonly version: string | null;
  /** Commits since `version`; null if it is not known. */
  readonly commitsAfter: number | null;
  /** The first characters of the commit, with "-dirty" after local changes. */
  readonly commit: string | null;
  readonly versionUrl: string | null;
  readonly commitUrl: string | null;
}

const GITHUB = "https://github.com/dominik-skorka";
export const AUTHOR = { name: "Dominik Skórka", linkedIn: "https://www.linkedin.com/in/dominik-skorka/" };
export const PAGE = "gomoku-web";
/** The only ones that are linked: a name in a file or an answer makes no address. */
const COMPONENTS = ["gomoku", "gomoku-rs", PAGE];
/** What the page keeps of its own commit, and what is shown of each. */
const SHORT = 12;
const TIME_LIMIT_MS = 10_000;

const RELEASE = /^\d+\.\d+\.\d+(-(beta|rc)\.\d+)?$/;
/** The website of one evening, by its date and maybe its time; only the website has such versions. */
const NIGHTLY = /^\d+\.\d+\.\d+-nightly\.\d{8}(T\d{4})?$/;
/** The website put together on demand, by its date and time; only the website has such versions. */
const SNAPSHOT = /^\d+\.\d+\.\d+-snapshot\.\d{8}T\d{4}$/;
const DEVELOPMENT = /^\d+\.\d+\.\d+-dev$/;
export const isPublished = (version: string) => [RELEASE, NIGHTLY, SNAPSHOT].some((form) => form.test(version));
export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** The manifest, or null if it is not one that this page can read. */
export function parseManifest(raw: unknown): Manifest | null {
  if (!isRecord(raw) || !isRecord(raw.components)) return null;
  const { version, date = null } = raw;
  if (typeof version !== "string" || !(isPublished(version) || DEVELOPMENT.test(version))) return null;
  if (date !== null && (typeof date !== "string" || !/^\d{4}-\d\d-\d\d$/.test(date))) return null;
  const components: Record<string, ManifestComponent> = {};
  for (const [name, c] of Object.entries(raw.components)) {
    if (!isRecord(c) || typeof c.version !== "string" || !RELEASE.test(c.version)) return null;
    if (typeof c.commits_after !== "number" || !Number.isInteger(c.commits_after) || c.commits_after < 0) return null;
    if (typeof c.revision !== "string" || !/^[0-9a-f]{40}$/.test(c.revision)) return null;
    components[name] = { version: c.version, commitsAfter: c.commits_after, revision: c.revision };
  }
  return { version, date, components };
}

/** A file that gomoku-deploy serves for "About"; null if there is none that `parse` accepts. */
export async function readConfigFile<T>(
  path: string,
  parse: (raw: unknown) => T | null,
  fetcher: typeof fetch = fetch,
): Promise<T | null> {
  try {
    const response = await fetcher(path, {
      cache: "no-cache",
      signal: AbortSignal.timeout(TIME_LIMIT_MS),
    });
    // Caddy and the dev server answer with the page if there is no such file.
    return response.ok ? parse(await response.json()) : null;
  } catch {
    return null;
  }
}

export const readManifest = (fetcher?: typeof fetch) => readConfigFile("/config/release.json", parseManifest, fetcher);

/** Without usable data: a server that refuses to say it (404, 429) still runs. */
const silent = ({ status }: Response): Running => (status < 500 ? "unnamed" : "unreachable");

/** Asks a server what it is: the settings of any of its engines say so. */
export async function readEngine(base: string): Promise<Running> {
  try {
    const signal = AbortSignal.timeout(TIME_LIMIT_MS);
    const list = await apiClient(base).GET("/v1/brains", { signal });
    const name = list.data?.brains[0]?.name;
    if (name === undefined) return silent(list.response);
    const { data, response } = await apiClient(base).GET("/v1/brains/{name}/settings", {
      params: { path: { name } },
      signal,
    });
    if (!data) return silent(response);
    // A server from before the field does not send it.
    const engine: unknown = data.engine;
    return isRecord(engine) && [engine.name, engine.version, engine.revision].every((v) => typeof v === "string")
      ? data.engine
      : "unnamed";
  } catch {
    return "unreachable";
  }
}

export function aboutRow(label: string, running: Running, manifest: Manifest | null): Row {
  const nothing = { version: null, commitsAfter: null, commit: null, versionUrl: null, commitUrl: null };
  if (typeof running === "string") return { label, state: running, ...nothing };

  const { name, version, revision } = running;
  const repository = COMPONENTS.includes(name) ? `${GITHUB}/${name}` : null;
  const [, hash, dirty = ""] = /^([0-9a-f]{7,40})(-dirty)?$/.exec(revision) ?? [];
  if (hash === undefined) return { label, state: "noCommit", ...nothing, version };

  const commit = {
    commit: hash.slice(0, SHORT) + dirty,
    commitUrl: repository && `${repository}/commit/${hash}`,
  };
  const wanted = manifest && Object.hasOwn(manifest.components, name) ? manifest.components[name] : undefined;
  // A shorter hash could be that of another commit.
  if (!wanted || dirty || hash.length < SHORT || !wanted.revision.startsWith(hash)) {
    return { label, state: manifest ? "differs" : "running", ...nothing, version, ...commit };
  }
  // The manifest knows the release: the server names a pre-release in its own way (0.6.0b1).
  const released = wanted.version !== "0.0.0";
  return {
    label,
    state: "same",
    version: released ? wanted.version : version,
    commitsAfter: released ? wanted.commitsAfter : null,
    versionUrl: released ? repository && `${repository}/releases/tag/v${wanted.version}` : null,
    ...commit,
  };
}

/** The release of the website, null between releases. */
export function releaseUrl({ version }: Pick<Manifest, "version">): string | null {
  return isPublished(version) ? `${GITHUB}/gomoku-deploy/releases/tag/v${version}` : null;
}

/**
 * The form for a problem, `.github/ISSUE_TEMPLATE/problem.yml` of gomoku-deploy.
 * GitHub fills each field in from the parameter that has its id.
 */
export function reportUrl(versions: string, browser: string): string {
  return `${GITHUB}/gomoku-deploy/issues/new?${new URLSearchParams({ template: "problem.yml", versions, browser })}`;
}

/** "0.1.0 +12": twelve commits after 0.1.0. */
export const versionText = ({ version, commitsAfter }: Row) =>
  version === null ? "" : commitsAfter ? `${version} +${commitsAfter}` : version;

/** The same as text, for a bug report. */
export function aboutText(manifest: Manifest | null, rows: readonly Row[], stateText: (s: RowState) => string): string {
  const site = manifest && `Gomoku ${manifest.version}${manifest.date ? ` (${manifest.date})` : ""}`;
  const lines = rows.map(
    (row) => `${row.label}: ${[versionText(row), row.commit, stateText(row.state)].filter(Boolean).join(", ")}`,
  );
  return [site ?? "Gomoku", ...lines].join("\n");
}
