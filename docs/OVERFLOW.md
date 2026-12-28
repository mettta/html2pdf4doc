# Content that goes past the bottom of a page

Content that goes past the bottom of a page is cut there in print, or the
browser prints it on an extra page that the layout did not plan. This
document lists what causes it, what the library does about each cause, and
what is still to be done. Content wider than the page is a separate topic
(see "Content wider than the page" in [developer/LAYOUT.md](developer/LAYOUT.md)).

## The rule

For each cause, the library takes the first way that fits:

1. **Keep what the author made.** When the content can be kept as the
   author made it with reasonable effort, a piece that cannot be split is
   placed whole and reduced, keeping its proportions, to fit the room of
   its part. The library does not know what the content means, unless the
   user tells it with selectors, so it does not change the content itself.
   The user is told when a piece is reduced a lot.
2. **Not supported.** When keeping it is too complex, the case is listed in
   [UNSUPPORTED.md](UNSUPPORTED.md), and the library uses a fallback,
   usually the same reduction of the whole element.

The library does not replace large spaces, such as a padding taller than a
page, with smaller values: everything goes to the reduction. This keeps the
document as it was made, it is simple, and the user sees what happened.

The limit is always the room of the part, not the height of the page: a
part may have less room, for example under the signposts of a table.

Geometry comes before semantics. Right geometry, a flow without content
past the bottom of a page, is the base of the result: without it the
rules for reading do not work. When the geometry is fine, the layout
makes corrections for reading, such as keeping a heading with the content
after it (no-hanging). When an element breaks the geometry, for example
an edge taller than a page, the layout first restores an even flow, and
the rules for reading give way, as they already give way at the start of
a page or in a long chain of headings. The boundary of this compromise:
an image or a table that is reduced anyway stays under its heading when
moving it would leave more than half of a page empty after the heading.
A little more reduction of an element that is already reduced changes
nothing, and the flow stays even: here the geometry keeps the semantics.

Some details of the rule:

- A space that holds room for content out of the flow, such as a
  `padding-bottom: 56.25%` around a video in `position: absolute`, is part
  of that content. If finding such content costs too much, the block is
  reduced as a box.
- A line taller than the room is reduced: a large `line-height` is often a
  way to center a line in its block.
- A block with a set height is reduced as a whole, as before (see
  [MEDIA_POLICY.md](MEDIA_POLICY.md), the type `sized`).
- The library cannot read what a closed shadow root draws, so such a host
  always goes to the reduction.

## The smallest piece of an element does not fit the room

This is one problem with many forms. The layout places an element in
pieces, one piece on each page. The smallest piece that can start a page,
the first piece, is made of:

- the top edge of the element: its border and padding, and the edges of
  the wrappers around it of which it is the first child, with the margins
  between them (a margin inside a padding does not collapse);
- the smallest first piece of its first child: two lines of a paragraph
  of four lines or more, the whole of a shorter paragraph, a line, or the
  whole of an element that cannot be split.

The smallest last piece is made the same way at the bottom. The elements
that must move to the next page with the element, such as a chain of
headings (no-hanging), take a part of the room.

An image does not make a piece too big: it is reduced to fit. So the
edges are to blame when the edges and the content that cannot be reduced
are taller than a page.

| Case | What happens now | Tests | To do |
|---|---|---|---|
| C1. The first piece fits in the room of the part. | Laid out as usual. | `5022_wrapper_edge` 04 | |
| C2. The first piece fits on a page, but not under the elements that move with it, such as a heading. | The heading moves with the element, the first line of the content does not fit under it and goes on to the next page: a page with a heading and a padding only. With a chain of headings, the content goes past the bottom of the page. | `5022_wrapper_edge` 05 is a control case for a padding that fits | Geometry first: the element starts the page alone, the heading stays. |
| C3. The first piece is taller than a page, the edge alone fits on a page. | At the top the edge is cut into a piece of its own, and the user is told. At the bottom the edge takes a page of its own, without a note. | `5022_wrapper_edge` 07, 08 | The bottom edge. |
| C4. The edge alone is taller than a page. | An edge of one element taller than a page: the whole element is reduced to fit a page (`oversizedEdgeMitigated`). At the top the edge is cut off instead (see below). At the bottom, an edge of exactly a page, or the edges of several wrappers that add up to a page or more: the content goes past the bottom of the page. | `5022_wrapper_edge` 01-03, 09-17 | The bottom edge. |
| C5. The last piece is taller than a page. | When the bottom edge with the margin of the last child is less than a page: the content goes past the bottom of the page. When it is a page or more, the edge takes a page of its own, without content. When the edge is taller than a page: the whole element is reduced, as in C4. | `5022_wrapper_edge` 02 | As C3 and C4. |
| C6. The element has nothing to split by: the first piece is the whole element. | Done: a box is reduced into the space left; text moves on and is reduced to fit (see the first cause below). At an exact height of a page with a fraction of a pixel, the content goes past the bottom by that fraction. | `5018_nothing_to_split` | The fraction: measure the exact height. |
| C7. A reduced element is the last child of a wrapper. | The space below the reduced element, kept by its wrapper, is not counted in the room: the wrapper goes past the bottom of the page by that space. | none | Count it. |

Each case has demo pages with a value at its threshold, which say what
the layout does now and what is expected: `demo/smallest_piece/`.

### An edge that is too tall

Done for the top edge, also of several wrappers in a row. The bottom edge is
not done yet: it still goes as in C4 and C5.

**When an edge is too tall.** The edge and the smallest content that must
stay with it do not fit the room of a whole page. The edge is measured
along the chain of first children, so the edges of several wrappers count
together. Margins do not count: a page break removes them. The bottom edge
is measured the same way along the last children.

**The smallest content** is what the split does not break: the lines that
stay together, a short paragraph, or an element that cannot be split. An
image, or another element that can be reduced, uses the usual limits of
reduction (see [MEDIA_POLICY.md](MEDIA_POLICY.md)), applied to the room
next to the edge. If the element may not be reduced into that room, the
edge is too tall. So an image is not squeezed into a thin strip beside a
huge padding. The price is that a moderate padding with a large image may
take two pages where the reduced image would take one.

**What happens then.** The piece with the edge is cut off: empty copies of
the block and of the wrappers in it (`createSliceWrapper`), one in another,
hold the edges, and the originals lose them
(`_cutTopEdge` in `src/pages/pages.js`). The piece is placed as an element
that cannot be split, so it is never reduced into the space left on a page:
it stays there when it fits, or takes the next page, and it is reduced only
when it is taller than a page. The rest of the block is split as usual. The
user is told with the number of the page (`oversizedEdgeMitigated`). The
library does not look at what the edge is made of: a padding with no border
and no background is not a separate case, although its page looks empty.

**Headings before the block** move with the piece when it fits under them.
A piece that is taller than a page is reduced anyway, so they also move
with it when they leave more than half of a page. Otherwise they stay.

**Nothing to split.** When the content cannot be split and both edges are
too tall, the whole block is reduced on a new page.

**Geometry first.** The rules for reading, such as keeping a heading with
the content after it, give way here. The edge is checked before the block is
split by its children (`findTopEdgeToCut` in `src/node/modules/media.js`).

**Not covered:**

- The edge stays on the block, and the whole block is reduced, when a style
  of the document beats the cut, such as `!important` in the style
  attribute.
- A wrapper that holds only one image is laid out as one element: its
  padding is not cut off, and the image is reduced to the room next to it.
  The library cannot take an image out of its wrapper, so the wrapper wins,
  whatever it holds.
- The copy of a block repeats its `id`, its `::before` and `::after`, and
  its `min-height`.

Tests: `test/end2end/5000_media/5022_wrapper_edge`.

## The causes

Each cause has a probe: a page that shows it. The probes are made by hand
for now, and are added to `demo/` when the cause is understood.

| Cause | What happens now | To do |
|---|---|---|
| An element that has nothing to split by and does not fit the room of a part: a block whose height comes from its padding, its border, a `::before` element or a shadow tree; a paragraph of fewer than four lines (it is not cut, see `_minParagraphBreakableLines`); a line taller than the room; a part of a table that its splitter could not cut | Done. An empty block with a height from any source is a `box` (`isEmptyBox`, `hasDrawnHeight`), and it is placed like an image. An element that is still left without a type and is taller than the room is placed whole as an `unimplemented` element: it moves to the next page and is reduced to fit it, and the user gets a note (`wholeElementReduced`; the end of `_parseNode` in `src/pages/pages.js`). Tests: `test/end2end/5000_media/5018_nothing_to_split`. | |
| A wrapper whose padding or border is taller than the room, with content in it | Done, as a case that is not supported. The wrapper is placed as one piece: it moves to a new page and is reduced as a whole with its content to fit it, and the user is told with the number of the page (`oversizedEdgeMitigated`, `hasEdgeTallerThan`; see [UNSUPPORTED.md](UNSUPPORTED.md)). Tests: `test/end2end/5000_media/5022_wrapper_edge`. | |
| A box made by a padding in percent, with content in `position: absolute` in it | It goes past the bottom. The validator reports it. | Reduce it as a box. |
| Content drawn outside the box of its element: content that goes past a set height (`overflow: visible`), a shift with `position: relative` or `transform` | Done. The layout places the box, and what is drawn outside it may go past the bottom of the page. The bottom margin of the sheet takes in what goes past the body by less than the margin: the margin of the page is 0 in print, and the library draws the bottom margin of the paper. What goes further, even a quarter of a pixel, would make the printer add a page, or print the rest at the top of the next sheet over its content. After the layout, the validator finds such content and cuts it at the bottom of the body, with `overflow-y: clip` and `overflow-clip-margin`: what is drawn above that line stays as the author made it. Content past a set height is cut by its element; an element moved by `position: relative` or a transform is put in a wrapper that cuts it (only a block; an inline one is only reported). The user is told (`contentDrawnPastPage`, `_reportContentDrawnPastPages` and `_cutAtBottomOfBodies` in `src/validator.js`). Tests: `test/end2end/5000_media/5021_drawn_past_page`. | |
| An element in a shadow host with children that no slot takes | Done. An element that is not drawn, one with no box that is not `display: contents`, is skipped in the flow, as an element with `display: none` is, and the mark is kept on it (a rule of `shouldSkipFlowElement` in `src/node/modules/flowfilters.js`). The text right inside an element that is not drawn is skipped too (`isDirectTextDrawn`). So the layout does not split by them, does not start a page at them, and does not count them as content: a component whose children no slot takes is a box. Tests: `test/end2end/5000_media/5020_not_drawn_children`. | |
| A shadow host with a closed shadow root whose children are in named slots | A page break that the library inserts as a child of the host is not taken by any slot and is not drawn. | Take a host whose children have a `slot` attribute as whole. |
| An element with `display: inline` that is reduced, or a shadow host | Done. A transform does not apply to an inline element that is not replaced, and a custom element is inline by default. Such an element and every shadow host are reduced with `zoom` in the same wrapper, which zoom reduces in the layout too; the wrapper is measured (`setReductionScale` in `src/node/modules/fitters.js`, a temporary way until the research on zoom, #233). Tests: `test/end2end/5000_media/5019_inline_reduced`. | The width of an inline shadow host is not measured: its `scrollWidth` is 0, so a shadow tree wider than the page is not found, not reduced and not reported. |
| A row of a table taller than a page that cannot be reduced, for example because of the padding of a cell | It goes past the bottom of its page. It is reported (`rowTallerThanPageKept`). | |
| Floats, flex rows, text in columns | Not laid out yet (see [MEDIA_POLICY.md](MEDIA_POLICY.md) for flex rows). | Separate tasks. |

Found and fixed:

- A bottom margin of 0 (`data-print-bottom-margin`) made the printer add
  a page to every document, also one without any overflow. The cover of
  the footer (`page-footer::before`) stops 2px from the body to keep the
  border of the last element seen, and without a footer it lay 2px below
  the page chrome, which fills the printable area when the margin is 0.
  The space is now limited to the height of the footer (see
  `_chromeBorderSafeSpace` in `src/style.js`). Test: case 05 of
  `test/end2end/5000_media/5021_drawn_past_page`.

How the bottom of a sheet behaves (checked by printing):

- The bottom margin of the sheet takes in what goes past the body by less
  than the margin, under the safety placeholder of the paper: it is not
  seen on paper, and no page is added. Anything past the margin, even
  a quarter of a pixel, adds a page.

What does not cause overflow:

- A large top or bottom margin, even taller than a page: the margin at a
  page break is removed, so it does not move content past the bottom.
