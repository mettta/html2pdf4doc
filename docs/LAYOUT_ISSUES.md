# Problems of the layout that the user is told about

When the library has to give a result worse than it planned, it tells the
user: a layout issue. A layout issue says what went wrong and, when it can,
what in the HTML caused it, so that the user can change the document.

This note says which issues there are, in which groups, and where they
go. Most issues are about tables and grids for now. The issues of the rest
of the document are added here as their code is reworked.

## Where an issue goes

- **The user.** Each issue is sent as the event `html2pdf4doc:layout-issue`
  on the document when the layout is finished, and the list of the issues
  is returned by `HTML2PDF4DOC.getLayoutIssues()`. An issue has its kind,
  its group, a message for people, and the page it is on. This is what a
  user such as StrictDoc reads.
- **The status panel.** At the end the panel shows the issues by their
  groups, together with the resources that did not load. In a group, the
  same message on several pages is shown once, with a link to each page.
- **The journal of decisions.** Each issue is also a warning in the journal
  (`HTML2PDF4DOC.getJournal()`), with the details that are not for the user:
  the element that was split, the row, the reason, the values. The journal
  has the whole picture for debugging, also when the user gets one issue
  for several records.
- **The console.** In every mode, the same list as in the panel is written
  once at the end, as one collapsed group, "[HTML2PDF4DOC] 5 layout
  issues". It is the place to find the issues when the panel is closed or
  turned off. The lines of layout notes are written with `console.info`, the
  lines of the other groups with `console.warn`. In debug mode each issue is also written when it is found,
  with its element, in its place among the logs of the modules, so that a
  developer can follow the events in their order and open the element in
  the developer tools. See `docs/developer/MESSAGES.md`.

All of this goes through one place, `src/journal/layoutIssues.js`: the code
that finds a problem reports it there once. The groups for the panel and the
console are made in `src/journal/issueGroups.js`.

## The groups

Each kind of issue belongs to one group, so the code that reports an issue
does not choose it (`ISSUE_GROUP_OF_KIND` in `src/journal/layoutIssues.js`).
The groups go from the most serious to the least, and the panel shows them
in this order, each in its own color:

1. **Layout problems** (red): something is wrong on a page of the result,
   such as content past the bottom of the page.
2. **Resources** (orange): a resource of the page did not load, so
   something may be missing on a page. These are the resource issues of
   the preprocess step (`html2pdf4doc:resource-issue`).
3. **Not supported yet** (amber): a case the library cannot lay out yet, so
   it is laid out in a simpler way, such as a grid laid out as one block.
4. **Layout notes** (gray): a rule of the layout was bent to keep another
   one, and the result is fine, such as a row reduced more than usual so
   that a title does not stay alone.

## A cause and its effect

Some problems of the HTML make the layout leave an element past the bottom
of its page. The validator finds the overflow of that page (`pageOverflow`),
which is a problem of the pagination: it says what happened, not why. The
code that could not place the element knows why. The user gets one issue
for both: the overflow of the page, with its causes in `causes` and their
messages after its own. A cause on a page without an overflow is an issue
of its own. The journal keeps every record.

The same problem may be found more than once, for example when a table is
split again after it moves. The user gets it once.

## The kinds of issues

### Layout problems

| Kind | What happened | Cause of an overflow |
|---|---|---|
| `pageOverflow` | The content goes past the bottom of a page (found by the validator). The number of the page is in `page`, not in the message, so that the same problem on several pages is told once. | the effect |
| `rowTallerThanPageKept` | A row is taller than a page and could not be reduced to it, for example because of a padding of a cell: it goes past the bottom of its page. | yes |
| `bottomSignpostDoesNotFit` | A table part with its bottom signpost came out taller than planned, and the part could not be reduced: the signpost does not fit on the page. | no |
| `noHangingRowMayStayAlone` | The row after a no-hanging row does not fit under it even reduced: the no-hanging row may stay alone at the bottom of its page. | no |
| `contentDrawnPastPage` | Content drawn outside the box of its element, such as content past a set height or an element moved by `position: relative` or a transform, goes past the bottom of the page by more than the bottom margin of the sheet. Found by the validator after the layout. This kind is for content that cannot be cut (an inline element moved, or content that no element explains): the message says that the printer may add a blank page. Content that is cut is a layout note, `contentCutAtPageBottom` (see [OVERFLOW.md](OVERFLOW.md)). | no |
| `contentWiderThanPage` | An element goes past an edge of the printed area: in print it is cut there, and the browser may print all pages smaller to hold it. The element of the issue is the wide element itself, such as a table, a grid, or a paragraph with a long word (see [developer/LAYOUT.md](developer/LAYOUT.md), "Content wider than the page"). | no |
| `fontLoadedDuringLayout` | A font finished loading during the layout and moved the pages, as the validator found: the document is not shown, and the user is asked to reload the page. The issue has no element (see [developer/RESOURCES.md](developer/RESOURCES.md)). | no |

### Resources

| Status | What happened |
|---|---|
| `error` | A resource of the page, such as an image or a font, could not be loaded. |
| `timeout` | A resource did not load within the limit (`data-resource-timeout`). |

The page is laid out without the resource. The box of an image, an OBJECT
or an EMBED keeps the size it was laid out with, so a resource that comes
later does not move the content (see
[developer/RESOURCES.md](developer/RESOURCES.md)). The message names the
page of the element, and says what may help when the result on that page
is not good enough: reload the page, check that the resource can be
reached, and for a `timeout` also set a longer wait. A font has no element,
so its message has no page.

### Not supported yet

| Kind | What happened | Cause of an overflow |
|---|---|---|
| `unsupportedGridLayout` | The layout of a grid is not supported yet: the grid is laid out as one block (see [UNSUPPORTED.md](UNSUPPORTED.md)). | no |
| `unsupportedCellLayout` | A cell that is itself a table or a grid is not split yet: it is laid out as one block. | no |
| `unsupportedElementReplaced` | A long table inside a table cell, or a long grid inside a grid, is replaced with a note. The page of the issue is the page of the note. | no |
| `pageBreakInRowIgnored` | A page break inside a row of a table or a grid is not followed (see [PAGE_BREAKS.md](PAGE_BREAKS.md)). | no |

### Layout notes

| Kind | What happened | Cause of an overflow |
|---|---|---|
| `rowReducedBeyondLimitAfterNoHanging` | A row after a no-hanging row is reduced more than usual, so that the no-hanging row does not stay alone (see [KEEP_TOGETHER.md](KEEP_TOGETHER.md)). | no |
| `tablePartReducedForSignpost` | A table part with its bottom signpost came out taller than planned by more than the base font size, and was reduced to keep the signpost on its page. | no |
| `spanGroupReducedAsBlock` | A group of rows joined by a cell with ROWSPAN is taller than a page, and is reduced as one block. | no |
| `wholeElementReduced` | An element that has nothing to split by and no type, such as a paragraph too short to be cut, a line of text, or a part of a table that its splitter could not cut, is taller than the room of a page, and it is reduced as a whole to fit (see [OVERFLOW.md](OVERFLOW.md)). A row that could not be reduced (`rowTallerThanPageKept`) inside such an element is not told to the user: nothing goes past the bottom of the page. The scale is in `scale`. | no |
| `oversizedEdgeMitigated` | The padding or border of a block, above its content or below it, does not fit a page together with the smallest content that must stay with it. It is cut off into a piece of its own, reduced when it is taller than a page or, above the content, into the space left on the page (see [OVERFLOW.md](OVERFLOW.md)); the page of the issue is the page of the piece. When it cannot be cut off, the block is reduced as a whole, with its content, to fit a page (see [UNSUPPORTED.md](UNSUPPORTED.md)); the page of the issue is then the page of the block, and a row that could not be reduced (`rowTallerThanPageKept`) inside it is not told to the user. The scale is in `scale`, which is `null` when nothing is reduced. | no |
| `tfootAccident` | The TFOOT leaves no room for the last row of the table even on a new page: the last part of the table is reduced as one block. The message says why: the TFOOT is taller than a page, the TFOOT and the smallest piece of the last row do not fit together, or the last row cannot be reduced enough. | no |
| `cellHeightReleased` | The set height of a row or a cell is more than the room of a part: it is reduced to half of that room, or removed when the content of the row is taller than the room. | no |
| `wideContentAdapted` | An element wider than the page is adapted for print: its set width is limited to the page (a table, a grid, a block), or the long lines of a PRE wrap with its spaces kept. | no |
| `contentCutAtPageBottom` | Content drawn outside the box of its element went past the bottom of the page, and was cut at the bottom of the body (see [OVERFLOW.md](OVERFLOW.md)). | no |
| `wideContentReduced` | A table, a grid or a flex container wider than the page is reduced as a whole to fit the width of the page (see [developer/LAYOUT.md](developer/LAYOUT.md), "Content wider than the page"). The scale is in `scale`. | no |

Tests: `assert_layout_issue_recorded` in `test/end2end/helpers/helper.py`
checks that an issue reaches the user and the journal. The groups of
tables and grids use it.
