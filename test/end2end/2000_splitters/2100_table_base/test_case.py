import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

TOP_SIGNPOST = "//*[text()='(table continued)']"
BOTTOM_SIGNPOST = "//*[text()='(table continues on the next page)']"


def row(n):
    return f'//*[@data-testid="r{n}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check the basic split of
        #   a table: where a table starts, how it is split between its rows,
        #   what each part holds besides the rows (CAPTION, THEAD, TFOOT,
        #   the signposts "table continued"), and the rules of CSS that
        #   change the room of a part.
        #   Each body row is one line of text with a set line-height, so the
        #   layout moves whole rows (only the cases D* cut a row between its
        #   lines), and the room of each part is plain arithmetic. Most
        #   cases come in pairs: the content fits exactly, and the same
        #   content 1px taller does not.
        #   The fixtures are written by test/end2end/generators/gen_table_base.py.
        #   The comment of each fixture says how its numbers are chosen.

    def rows_on_pages(self, pages):
        # * pages: {page: (first row, last row)}. The rows go in order, so
        # * the first and the last row of each page say where every row is.
        for page, (first, last) in pages.items():
            self.helper.assert_element_on_the_page(row(first), page)
            self.helper.assert_element_on_the_page(row(last), page)

    def signposts(self, top_pages, bottom_pages):
        # * The top signposts are on the pages of the parts after the first
        # * one, the bottom signposts on the pages of the parts before the
        # * last one.
        top = self.find_elements(f'//html2pdf4doc-content-flow{TOP_SIGNPOST}')
        bottom = self.find_elements(f'//html2pdf4doc-content-flow{BOTTOM_SIGNPOST}')
        assert len(top) == len(top_pages), f'{len(top)} top signposts, expected {len(top_pages)}'
        assert len(bottom) == len(bottom_pages), f'{len(bottom)} bottom signposts, expected {len(bottom_pages)}'
        for i, page in enumerate(top_pages, 1):
            self.helper.assert_element_on_the_page(TOP_SIGNPOST, page, i)
        for i, page in enumerate(bottom_pages, 1):
            self.helper.assert_element_on_the_page(BOTTOM_SIGNPOST, page, i)

    def open_table_case(self, name, pages):
        self.helper.open_case(path_to_this_test_file_folder, name)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(pages)

    # ---- A. Where a table starts, and a table that is not split ------------

    def test_A1(self):
        # A table that fits is not split: one part, no signposts.
        self.open_table_case('A1', 1)
        self.rows_on_pages({1: (1, 5)})
        self.signposts([], [])

    def test_A2(self):
        # A table that ends exactly at the bottom of the page is not split.
        self.open_table_case('A2', 2)
        self.rows_on_pages({1: (1, 10)})
        self.signposts([], [])
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 2)

    def test_A3(self):
        # 1px more than A2: the table is split, and the room of the first
        # part is less the bottom signpost.
        self.open_table_case('A3', 2)
        self.rows_on_pages({1: (1, 9), 2: (10, 10)})
        self.signposts([2], [1])

    def test_A4(self):
        # Even the CAPTION and the THEAD do not fit at the bottom of the
        # page: the table starts page 2 whole, with no signpost above it.
        self.open_table_case('A4', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="caption"]', 2, 1)
        self.rows_on_pages({2: (1, 10), 3: (11, 20)})
        self.signposts([3], [2])

    def test_A5(self):
        # The CAPTION and the THEAD fit, the first row does not by 1px:
        # the table moves to page 2 whole, no part without rows is left.
        self.open_table_case('A5', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="caption"]', 2, 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="head"]', 2, 1)
        self.rows_on_pages({2: (1, 10), 3: (11, 20)})
        self.signposts([3], [2])

    def test_A6(self):
        # 1px less than A5: the first part holds exactly one row.
        self.open_table_case('A6', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="caption"]', 1, 1)
        self.rows_on_pages({1: (1, 1), 2: (2, 10), 3: (11, 20)})
        self.signposts([2, 3], [1, 2])

    # ---- B. The split between rows -----------------------------------------

    def test_B1(self):
        # No signposts: each part has the whole page for its rows.
        self.open_table_case('B1', 3)
        self.rows_on_pages({1: (1, 12), 2: (13, 24), 3: (25, 30)})
        self.signposts([], [])

    def test_B2(self):
        # The signposts take room: 11 rows in each part, not 12 as in B1.
        self.open_table_case('B2', 3)
        self.rows_on_pages({1: (1, 11), 2: (12, 22), 3: (23, 30)})
        self.signposts([2, 3], [1, 2])

    def test_B3(self):
        # The last part has no bottom signpost and gives its room to the
        # last row, which fits exactly.
        self.open_table_case('B3', 3)
        self.rows_on_pages({1: (1, 11), 2: (12, 22)})
        self.signposts([2], [1])
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 3)

    def test_B4(self):
        # The last row 1px taller than in B3 goes to a part of its own.
        self.open_table_case('B4', 3)
        self.rows_on_pages({1: (1, 11), 2: (12, 21), 3: (22, 22)})
        self.signposts([2, 3], [1, 2])

    def test_B5(self):
        # The THEAD is repeated in each part and takes its room: 10 rows.
        self.open_table_case('B5', 3)
        self.rows_on_pages({1: (1, 10), 2: (11, 20), 3: (21, 30)})
        for page in (1, 2, 3):
            self.helper.assert_element_on_the_page('//*[@data-testid="head"]', page, page)

    def test_B6(self):
        # The CAPTION is repeated in each part and takes its room.
        self.open_table_case('B6', 3)
        self.rows_on_pages({1: (1, 11), 2: (12, 21), 3: (22, 30)})
        for page in (1, 2, 3):
            self.helper.assert_element_on_the_page('//*[@data-testid="caption"]', page, page)

    def test_B7(self):
        # The TFOOT is in the last part only: the parts before keep no room
        # for it, and hold as many rows as in B2.
        self.open_table_case('B7', 3)
        self.rows_on_pages({1: (1, 11), 2: (12, 22), 3: (23, 30)})
        assert len(self.find_elements('//html2pdf4doc-content-flow//*[@data-testid="foot"]')) == 1
        self.helper.assert_element_on_the_page('//*[@data-testid="foot"]', 3)

    def test_B8(self):
        # The TFOOT fits exactly under the last row of the last part.
        self.open_table_case('B8', 3)
        self.rows_on_pages({1: (1, 11), 2: (12, 22)})
        self.helper.assert_element_on_the_page('//*[@data-testid="foot"]', 2)
        self.signposts([2], [1])

    def test_B9(self):
        # The TFOOT 1px taller than in B8 does not start a part alone: the
        # last row goes with it.
        self.open_table_case('B9', 3)
        self.rows_on_pages({1: (1, 11), 2: (12, 21), 3: (22, 22)})
        self.helper.assert_element_on_the_page('//*[@data-testid="foot"]', 3)

    def test_B10(self):
        # A long table: each middle part holds the same number of rows.
        self.open_table_case('B10', 6)
        self.rows_on_pages({1: (1, 11), 2: (12, 22), 3: (23, 33), 4: (34, 44), 5: (45, 55), 6: (56, 60)})
        self.signposts([2, 3, 4, 5, 6], [1, 2, 3, 4, 5])

    def test_B11(self):
        # The CAPTION, the THEAD, the TFOOT and the signposts together.
        self.open_table_case('B11', 4)
        self.rows_on_pages({1: (1, 10), 2: (11, 19), 3: (20, 28), 4: (29, 30)})
        self.helper.assert_element_on_the_page('//*[@data-testid="foot"]', 4)
        self.signposts([2, 3, 4], [1, 2, 3])

    def test_B12(self):
        # A row is as tall as its tallest cell, and moves whole.
        self.open_table_case('B12', 3)
        self.rows_on_pages({1: (1, 10), 2: (11, 20)})

    # ---- C. Rules of CSS that change the room of a part ----------------------

    def test_C1(self):
        # The vertical border-spacing is counted above each row, and below
        # the last row of a part: 10 rows and the spacing fit exactly.
        self.open_table_case('C1', 3)
        self.rows_on_pages({1: (1, 10), 2: (11, 20), 3: (21, 30)})

    def test_C2(self):
        # 1px less room than in C1: the spacing below r10 does not fit, and
        # r10 goes to page 2.
        self.open_table_case('C2', 4)
        self.rows_on_pages({1: (1, 9), 2: (10, 19), 3: (20, 29), 4: (30, 30)})

    def test_C3(self):
        # The shares of collapsed borders are counted, above the first row
        # and below the last row of a part: 10 rows fit exactly.
        self.open_table_case('C3', 3)
        self.rows_on_pages({1: (1, 10), 2: (11, 20), 3: (21, 30)})

    def test_C4(self):
        # 1px less room than in C3: the share of the border below r10 does
        # not fit, and r10 goes to page 2.
        self.open_table_case('C4', 4)
        self.rows_on_pages({1: (1, 9), 2: (10, 19), 3: (20, 29), 4: (30, 30)})

    def test_C5(self):
        # The padding and the borders of the cells are part of the rows.
        self.open_table_case('C5', 4)
        self.rows_on_pages({1: (1, 9), 2: (10, 17), 3: (18, 25), 4: (26, 30)})

    def test_C6(self):
        # A part is open where the table is cut: no border and no padding of
        # the table there, so a middle part has as much room for rows as in
        # B2.
        self.open_table_case('C6', 3)
        self.rows_on_pages({1: (1, 11), 2: (12, 22), 3: (23, 30)})

    def test_C9(self):
        # A table that moves to the next page whole has its top edge there,
        # and its first part, open at the cut, has no bottom edge: 11 rows.
        self.open_table_case('C9', 4)
        self.helper.assert_element_on_the_page(row(1), 2)
        self.rows_on_pages({2: (1, 11)})

    def test_C7(self):
        # A table that moves to the next page loses its top margin there.
        self.open_table_case('C7', 3)
        self.helper.assert_element_starts_page('//*[@data-testid="table"]', 2)
        self.rows_on_pages({2: (1, 10), 3: (11, 20)})

    def test_C8(self):
        # A CAPTION at the bottom is repeated in each part and takes the
        # same room as at the top.
        self.open_table_case('C8', 3)
        self.rows_on_pages({1: (1, 11), 2: (12, 21), 3: (22, 30)})
        for page in (1, 2, 3):
            self.helper.assert_element_on_the_page('//*[@data-testid="caption"]', page, page)

    def test_C10(self):
        # The last row of the table fits with the bottom frame of the table
        # under it: r13-r24 and the frame fill page 2 exactly.
        self.open_table_case('C10', 3)
        self.rows_on_pages({1: (1, 12), 2: (13, 24)})

    def test_C11(self):
        # The last row fits by itself, the bottom frame under it does not:
        # the row goes to page 3, where the table ends with its frame.
        self.open_table_case('C11', 3)
        self.rows_on_pages({1: (1, 12), 2: (13, 23), 3: (24, 24)})

    def test_C12(self):
        # The table and the bottom padding of the wrapper it ends fit on
        # page 1 exactly: the table is not split.
        self.open_table_case('C12', 2)
        self.rows_on_pages({1: (1, 12)})
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 2)
        self.signposts([], [])

    def test_C13(self):
        # The padding of the wrapper does not fit under the table: the
        # table is split, and its last part keeps room for the padding.
        self.open_table_case('C13', 2)
        self.rows_on_pages({1: (1, 11), 2: (12, 12)})

    # ---- D. A split through a row ------------------------------------------------

    def test_D1(self):
        # A row taller than a page is cut between its lines, and each piece
        # fills the room of its part.
        self.open_table_case('D1', 3)
        for line, page in ((1, 1), (21, 1), (22, 2), (43, 2), (44, 3), (50, 3)):
            self.helper.assert_element_on_the_page(f'//*[@data-testid="r2-l{line}"]', page)
        self.helper.assert_element_on_the_page(row(3), 3)

    def test_D2(self):
        # A row that does not fit the rest of the page is cut there, not
        # moved to the next page whole.
        self.open_table_case('D2', 2)
        for line, page in ((1, 1), (5, 1), (6, 2), (8, 2)):
            self.helper.assert_element_on_the_page(f'//*[@data-testid="r4-l{line}"]', page)
        self.helper.assert_element_on_the_page(row(5), 2)

    def lines_on_pages(self, row_n, lines):
        # * lines: {line: page} for the lines of the cut row row_n.
        for line, page in lines.items():
            self.helper.assert_element_on_the_page(f'//*[@data-testid="r{row_n}-l{line}"]', page)

    def test_D3(self):
        # The top padding of the cells of a cut row is counted once: the
        # padding and 10 lines fit exactly on page 1.
        self.open_table_case('D3', 3)
        self.lines_on_pages(1, {1: 1, 10: 1, 11: 2})

    def test_D4(self):
        # 1px less room than in D3: line 10 goes to page 2.
        self.open_table_case('D4', 3)
        self.lines_on_pages(1, {1: 1, 9: 1, 10: 2})

    def test_D5(self):
        # A line with a top margin in a padded cell is measured from the top
        # of the content of the cell, with its margin: it fits exactly.
        self.open_table_case('D5', 3)
        self.lines_on_pages(1, {1: 1, 3: 1, 4: 2})

    def test_D6(self):
        # 1px less room than in D5: line 3 goes to page 2.
        self.open_table_case('D6', 3)
        self.lines_on_pages(1, {2: 1, 3: 2})

    def test_D7(self):
        # A table that moves to the next page whole: the first piece of its
        # first row has the room of a part with no signpost above it, and
        # the block and 8 lines fit exactly.
        self.open_table_case('D7', 4)
        self.helper.assert_element_on_the_page('//*[@data-testid="block"]', 2)
        self.lines_on_pages(1, {1: 2, 8: 2, 9: 3, 30: 3, 31: 4})

    def test_D8(self):
        # 1px less room than in D7: line 8 goes to page 3.
        self.open_table_case('D8', 4)
        self.helper.assert_element_on_the_page('//*[@data-testid="block"]', 2)
        self.lines_on_pages(1, {7: 2, 8: 3, 29: 3, 30: 4})

    def test_D9(self):
        # The last piece of the last row has the room of the last part, less
        # the bottom padding of the table under it: 24 lines fit exactly.
        self.open_table_case('D9', 4)
        self.lines_on_pages(1, {25: 1, 26: 2, 50: 2, 51: 3, 74: 3})

    def test_D10(self):
        # One line more than in D9: line 75 goes to page 4.
        self.open_table_case('D10', 4)
        self.lines_on_pages(1, {51: 3, 74: 3, 75: 4})

    def test_D11(self):
        # The room left on page 1 is less than the least piece of r1, and the
        # table moves to page 2 whole: the first piece of r1 there has the
        # room of a part with no signpost above it, 23 lines.
        self.open_table_case('D11', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="pusher"]', 1)
        self.lines_on_pages(1, {1: 2, 23: 2, 24: 3, 40: 3})

    def test_D12(self):
        # The edge of D11: the room for 2 lines, and r1 starts on page 1.
        self.open_table_case('D12', 3)
        self.lines_on_pages(1, {1: 1, 2: 1, 3: 2, 24: 2, 25: 3})

    def test_D13(self):
        # Even the CAPTION and the THEAD do not fit on page 1: the table moves
        # to page 2 whole, and the first piece of r1 there has the room of
        # a part with no signpost above it, 20 lines.
        self.open_table_case('D13', 4)
        self.helper.assert_element_on_the_page('//*[@data-testid="caption"]', 2, 1)
        self.lines_on_pages(1, {1: 2, 20: 2, 21: 3, 39: 3, 40: 4})

    # ---- E. The height of the signposts (data-split-label-height) -----------

    def test_E1(self):
        # An empty value turns the signposts off, as "0" does in B1.
        self.open_table_case('E1', 3)
        self.rows_on_pages({1: (1, 12), 2: (13, 24), 3: (25, 30)})
        self.signposts([], [])

    def test_E2(self):
        # "1" is a length of 1px, not a switch: the signposts are drawn,
        # and take 1px each.
        self.open_table_case('E2', 3)
        self.rows_on_pages({1: (1, 12), 2: (13, 24), 3: (25, 30)})
        self.signposts([2, 3], [1, 2])

    def test_E3(self):
        # Signposts of 16px take 16px from each part: 12 rows in the first
        # part, 11 in a middle one.
        self.open_table_case('E3', 3)
        self.rows_on_pages({1: (1, 12), 2: (13, 23), 3: (24, 30)})
        self.signposts([2, 3], [1, 2])

    # ---- F. A cell that spans rows -------------------------------------------------

    def test_F1(self):
        # A part does not start inside a ROWSPAN group: both rows of the
        # group go to page 2, though the first one alone would fit.
        self.open_table_case('F1', 3)
        self.rows_on_pages({1: (1, 10), 2: (11, 12)})
