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
# * A cell set taller than a page is told to the user as a layout issue, and
# * recorded in the journal of decisions as a warning (see releaseTallCells).
TALL_CELL_ISSUE = 'cellHeightReleased'
TALL_CELL_WARNING = 'is more than a printed page can hold'
# LEGACY(set-height-to-part): the message when the set height was removed:
# TALL_CELL_WARNING = 'is set taller than a page'


def tid(name):
    return f'//*[@data-testid="{name}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check a block, or a row of
        #   a table or a grid, whose set height is more than a page can hold.
        #   A block with a set height and content (a sized block) is not cut:
        #   it is reduced as a whole to fit one page. A cell of a table or a
        #   grid cannot be reduced on its own, so its set height is reduced
        #   instead, and the user is told (releaseTallCells). Blocks with a
        #   set height that a page can hold are in 5000_whole_blocks/5013_sized.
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

    def assert_tall_cell_warning(self):
        self.helper.assert_layout_issue_recorded(TALL_CELL_ISSUE, text=TALL_CELL_WARNING)

    def test_05(self):
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 490, 500)
        self.helper.assert_element_on_the_page(AFTER, 3)

    def test_06(self):
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 490, 500)

    def test_28(self):
        # * A block at the start of the document gets all the room of a page
        # * on page 1: it is reduced there, and page 1 is not left empty.
        self.helper.open_case(path_to_this_test_file_folder, '28')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 490, 500)
        self.helper.assert_element_on_the_page(AFTER, 2)

    def test_29(self):
        # * The same when the block is the first child of a wrapper at the
        # * start of the document.
        self.helper.open_case(path_to_this_test_file_folder, '29')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 490, 500)
        self.helper.assert_element_on_the_page(AFTER, 2)

    def test_30(self):
        # * The bottom padding of the wrapper ends on the page of the block,
        # * under it: the block is reduced to the room above the padding.
        self.helper.open_case(path_to_this_test_file_folder, '30')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 450, 460)

    def test_31(self):
        # * The same on the page the block moves to.
        self.helper.open_case(path_to_this_test_file_folder, '31')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 450, 460)

    def test_09(self):
        self.helper.open_case(path_to_this_test_file_folder, '09')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 490, 500)
        self.helper.assert_element_on_the_page(tid('legend'), 2)

    def test_12(self):
        # * The set height of the cell is reduced to half of the room of
        # * a part; the image is taller and holds the row: the table stays on
        # * page 1 at the height of the image, which keeps its size.
        self.open_case_with_logs('12')
        self.assert_tall_cell_warning()
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_height_between(BLOCK, 300, 305)
        self.helper.assert_element_height_between(tid('image'), 299, 301)
        # LEGACY(set-height-to-part): the set height was removed, and the row
        # stayed on page 1 at the size of the image:
        # self.helper.assert_document_has_pages(1)

    def test_13(self):
        # * Case 12 with the attribute height.
        self.open_case_with_logs('13')
        self.assert_tall_cell_warning()
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_height_between(BLOCK, 300, 305)
        self.helper.assert_element_height_between(tid('image'), 299, 301)

    def test_14(self):
        # * The set height of the grid item is reduced to half of the room of
        # * a part: the grid stays on page 1, the item 250px tall.
        self.open_case_with_logs('14')
        self.assert_tall_cell_warning()
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_height_between(tid('item'), 245, 255)
        # LEGACY(set-height-to-part): the set height was removed, and the grid
        # stayed on page 1 at the size of its text:
        # self.helper.assert_document_has_pages(1)
        # self.helper.assert_element_height_between(tid('item'), 130, 150)

    def test_21(self):
        # * A wrapper with a set height taller than a page around an image:
        # * the block is a sized block, moved and reduced as a whole.
        self.helper.open_case(path_to_this_test_file_folder, '21')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 490, 500)
        self.helper.assert_element_on_the_page(AFTER, 3)

    def test_34(self):
        # * An empty block, with nothing to cut by, is reduced to the page.
        self.helper.open_case(path_to_this_test_file_folder, '34')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_document_has_pages(3)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 490, 500)
        self.helper.assert_element_on_the_page(AFTER, 3)
        self.helper.assert_no_layout_issue('pageOverflow')

    def test_35(self):
        # * Case 34 with more than half of a page left: the block is reduced
        # * into that space.
        self.helper.open_case(path_to_this_test_file_folder, '35')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 390, 400)
        self.helper.assert_element_on_the_page(AFTER, 2)
        self.helper.assert_no_layout_issue('pageOverflow')

    def assert_row_gets_half_of_its_part(self, case):
        # * Row 3 gets half of the room of a part that starts with it (452px,
        # * the page less the two signposts), and the rows around it stand on
        # * the same page.
        self.open_case_with_logs(case)
        self.assert_tall_cell_warning()
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_on_the_page(tid('r4'), 1)
        self.helper.assert_element_height_between(tid('r3'), 220, 232)

    def test_24(self):
        # * A row in the middle with a cell set taller than a page.
        self.assert_row_gets_half_of_its_part('24')

    def test_25(self):
        # * An empty row made for the design keeps its look as far as a page
        # * allows, and does not vanish.
        self.assert_row_gets_half_of_its_part('25')

    def test_26(self):
        # * The content of the cell is taller than its set height: the
        # * content holds the row, the set height is removed, and the row is
        # * cut by its content. Its pieces do not keep the set height: the
        # * text ends on page 3, not further.
        self.open_case_with_logs('26')
        self.assert_tall_cell_warning()
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('line-1'), 1)
        self.helper.assert_element_on_the_page(tid('line-40'), 3)
        self.helper.assert_element_on_the_page(tid('r4'), 3)

    def test_27(self):
        # * Case 24 with a minimum height.
        self.assert_row_gets_half_of_its_part('27')
