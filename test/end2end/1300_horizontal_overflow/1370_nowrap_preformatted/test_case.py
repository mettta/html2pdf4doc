import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

target = '//*[@data-testid="target"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    def _assert_fit_case(self, case_name: str):
        self.helper.open_case(path_to_this_test_file_folder, case_name)
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_fits_print_width(target)

    def assert_reported(self, case_name: str):
        # The element stays past the edge of the printed area, and the user
        # is told about it.
        self.helper.open_case(path_to_this_test_file_folder, case_name)
        self.helper.assert_html2pdf4doc_success()
        issues = self.execute_script(
            "return HTML2PDF4DOC.getLayoutIssues()"
            ".filter(i => i.kind === 'contentWiderThanPage').map(i => i.elementTestId)"
        )
        assert issues == ['target'], issues

    def test_010(self):
        # PRE with a long line: not reduced yet, reported.
        self.assert_reported('010_pre')

    def test_020(self):
        # Block with white-space nowrap and short words: reported.
        self.assert_reported('020_nowrap_block')

    def test_030(self):
        # Inline nowrap element.
        self._assert_fit_case('030_nowrap_inline')

    def test_040(self):
        # Code block with a long line: not reduced yet, reported.
        self.assert_reported('040_code_block')

    def test_050(self):
        # Textarea-like preformatted content.
        self._assert_fit_case('050_textarea')
