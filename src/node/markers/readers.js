/**
 * @this {Node}
 */
export function isPageStart(element) {
  return this.hasMark(element, 'pageStart');
}

/**
 * @this {Node}
 */
export function isNoBreak(element) {
  return this.hasMark(element, 'noBreak');
}

/**
 * LEGACY(protected): not called (see getAtomicType).
 *
 * @this {Node}
 */
export function isProtected(element) {
  return this.hasMark(element, 'protected');
}

/**
 * @this {Node}
 */
export function isNoHanging(element) {
  return this.hasMark(element, 'noHanging');
}

/**
 * Whether the user lists the element as media (data-media-selectors).
 * @this {Node}
 */
export function isMarkedMedia(element) {
  return this.hasMark(element, 'media');
}

/**
 * Whether the user lists the element as a caption (data-caption-selectors).
 * @this {Node}
 */
export function isMarkedCaption(element) {
  return this.hasMark(element, 'caption');
}

/**
 * Whether the element is a figure with several images (see groupFigures).
 * @this {Node}
 */
export function isFigure(element) {
  return this.hasMark(element, 'figure');
}

/**
 * @this {Node}
 */
export function isNoScale(element) {
  return this.hasMark(element, 'noScale');
}

/**
 * @this {Node}
 */
export function isBottomSignpost(element) {
  return this.hasMark(element, 'bottomSignpost');
}

/**
 * @this {Node}
 */
export function isSlice(element) {
  return this.hasMark(element, 'slice');
} // todo: check after migrate to all-split strategy

/**
 * @this {Node}
 */
export function isWidthLocked(element) {
  // * A copy of a fixed element has the attribute but not the runtime mark.
  return this.hasMark(element, 'widthLocked')
    || Boolean(element?.matches?.(this._selector.flagWidthLocked));
}

/**
 * @this {Node}
 */
export function isCutPiece(element) {
  return this.hasMark(element, 'cutPiece');
}

/**
 * @this {Node}
 */
export function isNumberKeeper(element) {
  return this.hasMark(element, 'numberKeeper');
}
