# Page breaks asked by the user

The library cuts a document into pages by itself. A user can also ask for
a new page at a given place: before a chapter, after a title page. This
note says how such a break is placed and when it is not followed.

## How to ask for a break

- `data-page-break-before-selectors`: a new page starts before each
  element that matches.
- `data-page-break-after-selectors`: a new page starts after each element
  that matches.
- `data-forced-page-break-selectors`: a new page starts before each
  element that matches, as with the "before" selectors.
- The element `<html2pdf4doc-print-forced-page-break>` put into the
  document by hand: a new page starts at its place. It is always in the
  list of forced breaks.

Each option is a list of CSS selectors separated by spaces, so one
selector cannot have a space in it (no descendant combinator).

The selectors `:first-child`, `:last-child` and `:only-child` are read as
the author means them, not only as CSS does. CSS does not see text: in
`<p>Some text <b>bold</b></p>` the `b` is the first child for CSS, but
for the reader the paragraph starts with the text. Such a match is not
used (see `resolveConfigSelectorConstraints` in
`src/node/modules/selectorHeuristics.js`).

## A break goes before or after the whole block

A break asked before an element that starts its parent is put before the
parent. The rule climbs as long as the element is the first in its
parent, through several levels: a heading that is the first element of
a section that is the first element of a chapter gives a break before the
chapter. In the same way, a break asked after an element that ends its
parent is put after the parent.

Why: a page is a column of blocks one under another. When an element
starts its parent, the top of the element and the top of the parent are
at the same place on the page, and a break before the element is a break
before the parent. Put inside the parent, the break would leave the top
edge of the parent (its border, its padding, its background) alone at the
end of the previous page.

Elements that are not shown (`display: none`, `SCRIPT`, `TEMPLATE`) do
not count when the rule looks for the first or the last element.

Code: `findBetterForcedPageStarter`, `findFirstChildParent` and
`findLastChildParent` in `src/node/modules/pagebreaks.js`, called from
`_prepareForcedPageBreakElements` in `src/pages/pages.js`.

## When a break is not made

- A break asked by the "before" or the forced selectors before the first
  element of the document, and a break asked by the "after" selectors
  after its last element, are dropped: they would give an empty page.
  A selector says where chapters start, and the first one starts the
  document anyway. The first element is found with the climb above, so
  a heading at the very start of the first section of the document is the
  first element too.
- A marker `<html2pdf4doc-print-forced-page-break>` put by hand is
  different: it is a request for a break at its place, also at the very
  start or at the very end of the document, where it gives an empty page.
  The user asks for that page.
- Several rules may point to the same place, for example a break before
  a section and a break before its first heading, or a break after one
  element and before the next one. Only one break is made there, so no
  empty page appears.
- A break inside a row of a table or a grid is not followed, and the
  user is told about it in the layout issues (`pageBreakInRowIgnored`).
  This includes a break that the climb above brings between two rows of
  a table or a grid. See [UNSUPPORTED.md](UNSUPPORTED.md), "A page break
  inside a row of a table or a grid". A break before the first element of
  a table or a grid climbs to the table or the grid, and it is followed.

## A forced break and the no-hanging rule

A heading must not be the last element on a page (the no-hanging rule,
see `data-no-hanging-selectors`). A break asked by the user does not take
the elements before it into account: if a heading stands right before the
break, it stays at the end of its page. The user asked for the break at
that place, and the library does not move it.

## Margins at a page break

The elements on both sides of a page break lose their outer margins: the
top of a page starts with the content, not with empty space. To keep space
at the top of a new page, for example above a chapter heading, use padding
instead of margin, such as a top padding on the element that the break
selectors match.

A break asked by the user is an empty element that the library inserts, or
that the document holds. The library looks through it: the margin of the
content after it is removed as at any cut, and it takes no room of the page
(`getElementAfterPageBreak` in `src/node/modules/selectors.js`).
