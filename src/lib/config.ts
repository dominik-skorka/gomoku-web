import bundled from "../../public/config/config.json";

/**
 * What only this page needs to know: where the API servers are, and when the
 * easter egg starts.  The difficulty levels are for every client and have a
 * file of their own (shippedLevels.ts).
 *
 * It lives in `public/config/config.json`, served at `/config/config.json` and read at
 * start-up, so a deployment can change it (Docker: mount another file) without
 * rebuilding.  The copy bundled at build time is the
 * fallback when the served file is missing or invalid.
 */
/** One server with the Gomoku REST API, version `v1`. */
export interface ApiConfig {
  /** Stable key: levels and saved settings name their server by it. */
  readonly id: string;
  /** Name shown to the player where there are several servers; a proper name, so not translated. */
  readonly label: string;
  /** Base URL, before `/v1`: `/` for the page's own origin. */
  readonly base: string;
}

export interface AppConfig {
  /** The only server's base URL.  A file has either this or `apis`. */
  readonly apiBase?: string;
  readonly apis?: readonly ApiConfig[];
  /**
   * Seconds without input on the start screen before the disk defragmenter
   * easter egg starts (#120); 0 turns it off.  Optional, default 30.
   */
  readonly idleDefragSeconds: number;
}

export const DEFAULT_IDLE_DEFRAG_SECONDS = 30;
/** One day: well under the ~24.8 days a browser timer can wait. */
export const MAX_IDLE_DEFRAG_SECONDS = 86_400;

export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function parseApis(raw: unknown, errors: string[]): ApiConfig[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    errors.push("apis must be a non-empty array");
    return [];
  }
  const apis: ApiConfig[] = [];
  raw.forEach((a: unknown, i) => {
    const where = `apis[${i}]`;
    if (!isRecord(a)) {
      errors.push(`${where} is not an object`);
      return;
    }
    if (typeof a.id !== "string" || !/^[\w-]+$/.test(a.id)) errors.push(`${where}.id must be letters, digits, _ or -`);
    if (typeof a.label !== "string" || a.label === "") errors.push(`${where}.label must be a non-empty string`);
    if (typeof a.base !== "string" || a.base === "") errors.push(`${where}.base must be a non-empty string`);
    if (apis.some((o) => o.id === a.id)) errors.push(`${where}.id "${String(a.id)}" is used twice`);
    apis.push({ id: String(a.id), label: String(a.label), base: String(a.base) });
  });
  return apis;
}

/** What a file says, or why it cannot be used. */
export type Parsed<T> = { readonly config: T } | { readonly errors: readonly string[] };

export function parseConfig(raw: unknown): Parsed<AppConfig> {
  const errors: string[] = [];
  if (!isRecord(raw)) return { errors: ["config is not a JSON object"] };
  const { apiBase } = raw;
  const apis = raw.apis === undefined ? undefined : parseApis(raw.apis, errors);
  if (apis === undefined) {
    if (typeof apiBase !== "string" || apiBase === "") errors.push("apiBase must be a non-empty string");
  } else if (apiBase !== undefined) {
    errors.push("apiBase and apis cannot be used together");
  }
  const idle = raw.idleDefragSeconds ?? DEFAULT_IDLE_DEFRAG_SECONDS;
  if (typeof idle !== "number" || !Number.isFinite(idle) || idle < 0 || idle > MAX_IDLE_DEFRAG_SECONDS)
    errors.push(`idleDefragSeconds must be a number from 0 to ${MAX_IDLE_DEFRAG_SECONDS}`);
  if (errors.length > 0) return { errors };
  return {
    config: {
      ...(apis ? { apis } : { apiBase: apiBase as string }),
      idleDefragSeconds: idle as number,
    },
  };
}

/** What the copy of `name` built into the page says. */
export function builtIn<T>(name: string, parsed: Parsed<T>): T {
  if ("errors" in parsed) throw new Error(`bundled ${name} is invalid: ${parsed.errors.join("; ")}`);
  return parsed.config;
}

/** What the served `/config/<name>` says; if it is missing or invalid, say why and take `fallback`. */
export async function readServed<T>(
  name: string,
  parse: (raw: unknown) => Parsed<T>,
  fallback: T,
  fetcher: typeof fetch,
): Promise<T> {
  try {
    const response = await fetcher(`/config/${name}`, { cache: "no-cache" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const parsed = parse(await response.json());
    if ("errors" in parsed) throw new Error(parsed.errors.join("; "));
    return parsed.config;
  } catch (err) {
    console.warn(`gomoku: /config/${name} not used, falling back to the built-in copy:`, err);
    return fallback;
  }
}

const bundledConfig = builtIn("config.json", parseConfig(bundled));

/** The configuration in use.  The bundled one until `loadConfig` has run. */
export let config: AppConfig = bundledConfig;

/** The API servers, the default one first.  `apiBase` stands for a single server without a name. */
export function apiServers(): readonly ApiConfig[] {
  return config.apis ?? [{ id: "default", label: "", base: config.apiBase ?? "/" }];
}

export async function loadConfig(fetcher: typeof fetch = fetch): Promise<void> {
  config = await readServed("config.json", parseConfig, bundledConfig, fetcher);
}
