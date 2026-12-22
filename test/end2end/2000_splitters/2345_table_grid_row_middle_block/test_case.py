import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

BLOCK = '//*[@data-testid="like_image"]'


def p(n, prefix='p'):
    return f'//*[@data-testid="{prefix}-{n}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check a block that cannot
        #   be split and stands in the middle of a table or grid cell, after
        #   some paragraphs, when it does not fit in the rest of the page.
        #   For the reader, the content of a cell is a flow like the main flow
        #   of the page, so the block follows the same media policy
        #   (docs/MEDIA_POLICY.md): it is reduced to stay on the page if it
        #   keeps more than 80% of its height, or if the space left is at
        #   least half of a page. Then it ends the part of the row, and the
        #   paragraphs after it start the next part. Otherwise it moves to
        #   the next part and keeps its size.
        #   A block that must keep its size (data-no-scale-selectors) moves on.
        #   The block at the end of a cell is tested in 2350_table_grid_row_end_block.

        #   Blocks marked like_image stand in for images.
        #   The space left under the paragraphs is about 300px in cases 01,
        #   02, 05, 06 and 07, and about 160px in cases 03 and 04.

    def test_01(self):
        # * Half of a page is left: the block is reduced into it.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(6), 1)
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 250, 340)
        self.helper.assert_element_on_the_page(p(7), 2)

    def test_02(self):
        # * The same in a grid cell.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(6), 1)
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 250, 340)
        self.helper.assert_element_on_the_page(p(7), 2)

    def test_03(self):
        # * Less than half of a page is left, but the block keeps more
        # * than 80% of its height: it is reduced a little.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(11), 1)
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 153, 189)
        self.helper.assert_element_on_the_page(p(12), 2)

    def test_04(self):
        # * Less than half of a page is left, and the block would keep
        # * less than 80%: it moves on and keeps its size.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(11), 1)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 298, 302)

    def test_05(self):
        # * A block that must keep its size moves on.
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(6), 1)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 418, 422)

    def test_06(self):
        # * An image in a wrapper is one block, like a block with a set height.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(6), 1)
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 250, 340)
        self.helper.assert_element_on_the_page(p(7), 2)

    def test_07(self):
        # * Each cell decides on its own blocks: the block in the first cell
        # * is reduced, and the text of the second cell is cut at the page end.
        self.helper.open_case(path_to_this_test_file_folder, '07')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 250, 340)
        self.helper.assert_element_on_the_page(p(7), 2)
        self.helper.assert_element_on_the_page(p(1, 'q'), 1)
        self.helper.assert_element_on_the_page(p(24, 'q'), 2)

    def test_08(self):
        # * A block that must keep its size moves with only the last link
        # * of a chain of no-hanging elements before it, as in the main flow.
        self.helper.open_case(path_to_this_test_file_folder, '08')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="title"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="label"]', 2)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 298, 302)

    def test_09(self):
        # * The counterpart of case 08: an ordinary block moves with the whole
        # * chain before it, the title and the label, as in the main flow.
        self.helper.open_case(path_to_this_test_file_folder, '09')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(4), 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="title"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="label"]', 2)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 298, 302)

    def test_10(self):
        # * The block is in the second part of a long row: it is reduced into
        # * the space left on page 2, and the paragraphs keep their size.
        self.helper.open_case(path_to_this_test_file_folder, '10')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(22), 2)
        self.helper.assert_element_height_between(p(22), 19, 21)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 250, 340)
        self.helper.assert_element_on_the_page(p(23), 3)

    # * The cases 03-10 in a grid cell (11-17). The rules for a block in a
    # * cell are the same in a table and in a grid. A grid part has no
    # * signposts, so the blocks are 24px taller than in the table.

    def test_11(self):
        # * Case 03 in a grid cell: the block keeps more than 80% of its
        # * height, and it is reduced a little.
        self.helper.open_case(path_to_this_test_file_folder, '11')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(11), 1)
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 172, 213)
        self.helper.assert_element_on_the_page(p(12), 2)

    def test_12(self):
        # * Case 04 in a grid cell: the block moves on and keeps its size.
        self.helper.open_case(path_to_this_test_file_folder, '12')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(11), 1)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 322, 326)

    def test_13(self):
        # * Case 05 in a grid cell: a block that must keep its size moves on.
        self.helper.open_case(path_to_this_test_file_folder, '13')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(6), 1)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 442, 446)

    def test_14(self):
        # * Case 07 in a grid row: each cell decides on its own blocks.
        self.helper.open_case(path_to_this_test_file_folder, '14')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 250, 364)
        self.helper.assert_element_on_the_page(p(7), 2)
        self.helper.assert_element_on_the_page(p(1, 'q'), 1)
        self.helper.assert_element_on_the_page(p(24, 'q'), 2)

    def test_15(self):
        # * Case 08 in a grid cell: a block that must keep its size moves
        # * with only the last link of the chain before it.
        self.helper.open_case(path_to_this_test_file_folder, '15')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="title"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="label"]', 2)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 322, 326)

    def test_16(self):
        # * Case 09 in a grid cell: an ordinary block moves with the whole
        # * chain before it.
        self.helper.open_case(path_to_this_test_file_folder, '16')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(4), 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="title"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="label"]', 2)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 322, 326)

    def test_17(self):
        # * Case 10 in a grid cell: the block in the second part of a long
        # * row is reduced into the space left on page 2.
        self.helper.open_case(path_to_this_test_file_folder, '17')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(p(22), 2)
        self.helper.assert_element_height_between(p(22), 19, 21)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 250, 400)
        self.helper.assert_element_on_the_page(p(23), 3)
