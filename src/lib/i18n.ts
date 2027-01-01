import { useSyncExternalStore } from "react";
import en from "../../public/locales/en.json";

/**
 * UI strings.  They live in `public/locales/<lang>.json`, served next to the
 * page and read at start-up (`loadLocale`) and when the player changes the
 * language (`changeLanguage`), so texts can change without a rebuild.  Without
 * a choice the language follows the browser.  English, bundled at build time,
 * fills any key a locale file lacks, so a partial translation never shows a
 * blank.
 *
 * Read `t` while rendering or in an event, never into a constant or a state:
 * that text would stay in the old language.
 *
 * `{name}` placeholders become functions: `"{side} to move"` is called as
 * `t.toMove(side)`.
 */
export type Messages = typeof en;

export interface LevelText {
  readonly label: string;
  readonly description: string;
}

/** Messages with their templates compiled to functions. */
export interface Strings
  extends Omit<
    Messages,
    | "toMove"
    | "isThinking"
    | "wins"
    | "resigned"
    | "navLive"
    | "navViewing"
    | "retryingIn"
    | "seconds"
    | "secondsUnder1"
    | "defragProgress"
    | "levels"
    | "nameTooLong"
    | "loadBadMove"
    | "fileAdded"
    | "fileLimited"
    | "fileRefused"
    | "fileGone"
    | "insteadOf"
    | "andMore"
    | "aboutServer"
    | "exportLeftOut"
  > {
  toMove(side: string): string;
  isThinking(side: string): string;
  wins(side: string): string;
  resigned(side: string): string;
  navLive(n: number): string;
  navViewing(ply: number, total: number): string;
  retryingIn(s: number): string;
  /** Typical think time: "< 1 s" or "~6 s". */
  seconds(s: number): string;
  /** Defragmenter progress line: "42% Complete". */
  defragProgress(p: number): string;
  /** Why a level's name is rejected: more than `n` characters. */
  nameTooLong(n: number): string;
  /** Why a file cannot be loaded: its move `n` breaks the rules. */
  loadBadMove(n: number): string;
  /** About the engine of a loaded game; `list` names settings with their values. */
  fileAdded(list: string): string;
  fileLimited(list: string): string;
  fileRefused(list: string): string;
  fileGone(engine: string): string;
  /** A setting's value on the server and in the file. */
  insteadOf(now: string, before: string): string;
  /** After a list cut short. */
  andMore(n: number): string;
  /** After "Export": levels that the file cannot have; `list` has their names. */
  exportLeftOut(list: string): string;
  /** A server in "About", by its name in config.json. */
  aboutServer(name: string): string;
  /** Label and description of a difficulty level; its id when the locale has none. */
  level(id: string): LevelText;
}

/**
 * The languages of the page, by their own names, in the order of the menu.
 * To add one: an entry here, its texts in `public/locales/<code>.json` and its
 * flag in `components/Flag.tsx`.
 */
export const LANGUAGES = [
  { code: "en", name: "English" },
  { code: "pl", name: "Polski" },
] as const;

export type Lang = (typeof LANGUAGES)[number]["code"];

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

/** Deep merge of a (possibly partial) locale over English. */
function withFallback(partial: unknown): Messages {
  const p = (typeof partial === "object" && partial !== null ? partial : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = { ...en };
  for (const [key, value] of Object.entries(p)) {
    const base = (en as Record<string, unknown>)[key];
    const isObject = (v: unknown) => typeof v === "object" && v !== null && !Array.isArray(v);
    if (isObject(base) && isObject(value)) {
      // Nested groups (levels, defragKinds): a partial group keeps English for
      // the rest.  A value is kept when its type matches English's, or, for a
      // key English lacks, when it is an object (texts of a level the
      // deployment's levels-v1.json added).
      const group: Record<string, unknown> = { ...(base as object) };
      for (const [k, v] of Object.entries(value as object)) {
        const b = (base as Record<string, unknown>)[k];
        if (b === undefined ? isObject(v) : typeof v === typeof b && isObject(v) === isObject(b)) group[k] = v;
      }
      out[key] = group;
    } else if (base !== undefined && typeof value === typeof base && Array.isArray(value) === Array.isArray(base)) {
      out[key] = value;
    }
  }
  return out as Messages;
}

export function compile(messages: Messages): Strings {
  const m = messages;
  const levels = m.levels as Record<string, Partial<LevelText> | undefined>;
  return {
    ...m,
    toMove: (side) => fill(m.toMove, { side }),
    isThinking: (side) => fill(m.isThinking, { side }),
    wins: (side) => fill(m.wins, { side }),
    resigned: (side) => fill(m.resigned, { side }),
    navLive: (n) => fill(m.navLive, { n }),
    navViewing: (ply, total) => fill(m.navViewing, { ply, total }),
    retryingIn: (s) => fill(m.retryingIn, { s }),
    defragProgress: (p) => fill(m.defragProgress, { p }),
    seconds: (s) => (s < 1 ? m.secondsUnder1 : fill(m.seconds, { s })),
    nameTooLong: (n) => fill(m.nameTooLong, { n }),
    loadBadMove: (n) => fill(m.loadBadMove, { n }),
    fileAdded: (list) => fill(m.fileAdded, { list }),
    fileLimited: (list) => fill(m.fileLimited, { list }),
    fileRefused: (list) => fill(m.fileRefused, { list }),
    fileGone: (engine) => fill(m.fileGone, { engine }),
    insteadOf: (now, before) => fill(m.insteadOf, { now, before }),
    andMore: (n) => fill(m.andMore, { n }),
    aboutServer: (name) => fill(m.aboutServer, { name }),
    exportLeftOut: (list) => fill(m.exportLeftOut, { list }),
    level: (id) => ({ label: levels[id]?.label ?? id, description: levels[id]?.description ?? "" }),
  };
}

/** The first language of the browser that the page has, else English. */
export function browserLanguage(wanted: readonly string[] = navigator.languages ?? [navigator.language]): Lang {
  for (const tag of wanted) {
    const code = tag.toLowerCase().split("-")[0];
    const known = LANGUAGES.find((l) => l.code === code);
    if (known) return known.code;
  }
  return "en";
}

const KEY = "gomoku.lang";

/** The language that the player chose, or null: then the browser decides. */
function savedChoice(): Lang | null {
  try {
    const saved = localStorage.getItem(KEY);
    return LANGUAGES.find((l) => l.code === saved)?.code ?? null;
  } catch {
    // storage blocked
    return null;
  }
}

function saveChoice(choice: Lang | null) {
  try {
    if (choice === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
}

export interface Language {
  /** Null: as in the browser. */
  readonly choice: Lang | null;
  /** The language of the texts. */
  readonly lang: Lang;
}

/** The current strings.  English until `loadLocale` has run. */
export let t: Strings = compile(en);

let language: Language = { choice: null, lang: "en" };
const listeners = new Set<() => void>();
/** Counts the changes asked for: only the last one counts. */
let asked = 0;

export const currentLanguage = () => language;

function show(strings: Strings, next: Language) {
  t = strings;
  language = next;
  document.documentElement.lang = next.lang;
  for (const listener of listeners) listener();
}

async function readStrings(lang: Lang, fetcher: typeof fetch): Promise<Strings> {
  const response = await fetcher(`/locales/${lang}.json`, { cache: "no-cache" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return compile(withFallback(await response.json()));
}

/** At start-up: read the texts of the chosen language; on any failure keep the bundled English. */
export async function loadLocale(fetcher: typeof fetch = fetch): Promise<void> {
  const choice = savedChoice();
  const next = { choice, lang: choice ?? browserLanguage() };
  let strings = compile(en);
  try {
    strings = await readStrings(next.lang, fetcher);
  } catch (err) {
    console.warn(`gomoku: locale ${next.lang} not loaded, using English`, err);
  }
  show(strings, next);
}

/**
 * Change the language of the running page and remember it; null follows the
 * browser again.  If its texts could not be read ("failed"), or something newer
 * was asked for or this was given up ("superseded"), nothing changes.
 */
export async function changeLanguage(
  choice: Lang | null,
  fetcher: typeof fetch = fetch,
): Promise<"changed" | "failed" | "superseded"> {
  const turn = ++asked;
  const lang = choice ?? browserLanguage();
  try {
    const strings = await readStrings(lang, fetcher);
    if (turn !== asked) return "superseded";
    saveChoice(choice);
    show(strings, { choice, lang });
    return "changed";
  } catch (err) {
    console.warn(`gomoku: locale ${lang} not loaded`, err);
    return turn === asked ? "failed" : "superseded";
  }
}

/** Give up a change whose texts are still being read. */
export function cancelChange() {
  asked++;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * The language, for the component at the top of the page: when it changes, the
 * whole page renders again and reads the new `t`, and no state is lost.
 */
export const useLanguage = () => useSyncExternalStore(subscribe, currentLanguage);
