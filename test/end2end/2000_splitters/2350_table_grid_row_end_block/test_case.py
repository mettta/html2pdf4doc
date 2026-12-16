import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

BLOCK = '//*[@data-testid="like_image"]'
BLOCK_2 = '//*[@data-testid="like_image_2"]'
OTHER = '//*[@data-testid="other"]'


def p(n, prefix='p'):
    return f'//*[@data-testid="{prefix}-{n}"]'


def tid(name):
    return f'//*[@data-testid="{name}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check a block that cannot
        #   be split and stands at the end of a table or grid cell, after some
        #   paragraphs, when it does not fit in the rest of the page.
        #   It follows the same media policy as in the main flow of the page
        #   (docs/MEDIA_POLICY.md): it is reduced to stay on the page if it
        #   keeps more than 80% of its height, or if the space left is at least
        #   half of a page; otherwise it moves on and keeps its size.
        #   When it is reduced, the cell ends with it, and the cell has nothing
        #   on the next page. The other cells of the row are cut as usual.
        #   The block in the middle of a cell is tested in 2345_table_grid_row_middle_block.

        #   The cases vary:
        #   - where the cell is in the row and what is next to it (01-10);
        #   - where the row is in the table (11, 12);
        #   - which rule decides (13-19);
        #   - how the block is nested in the cell (20-23);
        #   - the block is on a later page of a long row (24, 25).
        #   Blocks marked like_image stand in for images. In most cases about
        #   300px are left under six paragraphs on page 1 for a block of 480px.

    def assert_reduced_on_page_1(self, block=BLOCK):
        self.helper.assert_element_on_the_page(block, 1)
        self.helper.assert_element_height_between(block, 250, 340)

    # * Where the cell is in the row, and what is next to it.

    def test_01(self):
        # * The only cell of a table.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(6), 1)
        self.assert_reduced_on_page_1()

    def test_02(self):
        # * The only cell of a grid row.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(6), 1)
        self.assert_reduced_on_page_1()

    def test_03(self):
        # * The last cell of a table row.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(OTHER, 1)
        self.assert_reduced_on_page_1()

    def test_04(self):
        # * The last cell of a grid row.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(OTHER, 1)
        self.assert_reduced_on_page_1()

    def test_05(self):
        # * The first cell of a table row.
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(OTHER, 1)
        self.assert_reduced_on_page_1()

    def test_06(self):
        # * The first cell of a grid row.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(OTHER, 1)
        self.assert_reduced_on_page_1()

    def test_07(self):
        # * A long cell before it in a table row: the long text goes on
        # * on page 2, the block stays on page 1.
        self.helper.open_case(path_to_this_test_file_folder, '07')
        self.helper.assert_html2pdf4doc_success()
        self.assert_reduced_on_page_1()
        self.helper.assert_element_on_the_page(p(1, 'q'), 1)
        self.helper.assert_element_on_the_page(p(24, 'q'), 2)

    def test_08(self):
        # * A long cell after it in a table row.
        self.helper.open_case(path_to_this_test_file_folder, '08')
        self.helper.assert_html2pdf4doc_success()
        self.assert_reduced_on_page_1()
        self.helper.assert_element_on_the_page(p(1, 'q'), 1)
        self.helper.assert_element_on_the_page(p(24, 'q'), 2)

    def test_09(self):
        # * A long cell after it in a grid row.
        self.helper.open_case(path_to_this_test_file_folder, '09')
        self.helper.assert_html2pdf4doc_success()
        self.assert_reduced_on_page_1()
        self.helper.assert_element_on_the_page(p(1, 'q'), 1)
        self.helper.assert_element_on_the_page(p(24, 'q'), 2)

    def test_10(self):
        # * Both cells end with a block: each cell decides on its own block.
        self.helper.open_case(path_to_this_test_file_folder, '10')
        self.helper.assert_html2pdf4doc_success()
        self.assert_reduced_on_page_1()
        self.assert_reduced_on_page_1(BLOCK_2)

    # * Where the row is in the table.

    def test_11(self):
        # * Rows after it in a table: the table is cut after the row.
        self.helper.open_case(path_to_this_test_file_folder, '11')
        self.helper.assert_html2pdf4doc_success()
        self.assert_reduced_on_page_1()
        self.helper.assert_element_on_the_page(tid('row-2'), 2)

    def test_12(self):
        # * Rows after it in a grid.
        self.helper.open_case(path_to_this_test_file_folder, '12')
        self.helper.assert_html2pdf4doc_success()
        self.assert_reduced_on_page_1()
        self.helper.assert_element_on_the_page(tid('row-2'), 2)

    # * Which rule decides.

    def test_13(self):
        # * Less than half of a page, but more than 80% kept: reduced a little.
        self.helper.open_case(path_to_this_test_file_folder, '13')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(11), 1)
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 153, 189)

    def test_14(self):
        # * Less than half of a page and less than 80% kept: moves on.
        self.helper.open_case(path_to_this_test_file_folder, '14')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(11), 1)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 298, 302)

    def test_15(self):
        # * The same in a grid.
        self.helper.open_case(path_to_this_test_file_folder, '15')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(11), 1)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 298, 302)

    def test_16(self):
        # * A no-scale block moves on and keeps its size.
        self.helper.open_case(path_to_this_test_file_folder, '16')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(6), 1)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 418, 422)

    def test_17(self):
        # * The same in a grid.
        self.helper.open_case(path_to_this_test_file_folder, '17')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(6), 1)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 418, 422)

    def test_18(self):
        # * A no-scale block moves with the last link of the chain only.
        self.helper.open_case(path_to_this_test_file_folder, '18')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('title'), 1)
        self.helper.assert_element_on_the_page(tid('label'), 2)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 298, 302)

    def test_19(self):
        # * An ordinary block moves with the whole chain.
        self.helper.open_case(path_to_this_test_file_folder, '19')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(4), 1)
        self.helper.assert_element_on_the_page(tid('title'), 2)
        self.helper.assert_element_on_the_page(tid('label'), 2)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 298, 302)

    # * How the block is nested in the cell.

    def test_20(self):
        # * In wrappers that hold nothing else.
        self.helper.open_case(path_to_this_test_file_folder, '20')
        self.helper.assert_html2pdf4doc_success()
        self.assert_reduced_on_page_1()

    def test_21(self):
        # * At the end of a wrapper with a bottom padding: the padding keeps
        # * its size under the block, so the block is reduced more.
        self.helper.open_case(path_to_this_test_file_folder, '21')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 220, 275)

    def test_22(self):
        # * At the end of a wrapper, with paragraphs after the wrapper:
        # * they go to page 2.
        self.helper.open_case(path_to_this_test_file_folder, '22')
        self.helper.assert_html2pdf4doc_success()
        self.assert_reduced_on_page_1()
        self.helper.assert_element_on_the_page(p(7), 2)

    def test_23(self):
        # * An image in a wrapper.
        self.helper.open_case(path_to_this_test_file_folder, '23')
        self.helper.assert_html2pdf4doc_success()
        self.assert_reduced_on_page_1()

    # * On a later page of the row.

    def test_24(self):
        # * The block is in the second part of a long table row: it is
        # * reduced into the space left on page 2. Only the block is reduced,
        # * the paragraphs above it keep their size.
        self.helper.open_case(path_to_this_test_file_folder, '24')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(22), 2)
        self.helper.assert_element_height_between(p(22), 19, 21)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 250, 340)

    def test_26(self):
        # * The block is at the end of the last row, in the last part of the
        # * table: it gets the room of the bottom signpost that part does not
        # * have, keeps 90% of its height, and is reduced on page 2. Without
        # * that room it would keep less than 80% and move to page 3.
        self.helper.open_case(path_to_this_test_file_folder, '26')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(28), 2)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 150, 175)

    def test_25(self):
        # * The same in a grid.
        self.helper.open_case(path_to_this_test_file_folder, '25')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(22), 2)
        self.helper.assert_element_height_between(p(22), 19, 21)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 250, 360)
