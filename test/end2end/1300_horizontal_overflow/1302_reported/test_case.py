import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

WIDE_ISSUES = (
    "return HTML2PDF4DOC.getLayoutIssues()"
    ".filter(i => i.kind === 'contentWiderThanPage')"
    ".map(i => ({ testId: i.elementTestId, page: i.page }))"
)


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   Content that stays past the right edge of the printed area is
        #   cut there in print, and the user is told: a layout issue
        #   contentWiderThanPage, with the element and its page. Each case
        #   here is one that the library leaves as it is.

    def test_010(self):
        # A block moved past the edge by a transform is reported once, on
        # its page.
        self.helper.open_case(path_to_this_test_file_folder, '010_translate')
        self.helper.assert_html2pdf4doc_success()
        issues = self.execute_script(WIDE_ISSUES)
        assert issues == [{'testId': 'target', 'page': 1}], issues
        self.helper.assert_layout_issue_recorded('contentWiderThanPage', count=1)

    def test_020(self):
        # A shadow root with wide content is reported as its host: its
        # content is drawn as the content of the host and cut in print.
        self.helper.open_case(path_to_this_test_file_folder, '020_shadow_dom')
        self.helper.assert_html2pdf4doc_success()
        issues = self.execute_script(WIDE_ISSUES)
        assert issues == [{'testId': 'target', 'page': 1}], issues
