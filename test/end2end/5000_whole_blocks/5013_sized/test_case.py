import os

from selenium.webdriver.common.by import By
from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

BLOCK = '//*[@data-testid="block"]'
# * Each part of a cut element keeps its attributes, so a block that is
# * placed whole is found once in the laid out document.
BLOCK_PARTS = '//html2pdf4doc-content-flow//*[@data-testid="block"]'
AFTER = '//*[@data-testid="after"]'


def tid(name):
    return f'//*[@data-testid="{name}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check blocks with a set
        #   height and content (sized blocks, isSizedBlock and getAtomicType,
        #   docs/MEDIA_POLICY.md "What is placed whole"). The height holds
        #   the size of the block, so the block is placed whole: it is not
        #   cut, it moves to the next page instead of being reduced into the
        #   space left, and it is reduced as a whole only to fit a page.
        #   A cell of a table or a grid set taller than a page loses that
        #   height instead, with a warning (releaseTallCells).
        #   The cases are made by test/end2end/generators/gen_sized.py.

    def assert_block_not_cut(self):
        assert len(self.find_elements(BLOCK_PARTS, by=By.XPATH)) == 1, 'the block is cut into parts'

    def open_case_with_logs(self, n):
        # * The cell is checked by its record (see assert_tall_cell_warning),
        # * not by the console: the usual way to open a case is enough.
        self.helper.open_case(path_to_this_test_file_folder, n)
        # LEGACY(issue-with-record): the case was opened without reading the
        # console logs, which the check of the warning read:
        # self.open(case_url(path_to_this_test_file_folder, n))
        # self.wait_for_ready_state_complete()
        # self.assert_no_404_errors()

    def test_01(self):
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 359, 361)
        self.helper.assert_element_on_the_page(tid('legend'), 2)

    def test_02(self):
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 359, 361)
        self.helper.assert_element_on_the_page(tid('legend'), 2)

    def test_03(self):
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 299, 301)

    def test_04(self):
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 299, 301)

    def test_07(self):
        self.helper.open_case(path_to_this_test_file_folder, '07')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 490, 500)

    def test_08(self):
        # * The minimum height does not hold the block: its text is cut.
        self.helper.open_case(path_to_this_test_file_folder, '08')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(f'{BLOCK}/p[1]', 1)
        self.helper.assert_element_height_between(f'{BLOCK}/p[1]', 19, 21)
        self.helper.assert_element_on_the_page(f'{BLOCK}/p[30]', 2)
        self.helper.assert_element_height_between(f'{BLOCK}/p[30]', 19, 21)

    def test_10(self):
        # * Reduced by the width: 500 / 800 of its size.
        self.helper.open_case(path_to_this_test_file_folder, '10')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_width_between(BLOCK, 490, 500)
        self.helper.assert_element_height_between(BLOCK, 183, 188)

    def test_15(self):
        # * Fitted to the width of the page, it fits in the space left.
        self.helper.open_case(path_to_this_test_file_folder, '15')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_width_between(BLOCK, 490, 500)
        self.helper.assert_element_height_between(BLOCK, 183, 188)
        self.helper.assert_element_on_the_page(tid('after'), 1)

    def test_16(self):
        # * A height in units of the screen from a stylesheet: removed,
        # * the block is laid out by its content.
        self.helper.open_case(path_to_this_test_file_folder, '16')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 75, 77)
        self.helper.assert_element_on_the_page(tid('after'), 1)

    def test_17(self):
        # * A height in pixels from a more specific rule: sized.
        self.helper.open_case(path_to_this_test_file_folder, '17')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 299, 301)

    def test_18(self):
        # * The same height in the style attribute, inside a calc().
        self.helper.open_case(path_to_this_test_file_folder, '18')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 75, 77)
        self.helper.assert_element_on_the_page(tid('after'), 1)

    def test_19(self):
        # * A height in pixels from a more specific rule wins over a calc()
        # * in units of the screen: sized.
        self.helper.open_case(path_to_this_test_file_folder, '19')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 299, 301)

    def test_11(self):
        # * In a table cell: the card moves to the next part of the row.
        self.helper.open_case(path_to_this_test_file_folder, '11')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_element_on_the_page(tid('lines'), 1)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 199, 201)

    def test_22(self):
        # * The rows of a grid with set heights around an image: the grid is
        # * a wrapper that holds its height, so the block is a sized block.
        self.helper.open_case(path_to_this_test_file_folder, '22')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 490, 500)
        self.helper.assert_element_on_the_page(AFTER, 3)

    def test_23(self):
        # * A wrapper with a set height lower than a page around an image:
        # * the block is not reduced into the space left, it moves whole.
        self.helper.open_case(path_to_this_test_file_folder, '23')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 359, 361)

    def test_32(self):
        # * An image with no wrapper of its own is not a sized block, however
        # * high the containers around the document are set.
        self.assert_image_is_reduced_on_page_1('32')

    def test_33(self):
        # * Case 32 with such a container as an item of a grid.
        self.assert_image_is_reduced_on_page_1('33')

    def assert_image_is_reduced_on_page_1(self, case):
        self.open_case_with_logs(case)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('chart'), 1)
        height = self.execute_script(
            'return document.querySelector(\'[data-testid="chart"]\').getBoundingClientRect().height')
        assert 200 < height < 290, height
