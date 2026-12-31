import { describe, expect, it } from "vitest";
import { parseChangelog, readChangelog } from "./changelog";

const entry = (more: object = {}) => ({
  version: "0.2.0",
  date: "2027-01-10",
  changes: { en: ["News."], pl: ["Nowość."] },
  ...more,
});
const file = (...versions: unknown[]) => ({ versions });

describe("the changelog", () => {
  it("is read in the language of the page, in the order of the file", () => {
    const nightly = { version: "0.5.0-nightly.20261229T2213", date: "2026-12-29", changes: { en: ["Only English."] } };
    const raw = file(nightly, entry(), entry({ version: "0.1.0-beta.1", date: "2027-01-02" }));
    expect(parseChangelog(raw, "pl")).toEqual([
      { version: "0.5.0-nightly.20261229T2213", date: "2026-12-29", changes: ["Only English."] },
      { version: "0.2.0", date: "2027-01-10", changes: ["Nowość."] },
      { version: "0.1.0-beta.1", date: "2027-01-02", changes: ["Nowość."] },
    ]);
    expect(parseChangelog(raw, "en")?.[1]?.changes).toEqual(["News."]);
  });

  it("may start with a snapshot version, in English only", () => {
    const snapshot = {
      version: "0.6.0-snapshot.20261229T1005",
      date: "2026-12-29",
      changes: { en: ["Only English."] },
    };
    expect(parseChangelog(file(snapshot, entry()), "pl")).toEqual([
      { version: "0.6.0-snapshot.20261229T1005", date: "2026-12-29", changes: ["Only English."] },
      { version: "0.2.0", date: "2027-01-10", changes: ["Nowość."] },
    ]);
  });

  it("is in English where a language is missing", () => {
    expect(parseChangelog(file(entry({ changes: { en: ["News."] } })), "pl")?.[0]?.changes).toEqual(["News."]);
  });

  it.each([
    ["no object", null],
    ["no list", { versions: {} }],
    ["no versions", file()],
    ["an entry that is none", file(entry(), null)],
    ["a version that is none", file(entry({ version: "../x" }))],
    ["a version in development", file(entry({ version: "0.2.0-dev" }))],
    ["a nightly version without its day", file(entry({ version: "0.5.0-nightly.1" }))],
    ["a snapshot version without its time", file(entry({ version: "0.6.0-snapshot.20261229" }))],
    ["a date that is none", file(entry({ date: null }))],
    ["no changes", file(entry({ changes: undefined }))],
    ["an empty list of changes", file(entry({ changes: { en: [] } }))],
    ["a change that is no text", file(entry({ changes: { en: [{}] } }))],
    ["an empty change", file(entry({ changes: { en: [" "] } }))],
    ["a version twice", file(entry(), entry())],
  ])("is none from %s", (_, raw) => {
    expect(parseChangelog(raw, "en")).toBeNull();
  });

  it("is none where the file is missing or the server fails", async () => {
    expect(await readChangelog(async () => new Response("<!doctype html>"))).toBeNull();
    expect(await readChangelog(async () => new Response(JSON.stringify(file(entry())), { status: 502 }))).toBeNull();
    expect(await readChangelog(() => Promise.reject(new TypeError("offline")))).toBeNull();
    expect(await readChangelog(async () => new Response(JSON.stringify(file(entry()))))).toHaveLength(1);
  });
});
