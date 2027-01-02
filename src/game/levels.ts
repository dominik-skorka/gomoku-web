import { useSyncExternalStore } from "react";
import { type ApiConfig, apiServers, config } from "../lib/config";
import { type LevelText, t } from "../lib/i18n";
import { type ShippedLevel, type ShippedLevels, shipped } from "../lib/shippedLevels";
import type { GameMode } from "./modes";

/**
 * Difficulty levels in use: the shipped levels (`levels-v1.json`) with
 * this browser's changes from the Level settings dialog on top, then the
 * player's own levels.  Both are stored per browser (localStorage), apart:
 * a change replaces a level's server, engine and parameters, and "Restore
 * all" drops the changes but never an own level.
 */
export interface Level extends ShippedLevel {
  /** The server that plays, by `apis[].id` of config.json; without it the first one. */
  readonly api?: string;
}

export interface LevelChange {
  /** The server's id; without it the first one, as in changes saved before there were several. */
  readonly api?: string;
  readonly brain: string;
  readonly overrides: Readonly<Record<string, unknown>>;
}

/** A level the player added: named by them, so the name is not translated. */
export interface OwnLevel extends LevelChange {
  /** Generated and never shown, so a rename keeps saved game settings valid. */
  readonly id: string;
  readonly label: string;
}

/** The engine of tic-tac-toe, which plays nothing else. */
export const TIC_TAC_TOE_BRAIN = "tictactoe";

/**
 * The levels of tic-tac-toe.  They belong to the page: `levels-v1.json` and the
 * Level settings dialog are about gomoku.  Their ids differ from those of
 * gomoku, so an id alone says which level plays.
 */
export const TIC_TAC_TOE_LEVELS: readonly Level[] = ["easy", "medium", "hard"].map((level) => ({
  id: `tictactoe-${level}`,
  brain: TIC_TAC_TOE_BRAIN,
  overrides: { strength: level },
}));

/** What plays a mode unless the player chose: in tic-tac-toe not the level that nobody can beat. */
export const defaultLevel = (mode: GameMode): string =>
  mode === "tictactoe" ? "tictactoe-medium" : shipped.defaultLevel;

/** Gives the hints of a mode. */
export const hintLevel = (mode: GameMode): Level =>
  levelById(mode === "tictactoe" ? "tictactoe-hard" : shipped.defaultLevel);

const KEY = "gomoku.levels";
const OWN_KEY = "gomoku.ownLevels";
export const MAX_NAME_LENGTH = 24;
type Changes = Readonly<Record<string, LevelChange>>;

function parseChanges(raw: unknown): Changes {
  if (typeof raw !== "object" || raw === null) return {};
  const out: Record<string, LevelChange> = {};
  for (const [id, c] of Object.entries(raw as Record<string, unknown>)) {
    const change = c as Partial<LevelChange> | null;
    if (change && typeof change.brain === "string" && typeof change.overrides === "object" && change.overrides) {
      out[id] = {
        ...(typeof change.api === "string" && { api: change.api }),
        brain: change.brain,
        overrides: change.overrides,
      };
    }
  }
  return out;
}

/** The own levels in `raw`, without unreadable entries. */
function parseOwn(raw: unknown): readonly OwnLevel[] {
  const out: OwnLevel[] = [];
  for (const l of (Array.isArray(raw) ? raw : []) as (Partial<OwnLevel> | null)[]) {
    if (typeof l?.id !== "string" || !/^[\w-]+$/.test(l.id) || out.some((o) => o.id === l.id)) continue;
    if (typeof l.label !== "string" || l.label.trim() === "") continue;
    if (typeof l.brain !== "string" || l.brain === "") continue;
    if (typeof l.overrides !== "object" || l.overrides === null || Array.isArray(l.overrides)) continue;
    out.push({
      id: l.id,
      label: l.label,
      ...(typeof l.api === "string" && { api: l.api }),
      brain: l.brain,
      overrides: l.overrides,
    });
  }
  return out;
}

/** `value` with object keys in order, so equal objects serialise equally. */
function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => [k, sorted(v)]),
  );
}

/** Counts the updates of the stored values, for `useLevels`. */
let version = 0;
const listeners = new Set<() => void>();

function notify() {
  version += 1;
  for (const l of listeners) l();
}

/**
 * A value in localStorage that several tabs may change.  An update is
 * applied to what is stored now, not to what this page read earlier.  One
 * that cannot be saved (storage full) stays on top of the stored value on
 * this page, and is saved with the next one that can.
 */
class Stored<T extends object> {
  value: T;
  private unsaved: ((value: T) => T)[] = [];

  constructor(
    private readonly key: string,
    /** The value in some parsed JSON; an empty one for null. */
    private readonly parse: (raw: unknown) => T,
  ) {
    this.value = this.read() ?? parse(null);
    // Another tab saved (a null key: it cleared the storage).
    if (typeof window !== "undefined")
      window.addEventListener("storage", (e) => {
        if (e.key !== null && e.key !== key) return;
        this.value = this.current();
        notify();
      });
  }

  update(change: (value: T) => T): void {
    this.unsaved.push(change);
    this.value = this.current();
    try {
      if (Object.keys(this.value).length === 0) localStorage.removeItem(this.key);
      else localStorage.setItem(this.key, JSON.stringify(this.value));
      this.unsaved = [];
    } catch {
      // Storage blocked or full: the change lasts for this page only.
    }
    notify();
  }

  private current(): T {
    return this.unsaved.reduce((value, change) => change(value), this.read() ?? this.parse(null));
  }

  /** The stored value; null when storage is blocked or what it holds is not JSON. */
  private read(): T | null {
    try {
      return this.parse(JSON.parse(localStorage.getItem(this.key) ?? "null"));
    } catch {
      return null;
    }
  }
}

const changes = new Stored<Changes>(KEY, parseChanges);
const own = new Stored<readonly OwnLevel[]>(OWN_KEY, parseOwn);

/** The server a level plays on. */
export function serverOf(level: { readonly api?: string }): ApiConfig {
  const servers = apiServers();
  return servers.find((s) => s.id === level.api) ?? (servers[0] as ApiConfig);
}

const onKnownServer = (l: LevelChange) => l.api === undefined || apiServers().some((s) => s.id === l.api);

/**
 * This browser's changes.  Those that name a server the configuration no
 * longer has are left out: the level plays as shipped, not on
 * another server unnoticed.
 */
export function levelChanges(): Changes {
  return Object.fromEntries(Object.entries(changes.value).filter(([, c]) => onKnownServer(c)));
}

export function setLevelChange(id: string, change: LevelChange | null): void {
  const base: Level | undefined = shipped.levels.find((l) => l.id === id);
  // A change that ends at the shipped level is no change: nothing to keep.
  const same =
    change !== null &&
    base !== undefined &&
    serverOf(change).id === serverOf(base).id &&
    change.brain === base.brain &&
    JSON.stringify(sorted(change.overrides)) === JSON.stringify(sorted(base.overrides));
  changes.update((all) => {
    const { [id]: _, ...rest } = all;
    return change === null || same ? rest : { ...rest, [id]: change };
  });
}

export function resetAllLevels(): void {
  changes.update(() => ({}));
}

const isShipped = (l: OwnLevel) => shipped.levels.some((c) => c.id === l.id);

/**
 * The own levels in use.  One on a server the configuration no longer has is
 * left out but kept, as for changes; so is one whose id a shipped level has
 * (an exported file was deployed): the shipped level stands for it.
 */
export function ownLevels(): readonly OwnLevel[] {
  return own.value.filter((l) => onKnownServer(l) && !isShipped(l));
}

/** Is `name` another level's?  Own levels hidden for now count too: they come back with their server. */
function isTaken(name: string, id?: string): boolean {
  const all: readonly Level[] = [...levels(), ...own.value.filter((l) => !isShipped(l))];
  return all.some((l) => l.id !== id && levelText(l).label.toLowerCase() === name.toLowerCase());
}

/** Add an own level that plays like `from`, and return it. */
export function addOwnLevel(from: Level): OwnLevel {
  let label = t.newLevelName;
  for (let n = 2; isTaken(label); n++) label = `${t.newLevelName} ${n}`;
  const level: OwnLevel = {
    // Not crypto.randomUUID: it is missing on a page served without HTTPS.
    id: `own-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
    label,
    ...(config.apis && { api: serverOf(from).id }),
    brain: from.brain,
    overrides: from.overrides,
  };
  own.update((all) => [...all, level]);
  return level;
}

export function changeOwnLevel(id: string, change: LevelChange): void {
  own.update((all) => all.map((l) => (l.id === id ? { id, label: l.label, ...change } : l)));
}

/** Rename an own level.  The caller has checked the name (`nameProblem`). */
export function renameOwnLevel(id: string, name: string): void {
  own.update((all) => all.map((l) => (l.id === id ? { ...l, label: name.trim() } : l)));
}

export function deleteOwnLevel(id: string): void {
  own.update((all) => all.filter((l) => l.id !== id));
}

/** Why `name` cannot be the name of level `id`; null if it can. */
export function nameProblem(id: string, name: string): "empty" | "long" | "taken" | null {
  const trimmed = name.trim();
  if (trimmed === "") return "empty";
  if ([...trimmed].length > MAX_NAME_LENGTH) return "long";
  return isTaken(trimmed, id) ? "taken" : null;
}

/** A level's name and description: its own name, or the locale's text for its id. */
export function levelText(level: Level): LevelText {
  return level.label === undefined ? t.level(level.id) : { label: level.label, description: "" };
}

/** The levels in use: the shipped ones in their order, then the own ones. */
export function levels(): readonly Level[] {
  const changed = levelChanges();
  return [...shipped.levels.map((l) => ({ ...l, ...changed[l.id] })), ...ownLevels()];
}

/** A level of any mode by id; the default level of gomoku for an id that is gone. */
export function levelById(id: string): Level {
  const ticTacToe = TIC_TAC_TOE_LEVELS.find((l) => l.id === id);
  if (ticTacToe) return ticTacToe;
  const all = levels();
  return all.find((l) => l.id === id) ?? all.find((l) => l.id === shipped.defaultLevel) ?? (all[0] as Level);
}

/** What an engine plays with: as the file of a loaded game says, or its level as it is now. */
export function engineOf(side: { readonly preset: string; readonly file?: Level }): Level {
  return side.file ?? levelById(side.preset);
}

/** The level `id` of `mode`; the default one of that mode for an id that is not of it. */
export function levelOf(mode: GameMode, id: string): Level {
  if (mode === "gomoku") return levelById(id);
  return TIC_TAC_TOE_LEVELS.find((l) => l.id === id) ?? levelById(defaultLevel(mode));
}

/** Re-renders when this browser's level changes do. */
export function useLevels(): readonly Level[] {
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => version,
  );
  return levels();
}

/**
 * The levels in use as a `levels-v1.json`, to make them the default for
 * everyone.  Levels in that file play on the first server, so one that plays
 * on another is left out, or as shipped if it is a changed one; `leftOut` has
 * their names.
 */
export function exportLevels(): { readonly file: string; readonly leftOut: readonly string[] } {
  const first = serverOf({}).id;
  const all = levels();
  const elsewhere = all.filter((l) => serverOf(l).id !== first);
  const file: ShippedLevels = {
    defaultLevel: shipped.defaultLevel,
    levels: all.flatMap((l) => {
      const level = elsewhere.includes(l) ? shipped.levels.find((s) => s.id === l.id) : l;
      if (!level) return [];
      const { api: _, ...rest } = level as Level;
      return [rest];
    }),
  };
  return { file: `${JSON.stringify(file, null, 2)}\n`, leftOut: elsewhere.map((l) => levelText(l).label) };
}
