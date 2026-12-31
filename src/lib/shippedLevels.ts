import bundled from "../../public/config/levels-v1.json";
import { builtIn, isRecord, type Parsed, readServed } from "./config";

/**
 * The difficulty levels that everyone gets, from `/config/levels-v1.json`: one
 * file for every client of the game, not only this page.  Its format is
 * defined in gomoku-deploy (`config/levels-v1.schema.json`).  It may get more
 * fields, so unknown ones are ignored.  The copy built into the page is the
 * fallback when the served file is missing or invalid.
 */
export interface ShippedLevel {
  /** Stable key: saved settings and translations (`levels.<id>` in locales) use it. */
  readonly id: string;
  /** Name shown in every language; without it the locale's text for the id. */
  readonly label?: string;
  /** Engine name sent as `brain` (a registry name or a server alias). */
  readonly brain: string;
  /** Sent as `brain_overrides`, merged over the server's settings for that brain. */
  readonly overrides: Readonly<Record<string, unknown>>;
  /** Typical think time shown in the New game dialog; without it the dialog names the engine. */
  readonly typicalSeconds?: number;
}

export interface ShippedLevels {
  readonly defaultLevel: string;
  readonly levels: readonly ShippedLevel[];
}

export function parseLevels(raw: unknown): Parsed<ShippedLevels> {
  if (!isRecord(raw)) return { errors: ["levels file is not a JSON object"] };
  const errors: string[] = [];
  const levels: ShippedLevel[] = [];
  if (!Array.isArray(raw.levels) || raw.levels.length === 0) {
    errors.push("levels must be a non-empty array");
  } else {
    raw.levels.forEach((l: unknown, i) => {
      const where = `levels[${i}]`;
      if (!isRecord(l)) {
        errors.push(`${where} is not an object`);
        return;
      }
      if (typeof l.id !== "string" || !/^[\w-]+$/.test(l.id))
        errors.push(`${where}.id must be letters, digits, _ or -`);
      if (l.label !== undefined && (typeof l.label !== "string" || l.label.trim() === ""))
        errors.push(`${where}.label must be a non-empty string`);
      if (typeof l.brain !== "string" || l.brain === "") errors.push(`${where}.brain must be a non-empty string`);
      if (l.overrides !== undefined && !isRecord(l.overrides)) errors.push(`${where}.overrides must be an object`);
      if (l.typicalSeconds !== undefined && (typeof l.typicalSeconds !== "number" || l.typicalSeconds < 0))
        errors.push(`${where}.typicalSeconds must be a number >= 0`);
      if (levels.some((o) => o.id === l.id)) errors.push(`${where}.id "${String(l.id)}" is used twice`);
      levels.push({
        id: String(l.id),
        ...(l.label !== undefined && { label: String(l.label) }),
        brain: String(l.brain),
        overrides: isRecord(l.overrides) ? l.overrides : {},
        ...(l.typicalSeconds !== undefined && { typicalSeconds: Number(l.typicalSeconds) }),
      });
    });
  }
  const { defaultLevel } = raw;
  if (typeof defaultLevel !== "string" || !levels.some((l) => l.id === defaultLevel)) {
    errors.push("defaultLevel must be the id of one of the levels");
    return { errors };
  }
  return errors.length > 0 ? { errors } : { config: { defaultLevel, levels } };
}

const bundledLevels = builtIn("levels-v1.json", parseLevels(bundled));

/** The levels in use.  The bundled ones until `loadLevels` has run. */
export let shipped: ShippedLevels = bundledLevels;

export async function loadLevels(fetcher: typeof fetch = fetch): Promise<void> {
  shipped = await readServed("levels-v1.json", parseLevels, bundledLevels, fetcher);
}
