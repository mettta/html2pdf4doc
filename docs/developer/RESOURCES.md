# Waiting for the resources of the page

Before the layout measures the page, the library waits for what changes
the size of the content: fonts, images, background images, SVG images,
and the content of OBJECT and EMBED elements. The code is in
`src/preprocess/`. A resource that does not load is reported in the
"Resources" group (see [../LAYOUT_ISSUES.md](../LAYOUT_ISSUES.md)).

## What the browser waits for, and what the library waits for

The library starts its work after the load event of the window. The
browser holds that event until the images, OBJECT and EMBED elements of the
HTML have loaded, with no limit of its own. So for most resources the
waiting is done by the browser, and the limit of the library does not
come into play.

The library waits itself for what loads after the load event of the
window: an image that loads lazily, an image or an OBJECT added by a
script of the page, and the second loading of an OBJECT or an EMBED after
the layout moves it (see "OBJECT and EMBED" below). The limit matters for
these.

### Lazy images

An image with `loading="lazy"` is not requested at all while it is below
the screen. Left so, it would keep its empty box during the layout and get
its picture only when the page is scrolled down to it, after the pages were
counted, and the content would move past the ends of its pages. A printed
document needs all its images at once. So the library makes every image
load at once (`loading="eager"`), and takes the address of an image that a
script library would load lazily from attributes such as `data-src`
(`src/utils/forceLayoutParticipation.js`, tests in
`0003_loading_forceLayout`).

The browser does not hold the load event of the window for an image that
was switched to eager after the HTML was read, so the library waits for
these images itself, like for any image (`decode()`).

This runs after the whole HTML is read (DOMContentLoaded), so it finds
every image also when the script of the library is in the head of the
page without `defer` and starts before the rest of the HTML is read.

## The timeout is a last resort

Each wait has a timeout (`resourceTimeoutMs`, or `data-resource-timeout`
on the script). The library must not decide by it what happened to a
resource: on a busy machine a resource that loads fine can take longer
than the timeout, and it would be reported as "timeout" by mistake. The
result comes from what the browser tells: an event, the state of the
element. The timeout is only there for a resource that never answers, so
that the layout still starts.

The same goes for the tests. A test of a resource that loads, or that
fails in a way the browser tells, sets a long timeout, so that the result
of the test does not depend on the speed of the machine.

## After the limit

When the limit is over, the layout goes on without the resource, but the
resource still loads. If it came later and the element took its size, the
element would change its size after the pages were counted, and the
content would move past the ends of its pages. So the late arrival must
not change the layout: the box of each element whose size depends on its
resource (an image, an OBJECT, an EMBED) is fixed at the size it has when
the waiting ends, and the resource is fitted into that box
(`object-fit: contain`). A resource that comes before printing is still
drawn, inside the fixed box. A background image and an image inside an SVG
do not change the size of anything, so they need no fixed box. The code is
`_fixBoxesOfLateResources` in `src/preprocess/preprocess.js`.

The tests hold the resource on a local server until the layout has ended
(`test/end2end/helpers/held_resources.py`), so it comes after the limit on
every run, whatever the speed of the machine.

A font cannot be held in a box: a font that comes during the layout
changes the width of the text, and the pages counted before it are wrong.
Such a layout is of no use, however long it took. So all the fonts the
page declares are loaded before the layout, not only those already in use
(`src/preprocess/fonts.js`). A font can then come during the layout only
when it did not come within the limit, or when a script of the page
declares it later.

The library watches for fonts that finish loading from the end of the
waiting to the end of the validator. The validator decides whether such a
font has spoiled the pages: it checks that every page break lies on its
sheet and that every page ends within the body of its sheet. A font that
changed the height of the text moves the page breaks, and the validator
sees it; a font that did not is no problem. When the pages are spoiled,
the document is not shown: it is shown only after the validator. The user
gets the fact and what to do, in the status panel, the console and a
problem of the layout: the pages came out wrong because of the late font,
reload the page. The journal of decisions gets the details: which fonts,
which pages were out of their places, and whether the document was not
shown or was hidden later (`documentNotShown`, `documentHidden`), or that a
late font did no harm (`lateFontDidNoHarm`).

The fonts are watched after the document is shown too. A font that comes
later, for example one whose loading hung past the limit, makes the
validator check the pages again, and if they have moved, the document is
hidden with the same message. The end-to-end test holds the font on the
local server until the document is shown. A font that comes in the middle
of the layout could be tested in the browser only by guessing the moment,
so the watching itself is tested with a unit test.

Laying the page out again would need a copy of the page taken before the
layout, and documents can be very large, so a copy on every run is too
heavy. Instead, with the option `data-reload-on-late-font` (off by
default), the library reloads the page once: the font then usually comes
from the cache of the browser, within the limit. Before the reload it
leaves a mark in the session storage of the tab, with the address of the
page and the time, and takes the mark away when it starts again. A fresh
mark means that this run follows its own reload, so it does not reload a
second time: if the font is late again, the document stays hidden, and the
message asks to check that the font can be reached. Without the session
storage the page is not reloaded (`src/lateFontReload.js`). The option is
off by default to be safe: a program that waits for the end of the work,
such as html2pdf4doc_python, would see the work start again.

A font that fails to load does not spoil the layout, because the text is
measured and drawn with the same fallback font: it is only reported.

The user is told which resource did not load, and on which page: the
page is laid out without it, and if the result on the page is not good
enough, reload the page or check that the resource can be reached. For a
resource that did not come in time, the message also offers a longer wait
(`data-resource-timeout`). A font has no element, so its message has no
page.

## OBJECT and EMBED

An OBJECT or an EMBED shows another resource in its box: an SVG picture
(StrictDoc puts its pictures in `<object type="image/svg+xml">`), an HTML
page, an image. Without a set size it takes the size of its content, and
300 by 150 px while the content loads, so the layout must measure it
loaded.

The browser holds the load event of the window until these elements have
loaded. But the layout moves the content of the page into its own
elements, and an element taken out of the document and put back loads its
content again. So the library waits for this second loading
(`src/preprocess/objectsAndEmbeds.js`):

- It listens for the events from before the move, in the same task of the
  browser as the move. The second loading of a local file ends in a few
  milliseconds, before the library gets to the waiting step, and an event
  listened for later would be lost: the element would wait for the whole
  timeout and be reported as "timeout".
- An OBJECT with a page or an SVG picture, and every EMBED, fire "load".
  An OBJECT with an image fires "load" or "error".
- An OBJECT whose page or SVG picture fails fires nothing. It shows its
  fallback content (its children) instead, or an empty box when it has no
  children. The library sees this in the box of the element, right away or
  when the box changes its size (a ResizeObserver), and reports it as an
  error.

Known limits:

- An EMBED fires "load" even when its resource is missing, so a missing
  EMBED resource is not reported.
- An IFRAME also loads its page again after the move, but it is not
  awaited: its size never depends on its page.
- The behavior above was checked in Chrome with local files. A page of
  another origin in an OBJECT has a nested window too, and is treated the
  same way, but this was not checked.
