# Problems of the layout that the user is told about

When the library has to give a result worse than it planned, it tells the
user: a layout issue. A layout issue says what went wrong and, when it can,
what in the HTML caused it, so that the user can change the document.

This note says which issues there are for tables and grids, and where they
go. The issues of the rest of the document are added here as their code is
reworked.

## Where an issue goes

- **The user.** Each issue is sent as the event `html2pdf4doc:layout-issue`
  on the document when the layout is finished, and the list of the issues
  is returned by `HTML2PDF4DOC.getLayoutIssues()`. An issue has its kind,
  a message for people, and the page it is on. This is what a user such as
  StrictDoc reads, and what a panel of the preview will show.
- **The journal of decisions.** Each issue is also a warning in the journal
  (`HTML2PDF4DOC.getJournal()`), with the details that are not for the user:
  the element that was split, the row, the reason, the values. The journal
  has the whole picture for debugging, also when the user gets one issue
  for several records.
- **The console.** For now each issue is also written to the console. Which
  issues go there, and in which mode, is still to be decided for the whole
  library.

All of this goes through one place, `src/journal/layoutIssues.js`: the code
that finds a problem reports it there once.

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

## The issues of tables and grids

| Kind | What happened | Cause of an overflow |
|---|---|---|
| `tfootAccident` | The TFOOT leaves no room for the last row of the table even on a new page: the last part of the table is reduced as one block. The message says why: the TFOOT is taller than a page, the TFOOT and the smallest piece of the last row do not fit together, or the last row cannot be reduced enough. | no |
| `spanGroupReducedAsBlock` | A group of rows joined by a cell with ROWSPAN is taller than a page, and is reduced as one block. | no |
| `rowTallerThanPageKept` | A row is taller than a page and could not be reduced to it, for example because of a padding of a cell: it goes past the bottom of its page. | yes |
| `rowReducedBeyondLimitAfterNoHanging` | A row after a no-hanging row is reduced more than usual, so that the no-hanging row does not stay alone (see [KEEP_TOGETHER.md](KEEP_TOGETHER.md)). | no |
| `noHangingRowMayStayAlone` | The row after a no-hanging row does not fit under it even reduced: the no-hanging row may stay alone at the bottom of its page. | no |
| `unsupportedGridLayout` | The layout of a grid is not supported yet: the grid is laid out as one block (see [UNSUPPORTED.md](UNSUPPORTED.md)). | no |
| `unsupportedCellLayout` | A cell that is itself a table or a grid is not split yet: it is laid out as one block. | no |
| `unsupportedElementReplaced` | A long table inside a table cell, or a long grid inside a grid, is replaced with a note. The page of the issue is the page of the note. | no |
| `cellHeightReleased` | The set height of a row or a cell is more than the room of a part: it is reduced to half of that room, or removed when the content of the row is taller than the room. | no |
| `pageBreakInRowIgnored` | A page break inside a row of a table or a grid is not followed (see [PAGE_BREAKS.md](PAGE_BREAKS.md)). | no |
| `tablePartReducedForSignpost`, `bottomSignpostDoesNotFit` | A table part with its bottom signpost came out taller than planned: the part is reduced, or the signpost does not fit. | no |
| `pageOverflow` | The content goes past the bottom of a page (found by the validator). | the effect |

Tests: `assert_layout_issue_recorded` in `test/end2end/helpers/helper.py`
checks that an issue reaches the user and the journal. The groups of
tables and grids use it.
