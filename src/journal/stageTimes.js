// The time of each stage of a run of the library, in milliseconds: waiting
// for the page, the layout of the pages, the preview, the check and so on.
// It is kept on every run, not only in debug mode, so that a tool can see
// which stage takes the time without a profiler. Taking the time costs
// nothing that can be measured: one performance.now() at the start and one
// at the end of each stage.
//
// It is given to the user as plain data on request (see getStageTimes in
// index.js). In debug mode it is also printed to the console in one line
// when the layout is finished.

export default class StageTimes {
  constructor() {
    this._starts = new Map();
    // * The stages in the order they started: a stage gets its place here
    // * when it starts, and its time when it ends.
    this._times = new Map();
  }

  start(name) {
    this._starts.set(name, performance.now());
    this._times.set(name, undefined);
  }

  end(name) {
    const start = this._starts.get(name);
    if (start === undefined) return;
    this._times.set(name, performance.now() - start);
    this._starts.delete(name);
  }

  _ended() {
    return [...this._times].filter(([, ms]) => ms !== undefined);
  }

  /**
   * The stages that have ended, in the order they started:
   * { name: milliseconds }.
   */
  toJSON() {
    return Object.fromEntries(
      this._ended().map(([name, ms]) => [name, Math.round(ms * 10) / 10]),
    );
  }

  /**
   * One line for the console: "pages 7912 ms, preview 48 ms, ...".
   */
  toString() {
    return this._ended().map(([name, ms]) => `${name} ${Math.round(ms)} ms`).join(', ');
  }
}
