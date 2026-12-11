import os
import time

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check the page breaks far
        #   down a long document, where the browser keeps positions less
        #   precisely and positions in whole pixels may be 1px off (see
        #   _balanceFooters in preview.js and Check 1 in validator.js).

    def wait_for_layout(self, timeout=60):
        # * The layout of a long document may finish after the page has
        # * loaded.
        deadline = time.time() + timeout
        while time.time() < deadline:
            if self.execute_script("return !!document.querySelector('html2pdf4doc-root[success]')"):
                return
            time.sleep(0.2)
        raise AssertionError('the layout did not finish in time')

    def test_long(self):
        # * Every page break lies on its sheet of paper: the validator reports
        # * no layout issue. The last page breaks lie far enough down the
        # * document for the case to make sense. Balancers counted in whole
        # * pixels fail this test: two page breaks end up 1px off their
        # * paper.
        self.helper.open_case(path_to_this_test_file_folder, 'long')
        self.wait_for_layout()
        last_page_break = self.execute_script("""
            const root = document.querySelector('html2pdf4doc-root');
            const gaps = root.querySelectorAll('html2pdf4doc-content-flow html2pdf4doc-virtual-paper-gap');
            return gaps[gaps.length - 1].getBoundingClientRect().top - root.getBoundingClientRect().top;
        """)
        assert last_page_break > 600000, last_page_break
        issues = self.execute_script(
            "return HTML2PDF4DOC.getLayoutIssues().map(({ element, ...issue }) => issue)"
        )
        assert issues == [], issues
