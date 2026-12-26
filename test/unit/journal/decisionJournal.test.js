import { expect } from 'chai';
import { JSDOM } from 'jsdom';
import DecisionJournal from '../../../src/journal/decisionJournal.js';

// * A record that comes after the layout is finished is marked, so that a
// * reader who took the journal as complete knows it came later (see
// * decisionJournal.js).
describe('DecisionJournal', () => {
  it('marks a record that comes after the journal is complete', () => {
    const { window } = new JSDOM('<html><body></body></html>');
    const owner = window.document.documentElement;
    const journal = new DecisionJournal();
    journal.record({ owner, ownerKind: 'document', decision: 'before' });
    journal.complete();
    journal.record({ owner, ownerKind: 'document', decision: 'after' });
    const records = journal.toJSON().records;
    expect(records.map(record => [record.decision, record.afterComplete === true])).to.deep.equal([
      ['before', false],
      ['after', true],
    ]);
  });
});
