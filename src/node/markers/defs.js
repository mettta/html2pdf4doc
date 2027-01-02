export const MARK_DEFS = {
  // ✴️ structural
  // * needs fast lookup by key (e.g., page number), so it is indexed in registry.
  // * DOM attributes are written only in debug/test.
  pageStart: { kind: 'structural', selectorKey: 'pageStartMarker', registry: 'pageStart' },
  pageEnd: { kind: 'structural', selectorKey: 'pageEndMarker', registry: 'pageEnd' },
  pageNumber: { kind: 'structural', selectorKey: 'pageMarker', registry: 'pageNumber' },
  // ✴️ runtime-only
  // * local logic marks; read via hasMark(element, key). No registry or global lookup is needed.
  // * DOM attributes are written only in debug/test.
  // * followsClones: the mark tells what the element is, so a copy of the
  // * element made by cutting it gets the mark too (see cloneWithMarks).
  // * The other marks tell the role of the element itself in the layout,
  // * such as a slice or a page start, and do not follow its copies.
  noBreak: { kind: 'runtime', selectorKey: 'flagNoBreak', followsClones: true },
  // LEGACY(protected): the mark is not set and not read. The noBreak mark
  // * alone says that an element is not cut, whoever set it.
  // * An element that the user does not allow to split (data-no-break-selectors).
  // * The noBreak mark is set on it too, but the library also sets noBreak on
  // * its own elements; this mark tells the user's elements from them
  // * (see getAtomicType).
  protected: { kind: 'runtime', selectorKey: 'flagProtected', followsClones: true },
  noHanging: { kind: 'runtime', selectorKey: 'flagNoHanging', followsClones: true },
  noScale: { kind: 'runtime', selectorKey: 'flagNoScale', followsClones: true },
  // * A block that the user lists as media (data-media-selectors), and a
  // * caption the user lists (data-caption-selectors), see getAtomicType.
  media: { kind: 'runtime', selectorKey: 'flagMedia', followsClones: true },
  caption: { kind: 'runtime', selectorKey: 'flagCaption', followsClones: true },
  // * A figure with several images, prepared by groupFigures.
  figure: { kind: 'runtime', selectorKey: 'flagFigure', followsClones: true },
  slice: { kind: 'runtime', selectorKey: 'flagSlice' },
  // * A piece made by cutting an element: a line of a PRE, a part of a grid
  // * row, a wrapper of a part. It is not a block of its own (see getAtomicType).
  cutPiece: { kind: 'runtime', selectorKey: 'flagCutPiece', followsClones: true },
  bottomSignpost: { kind: 'runtime', selectorKey: 'flagBottomSignpost' },
  // * A hidden element that keeps the numbers of the rows of a part among
  // * their siblings (see _keepNumbersInParts). It is not a row.
  numberKeeper: { kind: 'runtime', selectorKey: 'flagNumberKeeper' },
  split: { kind: 'runtime', selectorKey: 'split' },
  // ✴️ debug-only
  // * DOM attributes are written only when markupDebugMode is enabled.
  processed: {
    kind: 'debug',
    selectorKey: 'processed',
    attributeValue: (value) => '🏷️ ' + value,
  },
  // ✴️ style
  // * DOM attributes are always written (required by CSS).
  cleanTopCut: { kind: 'style', selectorKey: 'cleanTopCut' },
  cleanBottomCut: { kind: 'style', selectorKey: 'cleanBottomCut' },
  topCut: { kind: 'style', selectorKey: 'topCutPart' },
  bottomCut: { kind: 'style', selectorKey: 'bottomCutPart' },
  // * An element whose width is fixed before cutting (see lockNodesWidths).
  // * Its width is measured only once, before anything in it is scaled.
  // * The attribute is always written, like a style mark, so that a copy of
  // * the element made by cutting keeps it along with the fixed width.
  widthLocked: { kind: 'style', selectorKey: 'flagWidthLocked' },
};
