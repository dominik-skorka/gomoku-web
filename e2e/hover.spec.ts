import { expect, type Locator, type Page, test } from "@playwright/test";
import { paintedColour } from "./painted";

test.skip(({ isMobile }) => isMobile, "a touch screen has no pointer that rests on a control");

test.beforeEach(async ({ page }) => {
  await page.route("**/api*/v1/**", (route) => route.fulfill({ status: 502, body: "{}" }));
});

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).filter({ visible: true });

/** What of a control can tell that the mouse is over it, once its transitions are over. */
async function look(control: Locator) {
  await control.evaluate((e) => Promise.allSettled(e.getAnimations().map((a) => a.finished)));
  const background = (await paintedColour(control)).split(",").map(Number);
  const { color, filter } = await control.evaluate((e) => {
    const { color, filter } = getComputedStyle(e);
    return { color, filter };
  });
  return { background, color, filter };
}
type Look = Awaited<ReturnType<typeof look>>;

/** Whether a person sees the difference: a background that differs by a few shades does not count. */
const differs = (a: Look, b: Look) =>
  a.color !== b.color ||
  a.filter !== b.filter ||
  a.background.some((channel, i) => Math.abs(channel - (b.background[i] ?? 0)) >= 10);

/** Moves the mouse over every enabled button and option in `area`: each one must look different then. */
async function expectHighlights(page: Page, area: Locator, atLeast: number) {
  const controls = area
    .locator(
      "button:enabled:not([aria-disabled=true]):not([role=tab][aria-controls]), a.inline-flex, label:has(input[type=radio]:enabled)",
    )
    .filter({ visible: true });
  const count = await controls.count();
  expect(count).toBeGreaterThanOrEqual(atLeast);
  for (let i = 0; i < count; i++) {
    const control = controls.nth(i);
    await control.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    const name = (await control.getAttribute("aria-label")) ?? (await control.textContent());
    const resting = await look(control);
    await control.hover();
    await expect
      .poll(async () => differs(await look(control), resting), { message: `"${name}" under the mouse` })
      .toBe(true);
  }
}

/** Moves the mouse over a control that cannot be used: it must look as before. */
async function expectNoHighlight(page: Page, control: Locator) {
  await page.mouse.move(0, 0);
  const resting = await look(control);
  await control.hover({ force: true });
  expect(await look(control)).toEqual(resting);
}

for (const colorScheme of ["light", "dark"] as const)
  test.describe(`hover, ${colorScheme}`, () => {
    test.use({ colorScheme });

    test("main page", async ({ page }) => {
      await page.goto("/");
      await expect(button(page, "New game")).toBeVisible();
      await expectHighlights(page, page.locator("body"), 5);
      // What cannot be pressed does not react.
      await expect(button(page, "Undo")).toBeDisabled();
      await expectNoHighlight(page, button(page, "Undo"));
    });

    test("main page during a game, with moves", async ({ page }) => {
      await page.goto("/");
      await button(page, "New game").click();
      await page.getByRole("dialog").getByRole("group", { name: /White/ }).getByText("Human", { exact: true }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Start" }).click();
      await page.getByRole("application").focus();
      const moves = page.getByRole("list", { name: "Moves" }).filter({ visible: true }).getByRole("listitem");
      for (let n = 1; n <= 4; n++) {
        await page.keyboard.press("Enter");
        await expect(moves).toHaveCount(n);
        await page.keyboard.press("ArrowRight");
      }
      // The second move is shown: moves before it, itself, and moves after it.
      await moves.nth(1).getByRole("button").click();
      await expectHighlights(page, page.locator("body"), 14);
      await expect(button(page, "Load game")).toHaveAttribute("aria-disabled", "true");
      await expectNoHighlight(page, button(page, "Load game"));
    });

    test("New game, Resign the game? and the result", async ({ page }) => {
      await page.goto("/");
      await button(page, "New game").click();
      await expectHighlights(page, page.getByRole("dialog"), 6);
      await page.getByRole("dialog").getByRole("button", { name: "Start" }).click();
      await button(page, "Resign").click();
      await expectHighlights(page, page.getByRole("dialog"), 2);
      await page.getByRole("dialog").getByRole("button", { name: "Resign" }).click();
      await expect(button(page, "Rematch")).toBeVisible();
      await expectHighlights(page, page.getByRole("dialog"), 3);
    });

    test("speed of a game between two computers", async ({ page }) => {
      await page.goto("/");
      await button(page, "New game").click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("group", { name: /Black/ }).getByText("Computer", { exact: true }).click();
      await dialog.getByRole("group", { name: /White/ }).getByText("Computer", { exact: true }).click();
      await dialog.getByRole("button", { name: "Start" }).click();
      await expectHighlights(page, page.getByRole("group", { name: "Speed" }).filter({ visible: true }), 3);
    });

    test("Difficulty levels, with a changed parameter and an own level", async ({ page }) => {
      const depth = { type: "integer", minimum: 1, maximum: 9 };
      const brains = [{ name: "alphabeta", settings_schema: { properties: { depth } } }];
      await page.route("**/config.json", (route) =>
        route.fulfill({
          json: {
            apiBase: "/api",
            defaultLevel: "easy",
            levels: ["easy", "hard"].map((id) => ({ id, brain: "alphabeta", overrides: {}, typicalSeconds: 0 })),
          },
        }),
      );
      await page.route("**/api/v1/brains", (route) => route.fulfill({ json: { brains } }));
      await page.route("**/api/v1/brains/*/settings", (route) =>
        route.fulfill({ json: { name: "alphabeta", type: "alphabeta", settings: { depth: 4 } } }),
      );
      await page.goto("/");
      await button(page, "Difficulty levels").click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("button", { name: "Add level" }).click();
      await dialog.getByTestId("advanced").locator("> summary").click();
      await dialog.locator("#param-depth").fill("3");
      await expect(dialog.getByRole("button", { name: /depth: / })).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Delete level" })).toBeVisible();
      await expectHighlights(page, dialog, 8);
    });
  });
