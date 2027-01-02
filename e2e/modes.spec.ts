import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";

test.beforeEach(({ page }) => page.route("/v1/**", (route) => route.fulfill({ status: 502, body: "{}" })));

const mode = (page: Page, name: string) => page.getByRole("radio", { name, exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name }).filter({ visible: true }).first();
const board = (page: Page) => page.getByRole("application");
const stones = (page: Page) => page.getByTestId("stone");
const status = (page: Page) => page.getByTestId("game-status");
const gameOver = (page: Page) => page.getByRole("dialog", { name: "Game over" });
const isTouch = (page: Page) => page.evaluate(() => matchMedia("(pointer: coarse)").matches);

async function switchTo(page: Page, name: "Gomoku" | "Tic Tac Toe") {
  const label = page.getByRole("group", { name: "Game", exact: true }).getByText(name, { exact: true });
  await ((await isTouch(page)) ? label.tap() : label.click());
  await expect(mode(page, name)).toBeChecked();
}

async function start(page: Page, second: "Human" | "Computer" = "Computer") {
  await button(page, "New game").click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("group", { name: /^(White|O)$/ })
    .getByText(second, { exact: true })
    .click();
  await dialog.getByRole("button", { name: "Start" }).click();
  await expect(dialog).toBeHidden();
}

/** Plays at (row, col); `margin` and the offset are those of the grid or of wood (`boardGeometry.ts`). */
async function play(page: Page, row: number, col: number, size = 3) {
  const box = await board(page).boundingBox();
  if (!box) throw new Error("board not visible");
  const at = (i: number) => (size === 3 ? (0.62 + 0.5 + i) / (3 + 1.24) : (1 + i) / (size + 1));
  const [x, y] = [box.x + at(col) * box.width, box.y + at(row) * box.height];
  if (await isTouch(page)) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

async function playAll(page: Page, cells: readonly (readonly [number, number])[]) {
  for (const [i, [row, col]] of cells.entries()) {
    await play(page, row, col);
    await expect(stones(page)).toHaveCount(i + 1);
  }
}

const WIN = [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]] as const; // biome-ignore format: one line
const DRAW = [[0, 0], [0, 1], [0, 2], [1, 1], [1, 0], [1, 2], [2, 1], [2, 0], [2, 2]] as const; // biome-ignore format: one line

test("modes: two people play tic-tac-toe to a win and to a draw", async ({ page }) => {
  await page.goto("/");
  await expect(mode(page, "Gomoku")).toBeChecked();
  await switchTo(page, "Tic Tac Toe");
  await expect(board(page)).toHaveAccessibleName("Tic Tac Toe board 3×3");
  await button(page, "New game").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("group", { name: "Board" })).toHaveCount(0);
  await dialog.getByRole("group", { name: "O", exact: true }).getByText("Human", { exact: true }).click();
  await dialog.getByRole("button", { name: "Start" }).click();

  await playAll(page, WIN);
  await expect(page.getByTestId("winning-stone")).toHaveCount(3);
  await expect(status(page)).toHaveText("X wins");
  // The sides have their mark alone; the line needs no words.
  await expect(gameOver(page)).not.toContainText("in a row");
  await expect(page.locator("header")).toHaveText(/^Gomoku(?!.*in a row)/);
  await expect(gameOver(page).getByTestId("result-black").getByText("X", { exact: true })).toHaveClass("sr-only");
  await gameOver(page).getByRole("button", { name: "Rematch" }).click();
  await expect(stones(page)).toHaveCount(0);
  // Past the second click of a double click, which must not play.
  await page.waitForTimeout(600);
  await playAll(page, DRAW);
  await expect(gameOver(page)).toContainText("Draw");
  // Its result was shown: it does not come again on return.
  await gameOver(page).getByRole("button", { name: "Show board" }).click();
  await switchTo(page, "Gomoku");
  await switchTo(page, "Tic Tac Toe");
  await expect(stones(page)).toHaveCount(9);
  await page.waitForTimeout(1000);
  await expect(gameOver(page)).toBeHidden();
});

test("modes: switched by keyboard, and kept after a reload", async ({ page }) => {
  await page.goto("/");
  await mode(page, "Gomoku").focus();
  await page.keyboard.press("ArrowRight");
  await expect(mode(page, "Tic Tac Toe")).toBeChecked();
  await page.reload();
  await expect(mode(page, "Tic Tac Toe")).toBeChecked();
  await expect(board(page)).toHaveAccessibleName("Tic Tac Toe board 3×3");
  await mode(page, "Tic Tac Toe").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(board(page)).toHaveAccessibleName("Gomoku board 15×15");
});

test("modes: the gomoku game waits, and its clock stands", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  await start(page, "Human");
  await play(page, 7, 7, 15);
  await expect(stones(page)).toHaveCount(1);
  await page.clock.runFor(5000);
  await switchTo(page, "Tic Tac Toe");
  await start(page, "Human");
  await playAll(page, [[1, 1]]);
  await page.clock.runFor(120_000);
  await switchTo(page, "Gomoku");
  await expect(stones(page)).toHaveCount(1);
  await expect(status(page)).toHaveText("White to move");
  await expect(page.getByTestId("player-white")).toContainText(/0:0[5-9]/);
  await play(page, 7, 8, 15);
  await expect(stones(page)).toHaveCount(2);
  await switchTo(page, "Tic Tac Toe");
  await expect(stones(page)).toHaveCount(1);
});

test("modes: an engine that thinks while its game is hidden is asked again on return", async ({ page }) => {
  let asked = 0;
  const waiting: (() => void)[] = [];
  await page.route("/v1/move", async (route) => {
    asked++;
    await new Promise<void>((done) => waiting.push(done));
    const json = { move: { row: 0, col: 0, position: "" }, brain: "stub", settings: {}, engine: null };
    // The first request was given up by the page.
    await route.fulfill({ json }).catch(() => {});
  });
  await page.goto("/");
  await start(page);
  await play(page, 7, 7, 15);
  await expect.poll(() => asked).toBe(1);
  await switchTo(page, "Tic Tac Toe");
  await start(page, "Human");
  waiting[0]?.();
  await playAll(page, [[1, 1]]);
  await switchTo(page, "Gomoku");
  await expect.poll(() => asked).toBe(2);
  await expect(stones(page)).toHaveCount(1);
  waiting[1]?.();
  await expect(stones(page)).toHaveCount(2);
  await expect(status(page)).toHaveText("Your move");
  await switchTo(page, "Tic Tac Toe");
  await expect(stones(page)).toHaveCount(1);
});

test("modes: a change there and back does not ask a server sooner than it allows", async ({ page }) => {
  let asked = 0;
  await page.route("/v1/move", (route) => {
    asked++;
    return route.fulfill({ status: 429, headers: { "Retry-After": "30" }, body: "{}" });
  });
  await page.goto("/");
  await start(page);
  await play(page, 7, 7, 15);
  const retry = page.getByTestId("player-white").getByRole("button", { name: "Retry" });
  await expect(retry).toBeVisible();
  await switchTo(page, "Tic Tac Toe");
  await switchTo(page, "Gomoku");
  await expect(retry).toBeVisible();
  expect(asked).toBe(1);
  await retry.click();
  await expect.poll(() => asked).toBe(2);
});

test("modes: a hint that comes after Undo and another move is not shown", async ({ page }) => {
  const waiting: (() => void)[] = [];
  await page.route("/v1/move", async (route) => {
    await new Promise<void>((done) => waiting.push(done));
    const json = { move: { row: 0, col: 0, position: "" }, brain: "stub", settings: {}, engine: null };
    await route.fulfill({ json });
  });
  await page.goto("/");
  await start(page, "Human");
  await play(page, 7, 7, 15);
  const hint = button(page, "Hint");
  await hint.click();
  await expect.poll(() => waiting.length).toBe(1);
  waiting[0]?.();
  await expect(page.getByTestId("hint")).toHaveCount(1);
  await hint.click();
  await expect.poll(() => waiting.length).toBe(2);
  await button(page, "Undo").click();
  await play(page, 0, 0, 15);
  await expect(stones(page)).toHaveCount(1);
  waiting[1]?.();
  await expect(hint).toBeEnabled();
  await expect(page.getByTestId("hint")).toHaveCount(0);
});

test("modes: both can be chosen in a low window", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/");
  await switchTo(page, "Tic Tac Toe");
  const box = await page.getByRole("group", { name: "Game", exact: true }).boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(256);
});

test("modes: tic-tac-toe has X and O also with wood, which gomoku keeps", async ({ page }) => {
  await page.goto("/");
  const lines = board(page).locator("line");
  await expect(lines).toHaveCount(30);
  await switchTo(page, "Tic Tac Toe");
  await expect(lines).toHaveCount(8);
  const menu = page.getByRole("button", { name: "Appearance: System, Wood and stones" });
  await menu.click();
  await expect(page.getByText("Tic Tac Toe always has the grid.")).toBeVisible();
  await page.keyboard.press("Escape");
  await start(page, "Human");
  await playAll(page, [[0, 0], [2, 2]]); // biome-ignore format: one line
  await expect(board(page).locator("[data-mark=x]")).toHaveCount(1);
  await expect(board(page).locator("[data-mark=o]")).toHaveCount(1);
  await switchTo(page, "Gomoku");
  await expect(lines).toHaveCount(30);
  await start(page, "Human");
  await expect(status(page)).toHaveText("Black to move");
});

test("modes: a file of the other game changes the mode, unless a game is played there", async ({ page }) => {
  await page.goto("/");
  await switchTo(page, "Tic Tac Toe");
  await start(page, "Human");
  await playAll(page, WIN.slice(0, 3));
  const download = page.waitForEvent("download");
  await page.evaluate(() => Object.assign(window, { showSaveFilePicker: undefined, showOpenFilePicker: undefined }));
  await button(page, "Save game").click();
  const buffer = await readFile(await (await download).path());
  expect(JSON.parse(buffer.toString()).game_config).toEqual({ board_size: 3, win_length: 3 });
  const load = () =>
    page.getByTestId("game-file").setInputFiles({ name: "g.json", mimeType: "application/json", buffer });

  await switchTo(page, "Gomoku");
  await load();
  await expect(page.getByText("This file belongs to the other game").filter({ visible: true })).toHaveCount(1);
  await expect(mode(page, "Gomoku")).toBeChecked();

  await page.reload();
  await load();
  await expect(mode(page, "Tic Tac Toe")).toBeChecked();
  await expect(status(page)).toHaveText("Loaded game");
  await expect(page.getByRole("listitem").getByText(/^[A-C]\d$/)).toHaveCount(3);
  await button(page, "Play on").click();
  await page.getByRole("dialog").getByRole("button", { name: "Start" }).click();
  await expect(stones(page)).toHaveCount(3);
  await expect(status(page)).toHaveText("O to move");
});
