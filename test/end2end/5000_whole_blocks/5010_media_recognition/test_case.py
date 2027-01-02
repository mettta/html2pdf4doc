import os

from selenium.webdriver.common.by import By
from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

BLOCK = '//*[@data-testid="block"]'
# * Each part of a cut element keeps its attributes, so a block that is
# * placed whole is found once in the laid out document.
BLOCK_PARTS = '//html2pdf4doc-content-flow//*[@data-testid="block"]'


def tid(name):
    return f'//*[@data-testid="{name}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    def assert_block_not_cut(self):
        assert len(self.find_elements(BLOCK_PARTS, by=By.XPATH)) == 1, 'the block is cut into parts'

        #   The purpose of this group of tests is to check blocks that are
        #   placed whole by their CSS and their content (getAtomicType,
        #   docs/MEDIA_POLICY.md "What is placed whole"): an empty block with
        #   a height set by a stylesheet (a box; also one that holds only
        #   layers out of the flow, as a chart does), and a figure with its
        #   caption (the tags figure and figcaption). They are placed like an
        #   image, in the main flow of the page and in a table cell.
        #   A block with a set height and content is placed whole too (a sized
        #   block): it moves on and keeps its size.
        #   The cases are made by test/end2end/generators/gen_media_recognition.py.

    def test_01(self):
        # * An empty block with a height from a stylesheet:
        # * reduced into more than half of a page.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 280, 330)
        self.helper.assert_element_on_the_page(tid('after'), 2)
        self.assert_block_not_cut()

    def test_02(self):
        # * Less than half of a page left: it moves and keeps its size.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 478, 482)

    def test_03(self):
        # * A box with a set height that holds layers out of the flow: an image.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 280, 330)

    def test_04(self):
        # * An empty block with a height from a stylesheet in the middle
        # * of a table cell.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 250, 330)
        self.helper.assert_element_on_the_page(tid('in-cell-after'), 2)
        self.assert_block_not_cut()
        # * Only the block is reduced: the text above it keeps its size.
        self.helper.assert_element_height_between(tid('before'), 19, 21)

    def test_05(self):
        # * The same box in the middle of a table cell.
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 250, 330)
        self.helper.assert_element_on_the_page(tid('in-cell-after'), 2)
        self.assert_block_not_cut()
        # * Only the block is reduced: the text above it keeps its size.
        self.helper.assert_element_height_between(tid('before'), 19, 21)

    def test_06(self):
        # * A minimum height is not a set height: the paragraph is text.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_height_between(BLOCK, 39, 41)

    # * An illustration with its caption is placed as one block.

    def check_figure(self, case, block_range, caption_range=(19, 21)):
        self.helper.open_case(path_to_this_test_file_folder, case)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, *block_range)
        # * The caption stays with the picture. Only the picture is reduced:
        # * the caption keeps its size, so that it stays readable.
        self.helper.assert_element_on_the_page(tid('caption'), 1)
        self.helper.assert_element_height_between(tid('caption'), *caption_range)
        self.assert_block_not_cut()

    def test_07(self):
        # * A figure with a caption.
        self.check_figure('07', (300, 380))
        self.helper.assert_element_on_the_page(tid('after'), 2)

    def test_08(self):
        # * An image and a short line of text in an ordinary block are not
        # * a figure: the image is reduced alone, and the text keeps its size
        # * and moves on.
        self.helper.open_case(path_to_this_test_file_folder, '08')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('picture'), 1)
        self.helper.assert_element_height_between(tid('picture'), 300, 380)
        self.helper.assert_element_on_the_page(tid('caption'), 2)
        self.helper.assert_element_height_between(tid('caption'), 19, 21)

    def test_09(self):
        # * An image with a long paragraph is not one illustration: the image
        # * is reduced alone, and the paragraph keeps its size.
        self.helper.open_case(path_to_this_test_file_folder, '09')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('picture'), 1)
        self.helper.assert_element_height_between(tid('caption'), 118, 122)

    def test_10(self):
        # * A heading is not a caption: it keeps its size.
        self.helper.open_case(path_to_this_test_file_folder, '10')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_height_between(tid('caption'), 29, 31)

    def test_11(self):
        # * A figure in the middle of a table cell.
        self.check_figure('11', (280, 380))
        self.helper.assert_element_on_the_page(tid('in-cell-after'), 2)
        self.helper.assert_element_height_between(tid('before'), 19, 21)

    # * A height that does not describe the block in the document: the block
    # * is not a picture, and its text is laid out as text.

    def check_text_block(self, name):
        self.helper.open_case(path_to_this_test_file_folder, name)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_height_between('//*[@data-testid="block"]/p[1]', 19, 21)
        self.helper.assert_element_height_between('//*[@data-testid="block"]/p[40]', 19, 21)
        # * 40 lines of 28px: the last one is on page 3.
        self.helper.assert_element_on_the_page('//*[@data-testid="block"]/p[40]', 3)

    def test_12(self):
        self.check_text_block('12')

    def test_13(self):
        self.check_text_block('13')

    def test_14(self):
        self.check_text_block('14')

    def test_15(self):
        # * A block with a set height and lines of text that go past its
        # * edge: the height holds its size, so it is placed whole (sized).
        # * It may hold text, so it moves on and keeps its size.
        self.helper.open_case(path_to_this_test_file_folder, '15')
        self.helper.assert_html2pdf4doc_success()
        self.assert_block_not_cut()
        self.helper.assert_element_on_the_page(BLOCK, 2)
        # * 300px and its border.
        self.helper.assert_element_height_between(BLOCK, 301, 303)
        self.helper.assert_element_on_the_page(f'{BLOCK}/p[1]', 2)
        self.helper.assert_element_height_between(f'{BLOCK}/p[1]', 19, 21)

    def test_16(self):
        # * A height in units of the font: a picture.
        self.helper.open_case(path_to_this_test_file_folder, '16')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 250, 345)

    def test_17(self):
        # * A figure with a long caption above the image: a caption is known
        # * by its tag, not by its length.
        self.check_figure('17', (300, 380), caption_range=(59, 61))
        self.helper.assert_element_on_the_page(tid('after'), 2)

    def test_18(self):
        # * An image in a frame in a table cell: the image is reduced inside
        # * the frame, and the frame keeps its padding and border, so it is
        # * as wide as before (420px, padding 2 x 20px, border 2 x 4px).
        self.helper.open_case(path_to_this_test_file_folder, '18')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('picture'), 1)
        self.helper.assert_element_height_between(tid('picture'), 250, 300)
        self.helper.assert_element_width_between(BLOCK, 467, 469)
        self.helper.assert_element_on_the_page(tid('in-cell-after'), 2)
