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

        #   The purpose of this group of tests is to check that a part of a
        #   cut table row holds the bottom padding and border of a box
        #   together with the last line of the box, also when more content
        #   follows the box in the cell.
        #   The heights are set by the fixtures (lines of 20px, a box with a
        #   bottom edge of 24px), and the pushers put the end of the box at
        #   the end of the room of the part, and 1px past it.
        #   Case 02 fails on the build before the slicer counted that edge
        #   (1a0c72b1). Case 01 is the other side of case 02, and it is laid
        #   out the same on that build: it keeps the edge from being counted
        #   with more than it is.
        #   The cases are made by claude/cases/gen_cell_container_end.py.

    def test_01(self):
        # * The box with its bottom edge fits on page 1 to the pixel.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('p10'), 1)
        self.helper.assert_element_on_the_page(tid('after-box'), 2)

    def test_02(self):
        # * The box with its bottom edge is 1px too low: line 10 moves to
        # * page 2 with the bottom of the box, and lines 1-9 stay on page 1
        # * at their size.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('p9'), 1)
        self.helper.assert_element_height_between(tid('p9'), 19.5, 20.5)
        self.helper.assert_element_on_the_page(tid('p10'), 2)
        self.helper.assert_element_on_the_page(tid('after-box'), 2)
