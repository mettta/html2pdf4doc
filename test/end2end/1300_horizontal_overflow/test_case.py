import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

table = '//*[@data-testid="table"]'
has_not_overflow = '//*[@data-testid="has_not_overflow"]'
has_overflow = '//*[@data-testid="has_overflow"]'
soft_token = '//html2pdf4doc-soft-token'
soft_token_without_style = '//html2pdf4doc-soft-token[not(@style)]'

class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    def test_no_overflow_baseline(self):
        self.helper.open_case(path_to_this_test_file_folder, 'no_overflow_baseline')
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_fits_print_width(has_not_overflow)
        # The content is shorter than the page,
        # and there is no overflow — the element is not evaluated:
        self.helper.assert_element_attribute_absent_direct(has_not_overflow, "html2pdf4doc-processed")
        self.helper.assert_no_element(soft_token)
        # Nothing is wider than the page, so the user is not told about it.
        wide = self.execute_script(
            "return HTML2PDF4DOC.getLayoutIssues().filter(i => i.kind === 'contentWiderThanPage')"
        )
        assert wide == [], wide
