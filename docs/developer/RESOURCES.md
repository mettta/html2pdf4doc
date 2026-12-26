# Waiting for the resources of the page

Before the layout measures the page, the library waits for what changes
the size of the content: fonts, images, background images, SVG images,
and the content of OBJECT and EMBED elements. The code is in
`src/preprocess/`. A resource that does not load is reported in the
"Resources" group (see [../LAYOUT_ISSUES.md](../LAYOUT_ISSUES.md)).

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

## After the limit (decided, not done yet)

Today, when the limit is over, the layout goes on with the size the
element has at that moment, but the resource still loads. If it comes
later, the element changes its size after the pages were counted, and the
content moves past the ends of its pages.

The decision: after the limit, the layout goes on without the resource,
and its late arrival must not change the layout. The box of each element
whose size depends on its resource (an image, an OBJECT, an EMBED) is
fixed at its current size, and the resource is fitted into that box
(`object-fit: contain`). A resource that comes before printing is still
drawn, inside the fixed box. A background image and an image inside an SVG
do not change the size of anything, so they need no fixed box. A late font
cannot be stopped: it is only reported.

The user is told that the resource did not load correctly: if the result
on the page is not good enough, reload the page, or check that the
resource can be reached.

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
