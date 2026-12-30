# Documentation notes

The project does not have full documentation yet. The notes in this folder
are written during the work, and the documentation will be put together
from them later. They are of two kinds:

- **How the product behaves and why.** What the library does with a
  document: how media is placed, which options a user has, what happens
  at page breaks. The reasons come from the subject: a document printed on
  paper to be read by people. These notes are the base for a user guide and
  for the requirements of the project.
  Examples: [MEDIA_POLICY.md](MEDIA_POLICY.md),
  [PAGE_BREAKS.md](PAGE_BREAKS.md) for the page breaks a user asks for,
  [KEEP_TOGETHER.md](KEEP_TOGETHER.md) for the no-hanging and no-break
  selectors, [LAYOUT_ISSUES.md](LAYOUT_ISSUES.md) for the problems of the
  layout the user is told about, and
  [UNSUPPORTED.md](UNSUPPORTED.md) for the cases that are not supported
  yet, and [OVERFLOW.md](OVERFLOW.md) for what makes content go past the
  bottom of a page and what the library does about it.
- **How the code works and how to change it.** Design of the algorithm,
  principles for writing code and solving problems in it.
  These notes are in [developer/](developer/). Start with
  [developer/LAYOUT.md](developer/LAYOUT.md), an overview of the layout
  from the code, which also says which older notes are outdated.
  How the library waits for images, fonts and the content of OBJECT and
  EMBED before the layout: [developer/RESOURCES.md](developer/RESOURCES.md).

A product note may refer to a code note for the details of how a rule is
implemented, and the other way round.

Folders named by date (`2025/`, `2026_04/`) hold older working notes and
plans. They may be outdated.
