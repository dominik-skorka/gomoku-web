# gomoku-web

The browser game: React 19 + Vite 8 + TypeScript + Tailwind CSS 4. It keeps
the game state itself and asks the API (`POST /v1/move`) for engine
moves. Architecture and decisions: [docs/WEB_ARCHITECTURE.md](docs/WEB_ARCHITECTURE.md).

Part of the [Gomoku project](https://github.com/dominik-skorka/gomoku-deploy): start there for
the map of all repositories and the documentation of the whole.

The engines and the REST API are in [gomoku-rs](https://github.com/dominik-skorka/gomoku-rs) (Rust), a port of
[gomoku](https://github.com/dominik-skorka/gomoku) (Python). The whole site
(this page, the server and the proxy) is run by
[gomoku-deploy](https://github.com/dominik-skorka/gomoku-deploy). It starts
the image that this repository's CI published for a pinned commit, so a change
here reaches the website when that commit is moved there.

## Development

```bash
pnpm install
pnpm dev          # http://localhost:5173, proxies /v1 to 127.0.0.1:8001
pnpm test         # unit tests (rules, game state, config, texts, levels)
pnpm test:e2e     # browser tests (Playwright, stubbed API; desktop + phone)
pnpm check        # Biome lint + format check, TypeScript
pnpm build        # static files in dist/
```

| Path                           | What                                                                                   |
| ------------------------------ | -------------------------------------------------------------------------------------- |
| `src/game/`                    | Rules, game state reducer, engine loop, difficulty levels, game files (`recording.ts`) |
| `src/lib/`                     | Runtime config (`config.ts`), texts (`i18n.ts`), status line, theme                    |
| `public/config/config.json`    | API server(s), `idleDefragSeconds` (0 = off), read at start-up                         |
| `public/config/levels-v1.json` | Difficulty levels, a copy of the file in gomoku-deploy, read at start-up               |
| `public/locales/*.json`        | UI texts per language, read at start-up and when the player changes the language       |
| `src/api/`                     | Typed API client; `schema.d.ts` is generated (`pnpm gen:api`)                          |
| `src/components/`              | Board (SVG), dialogs, panels                                                           |
| `src/defrag/`                  | Idle "disk defragmenter" easter egg on the start screen: simulation and its timers     |
| `openapi/v1.json`              | API contract, a copy from `gomoku-rs` (see [API contract](#api-contract))              |

`public/config/*.json` and `public/locales/*.json` are served with the
page and read when it starts, so a deployment can change them without a
rebuild (Docker: mount other files over them, see [Docker](#docker)). The copies in the bundle
are the fallback. The menu with the flag chooses the language and remembers it
in the browser; without a choice the page follows the browser's language. To add
a language, put its texts into `public/locales/<code>.json`, an entry into
`LANGUAGES` in `src/lib/i18n.ts` and its flag into `src/components/Flag.tsx`. Levels can also be tuned per browser from the gear icon, and
"Add level" there makes a named copy of the level on view, to tune, rename or
delete. "Export" turns the changes and the own levels into a `levels-v1.json`; the window
names levels on another server, which that file cannot have.

In Chrome and Edge the player chooses where a game is saved, and loading opens in
that folder. In browsers without these dialogs (Firefox, Safari), and over plain
HTTP, a game is saved as a download.

## The API server

The website uses the server and levels of `config/` in
[gomoku-deploy](https://github.com/dominik-skorka/gomoku-deploy); the files in `public/config/` here are
the default, for development and for a deployment without its own. `config.json` names one
server, on the page's own origin. For development run it in a terminal of its
own:

```bash
cargo run --release -p gomoku-api -- --port 8001  # in gomoku-rs
```

```bash
pnpm dev                                          # here
```

`API_RUST_TARGET` names another address. A `config.json` can list several
servers with this API: see ADR-8 in
[docs/WEB_ARCHITECTURE.md](docs/WEB_ARCHITECTURE.md).

## API contract

`openapi/v1.json` is a copy of the document of
[gomoku-rs](https://github.com/dominik-skorka/gomoku-rs/blob/main/docs/API.md). When the API changes, copy it from a
checkout beside this one, then generate the types:

```bash
cp ../gomoku-rs/crates/gomoku-api/src/openapi.json openapi/v1.json
pnpm gen:api
```

The files in `src/api/fixtures/` are replies of that server, for the tests:
status, headers and body. When their form changes, ask a running server again
instead of editing them.

## Docker

```bash
docker build --build-arg REVISION="$(git rev-parse HEAD)" -t gomoku-web .
docker run --rm -p 127.0.0.1:8081:8080 gomoku-web   # http://localhost:8081
```

The image only serves the page: a game of two humans works, and engines need
a proxy that sends `/v1` to the server. Other levels or
texts are mounted over `/srv/config` and `/srv/locales`, as directories: a
single mounted file keeps its old content after an editor replaces it. The
container runs as user 1000, not as root; that user must be able to read them.
`tools/check_image.sh` checks a built image, as CI does.

Behind a proxy that intercepts TLS, pass its CA certificate to the build:
`docker build --secret id=extra_ca,src=/path/to/ca.pem -t gomoku-web .`

A daily run of the workflow
[Vulnerabilities](https://github.com/dominik-skorka/gomoku-web/actions/workflows/vulnerabilities.yml)
looks for known vulnerabilities in the npm packages, those for development
included, in the database [OSV](https://osv.dev/) and in the advisories that the
authors of the packages publish on GitHub. It fails for every one: take a newer
version of the package. In the image built from the commit it fails for a serious one that has a fix.
`gomoku-deploy` looks at the published image and
[says what to do](https://github.com/dominik-skorka/gomoku-deploy/blob/main/docs/DEPLOYMENT.md#when-the-daily-check-finds-a-vulnerability).

## Releases

The footer of the page shows the version of the website and has a button to
report a problem. "About" there shows the author, and the version and commit of
the page and of each server that it uses. A second tab, "Changelog", shows what changed between the versions of the website, if
the deployment serves that list
([format](docs/WEB_ARCHITECTURE.md#components)).

[CHANGELOG.md](CHANGELOG.md) says what changed in each version. CI publishes a
version as a tag and a [GitHub Release](https://github.com/dominik-skorka/gomoku-web/releases)
when a pull request `chore(release): vX.Y.Z` is merged; no other pull request may
change the version.

CI also publishes the container image of every commit on `main`, once the
other jobs of `ci.yml` have passed, as `ghcr.io/dominik-skorka/gomoku-web:sha-<commit>`. A
release gives that same image its version as a second name.

## Issue numbers

This repository was split off from `gomoku` with its history. Numbers in the
comments and tests that came with it, such as `#243`, mean
[issues of `gomoku`](https://github.com/dominik-skorka/gomoku/issues).

## AI diligence statement

This project is developed with AI assistance. See the
[AI diligence statement of the project](https://github.com/dominik-skorka/gomoku-deploy#ai-diligence-statement).
