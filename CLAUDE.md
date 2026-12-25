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
