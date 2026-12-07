# Case catalog

A set of pages that show how the library lays out typical cases, one case
per page, with what is expected of each. It is for checking by eye that the
result is what was meant. It is not a set of tests: the tests check numbers
in `test/end2end`, and each case here names the tests that are close to it.

Start with `index.html`. It lists the cases by topic, with the essence of
each case and what is expected in short. A page of a case shows a fuller
description at the top. The description is outside the printed area
(`[html2pdf4doc]`), so it does not change the layout.

The pages load the library from `dist/bundle.js`, so build it first
(`npm run build`). Open a page as a file or through a local server.

## How the catalog is made

The cases are described in `generate.py`, and the HTML files are made from
it. Do not change a generated HTML file by hand: the change is lost the next
time the files are made. Each generated file says so in its first line.

To add or change a case, edit `generate.py` and run it from the root of the
repository:

```
python3 demo/generate.py
```

It needs only Python 3. It writes `index.html` and the pages of the cases.
A section of cases is a folder, and the cases of a section are numbered by
their order in `generate.py`. When a case is removed or moved, delete the
old HTML files of its section before the run, so that no file with an old
number is left.

A case is described by:

- a title, the essence of the case, and what is expected in short, for the
  table of contents;
- what is expected in full, for the page of the case;
- the content of the case: the HTML that is laid out. A gray striped block
  (`pusher()`) only takes space, to bring the case to the right place on
  the page;
- optionally, the styles of the case, extra options of the library, and the
  tests that are close to it.

All pages have the same size: 600px by 600px, with margins of 50px, so the
content of a page is 500px by 500px, as in the tests.

## Files

- `generate.py`: the description of the cases, and the script that makes
  the HTML files.
- `css/demo.css`: the styles of all pages. The colors are variables at the
  top of the file, so they can be changed in one place.
- `assets/`: the images of the cases. `star.jpg` is a square image of
  600px by 600px. `star_wide.jpg`, `star_tall.jpg` and `star_big.jpg` repeat
  it 3 times across, 3 times down, and 3 by 3, for images wider, taller and
  bigger than a page.
