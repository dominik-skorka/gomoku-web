import { expect, type Page, test } from "@playwright/test";

test.beforeEach(({ page }) => page.route("**/api-rust/**", (route) => route.fulfill({ status: 502, body: "{}" })));

const menuButton = (page: Page) => page.getByRole("button", { name: /^(Language|Język): / });
const item = (page: Page, name: string | RegExp) => page.getByRole("menuitemradio", { name });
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
  // The same in both languages: names, not sentences.
  const same = (await texts(page)).filter((text) => english.includes(text));
  expect(
    same.filter(
      (text) => !/^(Gomoku|LinkedIn|Dominik Skórka|Changelog|OK|vs|Python:|Rust:|config\.json|\d.*)$/.test(text),
    ),
  ).toEqual([]);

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
  await page.route("**/api/v1/move", async (route) => {
    requests++;
    await new Promise<void>((resolve) => {
      answer = resolve;
    });
    await route.fulfill({ json: { move: { row: 0, col: 0, position: "" }, brain: "stub", diagnostics: null } });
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
  await page.getByRole("heading", { name: "Gomoku" }).click();
  await expect(page.getByRole("menu")).toBeHidden();

  await menuButton(page).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(button(page, "Nowa gra")).toBeVisible();
  await expect(menuButton(page)).toBeFocused();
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
});
