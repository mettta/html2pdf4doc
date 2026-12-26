import ObjectsAndEmbeds from './objectsAndEmbeds.js';
import { describeFont, loadAllFonts } from './fonts.js';

// The elements that take the size of their resource (see _fixBoxesOfLateResources).
const SIZED_BY_RESOURCE = new Set(['IMG', 'OBJECT', 'EMBED']);

const RESOURCE_STATUS_ATTR = 'html2pdf4doc-resource-status';
const RESOURCE_ISSUE_EVENT = 'html2pdf4doc:resource-issue';

export default class Preprocess {

  constructor(config, DOM) {
    this._config = config;
    this._DOM = DOM;
    this._debugMode = config.debugMode;
    this._resourceIssues = [];
    this._objectsAndEmbeds = new ObjectsAndEmbeds(DOM);
    // The elements whose resource did not come within the limit, and whose
    // size depends on it (see _fixBoxesOfLateResources).
    this._lateElements = [];
  }

  // Called right before the layout moves the content of the page, in the
  // same task (see objectsAndEmbeds.js).
  watch() {
    this._objectsAndEmbeds.watch(this._getRootElement());
  }

  async run() {
    await this._awaitResources();
    return this._resourceIssues;
  }

  _getRootElement() {
    const rootSelector = this._config.initialRoot;
    return rootSelector
      ? this._DOM.document.querySelector(rootSelector) || this._DOM.body
      : this._DOM.body;
  }

  async _awaitResources() {
    const timeoutMs = this._config.resourceTimeout ?? this._config.resourceTimeoutMs ?? 2000;
    const rootElement = this._getRootElement();
    const rootScope = rootElement ? [rootElement, ...rootElement.querySelectorAll('*')] : [];

    // Fonts affect text metrics. Every font the page declares is loaded and
    // awaited, not only the fonts in use (see fonts.js).
    await Promise.all(loadAllFonts(
      this._DOM.document.fonts,
      timeoutMs,
      withTimeout,
      (face, status) => this._markFontStatus(face, status),
    ));
    // LEGACY(fonts-ready): only the fonts the browser had started to load,
    // with no limit.
    // if (this._DOM.document.fonts?.ready) {
    //   await this._DOM.document.fonts.ready;
    // }

    // IMG elements: use decode() when available to ensure pixels are ready.
    const imagePromises = [...rootElement.querySelectorAll('img')].map((img) => {
      return this._waitForImageElement(img, timeoutMs);
    });

    // SVG <image> elements: preload external href targets.
    const svgImagePromises = [...rootElement.querySelectorAll('svg image')].map((img) => {
      const href = img.getAttribute('href') || img.getAttribute('xlink:href');
      if (!href) {
        return Promise.resolve();
      }
      return this._preloadUrl(href, img, timeoutMs);
    });

    // Background images: collect URLs from computed styles.
    const backgroundPromises = rootScope.flatMap((element) => {
      const style = window.getComputedStyle(element);
      const urls = extractCssUrls(style.backgroundImage);
      return urls.map((url) => this._preloadUrl(url, element, timeoutMs));
    });

    // Object/Embed: their second loading, after the layout has moved them
    // (see objectsAndEmbeds.js and watch).
    const objectPromises = this._objectsAndEmbeds.settle(
      timeoutMs,
      withTimeout,
      (element, status) => this._markResourceStatus(element, status),
    );

    // LEGACY(object-load-wait): the listeners were added here, after the
    // layout had moved the elements and after the fonts were awaited. By then
    // the second loading of a local resource was over, so every OBJECT and
    // EMBED waited for the whole timeout and was reported as "timeout". The
    // rule "load without contentDocument is an error" was also wrong for an
    // OBJECT with an image and for a page of another origin.
    // const objectPromises = [...rootElement.querySelectorAll('object, embed')].map((el) => {
    //   const basePromise = new Promise((resolve) => {
    //     el.addEventListener('load', () => {
    //       // Object may dispatch "load" even if the content failed to load.
    //       if (el.tagName === 'OBJECT' && !el.contentDocument) {
    //         this._markResourceStatus(el, 'error');
    //       }
    //       resolve();
    //     }, { once: true });
    //     el.addEventListener('error', () => {
    //       // Explicit error from the resource loader.
    //       this._markResourceStatus(el, 'error');
    //       resolve();
    //     }, { once: true });
    //   });
    //   return withTimeout(basePromise, timeoutMs, () => this._markResourceStatus(el, 'timeout'));
    // });

    await Promise.all([
      ...imagePromises,
      ...svgImagePromises,
      ...backgroundPromises,
      ...objectPromises,
    ]);

    this._fixBoxesOfLateResources();
  }

  // * A resource that did not come within the limit is laid out without it.
  // * But it still loads, and if it comes later, the element would change
  // * its size after the pages were counted, and the content would move past
  // * the ends of its pages. So the box of the element is fixed at the size
  // * it has now, and the resource that comes later is fitted into this box
  // * (object-fit). Only an image, an OBJECT and an EMBED take the size of
  // * their resource: a background image or an image inside an SVG does not
  // * change the size of anything. The size is the content box as computed,
  // * so the box stays exactly as it is measured now. All the sizes are read
  // * first, then all are written. (See docs/developer/RESOURCES.md, "After
  // * the limit".)
  _fixBoxesOfLateResources() {
    const boxes = this._lateElements.map((element) => {
      const style = this._DOM.getComputedStyle(element);
      return { element, width: style.width, height: style.height };
    });
    boxes.forEach(({ element, width, height }) => {
      // An element without a box (display: none) has no size to keep.
      if (width === 'auto' || height === 'auto') {
        return;
      }
      this._DOM.setStyles(element, {
        'box-sizing': ['content-box', 'important'],
        'width': [width, 'important'],
        'height': [height, 'important'],
        'object-fit': ['contain', 'important'],
      });
    });
  }

  _waitForImageElement(img, timeoutMs) {
    // If loading already ended with a broken image, mark it as error.
    if (img.complete && img.naturalWidth === 0) {
      this._markResourceStatus(img, 'error');
      return Promise.resolve();
    }
    const basePromise = img.decode
      ? img.decode().catch(() => {
          // decode() failure means image content is not usable.
          this._markResourceStatus(img, 'error');
        })
      : img.complete
        ? Promise.resolve()
        : new Promise((resolve) => {
            img.addEventListener('load', resolve, { once: true });
            img.addEventListener('error', () => {
              // Explicit error from the image loader.
              this._markResourceStatus(img, 'error');
              resolve();
            }, { once: true });
          });
    return withTimeout(basePromise, timeoutMs, () => this._markResourceStatus(img, 'timeout'));
  }

  _preloadUrl(url, element, timeoutMs) {
    // Preload as Image to reuse the browser cache for layout measurements.
    if (!url || url.startsWith('data:')) {
      return Promise.resolve();
    }
    const img = new Image();
    const basePromise = new Promise((resolve) => {
      img.addEventListener('load', resolve, { once: true });
      img.addEventListener('error', () => {
        // If the preload fails, mark the original element.
        this._markResourceStatus(element, 'error');
        resolve();
      }, { once: true });
    });
    img.src = url;
    return withTimeout(basePromise, timeoutMs, () => this._markResourceStatus(element, 'timeout'));
  }

  _markResourceStatus(element, status) {
    if (!element || element.hasAttribute(RESOURCE_STATUS_ATTR)) {
      return;
    }
    // Status note: "error" is typical for failed or missing resources (e.g. file:// 404),
    // while "timeout" indicates a request that did not finish before the deadline.
    this._DOM.setAttribute(element, `[${RESOURCE_STATUS_ATTR}]`, status);
    if (status === 'timeout' && SIZED_BY_RESOURCE.has(this._DOM.getElementTagName(element))) {
      this._lateElements.push(element);
    }
    if (this._debugMode) {
      // Debug-only log to show which element was affected.
      console.log(`[HTML2PDF4DOC] Resource status: ${status}`, element);
    }
    this._handleResourceIssue({ element, status });
  }

  // A font has no element: the issue names the font instead.
  _markFontStatus(face, status) {
    if (this._debugMode) {
      console.log(`[HTML2PDF4DOC] Resource status: ${status}`, face);
    }
    const entry = { status, element: null, tag: null, font: describeFont(face) };
    this._resourceIssues.push(entry);
    this._warnResourceIssue(entry);
    this._emitResourceIssue(entry);
  }

  _handleResourceIssue(issue) {
    if (!issue || !issue.element) {
      return;
    }
    // The page of the element is added at the end, when the pages are known
    // (see app.js).
    const entry = {
      status: issue.status,
      element: issue.element,
      tag: issue.element.tagName,
    };
    this._resourceIssues.push(entry);
    this._warnResourceIssue(entry);
    this._emitResourceIssue(entry);
  }

  _warnResourceIssue(issue) {
    // * In debug mode only, when it is found, as a layout issue (see
    // * journal/layoutIssues.js). In every mode the issue is in the status
    // * panel and in the summary of the issues in the console at the end
    // * (see journal/issueGroups.js), and a program gets it from the event.
    // LEGACY(issues-console): written in every mode, "so the caller can react
    // even when debug mode is off".
    this._debugMode && console.warn(`[HTML2PDF4DOC] Resource ${issue.status}`, issue.element);
  }

  _emitResourceIssue(issue) {
    this._DOM.document.dispatchEvent(new CustomEvent(RESOURCE_ISSUE_EVENT, { detail: issue }));
  }
}

// --- Utilities ---
function withTimeout(promise, timeoutMs, onTimeout) {
  if (!timeoutMs || timeoutMs <= 0) {
    return promise.catch(() => {});
  }
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      onTimeout();
      resolve();
    }, timeoutMs);
    promise
      .catch(() => {})
      .finally(() => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve();
      });
  });
}

function extractCssUrls(value) {
  if (!value || value === 'none') {
    return [];
  }
  const urls = [];
  const regex = /url\((['"]?)(.*?)\1\)/g;
  let match;
  while ((match = regex.exec(value)) !== null) {
    if (match[2]) {
      urls.push(match[2]);
    }
  }
  return urls;
}
