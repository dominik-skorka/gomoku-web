import { afterEach, describe, expect, it, vi } from "vitest";
import { aboutRow, aboutText, type Manifest, parseManifest, readEngine, readManifest, releaseUrl } from "./about";

const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const OTHER = "0123456789ab0000000000000000000000000000";
const file = (component: object = {}, top: object = {}) => ({
  version: "0.1.0-beta.1",
  date: "2027-01-10",
  components: { gomoku: { version: "0.6.0", commits_after: 0, revision: COMMIT, image: "x", ...component } },
  ...top,
});
const manifest = (component?: object, top?: object) => parseManifest(file(component, top)) as Manifest;
const engine = (revision: string, name = "gomoku") => ({ name, version: "0.5.9", revision });

describe("the manifest", () => {
  const read = (body: string, status = 200) => readManifest(async () => new Response(body, { status }));

  it("is read", async () => {
    expect(await read(JSON.stringify(file()))).toEqual({
      version: "0.1.0-beta.1",
      date: "2027-01-10",
      components: { gomoku: { version: "0.6.0", commitsAfter: 0, revision: COMMIT } },
    });
  });

  it("has no date between releases", () => {
    expect(manifest({}, { version: "0.1.0-dev", date: null })).toMatchObject({ version: "0.1.0-dev", date: null });
  });

  it.each(["0.5.0-nightly.20261229T2213", "0.5.0-nightly.20261229", "0.6.0-snapshot.20261229T1005"])(
    "may be that of the test version %s",
    (version) => {
      const test = manifest({}, { version, date: "2026-12-29" });
      expect(test).toMatchObject({ version, date: "2026-12-29" });
      expect(releaseUrl(test)).toBe(`https://github.com/dominik-skorka/gomoku-deploy/releases/tag/v${version}`);
    },
  );

  it.each([
    ["the page itself, where the file is missing", "<!doctype html>"],
    ["no object", "null"],
    ["no components", JSON.stringify(file({}, { components: undefined }))],
    ["a version that is none", JSON.stringify(file({}, { version: "../x" }))],
    ["a pre-release in development", JSON.stringify(file({}, { version: "0.1.0-beta.1-dev" }))],
    ["a nightly version without a date", JSON.stringify(file({}, { version: "0.5.0-nightly" }))],
    ["a nightly version with a number", JSON.stringify(file({}, { version: "0.5.0-nightly.1" }))],
    ["a nightly version with an hour only", JSON.stringify(file({}, { version: "0.5.0-nightly.20261229T22" }))],
    ["a nightly version with a longer time", JSON.stringify(file({}, { version: "0.5.0-nightly.20261229T22130" }))],
    ["a nightly version with a small t", JSON.stringify(file({}, { version: "0.5.0-nightly.20261229t2213" }))],
    ["a component with a nightly version", JSON.stringify(file({ version: "0.5.0-nightly.20261229" }))],
    ["a snapshot version without a time", JSON.stringify(file({}, { version: "0.6.0-snapshot.20261229" }))],
    ["a snapshot version with an hour only", JSON.stringify(file({}, { version: "0.6.0-snapshot.20261229T10" }))],
    ["a snapshot version with a number", JSON.stringify(file({}, { version: "0.6.0-snapshot.1" }))],
    ["a component with a snapshot version", JSON.stringify(file({ version: "0.6.0-snapshot.20261229T1005" }))],
    ["a date that is none", JSON.stringify(file({}, { date: "soon" }))],
    ["a component without a commit", JSON.stringify(file({ revision: "main" }))],
    ["a component whose version is none", JSON.stringify(file({ version: "1" }))],
    ["a number of commits that is text", JSON.stringify(file({ commits_after: "0" }))],
  ])("is none from %s", async (_, body) => {
    expect(await read(body)).toBeNull();
  });

  it("is none when the server fails", async () => {
    expect(await read(JSON.stringify(file()), 502)).toBeNull();
    expect(await readManifest(() => Promise.reject(new TypeError("offline")))).toBeNull();
  });

  it("leads to a release, but not between releases", () => {
    expect(releaseUrl(manifest())).toBe("https://github.com/dominik-skorka/gomoku-deploy/releases/tag/v0.1.0-beta.1");
    expect(releaseUrl(manifest({}, { version: "0.1.0-dev", date: null }))).toBeNull();
  });
});

describe("a component", () => {
  it.each([COMMIT, COMMIT.slice(0, 12)])("is that of the manifest: %s", (revision) => {
    expect(aboutRow("Python", engine(revision), manifest())).toEqual({
      label: "Python",
      state: "same",
      version: "0.6.0",
      commitsAfter: 0,
      commit: "0123456789ab",
      versionUrl: "https://github.com/dominik-skorka/gomoku/releases/tag/v0.6.0",
      commitUrl: `https://github.com/dominik-skorka/gomoku/commit/${revision}`,
    });
  });

  it.each([
    ["another commit", OTHER],
    ["too few characters to be sure", COMMIT.slice(0, 7)],
    ["the same commit with changes", `${COMMIT}-dirty`],
  ])("differs: %s", (_, revision) => {
    expect(aboutRow("Python", engine(revision), manifest())).toMatchObject({
      state: "differs",
      version: "0.5.9",
      versionUrl: null,
    });
  });

  it("differs if the manifest does not have it", () => {
    expect(aboutRow("Own", engine(COMMIT, "toString"), manifest())).toMatchObject({
      state: "differs",
      commitUrl: null,
    });
  });

  it.each(["unknown", "../gomoku", ""])("has no known commit: '%s'", (revision) => {
    expect(aboutRow("Python", engine(revision), manifest())).toMatchObject({
      state: "noCommit",
      version: "0.5.9",
      commit: null,
      commitUrl: null,
    });
  });

  it("names its own version while it has no release", () => {
    expect(aboutRow("Python", engine(COMMIT), manifest({ version: "0.0.0", commits_after: 357 }))).toMatchObject({
      state: "same",
      version: "0.5.9",
      commitsAfter: null,
      versionUrl: null,
    });
  });

  it("is only shown without a manifest", () => {
    expect(aboutRow("Python", engine(COMMIT), null)).toMatchObject({ state: "running", version: "0.5.9" });
  });
});

describe("a server", () => {
  afterEach(() => vi.unstubAllGlobals());
  /** `replies`: the bodies for the list of engines and for the settings; a number is an error. */
  const ask = (base: string, ...replies: unknown[]) => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (request: Request) => {
      asked.push(new URL(request.url).pathname);
      const reply = replies[asked.length - 1];
      if (reply === undefined) throw new TypeError("refused");
      return typeof reply === "number" ? new Response("{}", { status: reply }) : Response.json(reply);
    });
    return readEngine(`http://localhost${base}`).then((running) => ({ running, asked }));
  };
  const brains = { brains: [{ name: "alphabeta" }] };

  it("says what it is with the settings of an engine", async () => {
    const { running, asked } = await ask("/a", brains, { settings: {}, engine: engine(COMMIT) });
    expect(running).toEqual(engine(COMMIT));
    expect(asked).toEqual(["/a/v1/brains", "/a/v1/brains/alphabeta/settings"]);
  });

  it.each([
    ["is down", [], "unreachable"],
    ["fails", [502], "unreachable"],
    ["fails later", [brains, 503], "unreachable"],
    ["has had too many questions", [brains, 429], "unnamed"],
    ["does not know the question", [404], "unnamed"],
    ["is too old to say it", [brains, { settings: {} }], "unnamed"],
    ["has no engine to ask about", [{ brains: [] }], "unnamed"],
  ])("%s", async (what, replies, expected) => {
    expect((await ask(`/${what.replaceAll(" ", "-")}`, ...replies)).running).toBe(expected);
  });
});

it("is copied as text", () => {
  const rows = [
    aboutRow("Python", engine(COMMIT), manifest({ commits_after: 12 })),
    aboutRow("Rust", "unreachable", manifest()),
  ];
  const text = (m: Manifest | null) => aboutText(m, rows, (s) => (s === "same" ? "" : s));
  expect(text(manifest())).toBe("Gomoku 0.1.0-beta.1 (2027-01-10)\nPython: 0.6.0 +12, 0123456789ab\nRust: unreachable");
  expect(text(null)).toMatch(/^Gomoku\n/);
});
