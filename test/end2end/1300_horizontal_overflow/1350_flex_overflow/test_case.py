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
        # Flex nowrap row.
        self._assert_fit_case('010_nowrap_row')

    def test_020(self):
        # Flex items with flex-shrink disabled.
        self._assert_fit_case('020_no_shrink_items')

    def test_030(self):
        # Flex item with fixed width.
        self._assert_fit_case('030_item_width')

    def test_040(self):
        # Flex item with min-width.
        self._assert_fit_case('040_item_min_width')

    def test_050(self):
        # Many flex items in one row.
        self._assert_fit_case('050_many_items')

    def test_060(self):
        # Wide content inside a flex item.
        self._assert_fit_case('060_wide_content')
