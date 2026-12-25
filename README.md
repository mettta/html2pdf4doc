# HTML2PDF4DOC

`html2pdf4doc` is a JavaScript tool that allows you to print HTML pages or specific
sections of them with precision. It ensures accurate printing by dividing the
selected HTML content into printable pages and providing a preview in a browser.
Additionally, you have the option to customize the printed pages by adding a
front page and running titles according to your preferences.

Key features of HTML2PDF4DOC include:

- Precise printing of HTML pages or fragments, supporting various formats
  (default A4).
- The focus of the tool is printing documents that have titles, chapters,
  paragraphs, etc. Non-document content should be also supported just fine.
- Careful formatting and page splitting based on the logical content of a
  document: avoiding hanging lines, accurate printing of multipage tables, etc.
- The tool accurately renders HTML pages, showcasing exactly how they will
  appear on the printed page.
- It also offers a
  [Python API](https://github.com/strictdoc-project/html2pdf4doc_python),
  allowing you to programmatically print HTML to PDF.

With HTML2PDF4DOC, you can achieve high-quality printed outputs of your HTML content
while maintaining control over the formatting and layout.

## Building

```sh
npm install
npm run build
```

The build creates `dist/bundle.js`. It runs in a browser only: include it in a
page with a classic `<script>` tag, not `type="module"`. The examples below call
it `html2pdf4doc.min.js`, the name used by the
[Python API](https://github.com/strictdoc-project/html2pdf4doc_python).

For development, tests and releases, see
[docs/developer/README.md](docs/developer/README.md).

## HTML2PDF4DOC API

### Programmatic initialization

HTML2PDF4DOC can be initialized from JavaScript by loading the script with
`data-init="manual"` and then calling `HTML2PDF4DOC.init()`.

```html
<script data-init="manual" src="html2pdf4doc.min.js"></script>
<script>
  HTML2PDF4DOC.init({
    printPaperSize: 'A4',
  });
</script>
```

Programmatic options override options from the script tag.

### Waiting for async page rendering

HTML2PDF4DOC starts early enough in the page lifecycle to show its loading
spinner. It does not measure the final document dimensions or paginate the
printable content until after the browser `window.load` event.

If the page performs additional asynchronous rendering after `load` (for example
Mermaid or PlantUML diagrams), pass a `renderReady` option to
`HTML2PDF4DOC.init()`.

`renderReady` can be a promise, a function that returns a promise, or an array of
promises. HTML2PDF4DOC waits for it after `window.load` and before it measures
or changes the printable DOM.

```html
<script data-init="manual" src="html2pdf4doc.min.js"></script>
<script>
  HTML2PDF4DOC.init({
    renderReady: async () => {
      await Promise.all([
        mermaid.run(),
        renderPlantumlBlocks(),
      ]);
    },
  });
</script>
```

### Status panel

While HTML2PDF4DOC works, a small panel at the bottom right of the window
shows its progress. When the work is done, the panel shows the number of
pages and the time, and the issues if there were any (see
[Reporting issues](#reporting-issues)). An issue on a known page starts with
a link to that page. The panel can be closed, and it is never printed.

Each page can be reached by a link: `#html2pdf4docPage2` leads to page 2.
The id is on the element that starts the page in the laid out document,
`<html2pdf4doc-page page="2">`. Its top is at the bottom of the page before,
so the footer of that page is seen above.

The `data-status-panel` option sets where the panel is shown:

- `popup` (the default): at the bottom right of the window;
- a CSS selector: inside that element, for example a toolbar of the page.
  The element must be outside the content that HTML2PDF4DOC lays out;
- `none`: no panel.

```html
<script data-status-panel="#toolbar" src="html2pdf4doc.min.js"></script>
```

### Progress

On a long document the layout takes time. HTML2PDF4DOC reports its progress
with the `html2pdf4doc:progress` event on `document`. The `detail` of the
event has:

- `stage`: `"layout"` while the pages are found, `"preview"` while they are
  built;
- `percent`: in the layout, the approximate share of the document laid out;
- `page`: the number of the last page found or built;
- `pageCount`: in the preview, the number of pages.

Not more often than once a second, the progress is also written to the
console, for example `[HTML2PDF4DOC] Progress: layout 45% (page 120)`. A tool
that prints through a browser, such as a Python script with Selenium, can
read these lines from the console of the browser while the layout runs.

To report its progress, the layout pauses for a moment from time to time, at
least 250 ms apart. On long documents this makes the layout up to 7% longer;
the details are in
[docs/developer/PROGRESS.md](docs/developer/PROGRESS.md).

### Reporting issues

HTML2PDF4DOC sends events on `document` when it cannot produce the result it
planned. Listen to them to log, count or send the details. Each issue is also
written to the console with `console.warn`.

#### Resource issues

Before the layout, HTML2PDF4DOC waits for images and other resources. When a
resource fails to load or does not load in time, it sends the
`html2pdf4doc:resource-issue` event. The `detail` of the event has:

- `status`: `"error"` or `"timeout"`;
- `element`: the element of the resource, such as an `IMG`;
- `tag`: the tag name of the element.

#### Layout issues

When the layout gives a result worse than planned, HTML2PDF4DOC sends the
`html2pdf4doc:layout-issue` event. The events are sent when the layout is
finished, before the `html2pdf4doc-root` element gets the `success`
attribute. The `detail` of the event has:

- `kind`: what happened, one of:
  - `pageOverflow`: the content goes past the bottom of a page;
  - `tablePartReducedForSignpost`: a table part with its bottom signpost was
    taller than planned, and the part was reduced to keep the signpost on its
    page;
  - `bottomSignpostDoesNotFit`: the same, but the part could not be reduced;
  - `rowReducedBeyondLimitAfterNoHanging`: in a grid, the row after a
    no-hanging row was reduced more than usual, so that the no-hanging row
    does not stay alone at the bottom of a page;
  - `noHangingRowMayStayAlone`: in a grid, a no-hanging row may stay alone at
    the bottom of a page, because the row after it does not fit under it even
    reduced;
- `message`: a short text for people;
- `page`: the number of the page;
- `element`: the element the issue is about, or `null` for a whole page;
- `tag`: the tag name of the element;
- `elementId`, `elementTestId`: the `id` and the `data-testid` of the
  element, or `null`. They tell which element it is outside the page, for
  example in a Python script that reads the issues through Selenium;
- `difference`: by how many pixels the result differs from the plan, if known;
- `scale`: the scale applied to the element, if any.

The same issues are returned by `HTML2PDF4DOC.getLayoutIssues()` after the
layout. For example, with Selenium in Python, wait for the `success`
attribute and read the list; leave out `element`, which is not plain data
outside the page:

```python
WebDriverWait(driver, 60).until(lambda d: d.execute_script(
    "return document.querySelector('html2pdf4doc-root')?.hasAttribute('success')"
))
issues = driver.execute_script(
    "return HTML2PDF4DOC.getLayoutIssues().map(({ element, ...issue }) => issue)"
)
```

```html
<script>
  document.addEventListener('html2pdf4doc:layout-issue', (event) => {
    const issue = event.detail;
    console.log(issue.kind, 'on page', issue.page, issue.element);
  });
</script>
<script src="html2pdf4doc.min.js"></script>
```

Add the listener before the layout is finished, for example in a script
placed before the script of HTML2PDF4DOC.

#### Stage times

The time of each stage of the layout, in milliseconds, is returned by
`HTML2PDF4DOC.getStageTimes()`, in the order the stages started. It tells
which stage takes the time of a long document, without a profiler. The
stages:

- `waitForDocument`, `waitForLoad`: waiting for the page to be parsed and
  loaded;
- `renderReady`: waiting for the renderers of the page (see `renderReady`);
- `layout`, `preprocess`, `paper`: preparing the layout, loading the fonts
  and resources, measuring the paper;
- `pages`: finding the pages, the main work;
- `preview`, `toc`, `validator`: building the preview of the pages, setting
  the page numbers of the table of contents, checking the result.

In debug mode, the same times are also printed to the console in one line
when the layout is finished:

```
[HTML2PDF4DOC] Stage times: waitForDocument 0 ms, waitForLoad 25 ms, renderReady 0 ms, layout 15 ms, preprocess 21 ms, paper 18 ms, pages 102 ms, preview 7 ms, toc 1 ms, validator 62 ms
```

## How it works

Here is a general overview of what HTML2PDF4DOC does:

1. Using the CSS, it is possible to isolate a part of the page and allow the
   printer to print only that content.
2. Right in the browser, HTML2PDF4DOC shows how the printer will print content
   pages.
3. Since the printer inserts page breaks based solely on geometry, including in
   unexpected places, reading the printed document can be inconvenient. For
   example, a heading may be split from a paragraph, leaving a single hanging
   line at the end of a page, or a page may start with the last line or word of
   a paragraph, and so on. The algorithm handles such cases and determines where
   the printer needs to insert page breaks.
4. The resulting PDF can be enhanced by adding running titles, page numbers, and
   a cover page. This customization can be done using HTML templates.

### How HTML2PDF4DOC works with DOM

HTML2PDF4DOC attaches to an existing page and modifies its DOM to transform it into
a printable page.

HTML2PDF4DOC starts early in the page lifecycle so it can show its loading
spinner while the page is still settling. After the page has finished loading,
and after the optional `renderReady` programmatic option completes, it measures
the final DOM dimensions and starts paginating the printable content.

Users can choose specific content for printing, and if nothing is selected, the
whole page will be prepared for printing. To mark a particular HTML block as
printable, add the html2pdf4doc attribute to its tag.

### Three layers

When HTML2PDF4DOC processes an HTML page, it creates three layers:

1. **Paper flow** which is a layer with pages that visualizes the preview of the
   page for printing. The pages in this layer are blank white pages showing the
   geometry of the printed output.
2. **Content flow** which is a content layer with the user content that is split
   and arranged according to the pages of the layer 1.
3. **Overlay flow** which holds the running headers and footers of each page,
   on top of the content.

The algorithm does the following:

- If only a specific HTML block/tag is selected for printing with `[html2pdf4doc]`,
  it marks all other HTML tags as "don't print".
- It takes the inner content of the tag marked with `[html2pdf4doc]` out of the DOM.
  Let's call this content **printable content**.
- It processes the printable content and brings the updated content back to the
  DOM, in the form of the Content flow layer.
- At the same time, using `position: absolute`, the Paper flow layer is put
  behind the Content flow layer to provide a preview of how the printed content
  will look like on paper.

The main task and the challenge of the algorithm is to find the points where the
content must be split into separate pages.

### HTML layout edge cases

The algorithm considers several edge cases separately, for example, how to split
paragraphs of text, tables, multi-page tables, images, etc. If your document has
a sophisticated structure with a large number of non-trivially positioned
elements, the algorithm may produce unexpected results. In that case, the
algorithm will still visualize the result of its work, and you will be able to
see that something went wrong at a certain point. It is part of the project's
roadmap to implement as many such corner cases as possible.

### Estimating page content size

The algorithm knows exactly what are the physical dimensions of a printed page
based on a format selected by a user (i.e. the A4, A5 or A3 pages).

To estimate how much content can fit into a single page, the algorithm traverses
the content DOM top-down recursively, only descending into the child tags if
there is an opportunity for a smarter splitting of the content between pages.

For every given tag, the algorithm decides if it can place this tag on a current
page. If the whole tag's content fits into the page, the algorithm places it
entirely. If the tag's content only partially fits the page, the algorithm tries
to split the tag into two parts, one for this page and one for the next page.

In some cases, for example when handling an image that does not fit into one
page, the algorithm can downscale the image with a certain tolerance (currently,
to no less than 80% of the image's original size).

# Copyright

Copyright (c) 2021-2026 Maryna Balioura mettta@gmail.com.
