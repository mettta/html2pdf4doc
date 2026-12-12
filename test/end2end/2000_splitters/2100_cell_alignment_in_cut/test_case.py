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
