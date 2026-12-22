import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

#   The purpose of this group of tests is to check that the rows of a table,
#   and the cells of a grid, keep their numbers among their siblings in the
#   parts of the element. A document may style them by these numbers: a
#   table in two colors by `tr:nth-child(odd)`, the first or the last row by
#   `:first-child` and `:last-child`. Each part is a new element, where its
#   first row would be counted from 1 and a row in the middle of the element
#   could be the last child. The split puts hidden elements around the rows
#   of each part to keep the numbers (see _keepNumbersInParts in
#   rowSplitter.js).
#   Each row or cell holds its number in the element in data-n, and the
#   number of rows or cells in data-count. The test asks the browser which
#   selectors match each of them in the parts.
#   All cases fail on a build where the split does not keep the numbers.
#   The cases are made by test/end2end/generators/gen_table_grid_row_numbers.py.

# * The period of the numbers that the split keeps: 12 rows of a table,
# * 12 grid rows of a grid (the grids of this group have 3 columns).
TABLE_PERIOD = 12
GRID_PERIOD = 12 * 3

# * A JavaScript function that returns the rows or cells of the parts whose
# * place among their siblings is not the one they have in the element:
# * `:nth-child` (and `:nth-of-type` for a grid) up to the period,
# * `:first-child` only for the first one, `:last-child` only for the last.
WRONG_PLACES = '''
(period, ofType) => [...document.querySelectorAll('html2pdf4doc-content-flow [data-n]')]
  .map(element => {
    const n = Number(element.dataset.n);
    const count = Number(element.dataset.count);
    const k = (n - 1) % period + 1;
    return {
      n,
      nthChild: element.matches(`:nth-child(${period}n+${k})`),
      nthOfType: !ofType || element.matches(`:nth-of-type(${period}n+${k})`),
      firstChild: element.matches(':first-child') === (n === 1),
      lastChild: element.matches(':last-child') === (n === count),
    };
  })
  .filter(place => !(place.nthChild && place.nthOfType && place.firstChild && place.lastChild))
'''


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    def assert_places(self, period, of_type, count):
        # * count: the number of rows or cells in the parts, with each piece
        # * of a cut row, so that the check is known to see all of them.
        seen = self.execute_script('return document.querySelectorAll("html2pdf4doc-content-flow [data-n]").length')
        assert seen == count, seen
        wrong = self.execute_script(f'return ({WRONG_PLACES})({period}, {"true" if of_type else "false"})')
        assert not wrong, wrong

    def test_01(self):
        # * A table in three parts: each row keeps its number.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="r1"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="r50"]', 3)
        self.assert_places(TABLE_PERIOD, False, 50)

    def test_02(self):
        # * A table with a cut row: each piece of row 15 keeps its number.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="r15-line-1"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="r15-line-30"]', 2)
        # * 30 rows and a second piece of row 15.
        self.assert_places(TABLE_PERIOD, False, 31)

    def test_03(self):
        # * A grid in three parts: each cell keeps its number.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="r1-c1"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="r60-c3"]', 3)
        self.assert_places(GRID_PERIOD, True, 180)

    def test_04(self):
        # * A grid with a cut row: each cell of the pieces of grid row 15
        # * keeps its number.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="r15-line-1"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="r15-line-30"]', 2)
        # * 30 grid rows of 3 cells and a second piece of grid row 15.
        self.assert_places(GRID_PERIOD, True, 93)
