import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

target = '//*[@data-testid="target"]'
item_1 = '//*[@data-testid="item-1"]'
item_3 = '//*[@data-testid="item-3"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    def _assert_fit_case(self, case_name: str, element_xpath: str = target):
        self.helper.open_case(path_to_this_test_file_folder, case_name)
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_fits_print_width(element_xpath)

    def test_010(self):
        # Wide image.
        self._assert_fit_case('010_img')

    def test_014(self):
        # The image fills a too-wide parent; the container is the overflow case.
        self._assert_fit_case('014_img_in_wide_parent')

    def test_015(self):
        # The parent is normal, so the image itself is the overflow case.
        self._assert_fit_case('015_img_in_normal_parent')

    def test_016(self):
        # The image fills a too-wide table branch; the branch is the overflow case.
        self._assert_fit_case('016_img_in_wide_table')

    def test_020(self):
        # Wide inline image.
        self._assert_fit_case('020_inline_img', item_1)

    def test_030(self):
        # Wide image inside a table cell.
        self._assert_fit_case('030_table', item_3)

    def test_040(self):
        # Wide image inside a grid cell.
        self._assert_fit_case('040_grid_cell', item_3)

    def test_050(self):
        # Wide image inside a flex item.
        self._assert_fit_case('050_flex_item', item_3)

    def test_070(self):
        # Wide nested SVG.
        self._assert_fit_case('070_svg_nested', item_3)

    def test_080(self):
        # Wide object element.
        self._assert_fit_case('080_object')

    def test_090(self):
        # Wide embed element.
        self._assert_fit_case('090_embed')

    def test_100(self):
        # Wide iframe.
        self._assert_fit_case('100_iframe')

    def test_110(self):
        # Wide video.
        self._assert_fit_case('110_video')

    def test_120(self):
        # Wide canvas.
        self._assert_fit_case('120_canvas')

    def test_130(self):
        # Wide image input.
        self._assert_fit_case('130_input_image')
