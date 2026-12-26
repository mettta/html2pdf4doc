// The journal of the decisions the layout makes, for the whole document.
//
// Each part of the layout (a table, a grid, the pages) records here what it
// decided and why: a row fits, a row is cut, a part starts, a block is
// reduced. The journal is written on every run, not only in debug mode,
// because it has several readers: the tests and the scripts that compare two
// builds, the user (warnings about strange layouts), and the tools that call
// the library, such as html2pdf4doc_python. The records hold no DOM elements,
// so the journal can be passed outside the page as plain data
// (see getJournal in index.js).
//
// The decisions and the reasons are named in decisions.js.

export default class DecisionJournal {
  constructor({ printToConsole = false } = {}) {
    this.records = [];
    // * The layout is finished and the journal has all its records.
    this.isComplete = false;
    this._printToConsole = printToConsole;
    // * An element that owns records (a table, a grid) gets a label: its kind
    // * and its number among the elements of this kind, in the order they are
    // * laid out, for example "table-3". The order does not depend on the
    // * build, so the same element has the same label in two builds, and
    // * their journals can be compared record by record.
    this._ownerLabels = new WeakMap();
    this._ownerCounts = new Map();
  }

  /**
   * The label of an element in the journal, given on its first record.
   *
   * @param {Element} element
   * @param {string} kind - for example 'table', 'grid'
   * @returns {string}
   */
  labelFor(element, kind) {
    let label = this._ownerLabels.get(element);
    if (!label) {
      const count = (this._ownerCounts.get(kind) || 0) + 1;
      this._ownerCounts.set(kind, count);
      label = `${kind}-${count}`;
      this._ownerLabels.set(element, label);
    }
    return label;
  }

  /**
   * Adds a record.
   *
   * @param {Object} params
   * @param {Element} params.owner - the element the decision is about as a
   *   whole, such as the table
   * @param {string} params.ownerKind - its kind, for its label
   * @param {string} [params.target] - what inside the owner the decision is
   *   about, as a stable label, for example "row-12/2" (see the owner)
   * @param {string} params.decision - one of DECISION (decisions.js)
   * @param {string} [params.reason] - one of REASON (decisions.js)
   * @param {string} [params.detail] - free text that explains the decision
   *   further, for example the note the code gives for a page start
   * @param {string} [params.level] - 'decision', 'warning' or 'error'
   * @param {Object} [params.values] - the numbers the decision is based on
   * @returns {Object} the record
   */
  record({ owner, ownerKind, target = null, decision, reason = null, detail = null, level = 'decision', values = {} }) {
    const record = {
      order: this.records.length + 1,
      owner: this.labelFor(owner, ownerKind),
      target,
      decision,
      reason,
      detail,
      level,
      // * The exact values, and the same values rounded to whole pixels:
      // * the rounded ones let two builds be compared without the noise of
      // * fractions of a pixel, the exact ones explain a decision made by
      // * a fraction of a pixel.
      values: { ...values },
      rounded: roundValues(values),
    };
    // * A record may come after the layout is finished, for example when a
    // * font that comes after the document is shown moves the pages. It is
    // * marked, so that a reader who took the journal as complete knows that
    // * it came later.
    if (this.isComplete) {
      record.afterComplete = true;
    }
    this.records.push(record);
    if (this._printToConsole) {
      console.log(`📒 [${record.owner}] ${target ?? ''} ${decision}${reason ? ` (${reason})` : ''}`, record.values);
    }
    return record;
  }

  /**
   * The records of one element.
   *
   * @param {Element} element
   * @returns {Object[]}
   */
  recordsFor(element) {
    const label = this._ownerLabels.get(element);
    return label ? this.records.filter(record => record.owner === label) : [];
  }

  complete() {
    this.isComplete = true;
  }

  /**
   * The journal as plain data, without DOM elements.
   *
   * @returns {{ isComplete: boolean, records: Object[] }}
   */
  toJSON() {
    return {
      isComplete: this.isComplete,
      records: this.records.map(record => ({
        ...record,
        values: { ...record.values },
        rounded: { ...record.rounded },
      })),
    };
  }
}

function roundValues(values) {
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, typeof value === 'number' ? Math.round(value) : value]),
  );
}
