"""Starts Chrome for the Python scripts that drive a browser outside the
end-to-end tests: generators, measurements and one-off checks.

The scripts use Chrome for Testing, the same browser as the end-to-end tests
(see test_end2end in tasks.py). The reason is a leak of the Chrome installed
on macOS. At every launch it clones its app bundle into a temporary folder,
so that macOS can still check the running browser after Chrome updates its
files on disk. A browser started by chromedriver leaves its clone behind,
even after a clean quit(), and only the next boot of macOS removes the
clones. Scripts that start a browser many times a day leave tens of thousands
of clones, and their removal can block the boot for a long time.

Chrome for Testing does not update itself and does not make the clones.
SeleniumBase downloads it on the first run.
"""
from seleniumbase import Driver


def start_chrome(window_size=None, page_load_strategy=None, browser_logs=False):
    """Returns a headless Chrome for Testing driven by Selenium.

    window_size: "width,height", for example "1400,1000".
    page_load_strategy: "none" makes get() return at once, without waiting
    for the page to load.
    browser_logs: True makes driver.get_log("browser") return the console
    messages of the page.

    The caller closes the browser with quit(), best in a finally block, so
    that a failed script does not leave the browser running.
    """
    return Driver(
        browser="chrome",
        cft=True,
        headless=True,
        window_size=window_size,
        page_load_strategy=page_load_strategy,
        log_cdp=browser_logs,
    )
