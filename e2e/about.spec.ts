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

/** A server that says what it is; `running.revision` null: it is down. */
async function stubServer(page: Page, path: string, name: string, running: { revision: string | null }) {
  await page.route(`**${path}/v1/brains**`, (route) => {
    if (running.revision === null) return route.fulfill({ status: 502, body: "" });
    const engine = { name, version: "0.0.9", revision: running.revision };
    return route.fulfill({
      json: route.request().url().endsWith("/settings")
        ? { name: "alphabeta", type: "alphabeta", settings: {}, engine }
        : { brains: [{ name: "alphabeta", settings_schema: {} }] },
    });
  });
}

async function setUp(page: Page, manifest: object | null = release) {
  const rust: { revision: string | null } = { revision: RUST };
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
  await opener(page).click();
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
