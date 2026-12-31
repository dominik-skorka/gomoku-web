import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../public/locales/en.json";
import pl from "../../public/locales/pl.json";
import {
  browserLanguage,
  cancelChange,
  changeLanguage,
  compile,
  currentLanguage,
  fill,
  LANGUAGES,
  loadLocale,
  t,
} from "./i18n";

const TEXTS: Record<string, unknown> = { en, pl };
/** Serves the locale files of the repository. */
const files: typeof fetch = async (url) =>
  new Response(JSON.stringify(TEXTS[/locales\/(\w+)\.json/.exec(String(url))?.[1] ?? ""]));
const failing: typeof fetch = async () => new Response("", { status: 500 });

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("i18n", () => {
  it("has the same keys in every locale", () => {
    expect(Object.keys(pl).sort()).toEqual(Object.keys(en).sort());
    expect(Object.keys(pl.levels).sort()).toEqual(Object.keys(en.levels).sort());
    expect(Object.keys(pl.defragKinds).sort()).toEqual(Object.keys(en.defragKinds).sort());
  });

  it("fills templates and level texts", () => {
    expect(fill("{a} and {b}", { a: 1, b: "x" })).toBe("1 and x");
    expect(fill("{missing}", {})).toBe("{missing}");
    const s = compile(en);
    expect(s.toMove("Black")).toBe("Black to move");
    expect(s.navViewing(3, 9)).toBe("Viewing 3/9");
    expect(s.seconds(0.5)).toBe("< 1 s");
    expect(s.seconds(6)).toBe("~6 s");
    expect(s.defragProgress(42)).toBe("42% Complete");
    expect(s.nameTooLong(24)).toBe("Use at most 24 characters.");
    expect(s.level("easy").label).toBe("Easy");
    // A level the locale does not know shows its id.
    expect(s.level("custom-7")).toEqual({ label: "custom-7", description: "" });
  });

  it("loads a locale, filling gaps from English", async () => {
    localStorage.setItem("gomoku.lang", "pl");
    await loadLocale(
      async () =>
        new Response(
          JSON.stringify({
            newGame: "Nowa gra",
            defragKinds: { free: "Wolne miejsce", reading: 5, bogus: "x" },
            levels: { easy: { label: "Łatwy" }, custom: { label: "Własny" } },
          }),
        ),
    );
    expect(t.newGame).toBe("Nowa gra");
    expect(t.undo).toBe("Undo");
    expect(t.level("easy").label).toBe("Łatwy");
    expect(t.level("hard").label).toBe("Hard");
    expect(t.defragKinds.free).toBe("Wolne miejsce");
    expect(t.defragKinds.optimized).toBe("Optimized (defragmented) data");
    // Wrong types and unknown text keys in a group are dropped; a level English lacks is kept.
    expect(t.defragKinds.reading).toBe("Data that's currently being read");
    expect("bogus" in t.defragKinds).toBe(false);
    expect(t.level("custom").label).toBe("Własny");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await loadLocale(failing);
    expect(t.newGame).toBe("New game");
    warn.mockRestore();
  });
});

describe("language", () => {
  const browser = (...languages: string[]) => vi.spyOn(navigator, "languages", "get").mockReturnValue(languages);

  it("has a locale file for every language", () => {
    expect(LANGUAGES.map((l) => l.code).sort()).toEqual(Object.keys(TEXTS).sort());
  });

  it("follows the browser: its first language that the page has, else English", () => {
    expect(browserLanguage(["pl-PL", "en"])).toBe("pl");
    expect(browserLanguage(["en-GB", "pl"])).toBe("en");
    expect(browserLanguage(["de-DE", "PL"])).toBe("pl");
    expect(browserLanguage(["de"])).toBe("en");
    // Another language whose code only starts the same.
    expect(browserLanguage(["pli"])).toBe("en");
    expect(browserLanguage([])).toBe("en");
  });

  it("starts in the browser's language without a choice, or with one that cannot be used", async () => {
    browser("pl-PL");
    await loadLocale(files);
    expect(currentLanguage()).toEqual({ choice: null, lang: "pl" });
    expect(document.documentElement.lang).toBe("pl");
    localStorage.setItem("gomoku.lang", "xx");
    await loadLocale(files);
    expect(currentLanguage()).toEqual({ choice: null, lang: "pl" });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    await loadLocale(files);
    expect(currentLanguage()).toEqual({ choice: null, lang: "pl" });
  });

  it("changes the texts, remembers the choice, and forgets it again", async () => {
    browser("pl-PL");
    await loadLocale(files);
    expect(await changeLanguage("en", files)).toBe("changed");
    expect(t.newGame).toBe(en.newGame);
    expect(document.documentElement.lang).toBe("en");
    await loadLocale(files);
    expect(currentLanguage()).toEqual({ choice: "en", lang: "en" });
    await changeLanguage(null, files);
    expect(t.newGame).toBe(pl.newGame);
    expect(localStorage.getItem("gomoku.lang")).toBeNull();
  });

  it("changes also when the choice cannot be saved", async () => {
    browser("en");
    await loadLocale(files);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(await changeLanguage("pl", files)).toBe("changed");
    expect(t.newGame).toBe(pl.newGame);
  });

  it("changes nothing when the texts cannot be read", async () => {
    browser("en");
    await loadLocale(files);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await changeLanguage("pl", failing)).toBe("failed");
    expect(t.newGame).toBe(en.newGame);
    expect(currentLanguage()).toEqual({ choice: null, lang: "en" });
    expect(localStorage.getItem("gomoku.lang")).toBeNull();
  });

  it("keeps the last of two changes, whichever file comes first", async () => {
    browser("en");
    await loadLocale(files);
    let release = () => {};
    const slow: typeof fetch = async (url) => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return files(url);
    };
    const first = changeLanguage("pl", slow);
    await changeLanguage("en", files);
    release();
    expect(await first).toBe("superseded");
    expect(currentLanguage()).toEqual({ choice: "en", lang: "en" });
    expect(t.newGame).toBe(en.newGame);
    expect(localStorage.getItem("gomoku.lang")).toBe("en");
  });

  it("changes nothing after the change was given up", async () => {
    browser("en");
    await loadLocale(files);
    const change = changeLanguage("pl", files);
    cancelChange();
    expect(await change).toBe("superseded");
    expect(currentLanguage()).toEqual({ choice: null, lang: "en" });
    expect(localStorage.getItem("gomoku.lang")).toBeNull();
  });
});
