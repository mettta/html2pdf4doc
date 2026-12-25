# The progress of the layout

html2pdf4doc reports its progress while it works, so that a long document
does not look stuck: in the status panel on the page, in the
`html2pdf4doc:progress` event, and in the console for tools that read it,
such as html2pdf4doc_python. This note explains how it works, what it costs,
and how to measure it again.

## Why the layout pauses

The layout runs as one long piece of JavaScript. While it runs, the browser
does nothing else:

- it does not redraw the page, so a progress bar stays still and then jumps
  to the end;
- it does not send anything outside the page, so a message written to the
  console reaches Selenium only when the piece ends.

A test made this visible. A page worked for 5 seconds without a break and
wrote a message every half second. Python, which read the console every
0.1 second, got all ten messages at once, at the 5th second.

So the layout pauses for a moment from time to time. In a pause the browser
redraws the page and sends out what is waiting. The pause is a message that
the page sends to itself (`MessageChannel`). The browser does not delay it,
unlike `setTimeout`, which waits at least 4 ms after a few nested calls.
Unlike `requestAnimationFrame`, it also comes in a tab that is not visible.

## Where the layout pauses

- Between the elements that the pages lay out, at any depth:
  `_parseNodes` and `_parseNode` in `src/pages/pages.js` are async.
- Between the rows of a table or a grid. A table or a grid finds all its
  parts before its pages are registered, so without these pauses a long
  table gives no progress: a table of 589 pages was silent for 66 of its
  67 seconds. The split is written once as a generator of steps
  (`_splitSteps`). The pages run it with pauses (`splitWithPauses` in
  `src/node/elements/rowSplitter.js`). The slicers, which split a table
  inside a table cell and cannot wait, run it at once (`split`). See
  `src/utils/steps.js`.
- Between the pages of the preview (`_processPages` in `src/preview.js`).

A pause comes only when there is a new step of progress and the last pause
was at least 250 ms ago (`pauseInterval` in `src/progress.js`).

The pauses do not change the layout: the journal of decisions is the same
with and without them, record by record, in all splitter and media tests.

## What is reported

- Layout: when a page is registered, the share of the content flow above
  the bottom of that page, and the number of the page. Each new part of a
  table or a grid counts as one more page. The progress never goes back.
- Preview: the number of the page that is built, and the number of pages.

A step waits for the next pause, and the last moments of a stage have no
pause after them. So at the end of each stage its last step is sent at once
and always written to the console: 100% and the number of pages for the
layout, the last page for the preview. This is the step that tells that a
stage is done.

The status panel on the page has one bar, and it belongs to the layout: the
layout takes almost all of the time, and a light blue fill grows to the end
of the bar. The preview is often shorter than the time between two pauses,
so most often nothing of it can be drawn. When it takes longer, a dark blue
fill grows over the light one, by the pages built, to show that the work
still goes on. The fills are not animated: the browser draws only in the
pauses, so an animation would show only its start. At the end the bar is
hidden.

Each step goes out as the `html2pdf4doc:progress` event with
`{ stage, percent, page, pageCount }` in `detail`. Not more often than once a
second, it is also written to the console, for example
`[HTML2PDF4DOC] Progress: layout 45% (page 120)` or
`[HTML2PDF4DOC] Progress: preview 88 of 123`.

## Known limits

These are accepted: the bar only has to show that the work goes on and to
come to its end with the layout.

- The percent of the layout is measured by height, not by time. It is
  the share of the content flow as it was before the layout, and the layout
  changes the flow a little, so the estimate stops at 99% and only the end
  of the layout says 100%. Some content takes longer per page than other
  content, such as the rows of a long table, so the speed of the bar is not
  even.
- The pages of the preview do not show where its time goes. The loop over
  the pages, which sends the steps, only writes and takes little time. Most
  of the time is taken by the browser when it lays out the whole document
  again: before the loop, when the margins at the edges of the pages are
  read, and after it, when all page breaks are read at once to balance
  them (see `_processPages` in `src/preview.js`). These are single
  operations of the browser and cannot be cut into steps. So on a long
  preview the dark fill shows up at a large share and stays there.
- The table of contents and the validator send no steps. The validator
  takes about as long as the preview. The bar stands still until the
  result.
- Nothing before the layout has a percent: waiting for the page, loading
  its resources, and preparing the layout are each named in the panel, and
  a gray shade flows across the empty bar. The time of these stages is not
  known in advance, and the preparation runs in one piece without pauses.
  It is short, except on a document with very many page breaks by selector:
  there it can take seconds, because each page break put in makes the
  browser compute the styles of the whole document again.
- A document of few pages has no pause at all: only the result is seen.
- To see the preview on the bar, it needs many cheap pages: a document of
  about 16000 short pages, one chapter on each, gives a preview of about a
  second.

## What it costs

Each pause costs a few milliseconds: in it the browser does its own work on
the large document. The async code that the pauses need costs nothing that
can be measured. So the cost depends on how often the layout pauses.

The layout time, median of 3 runs on a free computer. These numbers were
measured before the preview was made faster (see `_processPages` in
`src/preview.js`): the total time then included a preview that took
seconds, and now takes tens of milliseconds. So the times and the shares
below are not the current ones. They are to be measured again after the
work on the speed of the layout of the pages, which changes these times
too.

| Document | Without pauses | Async, no pauses | Every 50 ms | Every 250 ms | Every 1000 ms |
|---|---|---|---|---|---|
| Text, 800 pages | 19.9 s | 19.2 s | 22.6 s (+13%) | 19.5 s (0%) | 18.5 s (0%) |
| One PRE, 522 pages | 3.72 s | 3.70 s | 4.84 s (+30%) | 3.99 s (+7%) | 3.78 s (+2%) |
| One table, 589 pages | 65.3 s | 67.6 s | 69.0 s (+6%) | 65.9 s (+1%) | 65.6 s (0%) |

The runs of one build differ by about 5%, so differences below that are
noise.

The options:

- every 50 ms: a smooth bar, but the layout is up to 30% longer;
- every 250 ms (the default): the bar moves 4 times a second, the layout is
  0 to 7% longer;
- every 1000 ms: no cost seen, but the bar moves in jumps. Enough for a tool
  that reads the console, which gets a message once a second anyway.

## How to measure

```sh
npm run build
python3 -I test/performance/gen_long_documents.py <dir> dist/bundle.js 2000
python3 -I test/performance/measure_long.py <dir> 3 before=<old bundle.js> after=dist/bundle.js
```

`gen_long_documents.py` writes documents that differ in structure, not in
content: sections at the top level of the flow, the same sections inside one
element and inside five nested elements, one long table, and one long PRE.
The progress must not depend on how a document is built.

`measure_long.py` runs every document with every build, the builds taking
turns, and prints the median time, the number of pages, and the largest gap
between two progress messages that reached Python. Measure on a free
computer: under load the time of the same document varied 3 to 5 times.
