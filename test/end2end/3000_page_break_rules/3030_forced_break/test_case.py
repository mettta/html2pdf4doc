import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

test_element2 = '//*[@data-testid="testPoint2"]'
test_element3 = '//*[@data-testid="testPoint3"]'
test_element4 = '//*[@data-testid="testPoint4"]'
test_element5 = '//*[@data-testid="testPoint5"]'

#   The purpose of the test_first_* and test_last_* tests is to check the
#   forced page breaks at the very start and at the very end of the content.
#   A forced selector that matches the first element of the document gives
#   no break: the selector says where chapters start, and the first one
#   starts the document anyway, so a break there would only leave the first
#   page empty (first_selector_*). In the same way, a break asked by the
#   "after" selectors after the last element is dropped, also when the
#   element is not the last match in the list (last_after_selector_order).
#   These cases fail on the build where such a break was followed.
#   A marker put by hand is a request for a break at its place, also at the
#   start or at the end: the user asks for an empty page there, and it is
#   made (first_marker_*, last_marker_*). See docs/PAGE_BREAKS.md.
#   The cases go through the three places where the page layout follows
#   a marker: a document shorter than a page (short), the elements of the
#   flow one by one (first_*_long), and an element that fits on its page
#   with a marker inside (last_marker_long).

first = '//*[@data-testid="first"]'
next_ = '//*[@data-testid="next"]'
last = '//*[@data-testid="last"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    # T011_forced_page_break
    def test_markers_start_pages(self):
        self.helper.open_case(path_to_this_test_file_folder, 'markers_start_pages')

        self.helper.assert_document_has_pages(5)
        self.helper.assert_element_on_the_page(test_element2, 2)
        self.helper.assert_element_on_the_page(test_element3, 3)
        self.helper.assert_element_on_the_page(test_element4, 4)
        self.helper.assert_element_on_the_page(test_element5, 5)

    def test_first_selector_short(self):
        self.helper.open_case(path_to_this_test_file_folder, 'first_selector_short')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(first, 1)
        self.helper.assert_element_on_the_page(next_, 2)

    def test_first_selector_long(self):
        self.helper.open_case(path_to_this_test_file_folder, 'first_selector_long')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        self.helper.assert_element_on_the_page(first, 1)
        self.helper.assert_element_on_the_page(next_, 3)

    def test_first_marker_short(self):
        self.helper.open_case(path_to_this_test_file_folder, 'first_marker_short')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        self.helper.assert_element_on_the_page(first, 2)
        self.helper.assert_element_on_the_page(next_, 3)

    def test_first_marker_long(self):
        self.helper.open_case(path_to_this_test_file_folder, 'first_marker_long')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        self.helper.assert_element_on_the_page(first, 2)

    def test_last_marker_short(self):
        self.helper.open_case(path_to_this_test_file_folder, 'last_marker_short')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(last, 1)

    def test_last_marker_long(self):
        self.helper.open_case(path_to_this_test_file_folder, 'last_marker_long')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        self.helper.assert_element_on_the_page(last, 2)

    def test_last_after_selector_order(self):
        self.helper.open_case(path_to_this_test_file_folder, 'last_after_selector_order')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(first, 1)
        self.helper.assert_element_on_the_page(last, 2)
