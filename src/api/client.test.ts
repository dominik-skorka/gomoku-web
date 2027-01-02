import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyGrid } from "../game/rules";
import type { ApiError, requestMove } from "./client";
import move from "./fixtures/move.json";
import ticTacToe from "./fixtures/move-tictactoe.json";
import rateLimited from "./fixtures/rate-limited.json";
import settingsRefused from "./fixtures/settings-refused.json";

// The files in fixtures/ are replies of the real server (README.md, "API contract").
interface Reply {
  readonly status: number;
  readonly headers?: Record<string, string>;
  readonly body: unknown;
}

let ask: typeof requestMove;
beforeEach(async () => {
  // A client keeps the `fetch` it starts with, so each test needs its own.
  vi.resetModules();
  ({ requestMove: ask } = await import("./client"));
});
afterEach(() => vi.unstubAllGlobals());

const answer = async ({ status, headers, body }: Reply) => {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  vi.stubGlobal("fetch", async () => new Response(text, { status, headers }));
  return ask({ apiBase: "http://page.test/", grid: emptyGrid(9), winLength: 5, sideToMove: 1, brain: "random" });
};
const problem = (status: number, code: string): Reply => ({ status, body: { title: "", status, detail: "", code } });

describe("a move request", () => {
  it("gives the move and what it was played with", async () => {
    const { settings, engine } = move.body;
    expect(await answer(move)).toMatchObject({ cell: { row: 4, col: 4 }, played: { settings, engine } });
  });

  it("names the game and the level of tic-tac-toe", async () => {
    let sent: unknown;
    vi.stubGlobal("fetch", async (request: Request) => {
      sent = await request.json();
      return new Response(JSON.stringify(ticTacToe.body), { status: ticTacToe.status, headers: ticTacToe.headers });
    });
    const move = await ask({
      apiBase: "http://page.test/",
      grid: emptyGrid(3),
      winLength: 3,
      sideToMove: 1,
      brain: "tictactoe",
      overrides: { strength: "medium" },
    });
    expect(sent).toMatchObject({
      board: { size: 3 },
      win_length: 3,
      brain: "tictactoe",
      brain_overrides: { strength: "medium" },
    });
    expect(move).toMatchObject({ cell: { row: 0, col: 2 }, played: { settings: { strength: "medium" } } });
  });

  it("says how long to wait when the limit is used up", async () => {
    await expect(answer(rateLimited)).rejects.toMatchObject({ kind: "rate_limited", status: 429, retryAfterS: 60 });
  });

  it("says how long to wait when the server has no place for a search", async () => {
    const busy = { ...problem(429, "server_busy"), headers: { "Retry-After": "5" } };
    await expect(answer(busy)).rejects.toMatchObject({ kind: "rate_limited", status: 429, retryAfterS: 5 });
  });

  it.each<[string, Reply, ApiError["kind"]]>([
    ["refused settings", settingsRefused, "rejected"],
    ["a code that the page does not know", problem(503, "new_code"), "unavailable"],
    ["a code that the page does not know, for a wrong request", problem(400, "new_code"), "rejected"],
    ["a proxy without the server", { status: 502, body: "<h1>Bad Gateway</h1>" }, "unavailable"],
    ["a proxy with a limit of its own", { status: 429, body: "" }, "rate_limited"],
    ["a proxy with another form of errors", { status: 404, body: { code: 7, fields: "x" } }, "rejected"],
  ])("fails with %s", async (_, reply, kind) => {
    await expect(answer(reply)).rejects.toMatchObject({ name: "ApiError", kind, status: reply.status });
  });
});
