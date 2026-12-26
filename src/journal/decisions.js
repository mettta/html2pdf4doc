// The decisions the layout records in its journal (see decisionJournal.js),
// and the reasons for them. Every record names one decision from DECISION
// and, when there is one, one reason from REASON. Reading this file tells
// what the layout can decide.
//
// The values are the names themselves, so that a record reads by itself,
// in the console or in a file, without this dictionary.
//
// A layout issue (see layoutIssues.js) is a record too, a warning: its
// decision is the kind of the issue (LAYOUT_ISSUE), unless the code that
// reports it names a decision from here, as for the TFOOT accident.

export const DECISION = Object.freeze({
  // * Tables and grids: a row.

  // * The row fits in the room of the current part.
  rowFits: 'rowFits',
  // * The row is the last one and fits because the last part has no bottom
  // * signpost: the room of the signpost is given back to it.
  lastRowFitsWithoutBottomSignpost: 'lastRowFitsWithoutBottomSignpost',
  // * The row is cut into pieces; the pieces take its place in the list
  // * of rows (as "row-N/1", "row-N/2" and so on).
  rowCut: 'rowCut',
  // * A piece of a cut row fits in the same part as the piece before it,
  // * and is joined to it.
  // LEGACY(row-pieces-plan): recorded only by _joinPieceToPrevious in
  // table.js, which is not called: each piece of a cut row starts a part
  // of its own.
  rowPieceJoined: 'rowPieceJoined',
  // * The content of the row is reduced to a height.
  rowReduced: 'rowReduced',
  // * A block in the row that cannot be cut, such as an image, is reduced
  // * by the slicer, so that the row can be cut or fit in the room it has.
  blockReducedInRow: 'blockReducedInRow',

  // * Tables and grids: the parts.

  // * A new part starts at the row.
  partStartsAtRow: 'partStartsAtRow',
  // * Nothing of the element stays on the current page: it moves to the
  // * next page whole, and its first part starts there.
  elementMovesWhole: 'elementMovesWhole',
  // * A part is reduced as a whole, as one block, to fit its page.
  partReducedAsBlock: 'partReducedAsBlock',
  // * The element is laid out: in this many parts (1 when it is not split).
  elementLaidOut: 'elementLaidOut',

  // * Tables: the TFOOT (see _keepTfootWithLastRow in table.js).

  // * The last row is cut so that its last lines go with the TFOOT.
  lastRowCutForTfoot: 'lastRowCutForTfoot',
  // * The block the last row ends with is reduced so the TFOOT fits under it.
  lastRowReducedInPlaceForTfoot: 'lastRowReducedInPlaceForTfoot',
  // * The last row moves to a new part with the TFOOT.
  lastRowMovesWithTfoot: 'lastRowMovesWithTfoot',
  // * In its new part, the last row is reduced to the room the TFOOT leaves.
  lastRowReducedForTfoot: 'lastRowReducedForTfoot',
  // * The TFOOT leaves no room for a row even on a new page: the last part
  // * is reduced as one block.
  tfootAccident: 'tfootAccident',

  // * Tables and grids: rows that must not be left at the bottom of a page,
  // * such as a title or a field label (see _placeRowAfterNoHangingRows in
  // * rowSplitter.js).

  // * The row after a no-hanging row is reduced beyond the usual limit, so
  // * that the no-hanging row does not stay alone on its page.
  rowReducedBeyondLimitAfterNoHanging: 'rowReducedBeyondLimitAfterNoHanging',
  // * The row after a no-hanging row does not fit under it even reduced:
  // * the no-hanging row may stay alone at the bottom of its page.
  noHangingRowMayStayAlone: 'noHangingRowMayStayAlone',

  // * Tables: ROWSPAN (see _collectCurrentTableSpanGroups in table.js).

  // * A part would start inside a ROWSPAN group: it starts at the first row
  // * of the group.
  partStartMovedToSpanGroup: 'partStartMovedToSpanGroup',
  // * A ROWSPAN group is taller than a page: it takes a part of its own,
  // * reduced as one block.
  spanGroupReducedAsBlock: 'spanGroupReducedAsBlock',

  // * The document: fonts that finished loading during the layout or after
  // * it (see preprocess/fonts.js and app.js).

  // * A font finished loading during the layout, and the validator found
  // * every page where it was computed: the font did no harm.
  lateFontDidNoHarm: 'lateFontDidNoHarm',
  // * The document is not shown: a font that finished loading during the
  // * layout moved the pages.
  documentNotShown: 'documentNotShown',
  // * The document is hidden after it was shown: a font that finished
  // * loading later moved the pages.
  documentHidden: 'documentHidden',
  // * The page is reloaded once, because a font that came too late moved the
  // * pages and the option reloadOnLateFont is on (see lateFontReload.js).
  pageReloadedForLateFont: 'pageReloadedForLateFont',
  // * This run follows a reload made by the library for a late font: it
  // * does not reload the page again.
  runAfterReloadForLateFont: 'runAfterReloadForLateFont',
});

export const REASON = Object.freeze({
  // * The part is the first one and has the rest of the current page.
  firstPart: 'firstPart',
  // * The TFOOT does not fit under the last row.
  tfootDoesNotFitUnderLastRow: 'tfootDoesNotFitUnderLastRow',
  // * The row and the TFOOT do not fit together even in a new part.
  rowAndTfootDoNotFitInNewPart: 'rowAndTfootDoNotFitInNewPart',
  // * The TFOOT alone is as tall as a new part, or taller.
  tfootTallerThanPart: 'tfootTallerThanPart',
  // * The TFOOT and the smallest piece of the last row do not fit in a new
  // * part together: the TFOOT, the row, or both are too tall.
  tfootAndRowPieceDoNotFit: 'tfootAndRowPieceDoNotFit',
  // * The content of the row cannot be reduced enough.
  rowCannotBeReducedEnough: 'rowCannotBeReducedEnough',
  // * The row and the TFOOT do not fit together in a new part either, so the
  // * row is reduced in any case, and the room here is close to the room
  // * there.
  rowIsReducedInNewPartToo: 'rowIsReducedInNewPartToo',
  // * The ROWSPAN group already starts its part and does not fit in it.
  spanGroupTallerThanPart: 'spanGroupTallerThanPart',
  // * A font finished loading after the text was measured, and the
  // * validator found pages out of their places.
  lateFontMovedPages: 'lateFontMovedPages',
});
