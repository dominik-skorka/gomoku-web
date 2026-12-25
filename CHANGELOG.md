# Changelog

What changes for users of the page, newest version first. A version has a section `## X.Y.Z - YYYY-MM-DD`, written by the pull request that releases it; its text becomes the text of the [GitHub Release](https://github.com/dominik-skorka/gomoku-web/releases). Versions follow [Semantic Versioning](https://semver.org/).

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
