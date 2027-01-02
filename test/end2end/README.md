# End-to-end tests

A test lies in the group whose guarantee is broken when it fails. What the
example is built of (a table, a shadow host, an image) does not choose the
group.

## Start, configuration and output

| Group | What it guarantees | Not here |
| --- | --- | --- |
| `0001_hello_world` | The library starts and lays out the simplest document. | Anything about where pages break. |
| `0002_script` | Every way of adding the script works. | |
| `0003_loading_forceLayout` | Content that the browser loads or draws late is in place before the layout. | Errors of resources: `0004`. |
| `0004_resources_preprocess` | The layout waits for resources and reports the ones that fail. | |
| `0005_saved_page` | A saved laid out page is shown as it is, not laid out again. | |
| `0006_status_panel` | Styles of the document do not break the status panel, and the panel is not printed. | |
| `0007_long_document` | Page breaks stay right far down a long document. | |
| `1001_config__TODO` | Configuration options are read, including old names. | Options that change one rule of the layout are tested with that rule. |
| `1010_markup__TODO` | The preview and the page markers are built. | |
| `1100_paper_params__TODO` | Reserved for paper sizes and margins. | |
| `1200_templates__TODO` | Reserved for headers, footers and front page templates. | |
| `1400_service_elements` | Page numbers, also in a table of contents. | |
| `1900_decision_journal` | The journal tells what the layout decided. | The decisions themselves. |

## Pages and breaks

| Group | What it guarantees | Not here |
| --- | --- | --- |
| `1000_blocks_and_margins` | Blocks and their margins fill pages exactly. | |
| `1002_collapsed_margins` | Collapsed margins do not change where content lands. | |
| `1009_spetial_cases_` | Paragraphs with unusual content (empty, comment, line break) are handled. | |
| `1300_horizontal_overflow` | Content wider than the page is made to fit, left as the document wants it, or reported. | Content past the bottom of a page: `1500`. |
| `1500_vertical_overflow` | Nothing goes past the bottom of a page. | Content wider than the page: `1300`. |
| `1600_shadow_dom` | The layout reads a shadow host and its children as they are drawn. | How a block is reduced: `5000`. |
| `2000_splitters` | Text, lists, preformatted text, tables and grids are cut between pages in the right places. | Rules that a document sets about a break: `3000`. |
| `3000_page_break_rules` | Rules about a break are kept: no-break, no-hanging, forced break. | |
| `5000_whole_blocks` | A block that is not cut (image, formula, block of a set height) is recognized, moved or reduced, and printed whole. | Blocks taller than a page with nothing to cut by: `6000`. |
| `6000_extreme_geometry` | The layout still finishes and stays usable when a block, a space or nesting is far beyond a page. | Ordinary blocks that only do not fit the room left. |

## Whole documents

| Group | What it holds |
| --- | --- |
| `9000_strictdoc` | Cases taken from StrictDoc documents. |
| `9999_strictdoc_load` | Large StrictDoc documents, checked for their number of pages and main places. |

## Other folders

| Folder | What it holds |
| --- | --- |
| `_mocha_test` | Runs the Mocha tests in the browser. |
| `_random_tests`, `examples` | Example pages and tests. |
| `not_implemented_cases`, `not_implemented_strictdoc_cases` | Cases that the library does not handle yet. Their tests do not run. |
| `generators` | Scripts that write the case files, see its README. |
| `helpers` | Shared code of the tests. |

A `__TODO` at the end of a name marks a group that is not complete or is not
decided yet.
