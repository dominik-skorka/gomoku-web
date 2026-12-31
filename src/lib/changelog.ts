import { isPublished, isRecord, readConfigFile } from "./about";
import { currentLanguage, type Lang } from "./i18n";

/**
 * What changed in each version of the website, `/config/changelog.json`.  The
 * file belongs to gomoku-deploy, like the manifest, so it ends at the version
 * that is deployed.
 */
export interface VersionChanges {
  readonly version: string;
  readonly date: string;
  /** In the language of the page, or in English if the file lacks it. */
  readonly changes: readonly string[];
}

const isTexts = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length > 0 && v.every((text) => typeof text === "string" && text.trim() !== "");

/** The versions, newest first as in the file, or null if it is not one that this page can read. */
export function parseChangelog(raw: unknown, lang: Lang = currentLanguage().lang): readonly VersionChanges[] | null {
  if (!isRecord(raw) || !Array.isArray(raw.versions) || raw.versions.length === 0) return null;
  const versions: VersionChanges[] = [];
  for (const entry of raw.versions as unknown[]) {
    if (!isRecord(entry) || !isRecord(entry.changes)) return null;
    const { version, date } = entry;
    const changes = entry.changes[lang] ?? entry.changes.en;
    if (typeof version !== "string" || !isPublished(version)) return null;
    if (typeof date !== "string" || !/^\d{4}-\d\d-\d\d$/.test(date) || !isTexts(changes)) return null;
    if (versions.some((v) => v.version === version)) return null;
    versions.push({ version, date, changes });
  }
  return versions;
}

export const readChangelog = (fetcher?: typeof fetch) =>
  readConfigFile("/config/changelog.json", (raw) => parseChangelog(raw), fetcher);
