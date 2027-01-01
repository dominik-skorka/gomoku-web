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

/** A server that says what it is, at `path` before the version. */
async function stubServer(page: Page, path: string, name: string, running: Server) {
  await page.route(new RegExp(`^http://[^/]+${path}/v1/brains`), async (route) => {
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

/** Two servers, although the shipped configuration has one. */
async function setUp(page: Page, manifest: object | null = release, rustLabel = "Rust") {
  await page.route("**/config/config.json", async (route) => {
    const config = await (await route.fetch()).json();
    config.apis = [
      { id: "python", label: "Python", base: "/" },
      { id: "rust", label: rustLabel, base: "/two" },
    ];
    await route.fulfill({ json: config });
  });
  const rust: Server = { revision: RUST };
  await stubServer(page, "", "gomoku", { revision: PYTHON });
  await stubServer(page, "/two", "gomoku-rs", rust);
  await page.route("**/config/release.json", (route) =>
    manifest ? route.fulfill({ json: manifest }) : route.fulfill({ body: "<!doctype html>", contentType: "text/html" }),
  );
  await page.goto("/");
  return rust;
}

const footer = (page: Page) => page.getByRole("contentinfo");
const opener = (page: Page) => footer(page).getByRole("button", { name: "About" });
const dialog = (page: Page) => page.getByRole("dialog", { name: "About" });
const title = (page: Page) => dialog(page).getByRole("heading", { name: "About" });
const row = (page: Page, label: string) => dialog(page).getByRole("listitem").filter({ hasText: label });

test("about: names what is running and compares it with the manifest", async ({ page }) => {
  const rust = await setUp(page);
  await opener(page).click();
  await expect(dialog(page).getByTestId("about-site")).toHaveText("Gomoku 0.1.0-beta.1 · 2027-01-10");
  await expect(row(page, "Python server")).toHaveText("Python server0.6.0part of this version111111111111");
  await expect(row(page, "Rust server")).toHaveText("Rust server0.1.0 +12part of this version222222222222");
  // The dev server's page is built from this checkout.
  await expect(row(page, "Web page")).toContainText("differs from this version");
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

for (const [locale, about, server] of [
  ["en-US", "About", "Server"],
  ["pl-PL", "O stronie", "Serwer"],
] as const)
  test.describe(locale, () => {
    test.use({ locale });
    test("about: the only server is not named", async ({ page }) => {
      await setUp(page);
      await stubServer(page, "", "gomoku-rs", { revision: RUST });
      await page.route("**/config/config.json", (route) =>
        route.fulfill({ json: { apis: [{ id: "rust", label: "Rust", base: "/" }] } }),
      );
      await page.goto("/");
      await footer(page).getByRole("button", { name: about }).click();
      const last = page.getByRole("dialog", { name: about }).getByRole("listitem").last();
      await expect(last).toContainText("222222222222");
      await expect(last).toHaveText(new RegExp(`^${server}0\\.1\\.0 `));
    });
  });

test("about: by keyboard; Escape closes it and gives the focus back", async ({ page }) => {
  await setUp(page);
  await opener(page).focus();
  await page.keyboard.press("Enter");
  await expect(title(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await expect(opener(page)).toBeFocused();

  // Not the link to the release, which is there at once this time.
  await page.keyboard.press("Enter");
  await expect(title(page)).toBeFocused();
  await expect(row(page, "Python server")).toContainText("part of this version");
  await expect(title(page)).toBeFocused();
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

test("about: one line parts the versions from the buttons", async ({ page }) => {
  await setUp(page);
  await opener(page).click();
  const lines = await dialog(page)
    .getByRole("list", { name: "Versions" })
    .evaluate((list) => [list, list.lastElementChild].map((e) => e && getComputedStyle(e).borderBottomWidth));
  expect(lines).toEqual(["0px", "0px"]);
});

test("about: copies the same as text", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await setUp(page);
  await opener(page).click();
  await dialog(page).getByRole("button", { name: "Copy" }).click();
  await expect(dialog(page).getByRole("status")).toHaveText("Copied.");
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain("Gomoku 0.1.0-beta.1 (2027-01-10)\nWeb page: ");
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
  await setUp(page, null, "x".repeat(48));
  await stubServer(page, "", "gomoku", { revision: PYTHON, version: `1.0.0+${"9".repeat(48)}` });
  await opener(page).click();
  await expect(row(page, "x".repeat(48))).toContainText("222222222222");
  await expect(row(page, "Python server")).toContainText("9".repeat(48));
  expect(await dialog(page).evaluate((d) => d.scrollWidth - d.clientWidth)).toBe(0);
  // Neither column takes the whole width: the name stays in one line.
  const name = dialog(page).getByText("Python server", { exact: true });
  expect(await name.evaluate((e) => e.getBoundingClientRect().height)).toBeLessThan(30);
});

const LINKEDIN = "https://www.linkedin.com/in/dominik-skorka/";
const reportDialog = (page: Page) => page.getByRole("dialog", { name: "Report a problem" });
const reportLink = (page: Page) => reportDialog(page).getByRole("link", { name: "Report on GitHub (new tab)" });

for (const version of ["0.5.0-nightly.20261229T1753", "0.5.0-dev"]) {
  test(`about: the footer shows the version of the website, ${version}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await setUp(page, { ...release, version });
    await expect(footer(page)).toContainText(`Version ${version}`);
    const link = footer(page).getByRole("link", { name: version });
    // Between releases there is nothing to lead to.
    if (version.endsWith("-dev")) await expect(link).toHaveCount(0);
    else
      await expect(link).toHaveAttribute(
        "href",
        `https://github.com/dominik-skorka/gomoku-deploy/releases/tag/v${version}`,
      );
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
}

test("about: the footer names the version that this page came with, also after an update", async ({ page }) => {
  await setUp(page);
  await expect(footer(page)).toContainText("Version 0.1.0-beta.1");
  await page.route("**/config/release.json", (route) => route.fulfill({ json: { ...release, version: "0.2.0" } }));
  // As when the user comes back to the tab.
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  await opener(page).click();
  await expect(dialog(page).getByTestId("about-site")).toContainText("Gomoku 0.2.0");
  await expect(footer(page)).toContainText("Version 0.1.0-beta.1");
});

test('about: without a manifest the footer shows version and commit of the page, as "About" does', async ({ page }) => {
  await setUp(page, null);
  const shown = await footer(page)
    .getByText(/^Version /)
    .textContent();
  const [, version = "", commit = ""] = /^Version (\d+\.\d+\.\d+\S*) \(([0-9a-f]{7,12})\)$/.exec(shown ?? "") ?? [];
  expect(version, `"${shown}" is not a version and a commit`).not.toBe("");
  await opener(page).click();
  await expect(row(page, "Web page")).toContainText(version);
  await expect(row(page, "Web page")).toContainText(commit);
});

test("about: the footer and the dialog name the author", async ({ page }) => {
  await setUp(page);
  await expect(footer(page)).toContainText("Author:");
  const inFooter = footer(page).getByRole("link", { name: "Dominik Skórka (new tab)" });
  await opener(page).click();
  await expect(dialog(page)).toContainText("Dominik Skórka");
  const inDialog = dialog(page).getByRole("link", { name: "LinkedIn profile (new tab)" });
  for (const link of [inFooter, inDialog]) {
    await expect(link).toHaveAttribute("href", LINKEDIN);
    await expect(link).toHaveAttribute("target", "_blank");
  }
  // The links of the versions have no icon that says so.
  await expect(row(page, "Python server").getByRole("link", { name: "0.6.0" })).toHaveAccessibleDescription(
    "(new tab)",
  );
});

test("about: a problem is reported with the versions and the browser, by keyboard", async ({ page }) => {
  const rust = await setUp(page);
  rust.revision = null;
  const report = footer(page).getByRole("button", { name: "Report a problem" });
  await report.focus();
  await page.keyboard.press("Enter");
  await expect(reportDialog(page).getByRole("heading")).toBeFocused();
  await expect(reportDialog(page)).toContainText("Reports are public and need a GitHub account.");
  await expect(dialog(page)).toBeHidden();
  await expect(reportLink(page)).toHaveAttribute("target", "_blank");
  await expect(reportLink(page)).toHaveAttribute("href", /Rust\+server%3A\+does\+not\+answer/);
  await expect(reportLink(page)).toHaveAttribute("href", /Python\+server%3A\+0\.6\.0/);

  const url = new URL((await reportLink(page).getAttribute("href")) ?? "");
  expect(url.origin + url.pathname).toBe("https://github.com/dominik-skorka/gomoku-deploy/issues/new");
  expect([...url.searchParams.keys()]).toEqual(["template", "versions", "browser"]);
  expect(url.searchParams.get("template")).toBe("problem.yml");
  expect(url.searchParams.get("versions")).toContain("Gomoku 0.1.0-beta.1 (2027-01-10)\nWeb page: ");
  expect(url.searchParams.get("versions")).toContain("\nPython server: 0.6.0, 111111111111, part of this version\n");
  expect(url.searchParams.get("versions")).toContain("\nRust server: does not answer");
  expect(url.searchParams.get("browser")).toBe(await page.evaluate(() => navigator.userAgent));

  await page.keyboard.press("Escape");
  await expect(reportDialog(page)).toBeHidden();
  await expect(report).toBeFocused();
  await report.click();
  await expect(reportDialog(page)).toBeVisible();
  // Beside the window.
  await page.mouse.click(5, 5);
  await expect(reportDialog(page)).toBeHidden();
  await opener(page).click();
  await expect(row(page, "Python server")).toContainText("part of this version");
  await expect(dialog(page)).not.toContainText("GitHub account");
});

test("about: a report does not wait for the manifest or a silent server", async ({ page }) => {
  const rust = await setUp(page);
  let answer = () => {};
  const held = new Promise<void>((resolve) => {
    answer = resolve;
  });
  rust.hold = held;
  await page.route("**/config/release.json", async (route) => {
    await held;
    await route.fulfill({ json: release });
  });
  await footer(page).getByRole("button", { name: "Report a problem" }).click();
  const versions = async () =>
    new URL((await reportLink(page).getAttribute("href")) ?? "").searchParams.get("versions");
  await expect
    .poll(versions)
    .toMatch(
      /^Gomoku\nWeb page: \d+\.\d+\.\d+.*, [0-9a-f]{7,12}.*\nPython server: 0\.0\.9, 111111111111\nRust server: no answer yet$/,
    );
  answer();
  await expect.poll(versions).toContain("\nRust server: 0.1.0 +12, 222222222222, part of this version");
});

test("about: in a low window it opens at its top", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await setUp(page);
  await opener(page).click();
  await expect(row(page, "Python server")).toContainText("part of this version");
  await expect(title(page)).toBeInViewport();
});

for (const [locale, names] of [
  ["en-US", ["About", "Report a problem", "Author:", "Version "]],
  ["pl-PL", ["O stronie", "Zgłoś problem", "Autor:", "Wersja "]],
] as const) {
  test.describe(locale, () => {
    test.use({ locale });
    test("about: the footer fits a narrow phone", async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 740 });
      await setUp(page);
      for (const name of names) await expect(footer(page)).toContainText(name);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      await footer(page).getByRole("button").nth(1).click();
      const box = page.getByRole("dialog");
      await expect(box).toBeVisible();
      expect(await box.evaluate((d) => d.scrollWidth - d.clientWidth)).toBe(0);
    });
  });
}

const changelog = {
  versions: [
    {
      version: "0.1.0-beta.1",
      date: "2027-01-10",
      changes: { en: ["Faster moves.", "New <b>levels</b>."], pl: ["Szybsze ruchy.", "Nowe <b>poziomy</b>."] },
    },
    ...Array.from({ length: 12 }, (_, i) => ({
      version: `0.0.${12 - i}`,
      date: "2027-01-02",
      changes: { en: [`${"A long change. ".repeat(8)}${"x".repeat(60)}`], pl: ["Dłuższa zmiana. ".repeat(8)] },
    })),
  ],
};
const serveChangelog = (page: Page, file: object = changelog) =>
  page.route("**/config/changelog.json", (route) => route.fulfill({ json: file }));
const tab = (page: Page, name: string) => dialog(page).getByRole("tab", { name });

test("about: the changelog lists the versions and marks the running one", async ({ page }) => {
  await serveChangelog(page);
  await setUp(page);
  await opener(page).click();
  await expect(row(page, "Python server")).toContainText("part of this version");
  const height = (await dialog(page).boundingBox())?.height;
  await tab(page, "Changelog").click();
  const panel = dialog(page).getByRole("tabpanel", { name: "Changelog" });
  const versions = panel.locator("ol > li");
  await expect(versions).toHaveCount(13);
  await expect(versions.first()).toContainText("2027-01-10this version");
  // Plain text: the file makes no elements.
  await expect(versions.first().getByRole("listitem")).toHaveText(["Faster moves.", "New <b>levels</b>."]);
  await expect(panel.getByText("this version")).toHaveCount(1);
  await expect(versions.nth(1).getByRole("link", { name: "0.0.12 (new tab)" })).toHaveAttribute(
    "href",
    "https://github.com/dominik-skorka/gomoku-deploy/releases/tag/v0.0.12",
  );
  await expect(row(page, "Python server")).toBeHidden();
  await expect(dialog(page).getByRole("button", { name: "Copy" })).toHaveCount(0);

  // The list scrolls between the tabs and "Close", and the window keeps its size.
  expect((await dialog(page).boundingBox())?.height).toBe(height);
  await versions.last().scrollIntoViewIfNeeded();
  await expect(tab(page, "Changelog")).toBeInViewport();
  await expect(dialog(page).getByRole("button", { name: "Close" })).toBeInViewport();
  expect(await panel.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
});

for (const [locale, mark] of [
  ["en-US", "this version"],
  ["pl-PL", "ta wersja"],
] as const) {
  test.describe(locale, () => {
    test.use({ locale });
    test("about: the changelog starts with the running nightly version, in English", async ({ page }) => {
      const version = "0.5.0-nightly.20261229T2213";
      const nightly = { version, date: "2026-12-29", changes: { en: ["Only in English."] } };
      await serveChangelog(page, { versions: [nightly, ...changelog.versions] });
      await setUp(page, { ...release, version, date: "2026-12-29" });
      await footer(page).getByRole("button").first().click();
      const box = page.getByRole("dialog");
      await box.getByRole("tab", { name: "Changelog" }).click();
      const first = box.getByRole("tabpanel").locator("ol > li").first();
      await expect(first).toContainText(`2026-12-29${mark}Only in English.`);
      await expect(first.getByRole("link")).toHaveAttribute(
        "href",
        `https://github.com/dominik-skorka/gomoku-deploy/releases/tag/v${version}`,
      );
      await expect(box.getByText(mark, { exact: true })).toHaveCount(1);
    });
  });
}

test("about: the tabs by keyboard; every opening starts on the first one", async ({ page }) => {
  await serveChangelog(page);
  await setUp(page);
  await opener(page).click();
  await expect(tab(page, "Overview")).toHaveAttribute("aria-selected", "true");
  await expect(title(page)).toBeFocused();
  await tab(page, "Overview").focus();
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, "Changelog")).toBeFocused();
  await expect(dialog(page).getByRole("tabpanel", { name: "Changelog" })).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(tab(page, "Overview")).toBeFocused();
  await expect(row(page, "Python server")).toBeVisible();

  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await opener(page).click();
  await expect(tab(page, "Overview")).toHaveAttribute("aria-selected", "true");
});

test("about: it opens at its top again after scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 480 });
  await serveChangelog(page);
  await setUp(page);
  await opener(page).click();
  await expect(row(page, "Python server")).toContainText("part of this version");
  const panel = dialog(page).getByRole("tabpanel");
  const scrolled = () => panel.evaluate((e) => e.scrollTop);
  const scrollDown = () => panel.evaluate((e) => e.scrollTo(0, e.scrollHeight));
  await scrollDown();
  expect(await scrolled()).toBeGreaterThan(0);
  await tab(page, "Changelog").click();
  expect(await scrolled()).toBe(0);
  await scrollDown();
  expect(await scrolled()).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await opener(page).click();
  expect(await scrolled()).toBe(0);
  await tab(page, "Changelog").click();
  expect(await scrolled()).toBe(0);
});

test("about: in a low window title and buttons scroll with the content", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 256 });
  await serveChangelog(page);
  await setUp(page);
  await opener(page).click();
  await tab(page, "Changelog").click();
  await expect(title(page)).toBeInViewport();
  await dialog(page).getByText("Faster moves.").scrollIntoViewIfNeeded();
  await dialog(page).evaluate((d) => d.scrollTo(0, d.scrollHeight));
  await expect(title(page)).not.toBeInViewport();
  await expect(dialog(page).getByRole("button", { name: "Close" })).toBeInViewport();
  expect(await dialog(page).evaluate((d) => d.scrollWidth - d.clientWidth)).toBe(0);
});

test("about: without a usable changelog there are no tabs", async ({ page }) => {
  await serveChangelog(page, { versions: [{ version: "0.1.0" }] });
  const answered = page.waitForResponse("**/config/changelog.json");
  await setUp(page);
  await opener(page).click();
  await answered;
  await expect(row(page, "Python server")).toContainText("part of this version");
  await expect(dialog(page).getByRole("tab")).toHaveCount(0);
  await expect(dialog(page).getByRole("tabpanel")).toHaveCount(0);
});

for (const [locale, change, mark] of [
  ["en-US", "Faster moves.", "this version"],
  ["pl-PL", "Szybsze ruchy.", "ta wersja"],
] as const) {
  test.describe(locale, () => {
    test.use({ locale });
    test("about: the changelog fits a narrow phone, in the language of the page", async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 740 });
      await serveChangelog(page);
      await setUp(page);
      await footer(page).getByRole("button").first().click();
      const box = page.getByRole("dialog");
      await box.getByRole("tab", { name: "Changelog" }).click();
      const panel = box.getByRole("tabpanel");
      await expect(panel).toContainText(change);
      await expect(panel).toContainText(mark);
      for (const part of [box, panel]) expect(await part.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
    });
  });
}
