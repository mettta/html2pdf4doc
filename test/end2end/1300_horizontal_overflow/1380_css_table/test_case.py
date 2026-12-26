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
        # CSS display table.
        self._assert_fit_case('010_display_table')

    def test_020(self):
        # CSS table-row and table-cell layout.
        self._assert_fit_case('020_display_cells')

    def test_030(self):
        # Inline-table layout.
        self._assert_fit_case('030_inline_table')

    def test_040(self):
        # CSS table with fixed or min widths.
        self._assert_fit_case('040_fixed_widths')

    def test_050(self):
        # Wide content inside a CSS table cell.
        self._assert_fit_case('050_wide_cell_content')
