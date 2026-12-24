import { expect, type Page, test } from "@playwright/test";

/** The main script of the page the dev server serves: this page's own build. */
const OWN = "/src/main.tsx";

test.beforeEach(({ page }) => page.route("**/api-rust/**", (route) => route.fulfill({ status: 502, body: "{}" })));

/** `/version.json` answers with `server.reply`; counts the requests. */
async function stubVersion(page: Page, reply: object | null) {
  const server = { reply, asked: 0 };
  await page.route("**/version.json", (route) => {
    server.asked += 1;
    return server.reply ? route.fulfill({ json: server.reply }) : route.fulfill({ status: 502, body: "" });
  });
  return server;
}

const build = (entry: string) => ({ component: "web", version: "0.1.0", revision: "unknown", entry });

const notice = (page: Page) => page.getByRole("status").filter({ hasText: "A new version of the page is available" });

/** The user goes to another tab and comes back. */
const comeBack = (page: Page) =>
  page.evaluate(() => {
    for (const state of ["hidden", "visible"]) {
      Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
      document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
    }
  });

test("new version: found on coming back to the tab; Later hides it until a still newer one", async ({ page }) => {
  const server = await stubVersion(page, build(OWN));
  await page.goto("/");
  await expect.poll(() => server.asked).toBe(1);
  await expect(notice(page)).toHaveCount(0);

  server.reply = build("/assets/index-new.js");
  await comeBack(page);
  await expect(notice(page)).toBeVisible();
  // Nothing on the page to lose yet.
  await expect(notice(page)).not.toContainText("Refreshing ends the game");

  await notice(page).getByRole("button", { name: "Later" }).press("Enter");
  await expect(notice(page)).toHaveCount(0);
  // The focused button is gone: the focus does not fall back to the top of the page.
  await expect(page.getByRole("button", { name: "New game" }).filter({ visible: true }).first()).toBeFocused();
  await comeBack(page);
  await expect.poll(() => server.asked).toBe(3);
  await expect(notice(page)).toHaveCount(0);

  server.reply = build("/assets/index-newer.js");
  await comeBack(page);
  await expect(notice(page)).toBeVisible();
});

test("new version: found after 5 minutes on a visible tab; Refresh loads the page again", async ({ page }) => {
  await page.clock.install();
  const server = await stubVersion(page, build(OWN));
  await page.goto("/");
  await expect.poll(() => server.asked).toBe(1);
  server.reply = build("/assets/index-new.js");
  await page.clock.fastForward("04:50");
  await expect(notice(page)).toHaveCount(0);
  expect(server.asked).toBe(1);
  await page.clock.fastForward("00:20");
  await expect(notice(page)).toBeVisible();

  // The new page is there: it names its own script.
  server.reply = build(OWN);
  await page.evaluate(() => Object.assign(window, { old: true }));
  await notice(page).getByRole("button", { name: "Refresh" }).click();
  await expect.poll(() => page.evaluate(() => "old" in window)).toBe(false);
  await expect(page.getByRole("application")).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
});

test("new version: no notice when the server does not say", async ({ page }) => {
  const server = await stubVersion(page, null);
  await page.goto("/");
  await expect.poll(() => server.asked).toBe(1);
  const { entry: _, ...older } = build(OWN);
  server.reply = older;
  await comeBack(page);
  await expect.poll(() => server.asked).toBe(2);
  await page.waitForTimeout(300);
  await expect(notice(page)).toHaveCount(0);
});

test("new version: during a game it says what is lost, and the board stays where it is", async ({ page }) => {
  await page.route("**/api/v1/move", (route) =>
    route.fulfill({ json: { move: { row: 7, col: 7, position: "" }, brain: "stub", diagnostics: null } }),
  );
  const server = await stubVersion(page, build(OWN));
  await page.goto("/");
  await page.getByRole("button", { name: "New game" }).filter({ visible: true }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("group", { name: "Black" }).getByText("Computer", { exact: true }).click();
  await dialog.getByRole("group", { name: "White" }).getByText("Human", { exact: true }).click();
  await dialog.getByRole("button", { name: "Start" }).click();
  await expect(page.getByTestId("game-status")).toHaveText(/Your move/);

  const board = page.getByRole("application");
  const place = await board.boundingBox();
  server.reply = build("/assets/index-new.js");
  await comeBack(page);
  await expect(notice(page)).toContainText("Refreshing ends the game on this page. Save it first to keep it.");
  expect(await board.boundingBox()).toEqual(place);
  // The page is long enough to bring everything above the notice.
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  const save = page.getByRole("button", { name: "Save game" }).filter({ visible: true });
  await save.click({ trial: true });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}.png` });
});

// Headless Chromium hides scrollbars; with those of Windows, which take space,
// the notice makes the page scroll and so could push the board aside.
test("new version: a scrollbar that the notice brings does not move the board", async ({ playwright, baseURL }) => {
  const { executablePath } = (test.info().project.use.launchOptions ?? {}) as { executablePath?: string };
  const browser = await playwright.chromium.launch({ executablePath, ignoreDefaultArgs: ["--hide-scrollbars"] });
  try {
    const page = await browser.newPage({ baseURL, locale: "en-US", viewport: { width: 1280, height: 720 } });
    const server = await stubVersion(page, build(OWN));
    await page.goto("/");
    const scrolls = () => page.evaluate(() => document.documentElement.scrollHeight > innerHeight);
    await expect.poll(() => server.asked).toBe(1);
    expect(await scrolls()).toBe(false);
    const board = page.getByRole("application");
    const place = await board.boundingBox();
    server.reply = build("/assets/index-new.js");
    await comeBack(page);
    await expect(notice(page)).toBeVisible();
    expect(await scrolls()).toBe(true);
    expect(await board.boundingBox()).toEqual(place);
  } finally {
    await browser.close();
  }
});
