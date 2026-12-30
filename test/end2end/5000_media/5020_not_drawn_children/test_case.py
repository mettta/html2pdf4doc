import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

TARGET = '//*[@data-testid="target"]'
AFTER = '//*[@data-testid="after"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check that the layout does
        #   not split an element by children that are not drawn, such as the
        #   children of a shadow host that no slot takes (getPreparedChildren
        #   in children.js). Before, an element with no box was taken for one
        #   with display: contents, and the layout put page breaks into it,
        #   which were not drawn either; a text node was wrapped and laid out.
        #   Now such children and such text are skipped (shouldSkipFlowElement,
        #   isDirectTextDrawn), and the component has no content that is
        #   drawn: it is a box, placed like an image (docs/OVERFLOW.md).

    def check_placed_whole(self, case):
        self.helper.open_case(path_to_this_test_file_folder, case)
        # * 350px are left on page 1 under the block of 150px.
        self.helper.assert_element_on_the_page(TARGET, 1)
        self.helper.assert_element_height_between(TARGET, 300, 351)
        self.helper.assert_element_on_the_page(AFTER, 2)
        breaks = self.execute_script(
            "return document.querySelectorAll('html2pdf4doc-content-flow [data-testid=\"target\"] html2pdf4doc-page').length")
        assert breaks == 0, f'{breaks} page breaks inside the component'
        issues = self.execute_script("return HTML2PDF4DOC.getLayoutIssues().map(i => i.kind)")
        assert 'pageOverflow' not in issues, issues

    def test_01(self):
        self.check_placed_whole('01_elements')

    def test_02(self):
        self.check_placed_whole('02_text')
