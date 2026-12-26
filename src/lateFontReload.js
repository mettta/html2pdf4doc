// * Reloading the page once when a font that came too late has moved the
// * pages (the option reloadOnLateFont, off by default). After the reload
// * the font usually comes from the cache of the browser, within the limit,
// * and the pages come out right.
// *
// * The page must not reload again and again when the font keeps coming
// * late. So before the reload the library leaves a mark in the session
// * storage of the tab: the address of the page and the time. When the
// * library starts, it takes the mark away at once. A fresh mark for this
// * address means that this run follows its own reload: then the library
// * does not reload again. The mark is taken away also when it is not
// * fresh, so a mark left by a reload that never happened, for example
// * because the tab was closed, does not count later. Without the session
// * storage (blocked by the browser), the page is not reloaded at all.
// *
// * See docs/developer/RESOURCES.md, "After the limit".

const RELOAD_MARK_KEY = 'html2pdf4doc:reloaded-for-late-font';

// * A reload starts the page again within seconds. A mark older than this
// * comes from a reload that did not happen.
const FRESH_MARK_MS = 5 * 60 * 1000;

// * Takes the mark away and tells whether this run follows a reload made by
// * the library for a late font.
export function takeReloadMark(win = window) {
  try {
    const stored = win.sessionStorage.getItem(RELOAD_MARK_KEY);
    win.sessionStorage.removeItem(RELOAD_MARK_KEY);
    if (!stored) return false;
    const mark = JSON.parse(stored);
    return mark.url === win.location.href && win.Date.now() - mark.time < FRESH_MARK_MS;
  } catch (error) {
    return false;
  }
}

// * Leaves the mark and reloads the page. Returns false, and does not
// * reload, when the mark cannot be left.
export function reloadOnce(win = window) {
  try {
    win.sessionStorage.setItem(RELOAD_MARK_KEY, JSON.stringify({ url: win.location.href, time: win.Date.now() }));
  } catch (error) {
    return false;
  }
  win.location.reload();
  return true;
}
