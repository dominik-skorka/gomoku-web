import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { downloadJson } from "./download";
import { openGameFile, saveGameFile } from "./gameFile";

vi.mock("./download", () => ({ downloadJson: vi.fn() }));

const save = vi.fn();
const open = vi.fn();
const input = document.createElement("input");
const click = vi.spyOn(input, "click").mockImplementation(() => {});
const cancelled = () => Promise.reject(new DOMException("The user aborted a request.", "AbortError"));
const refused = () => Promise.reject(new DOMException("Cross origin sub frames", "SecurityError"));

beforeEach(() => {
  vi.stubGlobal("showSaveFilePicker", save);
  vi.stubGlobal("showOpenFilePicker", open);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

/** A chosen file; `failing` names the step that does not work. */
function target(failing?: "createWritable" | "write" | "close") {
  const step = (name: string) =>
    vi.fn(async () => (name === failing ? Promise.reject(new Error("disk full")) : undefined));
  const stream = { write: step("write"), close: step("close") };
  const createWritable = vi.fn(async () => {
    await step("createWritable")();
    return stream;
  });
  return { ...stream, createWritable };
}

describe("saving a game", () => {
  it("writes it to the chosen file", async () => {
    const file = target();
    save.mockResolvedValue(file);
    await saveGameFile("game.json", "{}");
    expect(save).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ suggestedName: "game.json" }));
    expect(file.write).toHaveBeenCalledExactlyOnceWith("{}");
    expect(file.close).toHaveBeenCalledOnce();
    expect(downloadJson).not.toHaveBeenCalled();
  });

  it("does nothing when the dialog is cancelled", async () => {
    save.mockImplementation(cancelled);
    await saveGameFile("game.json", "{}");
    expect(downloadJson).not.toHaveBeenCalled();
  });

  it("downloads it without the dialog", async () => {
    vi.stubGlobal("showSaveFilePicker", undefined);
    await saveGameFile("game.json", "{}");
    expect(downloadJson).toHaveBeenCalledExactlyOnceWith("game.json", "{}");
  });

  it("downloads it when the browser refuses the dialog", async () => {
    save.mockImplementation(refused);
    await saveGameFile("game.json", "{}");
    expect(downloadJson).toHaveBeenCalledExactlyOnceWith("game.json", "{}");
  });

  it.each(["createWritable", "write", "close"] as const)("downloads it when %s fails", async (step) => {
    save.mockResolvedValue(target(step));
    await saveGameFile("game.json", "{}");
    expect(downloadJson).toHaveBeenCalledExactlyOnceWith("game.json", "{}");
  });

  it("asks once for a double click, and again later", async () => {
    save.mockResolvedValue(target());
    await Promise.all([saveGameFile("game.json", "{}"), saveGameFile("game.json", "{}")]);
    expect(save).toHaveBeenCalledOnce();
    expect(downloadJson).not.toHaveBeenCalled();
    await saveGameFile("game.json", "{}");
    expect(save).toHaveBeenCalledTimes(2);
  });
});

describe("choosing a game to load", () => {
  const chosen = (getFile: () => Promise<File>) => open.mockResolvedValue([{ name: "game.json", getFile }]);

  it("gives the chosen file, from the folder where games are saved", async () => {
    const file = new File(["{}"], "game.json");
    chosen(async () => file);
    save.mockResolvedValue(target());
    expect(await openGameFile(input)).toBe(file);
    await saveGameFile("game.json", "{}");
    expect(open.mock.calls[0]?.[0].id).toBeTruthy();
    expect(open.mock.calls[0]?.[0].id).toBe(save.mock.calls[0]?.[0].id);
    expect(click).not.toHaveBeenCalled();
  });

  it("gives nothing when the dialog is cancelled", async () => {
    open.mockImplementation(cancelled);
    expect(await openGameFile(input)).toBeNull();
    expect(click).not.toHaveBeenCalled();
  });

  it("gives an empty file for one that cannot be read", async () => {
    chosen(() => Promise.reject(new DOMException("gone", "NotFoundError")));
    expect((await openGameFile(input))?.size).toBe(0);
  });

  it.each([
    ["without the dialog", undefined],
    ["when the browser refuses the dialog", refused],
  ])("uses the file input %s", async (_, picker) => {
    vi.stubGlobal("showOpenFilePicker", picker);
    expect(await openGameFile(input)).toBeNull();
    expect(click).toHaveBeenCalledOnce();
  });
});
