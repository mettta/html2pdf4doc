import { expect } from 'chai';
import {
  decideRowOverflow,
  decideRowSplitFailure,
  ROW_OVERFLOW_ACTION,
} from '../../../src/node/modules/pagination/overflow.js';

// * What to do with a row of a table or a grid that does not fit in the
// * current window.
describe('decideRowOverflow', () => {
  it('moves the row when the room left is less than a full page', () => {
    const action = decideRowOverflow({ ownerLabel: 'test', rowIndex: 3, row: {}, availableRowHeight: 120, fullPageHeight: 500 });
    expect(action).to.equal(ROW_OVERFLOW_ACTION.moveRow);
  });

  it('reduces the row in a full-page window, then keeps it on the next attempt', () => {
    const row = {};
    const input = { ownerLabel: 'test', rowIndex: 3, row, availableRowHeight: 500, fullPageHeight: 500 };
    expect(decideRowOverflow(input)).to.equal(ROW_OVERFLOW_ACTION.reduceRowAndMove);
    // * Reducing cannot always make a row smaller: the row is not tried again.
    expect(decideRowOverflow(input)).to.equal(ROW_OVERFLOW_ACTION.keepRow);
  });

  it('goes to the full-page branch when the room left is not given', () => {
    const action = decideRowOverflow({ ownerLabel: 'test', rowIndex: 3, row: {}, fullPageHeight: 500 });
    expect(action).to.equal(ROW_OVERFLOW_ACTION.reduceRowAndMove);
  });
});

// * The functions are methods of Node (they read its debug settings).
const node = { _config: { debugMode: false }, _debug: {} };

describe('decideRowSplitFailure', () => {
  it('keeps the row when there is no row to act on', () => {
    const action = decideRowSplitFailure.call(node, { ownerLabel: 'test', rowIndex: 3, row: null, availableRowHeight: 100, fullPageHeight: 500 });
    expect(action).to.equal(ROW_OVERFLOW_ACTION.keepRow);
  });

  it('decides as for any overflowing row otherwise', () => {
    const action = decideRowSplitFailure.call(node, { ownerLabel: 'test', rowIndex: 3, row: {}, availableRowHeight: 100, fullPageHeight: 500 });
    expect(action).to.equal(ROW_OVERFLOW_ACTION.moveRow);
  });
});
