import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

HEADING = '//*[@data-testid="heading"]'
BLOCK = '//*[@data-testid="block"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check the margin at a
        #   page break that the user asks for: it is removed, as at any cut,
        #   and it takes no room of the page (docs/PAGE_BREAKS.md, "Margins
        #   at a page break").

    def assert_margin_removed(self):
        margin = self.execute_script(
            "return getComputedStyle(document.querySelector('[data-testid=heading]')).marginTop")
        assert margin == '0px', margin
        self.helper.assert_element_on_the_page(HEADING, 2)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_document_has_pages(2)

    def test_01(self):
        self.helper.open_case(path_to_this_test_file_folder, '01_break_before')
        self.assert_margin_removed()

    def test_02(self):
        self.helper.open_case(path_to_this_test_file_folder, '02_break_in_document')
        self.assert_margin_removed()

    def test_03(self):
        self.helper.open_case(path_to_this_test_file_folder, '03_break_after')
        self.assert_margin_removed()
