import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

BLUE = (0, 0, 255)


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check how reduced blocks
        #   are printed. The other tests check the layout in the DOM, but
        #   Chrome may print it differently: a block reduced with a transform
        #   keeps its full height in the layout, and Chrome may cut it across
        #   two pages when it prints; a page may also be printed empty. These
        #   tests print each case to PDF and read what is drawn on each page
        #   (helpers/pdf.py): a block with a solid color must be drawn on one
        #   page only, every image must be drawn once, and the number of
        #   printed pages must be the number of pages of the layout.
        #   The cases are made by test/end2end/generators/gen_print.py.

    def open_and_lay_out(self, case):
        self.helper.open_case(path_to_this_test_file_folder, case)
        self.helper.assert_html2pdf4doc_success()

    def test_01(self):
        # * A box reduced into the space left in the main flow.
        self.open_and_lay_out('01')
        self.helper.assert_printed_pages(2)
        self.helper.assert_color_printed_on_page(BLUE, 1)

    def test_02(self):
        # * An image reduced into the space left in the main flow.
        self.open_and_lay_out('02')
        self.helper.assert_printed_pages(2)
        self.helper.assert_images_printed_whole()

    def test_03(self):
        # * A box reduced in the middle of a table cell.
        self.open_and_lay_out('03')
        self.helper.assert_printed_pages(2)
        self.helper.assert_color_printed_on_page(BLUE, 1)

    def test_04(self):
        # * A box reduced at the end of a table cell.
        self.open_and_lay_out('04')
        self.helper.assert_printed_pages(2)
        self.helper.assert_color_printed_on_page(BLUE, 1)

    def test_05(self):
        # * A figure cut between pages, whose images on page 2 are reduced
        # * after the page is found: no page is printed empty.
        self.open_and_lay_out('05')
        self.helper.assert_printed_pages(3)
        self.helper.assert_images_printed_whole()

    def test_06(self):
        # * An image taller than a page, reduced to fit it.
        self.open_and_lay_out('06')
        self.helper.assert_printed_pages(2)
        self.helper.assert_images_printed_whole()
