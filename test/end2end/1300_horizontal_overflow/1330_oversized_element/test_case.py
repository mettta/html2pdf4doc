import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

target = '//*[@data-testid="target"]'
item_1 = '//*[@data-testid="item-1"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    def _assert_fit_case(self, case_name: str, element_xpath: str = target):
        self.helper.open_case(path_to_this_test_file_folder, case_name)
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_fits_print_width(element_xpath)

    def test_010(self):
        # Fixed-width flow element.
        self._assert_fit_case('010_fixed_width')

    def test_020(self):
        # Min-width flow element.
        self._assert_fit_case('020_min_width')

    def test_070(self):
        # Nested flow child wider than its parent.
        self._assert_fit_case('070_nested_child', item_1)

    def test_090(self):
        # A block of text with a minimum width: its text wraps in the room.
        self._assert_fit_case('090_text_min_width')

    def test_100(self):
        # A wide block that starts to the right of the edge of the page: it
        # gets the room from its own left edge.
        self._assert_fit_case('100_indented_block')

    def test_030(self):
        # Max-content sized element.
        self._assert_fit_case('030_max_content')

    def test_040(self):
        # Fit-content sized element.
        self._assert_fit_case('040_fit_content')

    def test_050(self):
        # Wide inline-block.
        self._assert_fit_case('050_inline_block')

    def test_060(self):
        # Block with large intrinsic width.
        self._assert_fit_case('060_intrinsic_block')

    def test_080(self):
        # Padding and borders alone wider than the page: the block stays
        # wide, and the user is told.
        self.helper.open_case(path_to_this_test_file_folder, '080_padding_border')
        self.helper.assert_html2pdf4doc_success()
        issues = self.execute_script(
            "return HTML2PDF4DOC.getLayoutIssues()"
            ".filter(i => i.kind === 'contentWiderThanPage').map(i => i.elementTestId)"
        )
        assert issues == ['target'], issues
