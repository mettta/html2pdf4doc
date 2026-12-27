# Developer notes

Short notes for working on html2pdf4doc. The user-facing overview is in the
root [README.md](../../README.md).

How the layout works, from the code: [LAYOUT.md](LAYOUT.md). It also lists
the other notes in `docs/` and which of them are outdated.

What the library tells, to whom and where (the journal, the issues, the
status panel, the console): [MESSAGES.md](MESSAGES.md).

## Setup

```sh
npm install                       # JS dependencies
pip install -r requirements.txt   # Invoke and the end-to-end test tools
```

The Python tools need Python 3.10 or newer, because the pinned SeleniumBase
does not support older versions. CI uses Python 3.12 and 3.14, so 3.12 is the
safest local choice.

## Build and run

- `npm run build`: production bundle in `dist/bundle.js`, with a
  `/*! Version: x.y.z */` banner.
- `npm run start`: webpack dev server with the pages from `examples/`, for
  example `index.html`, `table.html`, `grid.html`, `strictdoc.html`. The list
  is in `webpack.dev.js`.

The bundle runs in a browser only. Load it with a classic `<script>` tag, not
`type="module"`: it reads its options from `document.currentScript`.

## Tests

- `npm test`: Mocha, all `test/**/*.test.js`. Also `npm run test:unit` and
  `npm run test:integration`.
- `invoke te --headless`: end-to-end tests in `test/end2end` (builds the
  bundle first). Options:
  - `--browser firefox` (default `chrome`, which runs Chrome for Testing;
    SeleniumBase downloads it on the first run)
  - `--focus <name>`: run the tests that match a name
  - `--exit-first`
  - `--parallelize`: run the tests in parallel, with one browser per available
    CPU. CI uses this option.
  - `--headed` to watch the browser
  - `--no-build`: run the tests with the `dist/bundle.js` that is already
    there, for example a bundle of an older commit
- Without a mode flag, the end-to-end tests open a visible browser.
  `--headless2` is an alternate headless backend.
- `invoke test-end2end-random` runs the randomized suite with the same flags.
- Python scripts that drive a browser outside the tests, such as
  `test/performance/measure_long.py`, start it with `start_chrome()` from
  `test/end2end/helpers/browser.py`. It runs Chrome for Testing, like the
  end-to-end tests. On macOS, the installed Chrome leaves a clone of its app
  bundle at every automated launch, and many thousands of clones can block
  the boot of macOS.
- `npm run test_server`: a static server for the repository, by default at
  `http://localhost:8080`. The Mocha browser page is
  `test/unit/examples/test.html`.
- `invoke --list` shows all tasks.

## Performance

- [PROGRESS.md](PROGRESS.md): how the layout reports its progress, what the
  pauses for it cost, and how to measure the time of the layout on long
  documents (`test/performance/`).

## Release a new version

1. Create a branch from an up-to-date `main`, for example `version_0.4.0`.
2. Run `npm version minor` (or `patch`, `major`). It updates `package.json`
   and `package-lock.json`, writes `src/version.js` through the `version`
   script in `package.json`, commits with the message `0.4.0` and creates the
   annotated tag `v0.4.0`.
3. Push the branch and the tag: `git push -u origin version_0.4.0 --follow-tags`.
4. Open a PR "Bump version to 0.4.0" and put the release notes in its
   description. Merge it with a merge commit, not a squash, so that the tag
   stays on a commit in `main`.
5. Optional: create a GitHub Release from the existing tag `v0.4.0`, with the
   same notes.

Notes:

- A GitHub Release needs a tag that is already on GitHub. If the tag exists
  only locally, GitHub creates a new tag on the target branch instead. This
  happened with `v0.2.3`: its tag is on the merge commit, not on the version
  commit.
- Write release notes from the merged PRs since the previous tag, not from the
  commits: `git log --merges --oneline v0.3.0..main`. Group them as upgrade
  notes, new features and fixes. List what changed for the user.

## Commits and pull requests

The title of a commit is `type(scope): statement`.

- `type` says what kind of work it is:
  - `feat`: new behavior;
  - `fix`: wrong behavior made right;
  - `perf`: the same result, faster;
  - `refactor`: the code is reorganized, the behavior stays the same;
  - `docs`: documentation, also the demo pages (`docs(demo)`);
  - `test`: tests and their helpers;
  - `build`: the settings of the bundle build;
  - `ci`: the workflows of GitHub Actions;
  - `chore`: tasks and other tools.
- `scope` is the part of the library, such as `layout`, `media`, `pages`,
  `table`, `grid`, `preprocess`, `issues`, `helpers`, `tasks`. Two parts
  are joined with a comma: `fix(table, grid)`.
- `statement` says what is true of the library after the commit, as a
  plain sentence in lower case with no period: "a shadow host stays
  whole, also with a long text in its slot". It describes the result, not
  the work: not "add", "fix", "make".

The body of a commit starts with the main point: its first paragraph says
what the code does now and why. Then it explains how the code works, in
plain words. Lines are up to 72 characters. It does not name commit
hashes.

A pull request goes to `main` and is merged with a merge commit. Its
title is the statement of its main commit, starting with a capital letter
and without the type. Its description starts with the main point: one or
two sentences that say what the library does after the PR and why. Then
come the sections:

- `## Problem`: what was wrong or missing, and why it matters;
- `## Solution`: how the code solves it (`## Decision` when the PR records
  a decision and changes no behavior);
- `## Testing`: what was checked and how.

## Repository

- GitHub: `mettta/html2pdf4doc`. It was renamed from `mettta/html2pdf`; the
  old URL redirects.
- Python API: `strictdoc-project/html2pdf4doc_python`.
- `.agents/` is a local, git-ignored folder for agent scripts and notes.
