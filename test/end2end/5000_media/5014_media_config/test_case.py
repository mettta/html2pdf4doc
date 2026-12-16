import os

from selenium.webdriver.common.by import By
from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

BLOCK = '//*[@data-testid="block"]'
BLOCK_PARTS = '//html2pdf4doc-content-flow//*[@data-testid="block"]'


def tid(name):
    return f'//*[@data-testid="{name}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check media and captions
        #   listed in the config (docs/MEDIA_POLICY.md, "What users can
        #   change"). data-media-selectors lists blocks that are placed like
        #   an image, for markup that the library does not recognize by
        #   itself. data-caption-selectors lists captions, for markup without
        #   the tags of a figure: a caption right before or right after a
        #   media block is placed with it as one block, and only the image is
        #   reduced. A caption anywhere else is ordinary text.
        #   The cases are made by test/end2end/generators/gen_media_config.py.

    def check_captioned_image(self, case):
        self.helper.open_case(path_to_this_test_file_folder, case)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('picture'), 1)
        self.helper.assert_element_height_between(tid('picture'), 280, 340)
        # * The caption stays with the image and keeps its size.
        self.helper.assert_element_on_the_page(tid('caption'), 1)
        self.helper.assert_element_height_between(tid('caption'), 19, 21)

    def test_01(self):
        # * A block listed as media is not cut: it is reduced like an image.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 330, 352)
        self.helper.assert_element_on_the_page(tid('last-line'), 1)
        assert len(self.find_elements(BLOCK_PARTS, by=By.XPATH)) == 1, 'the block is cut into parts'

    def test_02(self):
        # * Without the config, the same block is text and is cut.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('last-line'), 2)

    def test_03(self):
        # * A block of an image and a caption from the config.
        self.check_captioned_image('03')
        self.helper.assert_element_on_the_page(tid('after'), 2)

    def test_04(self):
        # * A caption after an image, among other paragraphs.
        self.check_captioned_image('04')
        self.helper.assert_element_on_the_page(tid('next'), 2)

    def test_05(self):
        # * A caption before an image moves to the next page with the image.
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('before'), 1)
        self.helper.assert_element_on_the_page(tid('caption'), 2)
        self.helper.assert_element_on_the_page(tid('picture'), 2)
        self.helper.assert_element_height_between(tid('picture'), 419, 421)

    def test_06(self):
        # * A caption with no media next to it is not wrapped.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        parent = self.execute_script(
            'return document.querySelector(\'html2pdf4doc-content-flow [data-testid="caption"]\')'
            '.parentElement.tagName.toLowerCase()'
        )
        assert parent == 'html2pdf4doc-content-flow', f'the caption is wrapped in {parent}'

    def test_07(self):
        # * A caption from the config in a table cell.
        self.check_captioned_image('07')
        self.helper.assert_element_on_the_page(tid('next'), 2)
