// Shared pagination fitters for table/grid elements.

import { debugFor } from '../../utils/debugFor.js';
const _isDebug = debugFor('pagination');

/**
 * 🤖 Delegate cell scaling to Node fitters so row content shrinks to target height.
 * Scale row cells to fit the given height using Node.fitters.
 *
 * @this {Node}
 * @param {Object} params
 * @param {HTMLElement[]} params.cells
 * @param {number} params.targetHeight
 * @param {number[]} [params.shells]
 * @returns {boolean}
 */
export function paginationScaleCellsToHeight({ cells, targetHeight, shells }) {
  if (!Array.isArray(cells) || !cells.length || !(targetHeight > 0)) {
    return false;
  }
  return this.scaleCellsToHeight(cells, targetHeight, shells);
}

/**
 * 🤖 Check slicer feedback before running full-page scaling.
 * Decide whether scaling should be applied given slicer feedback.
 *
 * @param {Object} params
 * @param {boolean} params.needsScalingInFullPage
 * @param {Array} params.cells
 * @returns {boolean}
 */
export function paginationShouldScaleFullPage({ needsScalingInFullPage, cells }) {
  return Boolean(needsScalingInFullPage && Array.isArray(cells) && cells.length);
}

/**
 * 🤖 Report full-page scaling requested by slicers: warn in debug mode when it changed nothing.
 * The element scales the first piece of a row in a full-page window when the
 * slicer asks for it (needsScalingInFullPage), and reports the result here.
 *
 * @this {Node}
 * @param {Object} params
 * @param {boolean} params.scaled - whether the scaling changed the row
 * @param {Object} [params.payload] - the row and the target height, for the log
 */
export function paginationReportFullPageScaling({ scaled, payload }) {
  if (!scaled && this && this._debug && this._debug._) {
    _isDebug(this) && console.warn('[pagination.scaling] requested full-page scaling but callback reported no change', payload);
  }
}
