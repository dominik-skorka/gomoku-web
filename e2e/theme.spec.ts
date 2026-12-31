import { type BrowserContext, expect, type Page, test } from "@playwright/test";

test.beforeEach(({ context }) => context.route("**/api*/v1/**", (route) => route.fulfill({ status: 502, body: "{}" })));

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).filter({ visible: true });

/** Colours that a component sets with `dark:`, not with a colour token, and the page's own background. */
async function colours(context: BrowserContext, system: "light" | "dark", choice: "system" | "light" | "dark") {
  const page = await context.newPage();
  await page.emulateMedia({ colorScheme: system });
  // Before the page reads it.
  await page.addInitScript((c) => {
    if (c === "system") localStorage.removeItem("gomoku.theme");
    else localStorage.setItem("gomoku.theme", c);
  }, choice);
  await page.goto("/");
  // An error text: the texts of the other language cannot be loaded.
  await page.route("**/locales/pl.json", (route) => route.fulfill({ status: 503, body: "" }));
  await button(page, /^Language: /).click();
  await page.getByRole("menuitemradio", { name: "Polski" }).click();
  const error = await page
    .getByText("The texts could not be loaded. Try again.")
    .evaluate((e) => getComputedStyle(e).color);
  await page.keyboard.press("Escape");
  await button(page, "New game").first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Start" }).click();
  const clock = await page
    .getByTestId("player-white")
    .getByRole("timer")
    .evaluate((e) => getComputedStyle(e).backgroundColor);
  await button(page, "Resign").click();
  const resign = await page
    .getByRole("dialog")
    .locator("span.rounded-full")
    .first()
    .evaluate((e) => getComputedStyle(e).backgroundColor);
  const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.close();
  return { error, clock, resign, background };
}

test('theme: "System" looks like the theme of the system, a choice wins over it', async ({ context }) => {
  const dark = await colours(context, "light", "dark");
  const light = await colours(context, "light", "light");
  for (const part of ["error", "clock", "resign", "background"] as const) expect(dark[part]).not.toBe(light[part]);
  expect(await colours(context, "dark", "system")).toEqual(dark);
  expect(await colours(context, "dark", "dark")).toEqual(dark);
  expect(await colours(context, "light", "system")).toEqual(light);
  expect(await colours(context, "dark", "light")).toEqual(light);
});
