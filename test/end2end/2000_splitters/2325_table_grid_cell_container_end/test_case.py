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
        #   Cases 03 and 04 are cases 01 and 02 in a grid row. Cases 05 and
        #   06 check the other side of the edge in a grid row: a box that is
        #   cut has no bottom edge at the cut, so its first piece holds lines
        #   up to the end of the room (they come from 2060_grid, cases 20
        #   and 22). They check the result, not one rule: on a build that
        #   keeps the bottom padding of the cut box, the first piece still
        #   keeps its height, so they pass there too.
        #   The cases are made by test/end2end/generators/gen_table_grid_cell_container_end.py.

    def assert_no_page_overflow(self):
        # * The first piece of the cut box ends inside its page: no content
        # * goes past the bottom of a page.
        kinds = self.execute_script('return HTML2PDF4DOC.getLayoutIssues().map(i => i.kind)')
        assert 'pageOverflow' not in kinds, kinds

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

    def test_03(self):
        # * Case 01 in a grid row: the box with its bottom edge fits on
        # * page 1 to the pixel.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('p10'), 1)
        self.helper.assert_element_on_the_page(tid('after-box'), 2)

    def test_04(self):
        # * Case 02 in a grid row: the box with its bottom edge is 1px too
        # * low, and line 10 moves to page 2 with the bottom of the box.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('p9'), 1)
        self.helper.assert_element_height_between(tid('p9'), 19.5, 20.5)
        self.helper.assert_element_on_the_page(tid('p10'), 2)
        self.helper.assert_element_on_the_page(tid('after-box'), 2)

    def test_05(self):
        # * A box cut in a grid row has no bottom edge at the cut: lines
        # * 1-10 fill the room on page 1 exactly.
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('p10'), 1)
        self.helper.assert_element_on_the_page(tid('p11'), 2)
        self.assert_no_page_overflow()

    def test_06(self):
        # * 1px less room than in case 05: line 10 goes to page 2.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('p9'), 1)
        self.helper.assert_element_on_the_page(tid('p10'), 2)
        self.assert_no_page_overflow()
