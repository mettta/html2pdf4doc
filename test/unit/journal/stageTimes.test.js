import { expect } from 'chai';
import StageTimes from '../../../src/journal/stageTimes.js';

describe('StageTimes', () => {
  it('keeps the stages that have ended, in the order they started', () => {
    const times = new StageTimes();
    times.start('pages');
    times.start('preview');
    times.end('preview');
    times.end('pages');
    times.start('toc');
    expect(Object.keys(times.toJSON())).to.deep.equal(['pages', 'preview']);
  });

  it('gives each stage the time from its start to its end', () => {
    const times = new StageTimes();
    times.start('pages');
    const until = performance.now() + 5;
    while (performance.now() < until) { /* wait */ }
    times.end('pages');
    expect(times.toJSON().pages).to.be.at.least(5);
    expect(String(times)).to.match(/^pages \d+ ms$/);
  });

  it('ignores the end of a stage that has not started', () => {
    const times = new StageTimes();
    times.end('pages');
    expect(times.toJSON()).to.deep.equal({});
  });
});
