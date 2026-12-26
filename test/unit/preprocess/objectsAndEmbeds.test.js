import { expect } from 'chai';
import { JSDOM } from 'jsdom';
import DocumentObjectModel from '../../../src/DOM.js';
import ObjectsAndEmbeds from '../../../src/preprocess/objectsAndEmbeds.js';

// * The layout moves an OBJECT or an EMBED, and it loads its content again.
// * A local file loads in a few milliseconds, so its event can come before
// * the library awaits the resources (see objectsAndEmbeds.js). The library
// * listens from before the move, and such an event is not lost.
// *
// * jsdom has no layout: the box of an element, its nested window and the
// * ResizeObserver are given here.

function setUp(html) {
  const dom = new JSDOM(`<html><body><div id="root">${html}</div></body></html>`);
  const document = dom.window.document;
  const DOM = new DocumentObjectModel({ DOM: document, config: { debugMode: false } });
  document.querySelectorAll('object, embed').forEach((element) => {
    if (!element.hasAttribute('data-no-box')) {
      element.getClientRects = () => [{}];
    }
    if (element.hasAttribute('data-nested-window')) {
      Object.defineProperty(element, 'contentWindow', { value: {} });
    }
  });
  return { DOM, document, root: document.getElementById('root') };
}

// * A short timeout stands for "the event was lost": an element that waits
// * for it is marked "timeout".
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

async function settle(objects) {
  const statuses = [];
  await Promise.all(objects.settle(1000, withShortTimeout, (element, status) => {
    statuses.push([element.id, status]);
  }));
  return statuses;
}

describe('ObjectsAndEmbeds', () => {
  let savedResizeObserver;
  beforeEach(() => {
    savedResizeObserver = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      observe() {}
      disconnect() {}
    };
  });
  afterEach(() => {
    globalThis.ResizeObserver = savedResizeObserver;
  });

  it('keeps the load event of an EMBED that comes before the resources are awaited', async () => {
    const { DOM, document, root } = setUp('<embed id="embed" src="picture.svg">');
    const objects = new ObjectsAndEmbeds(DOM);
    objects.watch(root);
    document.getElementById('embed').dispatchEvent(new document.defaultView.Event('load'));
    expect(await settle(objects)).to.deep.equal([]);
  });

  it('keeps the load event of an OBJECT with a nested window that comes early', async () => {
    const { DOM, document, root } = setUp('<object id="object" data="picture.svg" data-nested-window></object>');
    const objects = new ObjectsAndEmbeds(DOM);
    objects.watch(root);
    document.getElementById('object').dispatchEvent(new document.defaultView.Event('load'));
    expect(await settle(objects)).to.deep.equal([]);
  });

  it('marks an OBJECT as an error when its error event comes early', async () => {
    const { DOM, document, root } = setUp('<object id="object" data="missing.png" data-nested-window></object>');
    const objects = new ObjectsAndEmbeds(DOM);
    objects.watch(root);
    document.getElementById('object').dispatchEvent(new document.defaultView.Event('error'));
    expect(await settle(objects)).to.deep.equal([['object', 'error']]);
  });

  it('marks an element whose event never comes as a timeout', async () => {
    const { DOM, root } = setUp('<embed id="embed" src="picture.svg">');
    const objects = new ObjectsAndEmbeds(DOM);
    objects.watch(root);
    expect(await settle(objects)).to.deep.equal([['embed', 'timeout']]);
  });

  it('does not wait for an element without a box or without a resource', async () => {
    const { DOM, root } = setUp(
      '<embed id="hidden" src="picture.svg" data-no-box>'
      + '<object id="no-data" data-nested-window></object>',
    );
    const objects = new ObjectsAndEmbeds(DOM);
    objects.watch(root);
    expect(await settle(objects)).to.deep.equal([]);
  });
});
