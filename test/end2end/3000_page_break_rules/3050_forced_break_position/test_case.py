import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

not_only_child = '//*[@data-testid="not-only-child"]'
only_child = '//*[@data-testid="only-child"]'
not_first_child = '//*[@data-testid="not-first-child"]'
first_child = '//*[@data-testid="first-child"]'
not_last_child = '//*[@data-testid="not-last-child"]'
last_child = '//*[@data-testid="last-child"]'

h1 = '//*[@data-testid="h1"]'
h2 = '//*[@data-testid="h2"]'
h3 = '//*[@data-testid="h3"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    # T011_forced_page_break
    def test_heuristic_selectors(self):
        self.helper.open_case(path_to_this_test_file_folder, 'heuristic_selectors')
        self.helper.assert_document_has_pages(4)
        # --- 1 ---
        self.helper.assert_element_on_the_page(not_only_child, 1)
        # --- 2 ---
        # html2pdf4doc-print-forced-page-break starts the page
        self.helper.assert_element_on_the_page(only_child, 2)
        self.helper.assert_element_on_the_page(not_first_child, 2)
        # --- 3 ---
        # html2pdf4doc-print-forced-page-break starts the page
        self.helper.assert_element_on_the_page(first_child, 3)
        self.helper.assert_element_on_the_page(not_last_child, 3)
        # --- 4 ---
        # html2pdf4doc-print-forced-page-break starts the page
        self.helper.assert_element_on_the_page(last_child, 4)

    def test_001(self):
        self.helper.open_case(path_to_this_test_file_folder, '001')
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(h1, 1)
        self.helper.assert_element_on_the_page(h2, 2)

    def test_002(self):
        self.helper.open_case(path_to_this_test_file_folder, '002')
        self.helper.assert_document_has_pages(3)
        self.helper.assert_element_on_the_page(h1, 2)
        self.helper.assert_element_on_the_page(h2, 3)

    def test_003(self):
        self.helper.open_case(path_to_this_test_file_folder, '003')
        self.helper.assert_document_has_pages(4)
        self.helper.assert_element_on_the_page(h1, 2)
        self.helper.assert_element_on_the_page(h2, 3)
        self.helper.assert_element_on_the_page(h3, 4)

    def test_004(self):
        self.helper.open_case(path_to_this_test_file_folder, '004')
        self.helper.assert_document_has_pages(3)
        self.helper.assert_element_on_the_page(h1, 2)
        self.helper.assert_element_on_the_page(h2, 3)

    def test_005(self):
        self.helper.open_case(path_to_this_test_file_folder, '005')
        self.helper.assert_document_has_pages(3)
        self.helper.assert_element_on_the_page(h1, 2)
        self.helper.assert_element_on_the_page(h2, 3)

    def test_010(self):
        # Templates at the beginning of the BODY should not be counted,
        # and H1 should be considered the first
        # (and should not receive an additional break before it).
        self.helper.open_case(path_to_this_test_file_folder, '010_templates_first')
        self.helper.assert_document_has_pages(3)
        self.helper.assert_element_on_the_page(h1, 2)

    def test_011(self):
        # display:none at the beginning of the BODY should not be counted.
        self.helper.open_case(path_to_this_test_file_folder, '011_display_none')
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(h1, 1)
