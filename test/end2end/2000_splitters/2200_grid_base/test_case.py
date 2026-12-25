import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

SUMMARIZE_ISSUE = "i => ({ kind: i.kind, testId: i.elementTestId, page: i.page })"


def row(n):
    return f'//*[@data-testid="r{n}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check the basic split of
        #   a grid: where a grid starts, how it is split between its rows,
        #   what each part holds besides the rows (the row gap at a cut, the
        #   edges of the grid), and the rules of CSS that change the room of
        #   a part. It follows the plan of 2100_table_base. A grid part has
        #   no signposts, so each part has the whole page.
        #   Each cell is one line of text with a set line-height, so the
        #   layout moves whole rows (only the cases D* cut a row between its
        #   lines), and the room of each part is plain arithmetic. Most
        #   cases come in pairs: the content fits exactly, and the same
        #   content 1px taller does not.
        #   The harder properties of grids are checked by the other groups
        #   of the GRID block (2200-2299), and the content of cells by the
        #   groups table_grid_* (2300-2399).
        #   The fixtures are written by test/end2end/generators/gen_grid_base.py.
        #   The comment of each fixture says how its numbers are chosen.

    def rows_on_pages(self, pages):
        # * pages: {page: (first row, last row)}. The rows go in order, so
        # * the first and the last row of each page say where every row is.
        for page, (first, last) in pages.items():
            self.helper.assert_element_on_the_page(row(first), page)
            self.helper.assert_element_on_the_page(row(last), page)

    def lines_on_pages(self, row_n, lines):
        # * lines: {line: page} for the lines of the cut row row_n.
        for line, page in lines.items():
            self.helper.assert_element_on_the_page(f'//*[@data-testid="r{row_n}-l{line}"]', page)

    def open_grid_case(self, name, pages):
        self.helper.open_case(path_to_this_test_file_folder, name)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(pages)

    # ---- A. Where a grid starts, and a grid that is not split -------------

    def test_A1(self):
        # A grid that fits is not split.
        self.open_grid_case('A1', 1)
        self.rows_on_pages({1: (1, 5)})

    def test_A2(self):
        # A grid that ends exactly at the bottom of the page is not split.
        self.open_grid_case('A2', 2)
        self.rows_on_pages({1: (1, 10)})
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 2)

    def test_A3(self):
        # 1px more than A2: the last row goes to page 2.
        self.open_grid_case('A3', 2)
        self.rows_on_pages({1: (1, 9), 2: (10, 10)})

    def test_A4(self):
        # The first row does not fit by 1px: the grid starts page 2 whole.
        self.open_grid_case('A4', 3)
        self.rows_on_pages({2: (1, 12), 3: (13, 20)})

    def test_A5(self):
        # 1px less than A4: exactly one row fits on page 1.
        self.open_grid_case('A5', 3)
        self.rows_on_pages({1: (1, 1), 2: (2, 13), 3: (14, 20)})

    # ---- B. The split between rows -------------------------------------------

    def test_B1(self):
        # No signposts: each part has the whole page for its rows.
        self.open_grid_case('B1', 3)
        self.rows_on_pages({1: (1, 12), 2: (13, 24), 3: (25, 30)})

    def test_B2(self):
        # The row gap is shown at each cut between rows: 10 rows and the gap
        # below them fit exactly on page 1, a middle part has the gap on both
        # sides.
        self.open_grid_case('B2', 4)
        self.rows_on_pages({1: (1, 10), 2: (11, 19), 3: (20, 28), 4: (29, 30)})

    def test_B3(self):
        # 1px less room than in B2: the gap below r10 does not fit.
        self.open_grid_case('B3', 4)
        self.rows_on_pages({1: (1, 9), 2: (10, 18)})

    def test_B4(self):
        # A long grid: each part holds the same number of rows.
        self.open_grid_case('B4', 5)
        self.rows_on_pages({1: (1, 12), 2: (13, 24), 3: (25, 36), 4: (37, 48), 5: (49, 60)})

    def test_B5(self):
        # A row is as tall as its tallest cell, and moves whole.
        self.open_grid_case('B5', 3)
        self.rows_on_pages({1: (1, 11), 2: (12, 22)})

    # ---- C. Rules of CSS that change the room of a part ----------------------

    def test_C1(self):
        # The padding and the border of the grid are only where the grid
        # starts and ends: each part fits exactly.
        self.open_grid_case('C1', 4)
        self.rows_on_pages({1: (1, 12), 2: (13, 24), 3: (25, 36)})

    def test_C2(self):
        # 1px more on each edge than in C1: the first and the last part hold
        # one row less, a middle part is not changed.
        self.open_grid_case('C2', 4)
        self.rows_on_pages({1: (1, 11), 2: (12, 23), 3: (24, 35), 4: (36, 36)})

    def test_C3(self):
        # A grid that moves to the next page loses its top margin there.
        self.open_grid_case('C3', 3)
        self.helper.assert_element_starts_page('//*[@data-testid="grid"]', 2)
        self.rows_on_pages({2: (1, 12), 3: (13, 20)})

    def test_C4(self):
        # A grid that moves to the next page whole has its top edge there,
        # and its first part has the room under it: 11 rows, not 12.
        self.open_grid_case('C4', 5)
        self.helper.assert_element_starts_page('//*[@data-testid="grid"]', 2)
        self.rows_on_pages({2: (1, 11)})

    def test_C5(self):
        # The parts of a grid with overflow: auto do not scroll, so the text
        # that sticks out of a cell does not add a scrollbar to its part.
        self.open_grid_case('C5', 3)
        self.rows_on_pages({1: (1, 12), 2: (13, 24), 3: (25, 30)})
        self.helper.assert_elements_have_no_scrollbars('//*[@data-testid="grid"]')

    def test_C6(self):
        # A cell with a set height keeps its box-sizing when its width is
        # fixed, so it keeps its height with the padding and the border.
        self.open_grid_case('C6', 3)
        self.helper.assert_element_height_between(row(1), 39.5, 40.5)
        self.rows_on_pages({1: (1, 12), 2: (13, 24), 3: (25, 30)})

    def test_C7(self):
        # The last row of the grid has the bottom edge of the grid below it:
        # r35 does not fit on page 3 with it by 1px, and goes to page 4.
        self.open_grid_case('C7', 4)
        self.rows_on_pages({1: (1, 11), 2: (12, 23), 3: (24, 34), 4: (35, 35)})

    def test_C8(self):
        # The grid and the bottom padding of the wrapper it ends fit on
        # page 1 exactly: the grid is not split.
        self.open_grid_case('C8', 2)
        self.rows_on_pages({1: (1, 12)})
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 2)

    def test_C9(self):
        # The padding of the wrapper does not fit under the grid: the grid
        # is split, and its last part keeps room for the padding.
        self.open_grid_case('C9', 2)
        self.rows_on_pages({1: (1, 11), 2: (12, 12)})

    # ---- D. A split through a row ------------------------------------------------

    def test_D1(self):
        # A row taller than a page is cut between its lines, and each piece
        # fills the room of its part.
        self.open_grid_case('D1', 3)
        self.lines_on_pages(2, {1: 1, 23: 1, 24: 2, 48: 2, 49: 3, 50: 3})
        self.helper.assert_element_on_the_page(row(3), 3)

    def test_D2(self):
        # A row that does not fit the rest of the page is cut there, not
        # moved to the next page whole.
        self.open_grid_case('D2', 2)
        self.lines_on_pages(4, {1: 1, 5: 1, 6: 2, 8: 2})

    def test_D3(self):
        # The top padding of a cell of a cut row is counted once: the
        # padding and 10 lines fit exactly on page 1.
        self.open_grid_case('D3', 3)
        self.lines_on_pages(1, {1: 1, 10: 1, 11: 2})

    def test_D4(self):
        # 1px less room than in D3: line 10 goes to page 2.
        self.open_grid_case('D4', 3)
        self.lines_on_pages(1, {1: 1, 9: 1, 10: 2})

    def test_D5(self):
        # A line with a top margin in a padded cell is measured from the top
        # of the content of the cell, with its margin: it fits exactly.
        self.open_grid_case('D5', 3)
        self.lines_on_pages(1, {1: 1, 3: 1, 4: 2})

    def test_D6(self):
        # 1px less room than in D5: line 3 goes to page 2.
        self.open_grid_case('D6', 3)
        self.lines_on_pages(1, {2: 1, 3: 2})

    def test_D7(self):
        # A part in the middle of a cut row has no edges of the grid, as a
        # part between cuts of rows: each piece fits exactly.
        self.open_grid_case('D7', 3)
        self.lines_on_pages(1, {1: 1, 24: 1, 25: 2, 49: 2, 50: 3})

    def test_D8(self):
        # 1px more on each edge than in D7: the first piece holds one line
        # less, the middle piece is not changed.
        self.open_grid_case('D8', 3)
        self.lines_on_pages(1, {1: 1, 23: 1, 24: 2, 48: 2, 49: 3, 50: 3})

    # ---- E. A cell that spans rows -------------------------------------------------

    def test_E1(self):
        # A cell that spans two rows keeps them in one part.
        self.open_grid_case('E1', 3)
        self.rows_on_pages({1: (1, 11), 2: (12, 13)})

    # ---- F. Grids that are not split yet ----------------------------------------------

    def test_F1(self):
        # A grid with an empty row track is not split yet. Until it is, it
        # is reduced as a whole to fit its page, and the user is told that
        # the layout is not supported.
        self.helper.open_case(path_to_this_test_file_folder, 'F1')
        self.helper.assert_html2pdf4doc_success()
        # * The height is the drawn one, with the transform of the reduced
        # * grid (the element size Selenium gives does not have it).
        self.helper.assert_element_height_between('//*[@data-testid="grid"]', 0, 500.5)
        issues = self.execute_script(f'return HTML2PDF4DOC.getLayoutIssues().map({SUMMARIZE_ISSUE})')
        assert not [i for i in issues if i['kind'] == 'pageOverflow'], issues
        assert [i for i in issues if i['testId'] == 'grid'], issues

    def check_unsupported_layout(self, case):
        # A grid with a layout that the split does not support yet: like F1,
        # it is reduced as a whole to fit its page, and the user is told.
        self.helper.open_case(path_to_this_test_file_folder, case)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="r1"]', 1)
        self.helper.assert_element_height_between('//*[@data-testid="grid"]', 0, 500.5)
        issues = self.execute_script(f'return HTML2PDF4DOC.getLayoutIssues().map({SUMMARIZE_ISSUE})')
        assert not [i for i in issues if i['kind'] == 'pageOverflow'], issues
        assert [i for i in issues if i['kind'] == 'unsupportedGridLayout' and i['testId'] == 'grid'], issues
        self.helper.assert_layout_issue_recorded('unsupportedGridLayout', count=1)

    def test_F2(self):
        # The cells flow by columns.
        self.check_unsupported_layout('F2')

    def test_F3(self):
        # The cells fill the holes of the grid (dense).
        self.check_unsupported_layout('F3')

    def test_F4(self):
        # The grid has named areas.
        self.check_unsupported_layout('F4')

    def test_F5(self):
        # The columns have named lines.
        self.check_unsupported_layout('F5')

    def test_F6(self):
        # The rows have set heights (grid-template-rows). Each part is a copy
        # of the grid and would get all its tracks: parts of the whole height
        # of the grid, past the bottom of their pages.
        self.check_unsupported_layout('F6')

    # ---- G. Styles of the grid that the split leaves as they are -------------
    # * The split measures with getBoundingClientRect and sets no styles on
    # * the grid: a style that would move the grid for the time of the split
    # * would give its first part a room it does not have. An overflow is
    # * caught by the console assert of the fixture.

    def no_overflow(self):
        issues = self.execute_script(f'return HTML2PDF4DOC.getLayoutIssues().map({SUMMARIZE_ISSUE})')
        assert not [i for i in issues if i['kind'] == 'pageOverflow'], issues

    def test_G1(self):
        # A grid that is not positioned, with top: -40px in its styles.
        self.open_grid_case('G1', 2)
        self.rows_on_pages({1: (1, 10), 2: (11, 20)})
        self.no_overflow()

    def test_G2(self):
        # A sticky grid with top: -40px on a page that is not scrolled.
        self.open_grid_case('G2', 2)
        self.rows_on_pages({1: (1, 10), 2: (11, 20)})
        self.no_overflow()
