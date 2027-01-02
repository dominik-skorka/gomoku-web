# Changelog

What changes for users of the page, newest version first. A version has a section `## X.Y.Z - YYYY-MM-DD`, written by the pull request that releases it; its text becomes the text of the [GitHub Release](https://github.com/dominik-skorka/gomoku-web/releases). Versions follow [Semantic Versioning](https://semver.org/).

## 0.7.0 - 2027-01-02

Incompatible change for those who run the page:

- The page needs the server [gomoku-rs 0.4.0](https://github.com/dominik-skorka/gomoku-rs/releases/tag/v0.4.0) or later: every request for a move now has the field `win_length`, which older servers refuse ([#106](https://github.com/dominik-skorka/gomoku-web/pull/106)).

New:

- Tic Tac Toe on a 3x3 board, chosen with a switch above the board: for two people or against the computer, at the levels Easy, Medium and Hard. Hard never loses. Each of the two games is kept while the page is open, and a Tic Tac Toe game can be saved and loaded too ([#105](https://github.com/dominik-skorka/gomoku-web/pull/105), [#106](https://github.com/dominik-skorka/gomoku-web/pull/106)).
- A second look of the board, a grid with X and O. The button for the theme now opens the menu "Appearance", with the theme and the look of the board; the wooden board stays the default. Tic Tac Toe always has the grid ([#101](https://github.com/dominik-skorka/gomoku-web/pull/101), [#105](https://github.com/dominik-skorka/gomoku-web/pull/105)).
- The language menu shows flags ([#96](https://github.com/dominik-skorka/gomoku-web/pull/96)).

Changed:

- "Master" in the page's default levels plays with the engine of "Hard" and looks 10 moves ahead. Its hint in "New game" says so. A "Master" changed in the browser keeps its settings, and a website with a `levels-v1.json` of its own keeps its levels ([#99](https://github.com/dominik-skorka/gomoku-web/pull/99)).
- "About" says only "Server" if the page has a single server ([#97](https://github.com/dominik-skorka/gomoku-web/pull/97)).

Internal: rules for contributors ([#94](https://github.com/dominik-skorka/gomoku-web/pull/94), [#98](https://github.com/dominik-skorka/gomoku-web/pull/98)).

## 0.6.0 - 2026-12-31

Incompatible changes for those who run the page:

- The page needs a server with the API of [gomoku-rs 0.3.0](https://github.com/dominik-skorka/gomoku-rs/releases/tag/v0.3.0) or later. It would misread the errors of an older one, and those of the Python server ([#80](https://github.com/dominik-skorka/gomoku-web/pull/80)).
- The page's default configuration has one server, "Rust", on the page's own address: a proxy has to send `/v1` and `/versions` to it, in place of `/api` and `/api-rust` ([#80](https://github.com/dominik-skorka/gomoku-web/pull/80)).
- The difficulty levels come from a file of their own, `/config/levels-v1.json`. `levels` and `defaultLevel` in `config.json` have no effect any more: they belong in the new file, without `api`, because these levels play on the first server of `config.json`. Without the file, or with an invalid one, the page plays its built-in levels, which are the same as in 0.5.0 ([#87](https://github.com/dominik-skorka/gomoku-web/pull/87)).

Changed:

- "Export" in the level settings saves a `levels-v1.json` instead of a `config.json`. If a level plays on another server than the first one, the window says that it was left out ([#87](https://github.com/dominik-skorka/gomoku-web/pull/87)).

Internal: a release has the file `test-results.zip` with the result of every test ([#82](https://github.com/dominik-skorka/gomoku-web/pull/82)); an update of the development dependency `https-proxy-agent` because of a known vulnerability ([#89](https://github.com/dominik-skorka/gomoku-web/pull/89)).

## 0.5.0 - 2026-12-31

New:

- "Save game" asks for the folder and the name of the file, and "Load game" opens in the folder that was used last. This needs Chrome or Edge, and HTTPS or localhost; elsewhere, as in Safari and Firefox, the game is downloaded as before ([#78](https://github.com/dominik-skorka/gomoku-web/pull/78)).

Changed:

- "Medium" in the page's default configuration is easier: it looks one move ahead instead of two. Its hint in "New game" says so. A website with a `config.json` of its own keeps its levels ([#85](https://github.com/dominik-skorka/gomoku-web/pull/85)).

Fixed:

- Buttons and options under the mouse are highlighted, also in dialogs and in the list of moves ([#75](https://github.com/dominik-skorka/gomoku-web/pull/75)).
- With the theme "System" on a dark device the clock that does not run, the error texts and the red buttons have the colours of "Dark" ([#77](https://github.com/dominik-skorka/gomoku-web/pull/77)).

"About" also knows the snapshot versions of the website, which are made for tests ([#68](https://github.com/dominik-skorka/gomoku-web/pull/68)).

Internal: an update of pnpm because of a known vulnerability ([#83](https://github.com/dominik-skorka/gomoku-web/pull/83)).

## 0.4.0 - 2026-12-31

New:

- At the end of a game a window says who won and how, and who played whom, with the buttons "Rematch" (the same game with the colours swapped), "New game" and "Show board". A loaded game opens no window ([#63](https://github.com/dominik-skorka/gomoku-web/pull/63), [#69](https://github.com/dominik-skorka/gomoku-web/pull/69)).
- A menu with a globe in the header changes the language: "As in the browser", English or Polski. A game in progress goes on, and the browser remembers the choice ([#64](https://github.com/dominik-skorka/gomoku-web/pull/64), [#69](https://github.com/dominik-skorka/gomoku-web/pull/69)).

Changed:

- Without a choice the page takes the first language of the browser that it has, not only the very first one: a browser with German, then Polish, now gets Polish ([#64](https://github.com/dominik-skorka/gomoku-web/pull/64)).

Fixed:

- The page brings its own icon for the home screen of an iPhone. An icon that is already there has to be removed and added again ([#72](https://github.com/dominik-skorka/gomoku-web/pull/72)).
- An Enter or Space that is held down on the board plays only once ([#63](https://github.com/dominik-skorka/gomoku-web/pull/63)).

## 0.3.0 - 2026-12-30

New:

- "About" has a second tab, "Changelog", with the changes of each version of the website, if the website serves the file `/config/changelog.json` ([#41](https://github.com/dominik-skorka/gomoku-web/pull/41)).
- Before the first game a click or tap on the board opens "New game" ([#54](https://github.com/dominik-skorka/gomoku-web/pull/54)).
- The footer shows the version of the whole website, with a link to its release. Without the website's manifest it shows the version and commit of the page ([#37](https://github.com/dominik-skorka/gomoku-web/pull/37), [#58](https://github.com/dominik-skorka/gomoku-web/pull/58)).

Changed:

- In "Difficulty levels" the parameters of the engine are folded into "Advanced", which also counts the changed ones ([#56](https://github.com/dominik-skorka/gomoku-web/pull/56)).
- "Report a problem" opens a window of its own instead of "About" ([#58](https://github.com/dominik-skorka/gomoku-web/pull/58)).
- The bar of a computer player shows "Computer" and the level, or only the level where there is no room for both. The algorithm and the server are in "Difficulty levels" ([#47](https://github.com/dominik-skorka/gomoku-web/pull/47)).
- "Delete level" is red ([#58](https://github.com/dominik-skorka/gomoku-web/pull/58)).

Fixed:

- "New game" and "Resign the game?" open with the focus on their title, so Safari no longer draws a second frame around an option. Enter no longer resigns the game right after the question opens ([#43](https://github.com/dominik-skorka/gomoku-web/pull/43), [#45](https://github.com/dominik-skorka/gomoku-web/pull/45)).

"About" also knows the nightly test versions of the website ([#49](https://github.com/dominik-skorka/gomoku-web/pull/49), [#52](https://github.com/dominik-skorka/gomoku-web/pull/52)).

Internal: updates of two development packages, the daily check for known vulnerabilities, and documents ([#33](https://github.com/dominik-skorka/gomoku-web/pull/33), [#35](https://github.com/dominik-skorka/gomoku-web/pull/35), [#38](https://github.com/dominik-skorka/gomoku-web/pull/38), [#39](https://github.com/dominik-skorka/gomoku-web/pull/39), [#50](https://github.com/dominik-skorka/gomoku-web/pull/50)).

## 0.2.0 - 2026-12-26

New:

- "Report a problem" in the footer opens "About" at a button to a form on GitHub, with the versions of the website and your browser already filled in. The page itself sends nothing. Reports are public and need a GitHub account ([#31](https://github.com/dominik-skorka/gomoku-web/pull/31)).
- The author, with a link to the LinkedIn profile, in the footer and in "About" ([#31](https://github.com/dominik-skorka/gomoku-web/pull/31)).

Changed:

- "About" in the footer opens the versions; the footer no longer shows the version itself ([#31](https://github.com/dominik-skorka/gomoku-web/pull/31)).

The author and the address of the form are part of the page, also in a copy that you host yourself.

Internal: a link to the whole project in the README ([#28](https://github.com/dominik-skorka/gomoku-web/pull/28)).

## 0.1.1 - 2026-12-25

- A dialog that is closed and opened again quickly stays open: "About", the level settings, a new game and resigning ([#20](https://github.com/dominik-skorka/gomoku-web/pull/20), [#22](https://github.com/dominik-skorka/gomoku-web/pull/22)).
- The container runs as user 1000 instead of root, with the current updates of its system packages. Files that you mount into it, such as a `config.json` of your own, must be readable by that user ([#26](https://github.com/dominik-skorka/gomoku-web/pull/26)).

Internal: a weekly check for known vulnerabilities in the packages, and rules for contributors ([#26](https://github.com/dominik-skorka/gomoku-web/pull/26), [#18](https://github.com/dominik-skorka/gomoku-web/pull/18), [#24](https://github.com/dominik-skorka/gomoku-web/pull/24)).

## 0.1.0 - 2026-12-24

The first release of the page. In the browser, on a phone, tablet or computer, in English and Polish, it offers:

- a game in which each side is a human or the computer, with undo and hints;
- the levels of `config.json`, and levels of your own with the settings that the servers offer; "Export" writes them as such a file;
- engines from several servers with the same REST API, each level on one of them;
- saving, loading and replaying a game, and playing it on. The files are those of `gomoku play --record`;
- a notice when the server has a newer page; it never reloads by itself;
- "About", behind the version in the footer: which version of each component is running, compared with the manifest of the website.

The page is a container image for `linux/amd64` that serves static files. Engines need the servers of [gomoku](https://github.com/dominik-skorka/gomoku) or [gomoku-rs](https://github.com/dominik-skorka/gomoku-rs); [gomoku-deploy](https://github.com/dominik-skorka/gomoku-deploy) runs them together.
