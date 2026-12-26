import { expect } from 'chai';
import { reloadOnce, takeReloadMark } from '../../src/lateFontReload.js';

// * The page is reloaded once for a late font, and a mark in the session
// * storage keeps it from reloading again (see lateFontReload.js). The
// * window here has only what the code uses: the session storage, the
// * address with a reload, and the clock.
function makeWindow({ href = 'file:///doc.html', now = 1000000, storageWorks = true } = {}) {
  const items = new Map();
  const win = {
    reloads: 0,
    location: { href, reload() { win.reloads += 1; } },
    Date: { now: () => win.now },
    now,
    sessionStorage: {
      getItem(key) { if (!storageWorks) throw new Error('blocked'); return items.has(key) ? items.get(key) : null; },
      setItem(key, value) { if (!storageWorks) throw new Error('blocked'); items.set(key, value); },
      removeItem(key) { if (!storageWorks) throw new Error('blocked'); items.delete(key); },
    },
    items,
  };
  return win;
}

describe('lateFontReload', () => {
  it('finds no mark on a run that does not follow a reload', () => {
    expect(takeReloadMark(makeWindow())).to.equal(false);
  });

  it('reloads once, and the next run finds the mark and takes it away', () => {
    const win = makeWindow();
    expect(reloadOnce(win)).to.equal(true);
    expect(win.reloads).to.equal(1);
    win.now += 2000;
    expect(takeReloadMark(win)).to.equal(true);
    expect(win.items.size).to.equal(0);
    expect(takeReloadMark(win)).to.equal(false);
  });

  it('does not count an old mark, or a mark of another page, and takes it away', () => {
    const old = makeWindow();
    reloadOnce(old);
    old.now += 10 * 60 * 1000;
    expect(takeReloadMark(old)).to.equal(false);
    expect(old.items.size).to.equal(0);

    const other = makeWindow();
    reloadOnce(other);
    other.location.href = 'file:///another.html';
    expect(takeReloadMark(other)).to.equal(false);
    expect(other.items.size).to.equal(0);
  });

  it('does not reload when the session storage is blocked', () => {
    const win = makeWindow({ storageWorks: false });
    expect(reloadOnce(win)).to.equal(false);
    expect(win.reloads).to.equal(0);
    expect(takeReloadMark(win)).to.equal(false);
  });
});
