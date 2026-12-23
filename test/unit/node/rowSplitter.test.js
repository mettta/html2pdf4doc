import { expect } from 'chai';
import RowSplitter from '../../../src/node/elements/rowSplitter.js';

// * The guard of the split loop of tables and grids (_checkRowProgress).
// * The loop goes back to a row to measure it again after something
// * changed: a new part, a cut, a reduction, a step taken once. A
// * measurement that repeats an earlier one would lead to the same step
// * forever, so the split stops with an error. No document should reach
// * the error while the split is right, so it is checked here, on the
// * state of the split alone.
describe('RowSplitter._checkRowProgress', () => {
  // * A split in the middle of its work: rows 0 to 3, the window of the
  // * current part ends at 500, one part started at row 2.
  function makeSplitter() {
    const rowsWithFullPageAttempt = new Set();
    const splitter = new RowSplitter({
      config: {},
      DOM: {},
      node: { hasRowFullPageAttempt: (row) => rowsWithFullPageAttempt.has(row) },
      selector: {},
      elementKind: 'table',
    });
    splitter._resetSplitState();
    splitter._currentRows = ['row-0', 'row-1', 'row-2', 'row-3'];
    splitter._currentSplitBottom = 500;
    splitter._currentSplitStarts = [2];
    return { splitter, rowsWithFullPageAttempt };
  }

  it('stops the split when a row is measured again with nothing changed', () => {
    const { splitter } = makeSplitter();
    splitter._checkRowProgress({ rowIndex: 3, rowBottom: 620 });
    expect(() => splitter._checkRowProgress({ rowIndex: 3, rowBottom: 620 }))
      .to.throw('[table.split] A row is measured again with nothing changed');
  });

  it('lets a reduced row be measured again: its bottom is new', () => {
    const { splitter } = makeSplitter();
    splitter._checkRowProgress({ rowIndex: 3, rowBottom: 620 });
    // * The table reduces the row twice in one window to keep the TFOOT
    // * with it: two new bottoms.
    splitter._checkRowProgress({ rowIndex: 3, rowBottom: 560 });
    splitter._checkRowProgress({ rowIndex: 3, rowBottom: 520 });
    // * A bottom the row was measured at before, in any order, is a repeat.
    expect(() => splitter._checkRowProgress({ rowIndex: 3, rowBottom: 560 }))
      .to.throw('A row is measured again with nothing changed');
  });

  it('lets the row be measured again after a new part starts', () => {
    const { splitter } = makeSplitter();
    splitter._checkRowProgress({ rowIndex: 3, rowBottom: 620 });
    splitter._currentSplitStarts.push(3);
    splitter._currentSplitBottom = 900;
    expect(() => splitter._checkRowProgress({ rowIndex: 3, rowBottom: 620 })).not.to.throw();
  });

  it('lets the row be measured again after a row is cut into pieces', () => {
    const { splitter } = makeSplitter();
    splitter._checkRowProgress({ rowIndex: 3, rowBottom: 620 });
    splitter._currentRows.splice(3, 1, 'row-3/1', 'row-3/2');
    expect(() => splitter._checkRowProgress({ rowIndex: 3, rowBottom: 620 })).not.to.throw();
  });

  it('lets the row be measured again after the element moves to the next page whole', () => {
    const { splitter } = makeSplitter();
    splitter._checkRowProgress({ rowIndex: 3, rowBottom: 620 });
    splitter._currentMovedWhole = true;
    expect(() => splitter._checkRowProgress({ rowIndex: 3, rowBottom: 620 })).not.to.throw();
  });

  // * The attempt to reduce the row to the room of a page may leave it as
  // * tall as before (a padding, a set height): the row is measured again
  // * at the same bottom, and then it is kept where it is.
  it('lets the row be measured again after its full-page attempt, once', () => {
    const { splitter, rowsWithFullPageAttempt } = makeSplitter();
    splitter._checkRowProgress({ rowIndex: 3, rowBottom: 620 });
    rowsWithFullPageAttempt.add('row-3');
    splitter._checkRowProgress({ rowIndex: 3, rowBottom: 620 });
    expect(() => splitter._checkRowProgress({ rowIndex: 3, rowBottom: 620 }))
      .to.throw('A row is measured again with nothing changed');
  });
});
