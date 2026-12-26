import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

WIDE_ISSUES = (
    "return HTML2PDF4DOC.getLayoutIssues()"
    ".filter(i => i.kind === 'contentWiderThanPage')"
    ".map(i => i.elementTestId || i.tag)"
)


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   Content past the right edge of the printed area that the
        #   document keeps there on purpose, or that is not a part of the
        #   flow, is not a problem of the print: no layout issue
        #   contentWiderThanPage. A parent that clips what goes past its box,
        #   an element positioned out of the flow (and its children), a
        #   hidden element, and the content of an iframe, which is drawn
        #   inside the box of the iframe.
        #   The case 007, a wide shadow root, is reported: its content is
        #   cut in print (see 1302_reported). The case 009 is a table that
        #   the document reduces with zoom and that fits.

    def assert_not_reported(self, case_name):
        self.helper.open_case(path_to_this_test_file_folder, case_name)
        self.helper.assert_html2pdf4doc_success()
        issues = self.execute_script(WIDE_ISSUES)
        assert issues == [], issues

    def test_001(self):
        # A wide child clipped by a parent with overflow: hidden.
        self.assert_not_reported('001_overflow_hidden')

    def test_002(self):
        # A wide child clipped by a parent with overflow: clip.
        self.assert_not_reported('002_overflow_clip')

    def test_003(self):
        # An absolutely positioned child past the edge.
        self.assert_not_reported('003_absolute')

    def test_004(self):
        # A fixed child past the edge.
        self.assert_not_reported('004_fixed')

    def test_005(self):
        # A wide element that is not displayed.
        self.assert_not_reported('005_hidden')

    def test_006(self):
        # Wide content inside an iframe.
        self.assert_not_reported('006_iframe_internal')

    def test_008(self):
        # A decorative badge positioned absolutely past the edge.
        self.assert_not_reported('008_decorative_overflow')

    def test_009(self):
        # A table that the document reduces with zoom and that fits.
        self.assert_not_reported('009_zoomed_table')
