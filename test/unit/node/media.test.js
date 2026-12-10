import { expect } from 'chai';
import { canReduceBlockIntoSpace } from '../../../src/node/modules/media.js';

// * The function is a method of Node: it reads the parameters of the
// * reduction and whether a block must keep its size.
function nodeWith({ noScale }) {
  return {
    isNoScaleBlock: () => noScale,
    _noScaleTolerance: 4,
    _reduceAnywayHereMinRoomShare: 0.75,
    _blockReductionParams: {
      media: { minRatio: 0.8, halfPage: true },
    },
  };
}

// * Whether a block that cannot be split is reduced into the space left on
// * a page, or moved on.
describe('canReduceBlockIntoSpace: a block that must keep its size', () => {
  const node = nodeWith({ noScale: true });
  const element = {};

  it('moves on when it fits a new page, even with most of a page left', () => {
    const result = canReduceBlockIntoSpace.call(node, { space: 450, height: 480, fullWindow: 500, element });
    expect(result).to.equal(false);
  });

  it('is reduced by a few pixels to stay', () => {
    const result = canReduceBlockIntoSpace.call(node, { space: 477, height: 480, fullWindow: 500, element });
    expect(result).to.equal(true);
  });

  it('in the main flow, moves on when it is taller than a new page, even with most of a page left', () => {
    const result = canReduceBlockIntoSpace.call(node, { space: 400, height: 700, fullWindow: 500, element });
    expect(result).to.equal(false);
  });

  it('in a row, is reduced here when it is taller than a new part and the space is at least 3/4 of it', () => {
    const result = canReduceBlockIntoSpace.call(node, { space: 400, height: 700, fullWindow: 500, element, isInRow: true });
    expect(result).to.equal(true);
  });

  it('in a row, moves on when it is taller than a new part but the space is less than 3/4 of it', () => {
    const result = canReduceBlockIntoSpace.call(node, { space: 300, height: 700, fullWindow: 500, element, isInRow: true });
    expect(result).to.equal(false);
  });

  it('in a row, counts its height after it is fitted to the width of the page', () => {
    // * 700px high and twice as wide as the page: 350px after it is fitted,
    // * so it fits a new part and keeps that size there.
    const result = canReduceBlockIntoSpace.call(node, {
      space: 400, height: 700, fullWindow: 500, width: 1200, fullWidth: 600, element, isInRow: true,
    });
    expect(result).to.equal(false);
  });
});

describe('canReduceBlockIntoSpace: an ordinary block', () => {
  const node = nodeWith({ noScale: false });

  it('is reduced when the space is at least half of a page', () => {
    const result = canReduceBlockIntoSpace.call(node, { space: 260, height: 700, fullWindow: 500, element: {} });
    expect(result).to.equal(true);
  });

  it('moves on when it would keep too little of its height and less than half of a page is left', () => {
    const result = canReduceBlockIntoSpace.call(node, { space: 200, height: 400, fullWindow: 500, element: {} });
    expect(result).to.equal(false);
  });
});
