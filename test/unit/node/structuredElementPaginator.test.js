import { expect } from 'chai';
import { resolvePageStartIndex } from '../../../src/node/elements/structuredElementPaginator.js';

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
