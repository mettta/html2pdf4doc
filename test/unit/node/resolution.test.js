import { expect } from 'chai';
import {
  classifyRowSplitResult,
  decideRowSlicesPlacement,
  ROW_SPLIT_OUTCOME,
} from '../../../src/node/modules/pagination/resolution.js';
import { evaluateRowSplitPlacement } from '../../../src/node/modules/pagination/rows.js';

// * The functions are methods of Node (they read its debug settings and call
// * its other methods).
const node = { _config: { debugMode: false }, _debug: {}, evaluateRowSplitPlacement };
const evaluation = { rowIndex: 4, row: {} };

describe('classifyRowSplitResult', () => {
  it('tells that the row is cut when there are new rows', () => {
    const outcome = classifyRowSplitResult.call(node, { evaluation, splitResult: { newRows: [{}, {}] } });
    expect(outcome).to.equal(ROW_SPLIT_OUTCOME.cut);
  });

  it('tells that the row fits after its first element is reduced', () => {
    const outcome = classifyRowSplitResult.call(node, { evaluation, splitResult: { newRows: [], isFirstPartReduced: true } });
    expect(outcome).to.equal(ROW_SPLIT_OUTCOME.fitsAfterReduction);
  });

  it('tells that the row is not cut otherwise', () => {
    const outcome = classifyRowSplitResult.call(node, { evaluation, splitResult: { newRows: [] } });
    expect(outcome).to.equal(ROW_SPLIT_OUTCOME.notCut);
  });
});

describe('decideRowSlicesPlacement', () => {
  it('keeps the first piece in the current window, with the room left under its top', () => {
    const placement = decideRowSlicesPlacement.call(node, {
      firstSliceTop: 300, firstSliceBottom: 450, insufficientRemainingWindow: false, isFirstPartEmptyInAnyTD: false, pageBottom: 480,
    });
    expect(placement).to.deep.equal({ placeOnCurrentPage: true, remainingWindowSpace: 180, exceedsWindow: false });
  });

  it('tells when the first piece goes past the bottom of its window', () => {
    const placement = decideRowSlicesPlacement.call(node, {
      firstSliceTop: 300, firstSliceBottom: 500, insufficientRemainingWindow: false, isFirstPartEmptyInAnyTD: false, pageBottom: 480,
    });
    expect(placement).to.deep.equal({ placeOnCurrentPage: true, remainingWindowSpace: 180, exceedsWindow: true });
  });

  it('moves the row when the room left was too small for a first piece', () => {
    const placement = decideRowSlicesPlacement.call(node, {
      firstSliceTop: 300, firstSliceBottom: 450, insufficientRemainingWindow: true, isFirstPartEmptyInAnyTD: false, pageBottom: 480,
    });
    expect(placement.placeOnCurrentPage).to.equal(false);
  });

  it('moves the row when the first piece is empty in some cell', () => {
    const placement = decideRowSlicesPlacement.call(node, {
      firstSliceTop: 300, firstSliceBottom: 450, insufficientRemainingWindow: false, isFirstPartEmptyInAnyTD: true, pageBottom: 480,
    });
    expect(placement.placeOnCurrentPage).to.equal(false);
  });
});
