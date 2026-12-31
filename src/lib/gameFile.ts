import { downloadJson } from "./download";
import { t } from "./i18n";

/** The dialogs of the File System Access API, which TypeScript does not describe. */
interface Pickers {
  showSaveFilePicker?: (options: object) => Promise<FileSystemFileHandle>;
  showOpenFilePicker?: (options: object) => Promise<FileSystemFileHandle[]>;
}

/**
 * The browser remembers the last folder of each `id`, so with one `id` both
 * dialogs open where the last game was saved or loaded.  The first time they
 * open in Downloads, where browsers without these dialogs save.
 */
const options = () => ({
  id: "gomoku-games",
  startIn: "downloads",
  types: [{ description: t.gameFiles, accept: { "application/json": [".json"] } }],
});

// A second click while a dialog is open would be refused and look like a
// browser without dialogs.
let asking = false;

/** What `ask` gives, null if the player cancelled, undefined if the browser shows no dialog. */
async function answer<T>(ask: () => Promise<T>): Promise<T | null | undefined> {
  if (asking) return null;
  asking = true;
  try {
    return await ask();
  } catch (e) {
    return e instanceof DOMException && e.name === "AbortError" ? null : undefined;
  } finally {
    asking = false;
  }
}

/** Save a game where the player chooses, or as a download where the browser cannot ask. */
export async function saveGameFile(name: string, text: string): Promise<void> {
  const { showSaveFilePicker } = window as Pickers;
  if (!showSaveFilePicker) return downloadJson(name, text);
  const handle = await answer(() => showSaveFilePicker.call(window, { ...options(), suggestedName: name }));
  if (handle === null) return;
  if (handle === undefined) return downloadJson(name, text);
  try {
    const file = await handle.createWritable();
    await file.write(text);
    await file.close();
  } catch {
    // The chosen place cannot be written to: a download still keeps the game.
    downloadJson(name, text);
  }
}

/** The file the player chooses, or null; `input` asks where the browser has no dialog with a folder. */
export async function openGameFile(input: HTMLInputElement | null): Promise<File | null> {
  const { showOpenFilePicker } = window as Pickers;
  const handles = showOpenFilePicker && (await answer(() => showOpenFilePicker.call(window, options())));
  if (handles === undefined) input?.click();
  const handle = handles?.[0];
  // A file that is gone or unreadable is explained like one that is no game.
  return handle ? handle.getFile().catch(() => new File([], handle.name)) : null;
}
