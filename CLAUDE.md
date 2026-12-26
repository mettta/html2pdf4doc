# Notes for Claude Code

## Starting a browser from Python

Start a browser only with `start_chrome()` from
`test/end2end/helpers/browser.py`. This applies to every script, including a
one-off check that runs once. Do not call `webdriver.Chrome()` or start the
installed Chrome in any other way.

On macOS, the installed Chrome leaves a clone of its app bundle in a
temporary folder at every automated launch, and only the next boot of macOS
removes the clones. Scripts that start a browser many times a day leave tens
of thousands of clones, and their removal can block the boot for a long time.
`start_chrome()` runs Chrome for Testing, which does not make the clones. The
end-to-end tests use the same browser.

## Checking that a new test fails on the old code

A new test must fail without the change it guards, or it does not show
that the change works. Check this for every new end-to-end test:

1. Build `dist/bundle.js` at the commit before the change, in a git
   worktree, so that the working tree stays as it is.
2. Copy that bundle to `dist/bundle.js`.
3. Run the test with `invoke te --no-build`.
4. Build the bundle again from the working tree (`npm run build`).

`invoke te` without `--no-build` builds `dist/bundle.js` from the working
tree before it runs the tests. Then a bundle of an older commit in `dist/`
is replaced before the tests start, and the test runs with the new code:
such a check shows nothing.
