import { expect } from 'chai';
import { getPartStartOfRow, resolvePageStartIndex } from '../../../src/node/elements/structuredElementPaginator.js';

// * Where a new part of a table or a grid starts when the split asks for
// * a part to start at a row.
describe('resolvePageStartIndex', () => {
  it('returns 0 for the first row: the element moves to the next page whole', () => {
    expect(resolvePageStartIndex({ index: 0, rowCount: 5 })).to.equal(0);
  });

  it('returns the row when it is after the start of the previous part', () => {
    expect(resolvePageStartIndex({ index: 3, rowCount: 5, lastStart: 1 })).to.equal(3);
  });

  it('moves the start to the row after the previous start, keeping the starts increasing', () => {
    expect(resolvePageStartIndex({ index: 2, rowCount: 5, lastStart: 2 })).to.equal(3);
    expect(resolvePageStartIndex({ index: 1, rowCount: 5, lastStart: 3 })).to.equal(4);
  });

  it('keeps the start within the rows', () => {
    expect(resolvePageStartIndex({ index: 9, rowCount: 5 })).to.equal(4);
    expect(resolvePageStartIndex({ index: -2, rowCount: 5 })).to.equal(1);
  });

  it('ignores a start past the last row, so the first part is never empty', () => {
    expect(resolvePageStartIndex({ index: 4, rowCount: 5, lastStart: 4 })).to.equal(null);
  });

  it('ignores an index that is not an integer, and an element without rows', () => {
    expect(resolvePageStartIndex({ index: 1.5, rowCount: 5 })).to.equal(null);
    expect(resolvePageStartIndex({ index: 1, rowCount: 0 })).to.equal(null);
  });
});

// * The part that holds a row, while the starts of later parts may already
// * be in the list.
describe('getPartStartOfRow', () => {
  it('returns the last start at or above the row', () => {
    expect(getPartStartOfRow({ rowIndex: 3, starts: [2, 5] })).to.equal(2);
    expect(getPartStartOfRow({ rowIndex: 5, starts: [2, 5] })).to.equal(5);
  });

  it('does not take the start of a later part for the part of the row', () => {
    expect(getPartStartOfRow({ rowIndex: 1, starts: [1, 2] })).to.equal(1);
    expect(getPartStartOfRow({ rowIndex: 4, starts: [2, 5] })).to.equal(2);
  });

  it('returns fallback for a row in the first part', () => {
    expect(getPartStartOfRow({ rowIndex: 1, starts: [2], fallback: 0 })).to.equal(0);
    expect(getPartStartOfRow({ rowIndex: 1, starts: [], fallback: -1 })).to.equal(-1);
  });
});
