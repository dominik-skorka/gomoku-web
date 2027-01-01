# Project: Gomoku website (`dominik-skorka/gomoku-web`)

## P1. Repository

- Default branch: `main`. Do not rename it.
- Dominik's laptop: Ubuntu LTS, bash-compatible shell.
- The page of the Gomoku website: React, TypeScript, Vite, Tailwind CSS. The engines and the REST API are in `dominik-skorka/gomoku-rs` (Rust); the recording format is defined in `dominik-skorka/gomoku` (Python).
- Follow the versions pinned in `package.json` and `pnpm-lock.yaml`; do not upgrade tooling or the lockfile only because newer releases exist.

| Path | Responsibility |
|---|---|
| `src/game/` | Rules, game state, engine loop, difficulty levels, game files |
| `src/components/` | Board, dialogs, panels |
| `src/api/`, `openapi/v1.json` | API client; the types are generated from a copy of the document of `gomoku-rs`; `fixtures/` holds real replies of its server |
| `src/lib/` | Configuration, texts, status line, theme |
| `public/config/`, `public/locales/` | Servers and levels; texts in English and Polish |
| `e2e/` | Browser tests with a stubbed API, desktop and phone |
| `Dockerfile`, `Caddyfile`, `tools/check_image.sh` | Image that serves the page, and its check |
| `CHANGELOG.md`, `scripts/version.sh` | News of each version; the version of the checkout |
| `docs/WEB_ARCHITECTURE.md` | Architecture and decisions of the page |

The website is run by `dominik-skorka/gomoku-deploy`, which pins a commit of this repository and has its own `config.json` (servers) and `levels-v1.json` (levels, for every client). A shipped level is changed there; the files here are the default and are kept equal for the levels.

Issues of the page that are older than this repository are in `gomoku`. Bare numbers such as `#243` in code that came from there mean its issues; in new text write `gomoku#243`.

### Releases

Skills: `prepare-release`, `publish-release`. The parent issue is dominik-skorka/gomoku-deploy#3.

- Version: `version` in `package.json`; `scripts/version.sh` prints it. CI rejects a change of it in any other PR.
- Image: a release names the image of its commit `X.Y.Z` as well. Images are never replaced or deleted. If a release fails after that, rerun its job on the same commit; after a revert the number is used up.
- Test results: a release has `test-results.zip` with the result of every unit and end-to-end test (JUnit XML) of the run that published it. After that rerun at most the job `release`: a new test run makes another file, and the job then fails.
- First release: 0.1.0.
- The highest matching row decides. Before 1.0.0 an incompatible change raises MINOR; Dominik decides on 1.0.0.

| Raises | Changes |
|---|---|
| MINOR | New feature; changed format of `config.json` or of saved games; an API field the page did not need before |
| PATCH | Fix, look, texts |

## P2. Engineering conventions

- The page keeps the game state and applies the rules (ADR-1). The API stays generic: levels are in a file for every client, whose format gomoku-deploy defines; their names and texts belong to the page (ADR-7).
- The page must work when a server is down (ADR-8).
- A change of the API starts in `gomoku-rs`. Then update `openapi/v1.json` and the types (`README.md`, "API contract"). Never edit `src/api/schema.d.ts` by hand.
- For a new or reshaped screen element, show the intended layout in the plan (screenshot of a prototype or a sketch), with realistic amounts of data, before implementing it.
- Every text shown exists in `en.json` and `pl.json`.
- Files that a user loads and values from `localStorage` are untrusted: check them before use.
- The recording format is shared with both CLIs; describe a change first in `packages/gomoku/docs/RECORDING.md` of `gomoku`.
- Use the smallest coherent change that matches the existing architecture. If a change reveals significant code duplication, point it out and ask before restructuring.

## P3. Checks

```bash
pnpm install --frozen-lockfile
pnpm run gen:api
git diff --exit-code -- src/api/schema.d.ts
pnpm run check
pnpm test
pnpm run build
pnpm exec playwright install --with-deps chromium
pnpm run test:e2e
```

Node: the version in `.github/workflows/ci.yml`; pnpm: `packageManager` in `package.json`. If CI commands change, follow CI.

- Node and pnpm are not installed on Dominik's laptop. Run them in the Playwright image whose tag matches `@playwright/test` in `package.json` (`mcr.microsoft.com/playwright:v<version>-noble`). Verify the exact command before recording it as evidence.
- `PW_CHROMIUM_PATH` names an installed Chromium if Playwright's own cannot be downloaded.
- If Docker, a browser or the network is unavailable, report `NOT RUN` and rely on GitHub Actions.

### CI map

| Workflow | Trigger | Runs |
|---|---|---|
| `ci.yml` | PR, push to `main`, manual | `web`: only a release changes the version (PR), generated types, lint, type check, unit tests, build, end-to-end tests; `image`: builds and checks the container image; on a push to `main` only, after the others: `publish-image` publishes the checked image as `ghcr.io/dominik-skorka/gomoku-web:sha-<commit>`, `release` publishes a merged `chore(release): vX.Y.Z` and skips other commits |
| `vulnerabilities.yml` | PR, push to `main`, daily, manual | Known vulnerabilities of the packages in `pnpm-lock.yaml` and of the image built from the commit, from OSV and from the packages' authors, with the action of `gomoku-deploy`. Not a required check |

Required checks: read them from the live ruleset (`gh api repos/{owner}/{repo}/rulesets`) and `.github/workflows/`; verify them for the exact PR head being merged and for the merge commit.

## P4. Review checklist (in addition to section 6)

- Screenshots of a visible change, on desktop and phone.
- Keyboard use, focus, labels and contrast of new controls.
- Text missing in one language, or written in a component instead of the locale files.
- Old stored data that breaks the page. Do not require backward compatibility (API, config formats, saved games, own levels) before the first official release, unless the issue says so.
- Tests that depend on timing instead of on state.
