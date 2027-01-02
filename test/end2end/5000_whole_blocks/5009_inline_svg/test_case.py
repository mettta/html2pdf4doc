import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

PICTURE = '//*[@data-testid="picture"]'
AFTER = '//*[@data-testid="after"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check an inline SVG in the
        #   main flow of the page. An SVG element has no layout offsets, so an
        #   SVG that stands on its own is wrapped in a block before the layout
        #   (wrapStandaloneSvgs), and then it is placed like an image
        #   (docs/MEDIA_POLICY.md). It is reduced with a CSS transform, so an
        #   SVG without a viewBox is scaled, not cut.
        #   The cases are made by test/end2end/generators/gen_inline_svg.py.

    def test_01(self):
        # * A block SVG is reduced into more than half of a page.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(PICTURE, 1)
        self.helper.assert_element_height_between(PICTURE, 280, 330)
        self.helper.assert_element_on_the_page(AFTER, 2)

    def test_02(self):
        # * An SVG alone in a paragraph is placed the same way.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(PICTURE, 1)
        self.helper.assert_element_height_between(PICTURE, 280, 330)
        self.helper.assert_element_on_the_page(AFTER, 2)

    def test_03(self):
        # * An SVG without a viewBox is scaled in both directions.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(PICTURE, 1)
        self.helper.assert_element_height_between(PICTURE, 280, 330)
        self.helper.assert_element_width_between(PICTURE, 280, 330)

    def test_04(self):
        # * Less than half of a page is left: the SVG moves and keeps its size.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(PICTURE, 2)
        self.helper.assert_element_height_between(PICTURE, 298, 302)

    def test_05(self):
        # * An SVG taller than a page moves and is fitted to the next page.
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(PICTURE, 2)
        self.helper.assert_element_height_between(PICTURE, 480, 501)

    def test_06(self):
        # * A width in percent is taken from the same width as before.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(PICTURE, 1)
        self.helper.assert_element_width_between(PICTURE, 495, 501)

    def test_07(self):
        # * An icon inside a line of text is left as it is.
        self.helper.open_case(path_to_this_test_file_folder, '07')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_height_between(PICTURE, 15, 17)

    def test_08(self):
        # * A no-scale SVG moves and keeps its size.
        self.helper.open_case(path_to_this_test_file_folder, '08')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(PICTURE, 2)
        self.helper.assert_element_height_between(PICTURE, 418, 422)
