import { describe, expect, it, vi } from "vitest";
import bundled from "../../public/config/config.json";
import { apiServers, config, loadConfig, parseConfig } from "./config";

const good = { apiBase: "/" };

describe("parseConfig", () => {
  it("accepts the bundled config.json and a minimal one", () => {
    expect("config" in parseConfig(bundled)).toBe(true);
    expect(parseConfig(good)).toEqual({ config: { ...good, idleDefragSeconds: 30 } });
  });

  it("names every problem", () => {
    expect(parseConfig({ apiBase: "", idleDefragSeconds: -1 })).toEqual({
      errors: ["apiBase must be a non-empty string", "idleDefragSeconds must be a number from 0 to 86400"],
    });
    expect("errors" in parseConfig([])).toBe(true);
  });

  it("ignores levels, which have a file of their own", () => {
    const old = { ...good, defaultLevel: "gone", levels: [{ id: "a", brain: "negamax" }] };
    expect(parseConfig(old)).toEqual(parseConfig(good));
  });

  it("reads idleDefragSeconds: 0 turns the defragmenter off, a bad value is an error", () => {
    expect(parseConfig({ ...good, idleDefragSeconds: 0 })).toMatchObject({ config: { idleDefragSeconds: 0 } });
    expect(parseConfig({ ...good, idleDefragSeconds: 5 })).toMatchObject({ config: { idleDefragSeconds: 5 } });
    expect(parseConfig({ ...good, idleDefragSeconds: 86_400 })).toMatchObject({
      config: { idleDefragSeconds: 86_400 },
    });
    for (const bad of [-1, "30", 86_401, Number.POSITIVE_INFINITY])
      expect(parseConfig({ ...good, idleDefragSeconds: bad })).toEqual({
        errors: ["idleDefragSeconds must be a number from 0 to 86400"],
      });
  });
});

describe("several API servers", () => {
  const apis = [
    { id: "python", label: "Python", base: "/" },
    { id: "rust", label: "Rust", base: "/two" },
  ];

  it("accepts apis instead of apiBase", () => {
    expect(parseConfig({ apis })).toEqual({ config: { apis, idleDefragSeconds: 30 } });
  });

  it("names every problem", () => {
    const errorsOf = (raw: object) => {
      const parsed = parseConfig(raw);
      return "errors" in parsed ? parsed.errors : [];
    };
    expect(errorsOf({ ...good, apis })).toEqual(["apiBase and apis cannot be used together"]);
    expect(errorsOf({ apis: [] })).toEqual(["apis must be a non-empty array"]);
    expect(errorsOf({ apis: [1, { id: "a/b", label: "", base: "" }, apis[0], apis[0]] })).toEqual([
      "apis[0] is not an object",
      "apis[1].id must be letters, digits, _ or -",
      "apis[1].label must be a non-empty string",
      "apis[1].base must be a non-empty string",
      'apis[3].id "python" is used twice',
    ]);
  });

  it("lists the servers of either form", async () => {
    await loadConfig(async () => new Response(JSON.stringify({ apis })));
    expect(apiServers()).toEqual(apis);
    await loadConfig(async () => new Response(JSON.stringify({ apiBase: "/elsewhere" })));
    expect(apiServers()).toMatchObject([{ base: "/elsewhere" }]);
  });
});

describe("loadConfig", () => {
  it("uses the served file when valid, the bundled copy otherwise", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await loadConfig(async () => new Response(JSON.stringify(good)));
    expect(config).toMatchObject(good);
    await loadConfig(async () => new Response(JSON.stringify({ apiBase: "" })));
    expect(config).toEqual(bundled);
    await loadConfig(async () => new Response("", { status: 404 }));
    expect(config).toEqual(bundled);
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });
});
