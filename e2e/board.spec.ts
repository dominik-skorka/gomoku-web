import { expect, type Page, test } from "@playwright/test";

test.beforeEach(({ page }) => page.route("/v1/**", (route) => route.fulfill({ status: 502, body: "{}" })));

const menuButton = (page: Page) => page.getByRole("button", { name: /^(Appearance|Wygląd): / });
const item = (page: Page, name: string) => page.getByRole("menuitemradio", { name, exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name }).filter({ visible: true }).first();
const marks = (page: Page, mark: "x" | "o") => page.getByRole("application").locator(`[data-mark=${mark}]`);

const isTouch = (page: Page) => page.evaluate(() => matchMedia("(pointer: coarse)").matches);

async function choose(page: Page, name: string) {
  const touch = await isTouch(page);
  for (const target of [menuButton(page), item(page, name)]) await (touch ? target.tap() : target.click());
  await expect(page.getByRole("menu")).toBeHidden();
}

/** Starts a game of two people with the given look. */
async function start(page: Page, look: "wood" | "grid") {
  const human = { kind: "human", preset: "hard" };
  await page.addInitScript(
    ([settings, board]) => {
      localStorage.setItem("gomoku.settings", settings);
      if (localStorage.getItem("gomoku.board") === null) localStorage.setItem("gomoku.board", board);
    },
    [JSON.stringify({ size: 15, winLength: 5, black: human, white: human }), look] as const,
  );
  await page.goto("/");
  await button(page, "New game").click();
  await page.getByRole("dialog").getByRole("button", { name: "Start" }).click();
}

/** Presses the board with X and O at (row, col), `dx` and `dy` cells from the middle of the cell. */
async function press(page: Page, row: number, col: number, dx = 0, dy = 0) {
  const box = await page.getByRole("application").boundingBox();
  if (!box) throw new Error("board not visible");
  const margin = 0.62;
  const at = (i: number) => (margin + 0.5 + i) / (15 + 2 * margin);
  const x = box.x + at(col + dx) * box.width;
  const y = box.y + at(row + dy) * box.height;
  if (await isTouch(page)) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

const moves = (page: Page) => page.getByRole("listitem").getByText(/^[A-O]\d+$/);

test("board: wood without a choice; the menu changes it; the choice survives a reload", async ({ page }) => {
  await page.goto("/");
  await expect(menuButton(page)).toHaveAccessibleName("Appearance: System, Wood and stones");
  const lines = page.getByRole("application").locator("line");
  await expect(lines).toHaveCount(30);
  await choose(page, "Grid, X and O");
  await expect(menuButton(page)).toBeFocused();
  await expect(lines).toHaveCount(32);
  await page.reload();
  await expect(menuButton(page)).toHaveAccessibleName("Appearance: System, Grid, X and O");
  await expect(lines).toHaveCount(32);
  await choose(page, "Wood and stones");
  await expect(lines).toHaveCount(30);
});

test("board: the menu works by keyboard, for the theme too", async ({ page }) => {
  await page.goto("/");
  await menuButton(page).focus();
  await page.keyboard.press("ArrowDown");
  await expect(item(page, "System")).toBeFocused();
  await page.keyboard.press("End");
  await expect(item(page, "Grid, X and O")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(menuButton(page)).toHaveAccessibleName("Appearance: System, Grid, X and O");

  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await expect(item(page, "Grid, X and O")).toBeFocused();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(menuButton(page)).toHaveAccessibleName("Appearance: Dark, Grid, X and O");

  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(menuButton(page)).toBeFocused();
});

test("board: a press anywhere in a cell plays there; five in a row are marked", async ({ page }) => {
  await start(page, "grid");
  const played: [number, number, number, number][] = [
    [0, 0, -0.42, -0.42],
    [14, 14, 0.42, 0.42],
    [0, 1, 0.42, -0.42],
    [14, 0, -0.42, 0.42],
    [0, 2, -0.42, 0.42],
    [7, 7, 0, 0],
    [0, 3, 0.42, 0.42],
    [7, 8, -0.42, 0],
  ];
  for (const [i, [row, col, dx, dy]] of played.entries()) {
    await press(page, row, col, dx, dy);
    await expect(page.getByTestId("stone")).toHaveCount(i + 1);
  }
  await expect(moves(page)).toHaveText(["A1", "O15", "B1", "A15", "C1", "H8", "D1", "I8"]);
  await expect(page.getByTestId("last-cell")).toHaveCount(1);
  await expect(marks(page, "x")).toHaveCount(4);
  await expect(marks(page, "o")).toHaveCount(4);
  await press(page, 0, 4);
  await expect(page.getByTestId("winning-stone")).toHaveCount(5);
  await expect(page.getByTestId("last-cell")).toHaveCount(0);
  await expect(page.getByTestId("game-status")).toHaveText("X wins");
  await expect(page.getByRole("dialog")).toContainText("X wins");
  await expect(page.getByTestId("result-black").locator("[data-mark=x]")).toHaveCount(1);
  await expect(page.getByTestId("result-white").locator("[data-mark=o]")).toHaveCount(1);
});

test("board: a change during a game keeps the game and renames the sides everywhere", async ({ page }) => {
  await start(page, "wood");
  await page.getByRole("application").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(moves(page)).toHaveText(["H8", "I8"]);
  await expect(page.getByTestId("game-status")).toHaveText("Black to move");

  await choose(page, "Grid, X and O");
  await expect(moves(page)).toHaveText(["H8", "I8"]);
  await expect(page.getByTestId("game-status")).toHaveText("X to move");
  await expect(marks(page, "x")).toHaveCount(1);
  await expect(marks(page, "o")).toHaveCount(1);
  await expect(page.getByTestId("player-black").locator("[data-mark=x]")).toHaveCount(1);
  await expect(page.getByTestId("player-white").locator("[data-mark=o]")).toHaveCount(1);
  await expect(page.getByRole("listitem").locator("[data-mark]")).toHaveCount(2);

  await page.getByRole("button", { name: /^Language: / }).click();
  await item(page, "Polski").click();
  await expect(page.getByTestId("game-status")).toHaveText("Ruch: Krzyżyki");
  await button(page, "Nowa gra").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("group", { name: "Krzyżyki" }).locator("[data-mark=x]")).toHaveCount(1);
  await expect(dialog.getByRole("group", { name: "Kółka" }).locator("[data-mark=o]")).toHaveCount(1);
});
