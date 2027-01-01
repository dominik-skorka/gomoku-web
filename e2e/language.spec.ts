import { expect, type Page, test } from "@playwright/test";
import { paintedColour } from "./painted";

test.beforeEach(({ page }) => page.route("/v1/**", (route) => route.fulfill({ status: 502, body: "{}" })));

const menuButton = (page: Page) => page.getByRole("button", { name: /^(Language|Język): / });
const item = (page: Page, name: string | RegExp) => page.getByRole("menuitemradio", { name, exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name }).filter({ visible: true }).first();

async function choose(page: Page, name: string | RegExp) {
  await menuButton(page).click();
  await item(page, name).click();
  await expect(page.getByRole("menu")).toBeHidden();
}

/** Every text and label of the page, hidden ones too. */
const texts = (page: Page) =>
  page.evaluate(() => {
    const all = new Set<string>();
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) all.add(walk.currentNode.textContent?.trim() ?? "");
    for (const e of document.querySelectorAll("*"))
      for (const a of ["aria-label", "title", "placeholder"]) all.add(e.getAttribute(a)?.trim() ?? "");
    return [...all].filter((s) => /\p{L}{2}/u.test(s));
  });

/** The texts that a change of language left as they were, without names and the commit, the same in both. */
const unchanged = async (page: Page, before: string[]) =>
  (await texts(page)).filter(
    (text) =>
      before.includes(text) &&
      !/^(Gomoku|LinkedIn|Dominik Skórka|Changelog|OK|vs|Python:|Rust:|levels-v1\.json|[0-9a-f]{7,12}|\d.*)$/.test(
        text,
      ),
  );

test("language: the menu changes every text; the choice survives a reload; back to the browser's", async ({ page }) => {
  await page.goto("/");
  await expect(button(page, "New game")).toBeVisible();
  // The note about a file is a text that the page keeps.
  await page
    .getByTestId("game-file")
    .setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await expect(page.getByText("This file is not a saved")).not.toHaveCount(0);
  const english = await texts(page);
  await choose(page, "Polski");
  await expect(page.locator("html")).toHaveAttribute("lang", "pl");
  await expect(button(page, "Nowa gra")).toBeVisible();
  await expect(menuButton(page)).toBeFocused();
  expect(await unchanged(page, english)).toEqual([]);

  await page.reload();
  await expect(button(page, "Nowa gra")).toBeVisible();
  await page.getByRole("button", { name: "O stronie" }).click();
  await expect(page.getByRole("dialog", { name: "O stronie" })).toContainText("Wersje");
  await page.keyboard.press("Escape");

  await choose(page, /As in the browser|Jak w przeglądarce/);
  await expect(button(page, "New game")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("gomoku.lang"))).toBeNull();
});

test("language: a game in progress goes on, also while the computer thinks", async ({ page }) => {
  let answer = () => {};
  let requests = 0;
  await page.route("/v1/move", async (route) => {
    requests++;
    await new Promise<void>((resolve) => {
      answer = resolve;
    });
    await route.fulfill({ json: { move: { row: 0, col: 0, position: "" }, brain: "stub" } });
  });
  await page.goto("/");
  await button(page, "New game").click();
  await page.getByRole("dialog").getByRole("button", { name: "Start" }).click();
  await page.getByRole("application").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("game-status")).toHaveText("Computer is thinking…");
  await expect.poll(() => requests).toBe(1);
  await choose(page, "Polski");
  await expect(page.getByTestId("game-status")).toHaveText("Komputer myśli…");
  await expect(page.getByTestId("player-white").getByTestId("player-name")).toHaveText("Komputer · Trudny");
  await expect(page.getByTestId("stone")).toHaveCount(1);
  answer();
  await expect(page.getByTestId("stone")).toHaveCount(2);
  await expect(page.getByTestId("game-status")).toHaveText("Twój ruch");
  expect(requests).toBe(1);
});

test("language: the menu by keyboard; it closes on Escape, Tab and a press elsewhere", async ({ page }) => {
  await page.goto("/");
  await menuButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(item(page, /As in the browser/)).toBeFocused();
  await expect(item(page, /As in the browser/)).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("ArrowUp");
  await expect(item(page, "Polski")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(item(page, /As in the browser/)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(menuButton(page)).toBeFocused();

  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("menu")).toBeHidden();
  await menuButton(page).click();
  await page.mouse.click(5, 5);
  await expect(page.getByRole("menu")).toBeHidden();

  await menuButton(page).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(button(page, "Nowa gra")).toBeVisible();
  await expect(menuButton(page)).toBeFocused();
});

for (const colorScheme of ["light", "dark"] as const)
  test(`language: flags beside the codes, only for the eyes, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    await expect(menuButton(page)).toHaveText("EN");
    await expect(menuButton(page).locator("[data-flag=en]")).toBeVisible();
    await menuButton(page).click();
    for (const [code, name, colours] of [
      ["en", "English", ["rgb(1, 33, 105)", "rgb(200, 16, 46)"]],
      ["pl", "Polski", ["rgb(255, 255, 255)", "rgb(220, 20, 60)"]],
    ] as const) {
      // The exact name: neither flag nor code is read out.
      const entry = item(page, name);
      await expect(entry).toContainText(code.toUpperCase());
      const flag = entry.locator("svg");
      await expect(flag).toBeVisible();
      await expect(flag).toHaveAttribute("data-flag", code);
      await expect(flag).toHaveAttribute("aria-hidden", "true");
      const fills = await flag.locator("[fill]").evaluateAll((all) => all.map((e) => getComputedStyle(e).fill));
      expect(fills).toEqual(colours);
    }
    await item(page, "Polski").click();
    await expect(menuButton(page)).toHaveText("PL");
    await expect(menuButton(page).locator("[data-flag=pl]")).toBeVisible();
  });

for (const colorScheme of ["light", "dark"] as const)
  test(`language: the entry under the mouse is the highlighted one, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    await menuButton(page).click();
    const painted = (name?: string | RegExp) => paintedColour(name ? item(page, name) : page.getByRole("menu"));
    const chosen = /As in the browser/;
    for (const name of ["English", "Polski"]) {
      await item(page, name).hover();
      await expect(item(page, name)).toBeFocused();
      expect(await painted(name)).not.toBe(await painted());
      expect(await painted(name)).not.toBe(await painted(chosen));
    }
    expect(await painted("English")).toBe(await painted());
    // The arrow keys go on from there, and the mouse that rests leaves no second highlight.
    await page.keyboard.press("ArrowUp");
    await expect(item(page, "English")).toBeFocused();
    expect(await painted("English")).not.toBe(await painted());
    expect(await painted("Polski")).toBe(await painted());
    // The current choice shows the highlight too.
    const resting = await painted(chosen);
    await item(page, chosen).hover();
    await expect(item(page, chosen)).toBeFocused();
    expect(await painted(chosen)).not.toBe(resting);
  });

test("language: texts that cannot be loaded change nothing, and the menu says so", async ({ page }) => {
  await page.goto("/");
  await expect(button(page, "New game")).toBeVisible();
  await page.route("**/locales/pl.json", (route) => route.fulfill({ status: 503, body: "" }));
  await menuButton(page).click();
  await item(page, "Polski").click();
  await expect(page.getByText("The texts could not be loaded. Try again.")).toBeVisible();
  await expect(item(page, /As in the browser/)).toHaveAttribute("aria-checked", "true");
  await page.unroute("**/locales/pl.json");
  await item(page, "Polski").click();
  await expect(button(page, "Nowa gra")).toBeVisible();
});

/** Starts a game of a human (Black) against the computer, and plays H8, A1. */
async function startGame(page: Page) {
  let col = 0;
  await page.route("/v1/move", (route) =>
    route.fulfill({ json: { move: { row: 0, col: col++, position: "" }, brain: "stub" } }),
  );
  await page.goto("/");
  await button(page, "New game").click();
  await page.getByRole("dialog").getByRole("button", { name: "Start" }).click();
  await page.getByRole("application").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("stone")).toHaveCount(2);
}

test("language: the texts of a finished game change too", async ({ page }) => {
  await startGame(page);
  for (let stones = 4; stones <= 9; stones += 2) {
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("stone")).toHaveCount(stones);
  }
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await page.getByRole("dialog").getByRole("button", { name: "Show board" }).click();
  const status = page.getByTestId("game-status");
  const before = await status.textContent();
  const english = await texts(page);
  await choose(page, "Polski");
  await expect(status).not.toHaveText(before ?? "");
  expect(await unchanged(page, english)).toEqual([]);
});

test("language: a double click on a language does nothing to what lies under the menu", async ({ page }) => {
  await startGame(page);
  for (const [name, x] of [
    ["Polski", 0.1],
    ["English", 0.5],
    ["Polski", 0.6],
  ] as const) {
    await menuButton(page).click();
    const box = await item(page, name).boundingBox();
    if (!box) throw new Error("item not visible");
    const at = [box.x + x * box.width, box.y + box.height / 2] as const;
    await page.mouse.click(...at);
    await expect(page.getByRole("menu")).toBeHidden();
    // Playwright presses twice here, so this is a triple click.
    await page.mouse.click(...at, { clickCount: 2 });
    await page.waitForTimeout(600);
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page.getByTestId("stone")).toHaveCount(2);
    await expect(page.getByTestId("menu-layer")).toHaveCount(0);
  }
});

test("language: a press on the board, or an arrow key, only concerns the open menu", async ({ page }) => {
  await startGame(page);
  await menuButton(page).click();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByTestId("stone")).toHaveCount(2);
  await expect(page.getByRole("menu")).toBeVisible();
  const board = await page.getByRole("application").boundingBox();
  if (!board) throw new Error("board not visible");
  const at = [board.x + (3 / 16) * board.width, board.y + (13 / 16) * board.height] as const;
  await page.mouse.click(...at);
  await expect(page.getByRole("menu")).toBeHidden();
  await page.waitForTimeout(200);
  await expect(page.getByTestId("stone")).toHaveCount(2);
  // The next one plays.
  await page.mouse.click(...at);
  await expect(page.getByTestId("stone")).toHaveCount(4);
});

test("language: the notice of a new version lies under the open menu too", async ({ page }) => {
  await page.route("**/version.json", (route) =>
    route.fulfill({ json: { component: "web", version: "9.0.0", revision: "unknown", entry: "/assets/new.js" } }),
  );
  await page.goto("/");
  const later = button(page, "Later");
  await expect(later).toBeVisible();
  await menuButton(page).click();
  const box = await later.boundingBox();
  if (!box) throw new Error("notice not visible");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(later).toBeVisible();
});

test("language: closing the menu while the texts load gives the change up", async ({ page }) => {
  await page.goto("/");
  await expect(button(page, "New game")).toBeVisible();
  let answer = () => {};
  await page.route("**/locales/pl.json", async (route) => {
    await new Promise<void>((resolve) => {
      answer = resolve;
    });
    await route.continue();
  });
  await menuButton(page).click();
  const asked = page.waitForRequest("**/locales/pl.json");
  await item(page, "Polski").click();
  await asked;
  await expect(page.getByRole("menu")).toHaveAttribute("aria-busy", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
  await page.getByRole("application").focus();
  const answered = page.waitForResponse("**/locales/pl.json");
  answer();
  await answered;
  await page.waitForTimeout(200);
  await expect(page.getByRole("application")).toBeFocused();
  await expect(button(page, "New game")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("gomoku.lang"))).toBeNull();
});

test("language: of two choices the last one counts, and its failure is shown", async ({ page }) => {
  await page.goto("/");
  await expect(button(page, "New game")).toBeVisible();
  let answer = () => {};
  await page.route("**/locales/en.json", async (route) => {
    await new Promise<void>((resolve) => {
      answer = resolve;
    });
    await route.fulfill({ status: 503, body: "" });
  });
  await page.route("**/locales/pl.json", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 200));
    await route.continue();
  });
  await menuButton(page).click();
  const polish = page.waitForResponse("**/locales/pl.json");
  await item(page, "Polski").click();
  await item(page, "English").click();
  await polish;
  await page.waitForTimeout(200);
  await expect(page.getByRole("menu")).toHaveAttribute("aria-busy", "true");
  answer();
  await expect(page.getByText("The texts could not be loaded. Try again.")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  // A press on the message leaves the keys to the menu.
  await page.getByText("The texts could not be loaded. Try again.").click();
  // Opened again it does not show the old failure, however it is opened.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menu")).toBeVisible();
  await expect(page.getByText("The texts could not be loaded. Try again.")).toHaveCount(0);
});

test('language: "About" with its changelog, opened before the change, follows without a reload', async ({ page }) => {
  const changes = { en: ["Faster moves."], pl: ["Szybsze ruchy."] };
  await page.route("**/config/changelog.json", (route) =>
    route.fulfill({ json: { versions: [{ version: "0.6.0", date: "2027-01-10", changes }] } }),
  );
  await page.goto("/");
  const changelog = async (title: string) => {
    await page.getByRole("contentinfo").getByRole("button", { name: title, exact: true }).click();
    const dialog = page.getByRole("dialog", { name: title });
    await dialog.getByRole("tab", { name: "Changelog" }).click();
    return dialog.getByRole("tabpanel", { name: "Changelog" });
  };
  await expect(await changelog("About")).toContainText("Faster moves.");
  await page.keyboard.press("Escape");
  await choose(page, "Polski");
  await expect(await changelog("O stronie")).toContainText("Szybsze ruchy.");
});

test.describe("language: on a narrow phone", () => {
  test.use({ viewport: { width: 320, height: 568 }, locale: "pl-PL" });
  test("header and menu fit", async ({ page }) => {
    await page.goto("/");
    await expect(button(page, "Nowa gra")).toBeAttached();
    expect((await page.getByRole("banner").boundingBox())?.height).toBeLessThanOrEqual(56);
    await menuButton(page).click();
    const box = await page.getByRole("menu").boundingBox();
    if (!box) throw new Error("menu not visible");
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  });
  test("the message about a failure fits", async ({ page }) => {
    await page.goto("/");
    await expect(button(page, "Nowa gra")).toBeAttached();
    await page.route("**/locales/en.json", (route) => route.fulfill({ status: 503, body: "" }));
    await menuButton(page).click();
    await item(page, "English").click();
    const message = page.getByText("Nie udało się wczytać tekstów. Spróbuj ponownie.");
    await expect(message).toBeVisible();
    for (const part of [message, page.getByRole("menu")]) {
      const box = await part.boundingBox();
      if (!box) throw new Error("not visible");
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(320);
    }
  });
});
