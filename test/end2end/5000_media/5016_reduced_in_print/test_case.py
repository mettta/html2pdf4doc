import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

BLUE = (0, 0, 255)


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check that a reduced
        #   block is printed whole.
        #
        #   A block that does not fit is reduced with a CSS transform. A
        #   transform changes only the drawing: in the layout of the browser
        #   the block keeps its full height. Chrome divides the document into
        #   sheets by the layout, so it would cut such a block or add a sheet,
        #   while the preview on the screen looks right. So the library puts
        #   a reduced block into a wrapper of the reduced height
        #   (wrapReducedElement in src/node/modules/fitters.js), and then the
        #   layout and the drawing agree.
        #
        #   The other tests check the layout in the DOM and cannot see this.
        #   These tests print each case to PDF and read what is drawn on each
        #   sheet (helpers/pdf.py). Cases 01-04 and 06 fail in print when the
        #   wrappers are removed from the laid out document. Case 05 guards
        #   the place of the page break next to a wrapper.
        #   The cases are made by test/end2end/generators/gen_print.py.

    def open_and_lay_out(self, case):
        self.helper.open_case(path_to_this_test_file_folder, case)
        self.helper.assert_html2pdf4doc_success()

    def test_01(self):
        # * A box reduced into the space left in the main flow.
        # * For: the wrapper in the main flow of the page. Without it the box
        # * is printed cut across two sheets.
        self.open_and_lay_out('01')
        self.helper.assert_printed_pages(2)
        self.helper.assert_color_printed_on_page(BLUE, 1)

    def test_02(self):
        # * An image reduced into the space left in the main flow.
        # * For: the same wrapper around an image, which Chrome does not cut
        # * but moves: without it the image goes to the second sheet and one
        # * more sheet is printed.
        self.open_and_lay_out('02')
        self.helper.assert_printed_pages(2)
        self.helper.assert_images_printed_whole()

    def test_03(self):
        # * A box reduced in the middle of a table cell.
        # * For: a table cell is cut by other code than the main flow. The
        # * wrapper must hold there too, with content after the box in the cell.
        self.open_and_lay_out('03')
        self.helper.assert_printed_pages(2)
        self.helper.assert_color_printed_on_page(BLUE, 1)

    def test_04(self):
        # * A box reduced at the end of a table cell.
        # * For: the same code when nothing follows the box in its cell, and
        # * the next cell of the row is cut together with it.
        self.open_and_lay_out('04')
        self.helper.assert_printed_pages(2)
        self.helper.assert_color_printed_on_page(BLUE, 1)

    def test_05(self):
        # * A figure cut between pages, whose images on page 2 are reduced
        # * after the page is found: no page is printed empty.
        # * For: the page break must stay outside the wrapper of an image that
        # * gets its wrapper after the break is placed. A break inside the
        # * wrapper printed an empty sheet.
        self.open_and_lay_out('05')
        self.helper.assert_printed_pages(3)
        self.helper.assert_images_printed_whole()

    def test_06(self):
        # * An image taller than a page, reduced to fit it.
        # * For: the largest difference between the drawing and the layout.
        # * Without the wrapper twice as many sheets are printed.
        self.open_and_lay_out('06')
        self.helper.assert_printed_pages(2)
        self.helper.assert_images_printed_whole()
