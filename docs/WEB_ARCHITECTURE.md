# Web architecture

How the page of the Gomoku website is built.  The server it asks for moves
is in [gomoku-rs](https://github.com/dominik-skorka/gomoku-rs) (Rust).  How all parts
run together (containers, edge proxy, operating, and the decisions ADR-3,
ADR-5 and ADR-6) is described in
[ARCHITECTURE.md of gomoku-deploy](https://github.com/dominik-skorka/gomoku-deploy/blob/main/docs/ARCHITECTURE.md).

## Goals

| Goal | How it is met |
|---|---|
| Replaceable alone | The page is one image, built, upgraded and restarted without the server |
| Survives failures | The game is in the browser, so a server can restart during it; one that is down only hides its engines |
| Modern look on phone, tablet and laptop | React SPA, responsive layout, SVG board, light/dark theme |
| Versioned | The version of the website in the footer; `package.json` version and Git commit in `/version.json`; "About" shows every component |
| Observable | `/healthz` in the container |

## Components

```mermaid
flowchart LR
  subgraph Browser
    UI["React SPA<br/>game state + rules"]
  end
  subgraph Host["docker compose"]
    E["edge<br/>Caddy: TLS, routing,<br/>load balancing"]
    W["web<br/>Caddy: static files"]
    R["api-rust #1<br/>gomoku-rs: axum + brains"]
    R2["api-rust #N"]
    H["autoheal"]
  end
  UI -- "HTTPS /" --> E
  UI -- "HTTPS /v1/move" --> E
  E -- "/*" --> W
  E -- "/v1/*" --> R
  E -.-> R2
  H -. "restart if unhealthy" .-> R
  H -.-> W
```

The page is a React 19 single-page application (Vite 8, TypeScript 6,
Tailwind CSS 4, Motion), built once into static files that Caddy serves in
the image `gomoku-web`.  It names the same build in "About" and in
`GET /version.json`: the version of `package.json` and the Git commit.

An open page goes on running the code it was loaded with.  So it asks for
`/version.json` when its tab becomes visible and every 5 minutes while it is
(`src/lib/version.ts`), and compares `entry`, the main script of the build on
the server, with its own.  The script's name holds a hash of the code; the
commit would not do, because it can be `unknown` or the same for two local
builds.  If they differ, a notice offers to refresh.  The page never reloads
by itself: that would lose the game, which it does not keep.  Changes of
`config.json`, the levels or the texts alone do not count as a new version.

The footer opens "About" (`src/components/AboutDialog.tsx`,
`src/lib/about.ts`): the author, the version of the website, and the version
and commit of the page and of each server in `config.json`.  It joins two
sources (`src/lib/useVersions.ts`), each asked whenever the dialog opens:

- **What runs.** The page knows its own build.  A server says it in `engine`
  of `GET /v1/brains/{name}/settings`; the page asks for the first brain that
  `GET /v1/brains` lists.  A server that is
  down (no answer in 10 s, or a 5xx) and one that does not say what it is
  each have a row that says so.
- **What should run.** `/config/release.json`, the manifest of the website,
  which gomoku-deploy owns and serves.  The page reads these fields:

```json
{
  "version": "0.1.0-beta.1",
  "date": "2027-01-10",
  "components": {
    "gomoku-rs": { "version": "0.1.0", "commits_after": 12, "revision": "<40 characters>" }
  }
}
```

`version` may end in `-dev`, and `date` is `null`, between releases.  A
nightly version ends in `-nightly.`, its day and its time in Warsaw,
`0.5.0-nightly.20261229T2213`; the time may be missing.  A
snapshot version, made on demand, is `0.6.0-snapshot.20261229T1005`.  A
component has the name that its server gives in `engine`, and version
`0.0.0` before its first release.  "0.1.0 +12" is twelve commits after
0.1.0.  Components are compared by commit, because a development
build does not know how far it is from a release.  The page has only the first 12
characters of its own commit, so a shorter commit than that counts as
different.  A missing manifest is answered with the page itself; that, or a
file that does not have these fields, counts as no manifest, and "About"
shows only what runs.

The footer shows the version of the manifest, which leads to its release; it
asks once, when the page loads.  Without a manifest it shows the version and
commit of the page.

A second tab, "Changelog", shows what changed between the versions of the
website (`src/lib/changelog.ts`).  Its source is `/config/changelog.json`,
which gomoku-deploy owns and serves too, so the list ends at the deployed
version.  The texts are short, for players, and plain text:

```json
{
  "versions": [
    {
      "version": "0.2.0",
      "date": "2027-01-10",
      "changes": { "en": ["What is new."], "pl": ["Co nowego."] }
    }
  ]
}
```

The newest version comes first; the page keeps the order.  Each number leads
to its release on GitHub, and the version of the manifest is marked.  English
stands in for a missing language; the entry of a nightly or snapshot version
has only English.  Without the file, or with one that does not
have these fields, "About" has no tabs.

A problem is reported on GitHub, in the form
`.github/ISSUE_TEMPLATE/problem.yml` of gomoku-deploy.  The footer opens a
small window (`src/components/ReportDialog.tsx`) that says that a report is
public.  It only links to the form, with the text that "Copy" gives and the browser's user agent in the
parameters `versions` and `browser`; until everything has answered, the text
has what is known by then.  GitHub fills in the fields that have these
ids.  The name of the file and the two ids are the contract between the two
repositories.  Nothing is sent before the user sends the form.

Until the first game starts, a click or tap on the board, or Enter or Space
on it, opens "New game", as the button does; otherwise the page would seem to
hang ([#53](https://github.com/dominik-skorka/gomoku-web/issues/53)).

The start screen has an easter egg ([gomoku#120](https://github.com/dominik-skorka/gomoku/issues/120)): left idle for
`idleDefragSeconds` (config.json, default 30, `0` = off), the board turns
into a disk being defragmented, inspired by the Windows 95/98
defragmenter but in the site's own style ([gomoku#122](https://github.com/dominik-skorka/gomoku/issues/122)). It lives in
`src/defrag/`: a pure, seedable simulation (`defrag.ts`) and its timers
(`useDefrag.ts`). Board only paints its colours (the `paint` prop). The
simulation never touches the game state, so it cannot reach the grid, the
move list or the engine. Starting a new game removes it.

## A move, end to end

```mermaid
sequenceDiagram
  participant U as Player
  participant B as Browser (React)
  participant E as edge (Caddy)
  participant A as api replica
  U->>B: taps a point
  B->>B: place stone, check five-in-a-row
  B->>E: POST /v1/move {board, side_to_move, brain}
  E->>A: POST /v1/move (least-connections replica)
  A->>A: brain.get_move() in a worker thread
  A-->>E: 200 {move, settings, engine} + X-Request-ID, API-Version
  E-->>B: 200
  B->>B: place engine stone, check for a win
```

## Decisions

### ADR-1: Game state lives in the browser

**Decision.** The browser holds the board, applies the rules (`src/game/`)
and sends the whole position to the stateless `POST /v1/move`.  The
stateful `/v1/games` sessions stay in the API for other clients but the
website does not use them.

**Why.** Sessions are kept in one process's memory: a restart loses every
game and a second replica cannot see the first one's games (sticky sessions
or Redis would be needed).  Stateless calls make every replica equivalent,
so replicas can be added, killed or upgraded mid-game without a player
noticing.  The cost is a second copy of the win rule (about 30 lines of
TypeScript, unit-tested against the same cases as `gomoku.rules`).

**Revisit when** accounts, saved games or multiplayer arrive: then
sessions move to a shared store (Redis/Valkey) behind the existing API.

### ADR-1a: Each colour is a human or an engine

**Decision.** Game settings name a player kind per colour (`black`,
`white`: `human` or `engine` at a difficulty preset).  Human vs engine,
human vs human (one device, taking turns) and engine vs engine all follow
from that one model; the engine loop simply asks `POST /v1/move` whenever
an engine plays the side to move.

**Engine vs engine** plays itself, with pause, single step and a delay
between moves (none, 0.5 s, 1.5 s) so a game can be followed.  When the
API rate-limits a fast game (`429`), the client waits for `Retry-After`
and retries by itself.

**Resign** ends the game for the human whose turn it is (in human vs
human: the side to move), after a confirmation, and cannot be undone.
**Move navigation** (⏮ first move, ◀ ▶, ⏭ latest; under the board on phones and tablets, above the move list on desktop; Home / ← / → / End, or a click in the move
list) only *shows* earlier positions: the game, an engine thinking in the
background included, goes on, and ⏭ catches up with it.  Playing from an
earlier position is what Undo is for; it is offered only on the latest
position (⏭ first), so it is always clear which moves it takes back.

**Two games in one page** ([#103](https://github.com/dominik-skorka/gomoku-web/issues/103)):
gomoku, and tic-tac-toe on 3×3 with three in a row (`src/game/modes.ts`).  Two
radio buttons above the board switch between them
(`src/components/ModeSwitch.tsx`); the last one is kept in the browser
(`gomoku.mode`).  `src/game/games.ts` holds one game per mode, each in the
reducer of `state.ts`, and the mode on view:

- A hidden game stands still.  Its turn starts later by the time it was
  hidden, so nobody's clock counts that time.  The request of its engine is
  given up, and asked again when the game is back on view, but not before a server
  that limits requests allows it.
- Game numbers are unique over both modes, so a late reply or hint reaches no
  other game.
- The position on view, the pause of two engines and what "New game" offers
  are kept per mode, while the page is open.
- The result window opens once for each end of a game, not again on return.
- Tic-tac-toe has no choice of the board size and no easter egg.

Each colour of tic-tac-toe is a human or an engine, as in gomoku.  The engine is
`tictactoe` of gomoku-rs, at one of its three levels (`TIC_TAC_TOE_LEVELS` in
`src/game/levels.ts`).  These belong to the page: `levels-v1.json` and the window
"Difficulty levels" are about gomoku, so that window does not offer this engine.
Their ids (`tictactoe-hard`) differ from those of gomoku, so the id in a side's
settings says enough.  A new game is against Medium, because nobody can beat
Hard; the hint asks Hard.

**Two looks of the board** ([#100](https://github.com/dominik-skorka/gomoku-web/issues/100)):
wood with stones on the intersections (the default), and a grid with X and O
in its cells.  The choice (`src/lib/boardLook.ts`) is kept in the browser, and
changes only the drawing and the names of the sides: in the grid X is Black,
who moves first, and O is White.  Tic-tac-toe is always drawn as the grid (`fixBoardLook`); the
choice stays for gomoku, and the menu says so.  The rules, the requests to the server and
the saved games know nothing of it.  `src/lib/boardGeometry.ts` says where the
lines and cells are; a press counts anywhere in a cell of the grid, but only
near an intersection on wood.  The colours are tokens in `src/index.css`;
X and O keep a contrast of at least 3:1 to every cell they can stand on
(`boardLook.test.ts`).

**The menu with the sun, moon or screen** chooses the theme and the look of the
board.  It and the language menu share `src/components/Menu.tsx`.

**Player bars** frame the board chess-style: White above, Black below,
each with an avatar frame (a placeholder until avatars exist), the
player's name, what they are doing (thinking, paused, an API error with
Retry, the result) and a clock.  The clock counts the time a player has
spent in the game, chess-style: a human's from the start of each turn,
an engine's only while its request is in flight, so pauses and errors do
not count.  Undo takes the time of the undone moves back.  An engine is
named by its kind and level, "Computer · Master"; if both do not fit in the
line, only the level is shown, because the avatar shows the kind too.

**The end of a game** opens a window (`src/components/ResultDialog.tsx`):
who won and how, who played whom, and what to do next.  **Rematch** starts
the same game with the colours swapped; it does not change what "New game"
offers.  The window comes 0.8 s after the last move, so that the winning line
is seen first, and waits for another dialog to close.  A loaded game opens
none.  Screen readers hear the result from the status line
(`data-testid="game-status"`), so the window is only called "Game over"; if
another dialog hid that line when the game ended, the result describes the
window.  The browser check of `gomoku-deploy` reads that line too.

**Saving and loading** (`src/game/recording.ts`) use the recording
format of the CLIs
([RECORDING.md](https://github.com/dominik-skorka/gomoku/blob/master/packages/gomoku/docs/RECORDING.md)), so a file goes both
ways: `gomoku playback` shows a game saved here, and the page shows one
recorded by the Python or the Rust CLI.  Both happen in the browser; no
file reaches a server.  A game can be saved at any moment, but loaded only
while none is being played, so loading never costs a game in progress.
The board of the file decides the mode: 3×3 is tic-tac-toe, 5×5 to 25×25
gomoku, and loading shows that mode.  If a game is being played there, the
page says so and loads nothing.  The file is untrusted: its size, structure, every move and the result are
checked against the rules before the game on screen is replaced.

Where the browser has the dialogs of the
[File System Access API](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API)
(Chrome and Edge, over HTTPS or on localhost), the player chooses the folder
and the name, and loading opens in the folder used last: both dialogs have
the same `id`, by which the browser, not the page, remembers it
(`src/lib/gameFile.ts`).  Cancelling changes nothing.  Elsewhere (Firefox,
Safari, plain HTTP), or if the browser refuses the dialog, a game is
downloaded and loaded with a file input; it is also downloaded if the chosen
file cannot be written.

A file also says what played, because a level's name or its changes mean
nothing once the engines have moved on.  Each reply to a move carries every
setting it was played with and the server's build (`settings`, `engine`):
only the server knows them after its defaults and its time cap.  The reducer
keeps them with the move, so a level edited during the game, a server
updated or "Play on" with other players leaves the earlier moves as they
were, and saving asks no server.  A server that does not send them still
plays; the file then has `engine: null`.

A loaded game lives in the same reducer, marked as a replay: nobody is to
move, no engine is asked and no clock runs, while the board, the move list
and the navigation work as in any game.  It opens at its first move and
shows the result at the last one.  If it is not over, **Play on** asks who
plays each colour and turns it into an ordinary game from its last move.
Only games of five in a row and tic-tac-toe can be played on: the engines
play no other.  A request for a move names the game in `win_length`.

**Playing on with an engine of the file** (`src/game/fit.ts`).  The
dialog offers "As in the file", and asks the servers about it when it opens.
The engine is the same if its program (`engine.name`) and its name are.  Of
several servers of that program one with the file's commit is taken, else the
one the file names, else the first; of several with that commit, the one the
file names.  A server that hangs is waited for 5 s at most.  The one taken is asked with
`POST /v1/brains/{name}/settings` whether it can play with the file's
settings, so the page repeats no rule of any engine:

| Answer | What the dialog does |
|---|---|
| All settings accepted, same commit | "As in the file" is chosen |
| All accepted, another commit or one not known exactly | The same, with a note that the engine may have changed.  The commit changes with every merge, so requiring the same would leave no old file to play on |
| Settings the file lacks, or values the server limits (its time cap) | The same, and the note lists them with the server's values |
| A setting is unknown or its value not allowed (`invalid_brain_overrides`); no server has the engine (`unknown_brain`) | The note says which; the user chooses a level |
| The file does not hold all settings (`engine` is `null`) | The same |
| A server does not answer, or answers with another error | Retry, or a level |

Settings are taken whole or not at all, and no level stands in for the
engine silently: Start waits for a choice.  From then on the engine plays
like a level that is in no list (`SideSettings.file`), with the settings the
server answered.  If the server refuses a move all the same, because it was
updated since, the player's bar offers to choose another player.

### ADR-7: The web UI owns its configuration; the API stays generic

**Decision.** The servers that the page asks and every text it shows belong to
the web UI, not to the API or `gomoku.toml`.  What a difficulty level is, which
engine and parameters it uses, belongs to the website as a whole, because apps
for phones offer the same levels
([gomoku-deploy#94](https://github.com/dominik-skorka/gomoku-deploy/issues/94)).  All of it lives in files
that the page reads at start-up:

| File (repository) | Served at | Holds |
|---|---|---|
| `public/config/config.json` | `/config/config.json` | `apiBase` or `apis[]` (ADR-8), `idleDefragSeconds` |
| `public/config/levels-v1.json`, a copy of the file in gomoku-deploy | `/config/levels-v1.json` | `defaultLevel`, `levels[]`: `id`, `label`, `brain`, `overrides`, `typicalSeconds` (`label`, `overrides` and `typicalSeconds` are optional).  The format is defined in gomoku-deploy; fields that the page does not know are ignored |
| `public/locales/en.json`, `pl.json` | `/locales/<lang>.json` | All UI texts; level names under `levels.<id>`, for levels without a `label` |

**Language.** The menu with the flag chooses the language; the choice is kept
in the browser (`gomoku.lang`).  Without one, or after "As in the browser", the
page takes the first language of the browser that it has, else English.
In the open menu the entry with the focus is highlighted; the mouse moves the
focus, as the arrow keys do.
`LANGUAGES` in `src/lib/i18n.ts` lists the languages; a new one is an entry
there, a file in `public/locales/` and a flag in `src/components/Flag.tsx`
(decoration only, hidden from screen readers).  A change reads the file, replaces the
texts and renders the page again without a reload, so a game, its clocks and a
request to an engine go on.  If the file cannot be read, nothing changes and
the menu says so; closing the menu while the file is read gives the change up.  For this a component reads `t` while it renders: a state
keeps the reason for a note, not its text.

The API only receives what it always accepted: a `brain` name and
`brain_overrides`.  The level editor (gear icon) builds its form from the
engines' settings schemas (`GET /v1/brains`), so a new engine parameter
appears there without a web change.  Each field shows the value a move
uses: the level's override, or what the server plays with
(`GET /v1/brains/{name}/settings`: the `gomoku.toml` alias, the brain's
defaults and the server's time cap; generic engine information, no
client concepts).  Values that differ from the server's (the defaults) are
highlighted, with the default beside them and a button back to it; a
value equal to the default is not stored as an override.  Explanations
from the schema sit in (i) tooltips (hover, focus, or tap on touch).

The parameters are for advanced users, so they are folded in the section
"Advanced" each time the window opens; the algorithm stays in view.  The
section's title tells how many values differ from the server's, nested ones
included, so that a folded change is noticed.

Nested settings (e.g. `threats.own.split_fours`, the `fallback` alpha-beta
tuning of the threat brain) are collapsible groups.  The API merges
`brain_overrides` one level deep, so a change inside a group sends the
whole top-level group: the server's values with the change applied
(sending only the changed key would reset the group's other values to
their schema defaults).  A group back at the server's values is no
longer overridden.

**Why.** The engine and its API serve any client; client concepts (levels,
their names in several languages) would make them specific to this one.
Reading the files at run time means changing a level or a text needs an
edit and a browser refresh, not a rebuild.

**Layers.**  Levels in use = the levels of `levels-v1.json`, with this browser's
changes from the level editor on top, then the player's own levels (both in
localStorage).  "Restore" drops the changes; "Export" downloads the levels in
use as a `levels-v1.json`, to make them everyone's default.  That file names no
server, so a level on another server than the first is left out, a changed
shipped level then is as shipped, and the window says which.  Settings shared
across devices wait for user accounts.

**Own levels ([gomoku#251](https://github.com/dominik-skorka/gomoku/issues/251)).**  "Add level" copies the level on view: server, engine
and parameters.  Only own levels can be renamed and deleted.

- They are stored apart from the changes, in `gomoku.ownLevels` (a list of
  `id`, `label`, `api`, `brain`, `overrides`), so `levels-v1.json` stays the base
  of the shipped levels, and "Restore all" never deletes an own level.
- The `id` is generated and never shown: a rename keeps saved games' choices.
  The `label` is shown as typed in every language; it has 1-24 characters and
  differs from the other levels' names (hidden ones too), ignoring case.
- The New game dialog has a drop-down list of the levels for each colour, so
  their number does not change its size.  An own level's think time is unknown:
  the list names its engine (and its server, if there are several) instead.
- A deleted level's place, in a running game or a saved choice, is taken by
  the default level.
- An own level on a server that `config.json` no longer lists is hidden but
  kept.  One whose `id` is in `levels-v1.json`, because an exported file was
  deployed, gives way to the level there.
- Each save starts from what is stored, and other tabs follow it (`storage`
  event), so two tabs do not overwrite each other's levels.  A save that
  fails (storage full) stays on its page and goes with the next one that
  works.  The changes to the shipped levels are saved the same way.

**Safety nets.**  A missing or invalid `config.json` or `levels-v1.json`
falls back to its copy built into the bundle, each alone (the console says what
is wrong); a locale
file with missing keys is filled from the bundled English; a level
without a `label` and without a translation shows its id.  Parameters
without an override are not sent, so the server's own settings apply
(they may differ from the schema defaults, e.g. `vcf_depth` in
`gomoku.toml`, which is why the editor asks the server rather than
showing schema defaults).  Settings that name server files
(`opening_book`) are never offered: the API leaves them out of the
schemas and the effective settings (see below).

**Server-only settings.**  `brain_overrides` are merged into the settings a
brain is built from, so a free-form file path there would let any client
make the server probe and parse arbitrary files ([gomoku#113](https://github.com/dominik-skorka/gomoku/issues/113)).  Settings marked
`SERVER_ONLY` (`gomoku.settings`; today `opening_book`, also inside the
threat brain's `fallback`, and any plug-in setting marked the same way)
therefore keep the value the server resolved from `gomoku.toml` or the
defaults: an override repeating it is accepted (the web sends whole
nested groups), one changing it is a 422 `invalid_brain_overrides` naming
the setting, checked before the brain and its file access are built.  The
API does not publish them, so clients never learn the server's paths.

### ADR-8: Several API servers, chosen per level

**Context.** The Rust port ([gomoku-rs](https://github.com/dominik-skorka/gomoku-rs))
served the same `v1` API as the Python server.  Players should be able to pick
engines from both, also against each other in one game
([gomoku#242](https://github.com/dominik-skorka/gomoku/issues/242)).  Since then the website has only
the Rust server ([gomoku-deploy#97](https://github.com/dominik-skorka/gomoku-deploy/issues/97)), and
the shipped `config.json` lists only that one; the page can still use several.

**Decision.** `config.json` may list several servers in `apis` instead of
the one `apiBase`:

```json
{
  "apis": [
    { "id": "rust", "label": "Rust", "base": "/" },
    { "id": "other", "label": "Other", "base": "/other" }
  ]
}
```

`base` is what stands before `/v1`; `/` is the page's own origin.  The shipped
levels play on the first server, because their file is for every client and
knows no servers.  A player's own or changed level names its server in `api`.

The level editor groups the algorithms by server and reads schemas and
values from the level's own server.  Every move goes to the server of the
level that plays; the game state is in the browser (ADR-1), so the servers
need not know about each other.  The player bars do not name the engine and
its server: there is no room on a phone
([gomoku-web#46](https://github.com/dominik-skorka/gomoku-web/issues/46)).
With one server nothing looks different.

**Alternatives.**

| Option | Why not |
|---|---|
| Choose the server per colour in the New game dialog | A level edited for one server may not exist on the other, and its parameters would be edited against one server's defaults |
| A gateway that merges both servers' engines into one list | A new service, and engine names would need a prefix that the API does not know |
| Fall back to the other server when one is down | The game would continue with another engine unnoticed |

**Consequences.**

- A duel of the same engine needs two levels, one on each server.
- A server that is down only hides its own engines; a level on it keeps its
  server and shows the error with Retry.
- Choosing another engine or server clears the level's parameters, because
  defaults and ranges may differ.
- A change made in the page is saved with its server, so reordering `apis`
  does not move it.  One saved under `apiBase` names none and plays on the
  first server.  A change for a server that `config.json` no longer lists is
  ignored.
- Every server has to follow the contract of gomoku-rs (ADR-4).

**Validation.** `e2e/game.spec.ts` ("several servers"): a stub per
server, each with its own values; `config.test.ts`, `shippedLevels.test.ts` and
`levels.test.ts` for the files and saved changes.

### ADR-2: A static SPA, not a server-rendered framework

**Decision.** React + Vite, built to static files.  No Next.js/SSR.

**Why.** A game behind a board has nothing to render on the server and no
SEO beyond one page.  Static files need no Node process in production,
cache perfectly (hashed bundles are immutable), and roll back by switching
an image tag.  React was chosen over Svelte for the size of its ecosystem.

### ADR-4: TypeScript types generated from OpenAPI

**Decision.** `openapi/v1.json` is a copy of the OpenAPI document of
[gomoku-rs](https://github.com/dominik-skorka/gomoku-rs), whose tests compare it with the server, and
`src/api/schema.d.ts` is generated from it.  CI fails if the types are stale.

**Why.** An incompatible API change then breaks the build of the page, not
the game in production.  Clients for phones are generated from the same
document, so the page is the first to notice what is wrong with it.

**Errors.**  An error of the server has a `code` for programs
(`application/problem+json`), and the page goes by that (`problemOf` in
`src/api/client.ts`).  A proxy in front of the server answers in its own form:
without a `code`, or with one that the page does not know, the status decides.
So a 404 means "this server lacks the engine" only with `unknown_brain`.

**Limit.** `openapi/v1.json` is updated by hand.  CI of
[gomoku-deploy](https://github.com/dominik-skorka/gomoku-deploy) compares it
with the running server (`scripts/check_contract.sh`).
