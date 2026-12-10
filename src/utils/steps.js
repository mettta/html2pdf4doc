// A long piece of work written once as a generator of steps (function*),
// that can be run in two ways:
// - runSteps: to its end at once, for a caller that cannot wait, such as
//   the slicer that cuts a table inside a table cell;
// - runStepsWithPauses: with a pause after a step when one is due, for the
//   pages, so that the browser can redraw the page and send out the
//   progress of the layout (see progress.js).
// The work does the same in both ways: a pause only lets the browser do its
// own work between two steps.

/**
 * Runs the steps to their end without pauses.
 *
 * @param {Generator} steps
 * @returns {*} the value the generator returns
 */
export function runSteps(steps) {
  let result = steps.next();
  while (!result.done) {
    result = steps.next();
  }
  return result.value;
}

/**
 * Runs the steps to their end, with a pause after a step when the progress
 * says one is due (see pauseIfDue in progress.js).
 *
 * @param {Generator} steps
 * @param {Progress} [progress] - without it, the steps run without pauses
 * @returns {Promise<*>} the value the generator returns
 */
export async function runStepsWithPauses(steps, progress) {
  let result = steps.next();
  while (!result.done) {
    const pause = progress?.pauseIfDue();
    pause && await pause;
    result = steps.next();
  }
  return result.value;
}
