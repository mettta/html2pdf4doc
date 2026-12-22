import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

# * For each piece of the row: the number of lines of the cells "a" and "b".
LINES = """
return [...document.querySelectorAll('tr')].map(tr => {
  const count = id => tr.querySelector(`[data-testid="${id}"]`)?.querySelectorAll('p').length ?? 0;
  return [count('a'), count('b')];
}).filter(([a, b]) => a || b);
"""


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check that the cells of
        #   a cut table row are measured aligned to the top for the whole
        #   cut. A table cell is always as tall as its row, and its
        #   vertical-align places the content inside it: in a cell aligned
        #   to the middle or to the bottom, the content stands lower when
        #   the cell is taller than its content. So the slicer aligns the
        #   cell to the top while it measures it (positioning.js). The
        #   slicer calls itself for an element cut inside the cell. The
        #   alignment must stay set until the whole cut of the cell ends, or
        #   the pieces of the cell are planned from one place and measured
        #   in another, and a piece goes past the bottom of its page.
        #   This is about tables only: vertical-align places the content of
        #   a table cell. In a grid, the alignment (align-items) places the
        #   cell itself in its area, and the content starts at the top of
        #   the cell.
        #   The fixture says how the row is made.

    def test_01(self):
        # Every piece of the row but the last holds as many lines of the
        # shorter cell, aligned to the middle, as of the taller one.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        pieces = self.execute_script(LINES)
        assert len(pieces) > 2, pieces
        b_left = 60
        for a, b in pieces[:-1]:
            # * The cell "b" has fewer lines in all: its last pieces may be
            # * shorter only because its lines have ended.
            assert b == min(a, b_left), pieces
            b_left -= b
