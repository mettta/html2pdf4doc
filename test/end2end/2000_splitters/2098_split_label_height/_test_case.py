import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

TOP_LABEL = "//html2pdf4doc-content-flow//*[text()='(table continued)']"
BOTTOM_LABEL = "//html2pdf4doc-content-flow//*[text()='(table continues on the next page)']"


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check the height of the
        #   split labels of a table ("table continued"), set by
        #   data-split-label-height. It is a length: "1" is 1px. 0 and an
        #   empty value turn the labels off.
        #   The cases are made by test/end2end/generators/gen_split_label_height.py.

    def assert_labels(self, count):
        self.assertEqual(len(self.find_elements(TOP_LABEL)), count)
        self.assertEqual(len(self.find_elements(BOTTOM_LABEL)), count)

    def test_01(self):
        # * "0" turns the labels off.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.assert_labels(0)

    def test_02(self):
        # * An empty value turns the labels off.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.assert_labels(0)

    def test_03(self):
        # * "1" is a length of 1px, not a boolean: the labels are drawn.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.assert_labels(1)

    def test_04(self):
        # * A length with units: the labels are drawn.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.assert_labels(1)
