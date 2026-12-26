import { expect } from 'chai';
import { describeFont, loadAllFonts, watchFontsLoadedFromNow } from '../../../src/preprocess/fonts.js';

// * Every font the page declares is loaded before the layout, and a font that
// * finishes loading during the layout is found (see fonts.js). The fonts
// * here are plain objects with the parts of a FontFace the code uses.

// * A short timeout stands for a font that never comes.
function withShortTimeout(promise, timeoutMs, onTimeout) {
  // * Like withTimeout in preprocess.js: onTimeout is called only when the
  // * promise has not settled in time.
  let settled = false;
  return Promise.race([
    promise.then(() => { settled = true; }),
    new Promise((resolve) => setTimeout(() => {
      if (!settled) onTimeout();
      resolve();
    }, 50)),
  ]);
}

function font(family, load) {
  return { family, weight: 'normal', style: 'normal', load };
}

describe('fonts', () => {
  it('loads every declared font, and marks a failed one and one that does not come', async () => {
    let loadedCount = 0;
    const faces = [
      font('Loaded', () => { loadedCount += 1; return Promise.resolve(); }),
      font('Failed', () => Promise.reject(new Error('network'))),
      font('Never', () => new Promise(() => {})),
    ];
    const statuses = [];
    await Promise.all(loadAllFonts(faces, 1000, withShortTimeout, (face, status) => statuses.push([face.family, status])));
    expect(loadedCount).to.equal(1);
    expect(statuses).to.deep.equal([['Failed', 'error'], ['Never', 'timeout']]);
  });

  it('finds the fonts that finish loading while it watches, and not after', () => {
    const fontFaceSet = new EventTarget();
    // * Like document.fonts, the set can be walked; nothing is loaded yet.
    fontFaceSet[Symbol.iterator] = function* () {};
    const done = (faces) => {
      const event = new Event('loadingdone');
      event.fontfaces = faces;
      fontFaceSet.dispatchEvent(event);
    };
    const watch = watchFontsLoadedFromNow(fontFaceSet);
    const late = font('Late');
    done([late]);
    const found = watch.stop();
    done([font('AfterTheLayout')]);
    expect(found).to.deep.equal([late]);
  });

  it('leaves out the fonts that were loaded before the watching, though the event lists them', () => {
    const inTime = { ...font('InTime'), status: 'loaded' };
    const late = { ...font('Late'), status: 'loading' };
    const fontFaceSet = new EventTarget();
    fontFaceSet[Symbol.iterator] = function* () { yield inTime; yield late; };
    const watch = watchFontsLoadedFromNow(fontFaceSet);
    const event = new Event('loadingdone');
    event.fontfaces = [inTime, late];
    fontFaceSet.dispatchEvent(event);
    expect(watch.stop()).to.deep.equal([late]);
  });

  it('names a font by its family, with its weight and style when they are not the usual ones', () => {
    expect(describeFont({ family: '"Noto Sans"', weight: 'normal', style: 'normal' })).to.equal('Noto Sans');
    expect(describeFont({ family: 'Noto Sans', weight: '700', style: 'italic' })).to.equal('Noto Sans 700 italic');
  });
});
