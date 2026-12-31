import { describe, expect, it, vi } from "vitest";
import bundled from "../../public/config/levels-v1.json";
import { loadLevels, parseLevels, shipped } from "./shippedLevels";

const good = {
  defaultLevel: "a",
  levels: [
    { id: "a", brain: "negamax", overrides: { depth: 2 }, typicalSeconds: 0.5 },
    { id: "b", brain: "threat", typicalSeconds: 6 },
  ],
};

describe("parseLevels", () => {
  it("accepts the bundled file and a minimal one", () => {
    expect(parseLevels(bundled)).toEqual({ config: bundled });
    expect(parseLevels(good)).toEqual({
      config: { ...good, levels: [good.levels[0], { ...good.levels[1], overrides: {} }] },
    });
  });

  it("names every problem", () => {
    const parsed = parseLevels({
      defaultLevel: "zzz",
      levels: [
        { id: "a b", brain: "", typicalSeconds: -1, overrides: [] },
        { id: "x", brain: "b", typicalSeconds: 1 },
        { id: "x", brain: "b", typicalSeconds: 1 },
      ],
    });
    expect(parsed).toEqual({
      errors: [
        "levels[0].id must be letters, digits, _ or -",
        "levels[0].brain must be a non-empty string",
        "levels[0].overrides must be an object",
        "levels[0].typicalSeconds must be a number >= 0",
        'levels[2].id "x" is used twice',
        "defaultLevel must be the id of one of the levels",
      ],
    });
    expect("errors" in parseLevels([])).toBe(true);
  });

  it("takes a name instead of a translation, and no think time", () => {
    const named = { id: "own-1", label: "Zażółć", brain: "threat", overrides: {} };
    expect(parseLevels({ ...good, levels: [good.levels[0], named] })).toEqual({
      config: { ...good, levels: [good.levels[0], named] },
    });
    for (const label of ["", "  ", 5])
      expect(parseLevels({ ...good, levels: [{ ...good.levels[0], label }] })).toEqual({
        errors: ["levels[0].label must be a non-empty string"],
      });
  });

  it("ignores fields that it does not know", () => {
    const levels = good.levels.map((l) => ({ ...l, api: "java", since: 2 }));
    expect(parseLevels({ ...good, levels, minimumApp: { ios: "1.0" } })).toEqual(parseLevels(good));
  });
});

describe("loadLevels", () => {
  it("uses the served file when valid, the bundled copy otherwise", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const asked: unknown[] = [];
    await loadLevels(async (url) => {
      asked.push(url);
      return new Response(JSON.stringify(good));
    });
    expect(asked).toEqual(["/config/levels-v1.json"]);
    expect(shipped.defaultLevel).toBe("a");
    await loadLevels(async () => new Response(JSON.stringify({ levels: good.levels })));
    expect(shipped).toEqual(bundled);
    await loadLevels(async () => new Response("", { status: 404 }));
    expect(shipped).toEqual(bundled);
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });
});
