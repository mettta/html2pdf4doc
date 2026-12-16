import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))
case01_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "case01.html")
)
case1_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "case1.html")
)
case7_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "case7.html")
)
case8_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "case8.html")
)
case9_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "case9.html")
)


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests (01*)
        #   is to check the simplest GRID splitting mechanism
        #   (splitting between lines, not within a line)
        #   under different line formation conditions.

        #   The height of the lines is expected to be stable.
        #   With the correct GRIG split, the lines will be distributed across the pages as follows:
        #     1) 0, 1-3
        #     2) 4-9
        #     3) 10-12

        #   And it is expected that when changing
        #   the align/justify parameters of cells in a "row",
        #   the splitting result will be stable.

        #   The other tests of the group check single cases of the split of
        #   a grid, each with its own fixture:
        #   - 1: a grid with no explicit grid columns for the cells, and
        #     position: static on the grid;
        #   - 7, 8, 9: a single grid row with long content is cut; 8 and 9
        #     have a block that cannot be split (like_image) in the row;
        #   - 20, 22: the content of a cell has a bottom padding, and the first
        #     piece of the cut row must not go past its window by it
        #     (#content_padding_bottom_overflow);
        #   - 21, 25: a block at the start of the second row is reduced into
        #     the space left on the page;
        #   - 23: a single row cut into many parts (the loop guard);
        #   - 24: a grid with overflow: auto shows no scrollbars in its parts;
        #   - 26: a cell with a set height and paddings keeps its height.
    def test_01(self):
        # 3 pages
        self.helper.do_open(case01_html_file_url)
        self.helper.assert_document_has_pages(3)
        # # 1
        self.helper.assert_element_on_the_page('//*[@data-testid="L3-3"]', 1)
        # 2
        self.helper.assert_element_on_the_page('//*[@data-testid="L4-1"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="L9-3"]', 2)
        # 3
        self.helper.assert_element_on_the_page('//*[@data-testid="L10-1"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="L12-3"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 3)

    def test_1(self):
        # * Monotonic grid splits.
        # * a) The case without explicit `grid-columns` for cells.
        # * b) Overflow with `position: static` for grid container.
        # 2 pages
        self.helper.do_open(case1_html_file_url)
        self.helper.assert_document_has_pages(2)
        # # 1
        self.helper.assert_element_on_the_page('//*[@data-testid="L9-1"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="L9-2"]', 1)
        # 2
        self.helper.assert_element_on_the_page('//*[@data-testid="L10-2"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="L10-2"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 2)

    def test_7(self):
        # * Single grid row with long content is sliced via slicers.
        # * Expect at least two parts across pages with content preserved.
        self.helper.do_open(case7_html_file_url)
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-4"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-5"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-8"]', 2)

    def test_8(self):
        # * last chunk has problematic height (inf. loop)
        self.helper.do_open(case8_html_file_url)
        self.helper.assert_document_has_pages(4)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-4"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-5"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-7"]', 3)
        # TODO: last chunk should be split
        # self.helper.assert_element_on_the_page('//*[@data-testid="chunk-8"]', '???')

    def test_9(self):
        # * @data-testid="like_image" was scaled
        # * A single grid row with a block that cannot be split in the middle
        # * of its content: the block is reduced to fit page 2, between the
        # * text before it (page 1) and after it (page 3).
        self.helper.do_open(case9_html_file_url)
        self.helper.assert_document_has_pages(3)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-4"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-5"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-8"]', 3)

    def test_20(self):
        # * The second cell of the row has content with a bottom padding of
        # * 8px, made of thin lines (fillers). The row is cut: its first piece
        # * stays on page 1 under the pusher and must not go past the bottom
        # * of page 1 by the padding, and the rest goes to page 2.
        chunk_1 = '//*[@data-testid="root-element"][1]'
        chunk_2 = '//*[@data-testid="root-element"][2]'
        self.helper.open_case(path_to_this_test_file_folder, '20')
        self.helper.assert_document_has_pages(2)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="pusher"]', 1)
        self.helper.assert_element_on_the_page(chunk_1, 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page(chunk_2, 2)

    def test_21(self):
        # * The block of the second row is taller than a full page.
        # * The space left on page 2 under the first row is more than half
        # * of a page, so the block is reduced into it and the row stays
        # * on page 2. On page 3 it would be reduced to the page in any case.
        # * Case 25 is the same grid with a block a little taller than the space.
        chunk_1 = '//*[@data-testid="root-element"][1]'
        chunk_2 = '//*[@data-testid="root-element"][2]'
        self.helper.open_case(path_to_this_test_file_folder, '21')
        self.helper.assert_document_has_pages(2)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="pusher"]', 1)
        self.helper.assert_element_on_the_page(chunk_1, 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page(chunk_2, 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="L111-2"]', 2)

    def test_22(self):
        # * The same as case 20, with text in the content: the first piece,
        # * with the first line (value10), stays on page 1.
        chunk_1 = '//*[@data-testid="root-element"][1]'
        chunk_2 = '//*[@data-testid="root-element"][2]'
        self.helper.open_case(path_to_this_test_file_folder, '22')
        self.helper.assert_document_has_pages(2)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="pusher"]', 1)
        self.helper.assert_element_on_the_page(chunk_1, 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="value10"]', 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page(chunk_2, 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 2)

    def test_23(self):
        # * Single grid row with long content spans many pages.
        # * The row is sliced into more parts than 6 times the initial
        # * row count. Before the fix, the loop guard of grid.split
        # * counted only the initial rows and stopped the render.
        # * One row and one part per page: any count above 7 pages covers
        # * the case. The exact count is checked so that a change in how
        # * much of the row fits on a page is noticed; it is 12 when the
        # * middle parts of the row give no room to the padding of the
        # * grid, which is not shown where the grid is cut.
        self.helper.open_case(path_to_this_test_file_folder, '23')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(12)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-80"]', 12)

    def test_24(self):
        # * The grid has overflow: auto, like the StrictDoc requirement view.
        # * The first part ends on a label row whose text sticks out
        # * a little below the label box. The parts must not show
        # * scrollbars: they would make the first part taller than
        # * the space left on page 1 and push the whole grid to page 2.
        self.helper.open_case(path_to_this_test_file_folder, '24')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="pusher"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="title"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="label-statement"]', 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 2)
        # 3 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 3)
        self.helper.assert_elements_have_no_scrollbars('//*[@data-testid="grid-under-test"]')

    def test_25(self):
        # * The second row starts with a block that cannot be split
        # * and is a little taller than the space left on page 2.
        # * Reduced, it keeps more than 80% of its height, so it is reduced
        # * and stays on page 2 instead of moving to page 3.
        # * Case 21 is the same grid with a block taller than a full page.
        chunk_1 = '//*[@data-testid="root-element"][1]'
        chunk_2 = '//*[@data-testid="root-element"][2]'
        self.helper.open_case(path_to_this_test_file_folder, '25')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="pusher"]', 1)
        self.helper.assert_element_on_the_page(chunk_1, 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page(chunk_2, 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="block-wrapper"]', 2)

    def test_26(self):
        # * Fixing the widths of the cells keeps their box-sizing, so a cell
        # * with a set height and paddings keeps its height.
        self.helper.open_case(path_to_this_test_file_folder, '26')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="header"]', 1)
        self.helper.assert_element_height_between('//*[@data-testid="header"]', 63, 65)
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 2)
