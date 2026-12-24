// 📦 cache helpers

/**
 * A box from getBoundingClientRect is in the coordinates of the window. The
 * scroll is held while the library measures (see scrollLock.js), but a
 * cached box should still not be used after a pause of the layout: a
 * difference of two boxes read together is what may be kept.
 *
 * @this {Node}
 */
export function getBCRCached(element, key, getter) {
  return this._cache.measure.getBCR(element, key, getter);
}

/**
 * @this {Node}
 */
export function getComputedStyleCached(element, key, getter) {
  const fallback = getter || (() => this._DOM.getComputedStyle(element));
  return this._cache.measure.getStyle(element, key, fallback);
}

/**
 * @this {Node}
 */
export function resetMeasureCache() {
  this._cache.resetMeasureCache();
}
