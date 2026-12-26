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
        # Grid with fixed columns.
        self._assert_fit_case('010_fixed_columns')
        # The library changed the look of the document: the user gets a note.
        self.helper.assert_layout_issue_recorded('wideContentReduced', count=1)

    def test_020(self):
        # Grid with many columns.
        self._assert_fit_case('020_many_columns')

    def test_030(self):
        # Grid with content-sized tracks.
        self._assert_fit_case('030_content_tracks')

    def test_040(self):
        # Grid item with min-width.
        self._assert_fit_case('040_item_min_width')

    def test_050(self):
        # Grid item with fixed width.
        self._assert_fit_case('050_item_width')

    def test_060(self):
        # Wide content inside a grid item.
        self._assert_fit_case('060_wide_content')

    def test_070(self):
        # Inline grid wider than the printable width.
        self._assert_fit_case('070_inline_grid')
