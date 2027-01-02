import createClient, { type Client } from "openapi-fetch";
import type { Cell, Grid, Player } from "../game/rules";
import type { components, paths } from "./schema";

/**
 * Typed client for the Gomoku REST API.  Types are generated from
 * `openapi/v1.json` (`pnpm gen:api`), the document of gomoku-rs, so an
 * incompatible API change breaks the build of the page, not the game.
 *
 * There is one client per server (`apis` or `apiBase` in config.json).  The
 * shipped `/` is the page's own origin: Caddy (production) and the Vite dev
 * server both proxy `/v1` to the API, so no CORS is involved.
 */
export function apiClient(base: string): Client<paths> {
  let client = clients.get(base);
  if (!client) {
    client = createClient<paths>({ baseUrl: base });
    clients.set(base, client);
  }
  return client;
}

const clients = new Map<string, Client<paths>>();

export type ApiErrorKind = "rate_limited" | "unavailable" | "rejected";

export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    readonly status: number | undefined,
    message: string,
    readonly requestId?: string | null,
    /** Seconds to wait before retrying, from a 429's `Retry-After` header. */
    readonly retryAfterS?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** The program that played: another build can give the same settings another meaning. */
export type EngineBuild = Readonly<components["schemas"]["Engine"]>;

export interface EngineMove {
  readonly cell: Cell;
  readonly brain: string;
  /** What the move was played with. */
  readonly played: { readonly settings: Readonly<Record<string, unknown>>; readonly engine: EngineBuild };
  readonly elapsedMs: number;
  readonly requestId: string | null;
}

export async function requestMove(
  args: {
    /** Base URL of the server that plays. */
    apiBase: string;
    grid: Grid;
    /** Stones in a row that win. */
    winLength: number;
    sideToMove: Player;
    brain: string;
    overrides?: Record<string, unknown>;
  },
  signal?: AbortSignal,
): Promise<EngineMove> {
  const body: components["schemas"]["MoveRequest"] = {
    board: { size: args.grid.length, grid: args.grid.map((row) => [...row]) },
    side_to_move: args.sideToMove,
    win_length: args.winLength,
    brain: args.brain,
    brain_overrides: args.overrides ?? null,
  };
  const started = performance.now();
  const result = await apiClient(args.apiBase)
    .POST("/v1/move", { body, signal })
    .catch((err: unknown) => {
      if (signal?.aborted) throw err;
      throw new ApiError("unavailable", undefined, "The game server cannot be reached.");
    });
  const { data, error, response } = result;
  const requestId = response.headers.get("X-Request-ID");
  if (!data) {
    const retryAfter = Number.parseInt(response.headers.get("Retry-After") ?? "", 10);
    throw new ApiError(
      kindOf(problemOf(error).code, response.status),
      response.status,
      `The game server answered ${response.status}.`,
      requestId,
      Number.isFinite(retryAfter) ? retryAfter : undefined,
    );
  }
  return {
    cell: { row: data.move.row, col: data.move.col },
    brain: data.brain,
    played: { settings: data.settings, engine: data.engine },
    elapsedMs: performance.now() - started,
    requestId,
  };
}

function kindOf(code: string | undefined, status: number): ApiErrorKind {
  switch (code) {
    // Both say in Retry-After when to ask again.
    case "rate_limit_exceeded":
    case "server_busy":
      return "rate_limited";
    case "internal_error":
      return "unavailable";
    default:
      return status === 429 ? "rate_limited" : status >= 500 ? "unavailable" : "rejected";
  }
}

/**
 * What an error reply says for a program.  Empty if it is not from the server
 * but from a proxy before it, whose replies have another form: then only the
 * status counts, as for a code that this page does not know.
 */
export function problemOf(error: unknown): { readonly code?: string; readonly fields: readonly string[] } {
  if (typeof error !== "object" || error === null) return { fields: [] };
  const { code, fields } = error as Partial<Record<keyof components["schemas"]["Problem"], unknown>>;
  return {
    ...(typeof code === "string" && { code }),
    fields: Array.isArray(fields) ? fields.filter((f) => typeof f === "string") : [],
  };
}
