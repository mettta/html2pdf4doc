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

    def test_010(self):
        # Table with many columns.
        self._assert_fit_case('010_many_columns')
        # The library changed the look of the document: the user gets a note.
        self.helper.assert_layout_issue_recorded('wideContentReduced', count=1)

    def test_020(self):
        # Table with fixed width.
        self._assert_fit_case('020_fixed_table_width')

    def test_030(self):
        # Table widened by col widths.
        self._assert_fit_case('030_col_width')

    def test_040(self):
        # Table widened by fixed cell widths.
        self._assert_fit_case('040_cell_width')

    def test_050(self):
        # Table widened by table min-width.
        self._assert_fit_case('050_table_min_width')

    def test_060(self):
        # Table widened by cell min-width.
        self._assert_fit_case('060_cell_min_width')

    def test_070(self):
        # Table-layout fixed with unsuitable width.
        self._assert_fit_case('070_table_layout_fixed')

    def test_080(self):
        # Table widened by media inside a cell.
        self._assert_fit_case('080_media_in_cell')

    def test_090(self):
        # Table widened by a block inside a cell.
        self._assert_fit_case('090_block_in_cell')

    def test_100(self):
        # Table widened by nowrap cell content.
        self._assert_fit_case('100_nowrap_cell')

    def test_110(self):
        # Table set wider than its parent in percent: its width is limited.
        self._assert_fit_case('110_width_percent')
        self.helper.assert_layout_issue_recorded('wideContentAdapted', count=1)
