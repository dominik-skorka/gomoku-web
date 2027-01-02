import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name }).filter({ visible: true }).first();
const side = (page: Page, name: "X" | "O") =>
  page.getByRole("dialog").getByRole("group", { name: new RegExp(`^${name}`) });
const stones = (page: Page) => page.getByTestId("stone");
const gameOver = (page: Page) => page.getByRole("dialog", { name: "Game over" });

interface Asked {
  readonly board: { readonly size: number };
  readonly win_length: number;
  readonly brain: string;
  readonly brain_overrides: unknown;
  readonly side_to_move: number;
}

/** Answers each move with the next of `cells`, and opens tic-tac-toe. */
async function open(page: Page, cells: readonly (readonly [number, number])[]) {
  const asked: Asked[] = [];
  await page.route("/v1/**", (route) => route.fulfill({ status: 502, body: "{}" }));
  await page.route("/v1/move", async (route) => {
    const request = route.request().postDataJSON();
    const [row, col] = cells[asked.length % cells.length] as readonly [number, number];
    asked.push(request);
    const engine = { name: "gomoku-rs", version: "0.0.1", revision: "unknown" };
    const json = { move: { row, col, position: "" }, brain: request.brain, settings: request.brain_overrides, engine };
    await route.fulfill({ json });
  });
  await page.addInitScript(() => {
    if (localStorage.getItem("gomoku.mode") === null) localStorage.setItem("gomoku.mode", "tictactoe");
  });
  await page.goto("/");
  return asked;
}

async function start(page: Page) {
  await page.getByRole("dialog").getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
}

async function play(page: Page, row: number, col: number) {
  const box = await page.getByRole("application").boundingBox();
  if (!box) throw new Error("board not visible");
  const at = (i: number) => (1.12 + i) / 4.24;
  const [x, y] = [box.x + at(col) * box.width, box.y + at(row) * box.height];
  if (await page.evaluate(() => matchMedia("(pointer: coarse)").matches)) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

/** The human's moves, each answered by the computer except a last one that ends the game. */
async function playAll(page: Page, moves: readonly (readonly [number, number])[], total: number, before = 0) {
  for (const [i, [row, col]] of moves.entries()) {
    await play(page, row, col);
    await expect(stones(page)).toHaveCount(Math.min(total, before + 2 * (i + 1)));
  }
}

test("tic-tac-toe: against Medium unless chosen; every level can be chosen for X and O", async ({ page }) => {
  const asked = await open(page, [[2, 2]]); // biome-ignore format: one line
  await button(page, "New game").click();
  await expect(side(page, "X").getByRole("radio", { name: "Human" })).toBeChecked();
  const level = side(page, "O").getByLabel("Difficulty");
  await expect(level.locator("option")).toHaveText([
    "Easy · plays at random",
    "Medium · guards lines",
    "Hard · never loses",
  ]);
  await expect(level).toHaveValue("tictactoe-medium");
  for (const name of ["easy", "medium", "hard"]) {
    await level.selectOption(`tictactoe-${name}`);
    await start(page);
    await playAll(page, [[1, 1]], 2); // biome-ignore format: one line
    expect(asked.at(-1)).toMatchObject({
      board: { size: 3 },
      win_length: 3,
      side_to_move: 2,
      brain: "tictactoe",
      brain_overrides: { strength: name },
    });
    await button(page, "New game").click();
  }
  // The computer as X, and the choice outlives the page.
  await side(page, "X").getByText("Computer", { exact: true }).click();
  await side(page, "X").getByLabel("Difficulty").selectOption("tictactoe-easy");
  await side(page, "O").getByText("Human", { exact: true }).click();
  await start(page);
  await expect(stones(page)).toHaveCount(1);
  expect(asked.at(-1)).toMatchObject({ side_to_move: 1, brain_overrides: { strength: "easy" } });
  await expect(page.getByTestId("player-black").getByTestId("player-name")).toContainText("Easy");
  await page.reload();
  await button(page, "New game").click();
  await expect(side(page, "X").getByLabel("Difficulty")).toHaveValue("tictactoe-easy");
});

const ends = [
  { end: "a win", mine: [[0, 0], [0, 1], [0, 2]], theirs: [[1, 0], [1, 1]], total: 5, status: "You won!" },
  { end: "a loss", mine: [[0, 0], [0, 1], [2, 2]], theirs: [[1, 0], [1, 1], [1, 2]], total: 6, status: "The computer won" },
  {
    end: "a draw",
    mine: [[0, 0], [0, 2], [1, 0], [2, 1], [2, 2]],
    theirs: [[0, 1], [1, 1], [1, 2], [2, 0]],
    total: 9,
    status: "Draw",
  },
] as const; // biome-ignore format: one game per line

for (const { end, mine, theirs, total, status } of ends)
  test(`tic-tac-toe: ${end} against the computer`, async ({ page }) => {
    await open(page, theirs);
    await button(page, "New game").click();
    await start(page);
    await playAll(page, mine, total);
    await expect(page.getByTestId("game-status")).toContainText(status);
    await expect(gameOver(page)).toBeVisible();
    await expect(page.getByTestId("winning-stone")).toHaveCount(end === "a draw" ? 0 : 3);
  });

test("tic-tac-toe: the hint asks the best level", async ({ page }) => {
  const asked = await open(page, [[1, 1]]); // biome-ignore format: one line
  await button(page, "New game").click();
  await start(page);
  await button(page, "Hint").click();
  await expect(page.getByTestId("hint")).toHaveCount(1);
  expect(asked).toHaveLength(1);
  expect(asked[0]).toMatchObject({ win_length: 3, brain: "tictactoe", brain_overrides: { strength: "hard" } });
});

test("tic-tac-toe: a game against the computer is saved, loaded and played on", async ({ page }) => {
  const asked = await open(page, [[1, 1], [2, 2]]); // biome-ignore format: one line
  await button(page, "New game").click();
  await start(page);
  await playAll(page, [[0, 0]], 2); // biome-ignore format: one line
  await page.evaluate(() => Object.assign(window, { showSaveFilePicker: undefined, showOpenFilePicker: undefined }));
  const download = page.waitForEvent("download");
  await button(page, "Save game").click();
  const buffer = await readFile(await (await download).path());
  expect(JSON.parse(buffer.toString()).players[1]).toMatchObject({
    provider: "tictactoe",
    settings: { strength: "medium", level: "Medium", level_id: "tictactoe-medium" },
  });
  await page.reload();
  await page.getByTestId("game-file").setInputFiles({ name: "g.json", mimeType: "application/json", buffer });
  await button(page, "Play on").click();
  const level = side(page, "O").getByLabel("Difficulty");
  await level.selectOption("tictactoe-hard");
  await start(page);
  await expect(stones(page)).toHaveCount(2);
  await playAll(page, [[0, 1]], 4, 2); // biome-ignore format: one line
  expect(asked.at(-1)).toMatchObject({ win_length: 3, brain_overrides: { strength: "hard" } });
});

test("tic-tac-toe: its engine is not offered in the levels of gomoku", async ({ page }) => {
  await open(page, [[0, 0]]); // biome-ignore format: one line
  const schema = { type: "object", properties: {} };
  const brains = ["negamax", "tictactoe"].map((name) => ({ name, settings_schema: schema }));
  await page.route("/v1/brains", (route) => route.fulfill({ json: { brains } }));
  await page.getByRole("button", { name: "Difficulty levels" }).click();
  const engine = page.getByRole("dialog").getByLabel("Algorithm");
  await expect(engine.locator("option", { hasText: "negamax" })).toHaveCount(1);
  await expect(engine.locator("option", { hasText: "tictactoe" })).toHaveCount(0);
});

test("tic-tac-toe: a saved level of another game does not play it", async ({ page }) => {
  await page.addInitScript(() => {
    const engine = { kind: "engine", preset: "hard" };
    localStorage.setItem("gomoku.settings.tictactoe", JSON.stringify({ size: 15, black: engine, white: engine }));
  });
  const asked = await open(page, [[1, 1]]); // biome-ignore format: one line
  await button(page, "New game").click();
  await expect(side(page, "X").getByLabel("Difficulty")).toHaveValue("tictactoe-medium");
  await side(page, "O").getByText("Human", { exact: true }).click();
  await start(page);
  await expect(stones(page)).toHaveCount(1);
  expect(asked.at(-1)).toMatchObject({
    board: { size: 3 },
    win_length: 3,
    brain: "tictactoe",
    brain_overrides: { strength: "medium" },
  });
});
