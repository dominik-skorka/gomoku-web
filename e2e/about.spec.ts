import { expect, type Page, test } from "@playwright/test";

const PYTHON = "1111111111111111111111111111111111111111";
const RUST = "2222222222222222222222222222222222222222";
const release = {
  version: "0.1.0-beta.1",
  date: "2027-01-10",
  components: {
    gomoku: { version: "0.6.0", commits_after: 0, revision: PYTHON },
    "gomoku-rs": { version: "0.1.0", commits_after: 12, revision: RUST },
    "gomoku-web": { version: "0.1.0", commits_after: 0, revision: "3".repeat(40) },
  },
};

interface Server {
  /** Null: it is down. */
  revision: string | null;
  version?: string;
  /** It answers after this. */
  hold?: Promise<void>;
}

/** A server that says what it is. */
async function stubServer(page: Page, path: string, name: string, running: Server) {
  await page.route(`**${path}/v1/brains**`, async (route) => {
    await running.hold;
    if (running.revision === null) return route.fulfill({ status: 502, body: "" });
    const engine = { name, version: running.version ?? "0.0.9", revision: running.revision };
    return route.fulfill({
      json: route.request().url().endsWith("/settings")
        ? { name: "alphabeta", type: "alphabeta", settings: {}, engine }
        : { brains: [{ name: "alphabeta", settings_schema: {} }] },
    });
  });
}

async function setUp(page: Page, manifest: object | null = release) {
  const rust: Server = { revision: RUST };
  await stubServer(page, "/api", "gomoku", { revision: PYTHON });
  await stubServer(page, "/api-rust", "gomoku-rs", rust);
  await page.route("**/config/release.json", (route) =>
    manifest ? route.fulfill({ json: manifest }) : route.fulfill({ body: "<!doctype html>", contentType: "text/html" }),
  );
  await page.goto("/");
  return rust;
}

const opener = (page: Page) => page.getByRole("contentinfo").getByRole("button");
const dialog = (page: Page) => page.getByRole("dialog", { name: "About" });
const row = (page: Page, label: string) => dialog(page).getByRole("listitem").filter({ hasText: label });

test("about: names what is running and compares it with the manifest", async ({ page }) => {
  const rust = await setUp(page);
  await opener(page).click();
  await expect(dialog(page).getByTestId("about-site")).toHaveText("Gomoku 0.1.0-beta.1 · 2027-01-10");
  await expect(row(page, "Python server")).toHaveText("Python server0.6.0part of this version111111111111");
  await expect(row(page, "Rust server")).toHaveText("Rust server0.1.0 +12part of this version222222222222");
  // The dev server's page is built from this checkout.
  await expect(row(page, "Page")).toContainText("differs from this version");
  await expect(dialog(page).getByRole("link", { name: "0.1.0-beta.1" })).toHaveAttribute(
    "href",
    "https://github.com/dominik-skorka/gomoku-deploy/releases/tag/v0.1.0-beta.1",
  );
  await expect(row(page, "Rust server").getByRole("link", { name: "222222222222" })).toHaveAttribute(
    "href",
    `https://github.com/dominik-skorka/gomoku-rs/commit/${RUST}`,
  );

  // Asked again each time: a server that has stopped meanwhile is not shown as before.
  await dialog(page).getByRole("button", { name: "Close" }).click();
  await expect(dialog(page)).toBeHidden();
  rust.revision = null;
  let release = () => {};
  rust.hold = new Promise((resolve) => {
    release = resolve;
  });
  await opener(page).click();
  await expect(row(page, "Python server")).toContainText("part of this version");
  await expect(row(page, "Rust server")).toHaveText("Rust serverasking…");
  await expect(dialog(page).getByRole("button", { name: "Copy" })).toBeDisabled();
  release();
  await expect(row(page, "Rust server")).toHaveText("Rust serverdoes not answer");
  await expect(row(page, "Python server")).toContainText("part of this version");
});

test("about: by keyboard; Escape closes it and gives the focus back", async ({ page }) => {
  await setUp(page);
  await opener(page).focus();
  await page.keyboard.press("Enter");
  await expect(dialog(page).getByRole("button", { name: "Close" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await expect(opener(page)).toBeFocused();

  // Not the link to the release, which is there at once this time.
  await page.keyboard.press("Enter");
  await expect(dialog(page).getByRole("button", { name: "Close" })).toBeFocused();
  await expect(row(page, "Python server")).toContainText("part of this version");
  await expect(dialog(page).getByRole("button", { name: "Close" })).toBeFocused();
});

test("about: the close event of the last opening does not close it again", async ({ page }) => {
  await setUp(page);
  await opener(page).click();
  await expect(dialog(page)).toBeVisible();
  // The browser reports a closing in a later task: reopen it before that.
  await dialog(page).evaluate(async (d: HTMLDialogElement) => {
    const reported = new Promise((done) => d.addEventListener("close", done, { once: true }));
    d.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    for (let i = 0; d.open && i < 1000; i++) await Promise.resolve();
    if (d.open) throw new Error("Escape did not close the dialog");
    document.querySelector<HTMLElement>("footer button")?.click();
    await reported;
  });
  await expect(dialog(page)).toBeVisible();
});

test("about: without a manifest it shows what is running", async ({ page }) => {
  await setUp(page, null);
  await opener(page).click();
  await expect(row(page, "Python server")).toHaveText("Python server0.0.9111111111111");
  await expect(dialog(page).getByTestId("about-site")).toHaveCount(0);
  await expect(dialog(page)).not.toContainText("this version");
});

test("about: copies the same as text", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await setUp(page);
  await opener(page).click();
  await dialog(page).getByRole("button", { name: "Copy" }).click();
  await expect(dialog(page).getByRole("status")).toHaveText("Copied.");
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain("Gomoku 0.1.0-beta.1 (2027-01-10)\nPage: ");
  expect(text).toContain("\nPython server: 0.6.0, 111111111111, part of this version\n");

  await dialog(page).getByRole("button", { name: "Close" }).click();
  await opener(page).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByRole("status")).toBeEmpty();
});

test("about: without a clipboard the text can be copied by hand", async ({ page }) => {
  // As on a site without HTTPS.
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  await setUp(page);
  await opener(page).click();
  await dialog(page).getByRole("button", { name: "Copy" }).click();
  await expect(dialog(page).getByRole("status")).toContainText("Copy the text yourself");
  const field = dialog(page).getByRole("textbox");
  await expect(field).toBeFocused();
  expect(await page.evaluate(() => getSelection()?.toString())).toContain("Rust server: 0.1.0 +12");
});

test("about: long names and versions do not make it scroll sideways", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.route("**/config/config.json", async (route) => {
    const config = await (await route.fetch()).json();
    config.apis[1].label = "x".repeat(48);
    await route.fulfill({ json: config });
  });
  await setUp(page, null);
  await stubServer(page, "/api", "gomoku", { revision: PYTHON, version: `1.0.0+${"9".repeat(48)}` });
  await opener(page).click();
  await expect(row(page, "x".repeat(48))).toContainText("222222222222");
  await expect(row(page, "Python server")).toContainText("9".repeat(48));
  expect(await dialog(page).evaluate((d) => d.scrollWidth - d.clientWidth)).toBe(0);
  // Neither column takes the whole width: the name stays in one line.
  const name = dialog(page).getByText("Python server", { exact: true });
  expect(await name.evaluate((e) => e.getBoundingClientRect().height)).toBeLessThan(30);
});
