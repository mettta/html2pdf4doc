import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))


def tid(name):
    return f'//*[@data-testid="{name}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check the page numbers
        #   in a table of contents (html2pdf4doc-toc-page-number): each entry
        #   gets the number of the page its target is on.

    def test_01(self):
        # * A target on page 1, two entries for one target, a target at the
        # * start of page 2, and a target at a fractional position.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_has_text(tid('toc-first'), '1')
        self.helper.assert_element_has_text(tid('toc-first-again'), '1')
        self.helper.assert_element_has_text(tid('toc-second'), '2')
        self.helper.assert_element_has_text(tid('toc-third'), '2')
