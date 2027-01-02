// 🚩 markers

import { debugFor } from '../utils/debugFor.js';
const _isDebug = debugFor('markers');

/**
 * @this {Node}
 */
export function markProcessed(element, value) {
  this.setMark(element, 'processed', value);
}


/**
 * @this {Node}
 */
export function markNoBreak(element) {
  this.setMark(element, 'noBreak');
}

/**
 * @this {Node}
 */
export function markMedia(element) {
  this.setMark(element, 'media');
}

/**
 * @this {Node}
 */
export function markCaption(element) {
  this.setMark(element, 'caption');
}

/**
 * @this {Node}
 */
export function markFigure(element) {
  this.setMark(element, 'figure');
}

/**
 * LEGACY(protected): not called (see getAtomicType).
 *
 * @this {Node}
 */
export function markProtected(element) {
  this.setMark(element, 'protected');
}

/**
 * @this {Node}
 */
export function markNoHanging(element, value) {
  this.setMark(element, 'noHanging', value);
}

/**
 * @this {Node}
 */
export function markNoScale(element) {
  this.setMark(element, 'noScale');
  // * Lets isNoScaleBlock skip its search on pages without no-scale elements.
  this._hasNoScaleElements = true;
}

/**
 * Marks the label below a non-final part of a split table
 * ("table continues on the next page"). It belongs to the part above it
 * and must never start a page; see _fitTablePartAboveBottomSignpost in pages.js.
 * @this {Node}
 */
export function markBottomSignpost(element) {
  this.setMark(element, 'bottomSignpost');
}

/**
 * @this {Node}
 */
export function markSlice(element) {
  this.setMark(element, 'slice');
}

/**
 * Marks an element whose width is fixed (see the widthLocked mark).
 * @this {Node}
 */
export function markWidthLocked(element) {
  this.setMark(element, 'widthLocked');
}

/**
 * Marks a hidden element that keeps the numbers of rows (see the
 * numberKeeper mark).
 * @this {Node}
 */
export function markNumberKeeper(element) {
  this.setMark(element, 'numberKeeper');
}

/**
 * Marks a piece made by cutting an element (see the cutPiece mark).
 * @this {Node}
 */
export function markCutPiece(element) {
  this.setMark(element, 'cutPiece');
}

/**
 * @this {Node}
 */
export function markPageStart(element, pageNum) {
  this.setMark(element, 'pageStart', pageNum);
}

/**
 * @this {Node}
 */
export function unmarkPageStart(element) {
  this.clearMark(element, 'pageStart');
}

/**
 * @this {Node}
 */
export function markPageEnd(element, pageNum) {
  this.setMark(element, 'pageEnd', pageNum);
}

/**
 * @this {Node}
 */
export function markPageNumber(element, pageNum) {
  this.setMark(element, 'pageNumber', pageNum);
}

/**
 * @this {Node}
 */
export function markCleanTopCut(element) {
  _isDebug(this) && console.log('[mark ⊤ cut]', element);
  element && this.setMark(element, 'cleanTopCut');
}

/**
 * @this {Node}
 */
export function markCleanBottomCut(element) {
  _isDebug(this) && console.log('[mark ⊥ cut]', element);
  element && this.setMark(element, 'cleanBottomCut');
}

/**
 * @this {Node}
 */
export function markTopCut(element) {
  _isDebug(this) && console.log('[mark ⊤ cut]', element);
  element && this.setMark(element, 'topCut');
}

/**
 * @this {Node}
 */
export function markBottomCut(element) {
  _isDebug(this) && console.log('[mark ⊥ cut]', element);
  element && this.setMark(element, 'bottomCut');
}

/**
 * Marks the cut edges of the parts of an element: the top edge of every
 * part but the first, and the bottom edge of every part but the last.
 * A part loses its margin there (top-cut, bottom-cut). With `clean`, it
 * also loses its padding and border there (clean cuts): the part is drawn
 * open where the element goes on (see markSliceCutsInRows).
 *
 * @this {Node}
 */
export function markSliceCuts(slices, { clean = false } = {}) {
  if (!slices || !slices.length) {
    // There is no slices
    _isDebug(this) && console.log('%c[markSliceCuts] Slices were not passed. Doing nothing.', 'color:red');
    return
  }
  if (slices.length === 1) {
    // There is no cuts
    _isDebug(this) && console.log('%c[markSliceCuts] There is no cuts in one slice. Doing nothing.', 'color:blue');
    return
  }

  for (let i = 0; i < slices.length; i++) {
    const exceptFirst = i > 0;
    const exceptLast = i < slices.length - 1;
    const slice = slices[i];
    _isDebug(this) && console.log('[markSliceCuts] slice', i, slice);

    if (exceptFirst) {
      // * normalize top cut
      _isDebug(this) && console.log('[markSliceCuts] slice 🖍️ ⊥', slice);
      clean ? this.markCleanTopCut(slice) : this.markTopCut(slice);
    }

    if (exceptLast) {
      // * normalize bottom cut
      _isDebug(this) && console.log('[markSliceCuts] slice 🖍️ ⊤', slice);
      clean ? this.markCleanBottomCut(slice) : this.markBottomCut(slice);
    }
  }
}

/**
 * Marks the cut edges of the pieces of a cut row (a TR, or the cells of
 * a grid row).
 *
 * A row and its cells go on across the cut: the content in them is cut
 * there, and they are the same row and cells on the next page. So their
 * edge at the cut is not their edge, and their margin, padding and border
 * are taken away there (clean cut), as for a block that is cut inside a
 * cell (see normalizeContentCuts). A TR has no padding, but with collapsed
 * borders its border would draw a line at the cut. The slicer plans the
 * parts of the row without them (see getSplitPointsPerCells).
 *
 * @this {Node}
 */
export function markSliceCutsInRows(rows) {
  _isDebug(this) && console.log('[markSliceCutsInRows] rows', rows);
  if (!rows || !rows.length) {
    // There is no rows
    _isDebug(this) && console.log('%c[markSliceCutsInRows] The rows were not passed. Doing nothing.', 'color:red');
    return
  }

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowExceptFirst = i > 0;
    const rowExceptLast = i < rows.length - 1;
    _isDebug(this) && console.log('[markSliceCutsInRows] row', i, row);

    let rowWrapper;
    let cellWrappers;

    if (row instanceof HTMLElement) {
      _isDebug(this) && console.log('%c[markSliceCutsInRows] It is a <TR>', 'color:blue', row);
      rowWrapper = row; // real TR
      cellWrappers = [...this._DOM.getChildren(row)]; // TDs
    }
    else if (Array.isArray(row)) {
      _isDebug(this) && console.log('%c[markSliceCutsInRows] It is an Array', 'color:blue', row);
      rowWrapper = undefined; // not exists
      cellWrappers = row; // cells in virtual row
    } else {
      this.strictAssert(0, 'we expected TR or an array of elements!')
    }

    if (!rowWrapper && !cellWrappers.length) {
      // There is no Split
      _isDebug(this) && console.log('%c[markSliceCutsInRows] There was no split', 'color:red', {rowWrapper, cellWrappers});
      break
    }

    if (rowExceptFirst) {
      // * normalize top cut
      if (rowWrapper) {
        _isDebug(this) && console.log('[markSliceCutsInRows] rowWrapper ⊥', rowWrapper);
        this.markCleanTopCut(rowWrapper);
      }
      cellWrappers.forEach(cell => {
        _isDebug(this) && console.log('[markSliceCutsInRows] cell 🖍️ ⊥', cell);
        this.markCleanTopCut(cell);
      });
    }

    if (rowExceptLast) {
      // * normalize bottom cut
      if (rowWrapper) {
        _isDebug(this) && console.log('[markSliceCutsInRows] rowWrapper ⊤', rowWrapper);
        this.markCleanBottomCut(rowWrapper);
      }
      cellWrappers.forEach(cell => {
        _isDebug(this) && console.log('[markSliceCutsInRows] cell 🖍️ ⊤', cell);
        this.markCleanBottomCut(cell);
      });
    }
  }
}
