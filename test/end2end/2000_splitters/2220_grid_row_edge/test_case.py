import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))


def tid(name):
    return f'//*[@data-testid="{name}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check the room of the
        #   edge below a cut grid row. Only the part where the row ends has
        #   an edge below the row (here the row gap); a part that ends
        #   inside the row has nothing below it, since the cells are open
        #   there. So:
        #   - a piece of the row that ends inside the row gets the room up
        #     to the bottom of the page (case 01);
        #   - a cell that ends in a part where the row goes on gets that
        #     room too (case 02);
        #   - a block reduced so that the row fits whole leaves room for
        #     the gap, since the row ends there (case 03).
        #   The heights are set by the fixtures (lines of 20px, blocks of a
        #   set height), and the pushers put the content at the bottom of
        #   the page to the pixel, so an error of 1px in the room changes
        #   the result. The fixtures say what happened before.
        #   Cases 01 and 02 fail on the build before the room of the edge
        #   was given only to the part where the row ends. Case 03 is laid
        #   out the same on that build, which kept the room of the edge in
        #   every part; it keeps the order in which the slicer plans the
        #   cells, and fails when the cells are planned without the edge
        #   first.
        #   The cases are made by test/end2end/generators/gen_grid_row_edge.py.

    def test_01(self):
        # * The pieces of row 2 that end inside the row fill their pages:
        # * lines 1-18 end at the bottom of page 1, lines 19-43 fill page 2.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        self.helper.assert_element_on_the_page(tid('p18'), 1)
        self.helper.assert_element_on_the_page(tid('p19'), 2)
        self.helper.assert_element_on_the_page(tid('p43'), 2)
        self.helper.assert_element_on_the_page(tid('p44'), 3)
        self.helper.assert_element_on_the_page(tid('r3-a'), 3)

    def test_02(self):
        # * The first cell of row 2 ends at the bottom of page 1, where the
        # * row goes on: its block keeps its size, and the second cell fills
        # * page 1 too.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('block'), 1)
        self.helper.assert_element_height_between(tid('block'), 99.5, 100.5)
        self.helper.assert_element_on_the_page(tid('b10'), 1)
        self.helper.assert_element_on_the_page(tid('b11'), 2)

    def test_03(self):
        # * Row 2 fits on page 1 with the gap below it: its block is reduced
        # * by the 10px the row and the gap go past the page.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(tid('block'), 1)
        self.helper.assert_element_height_between(tid('block'), 89.5, 90.5)
        self.helper.assert_element_on_the_page(tid('r3-a'), 2)
