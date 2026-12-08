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

        #   The purpose of this group of tests is to check the room for rows
        #   in each part of a split table. The TFOOT is only in the last part
        #   of the table: the parts before it keep no room for it. It takes
        #   its room in the last part as the last row of the table, and it
        #   does not start a part alone, apart from the rows it sums up:
        #   the last row is cut, or its image is reduced, or it moves with
        #   the TFOOT.
        #   The cases are made by claude/cases/gen_table_part_windows.py.

    def test_01(self):
        # * The parts before the last one keep no room for a tall TFOOT.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(4)
        self.helper.assert_printed_pages(4)
        self.helper.assert_element_on_the_page(tid('row-24'), 1)
        self.helper.assert_element_on_the_page(tid('row-25'), 2)
        self.helper.assert_element_on_the_page(tid('row-47'), 3)
        self.helper.assert_element_on_the_page(tid('row-69'), 4)
        self.helper.assert_element_on_the_page(tid('foot'), 4)

    def test_02(self):
        # * The TFOOT does not fit under the last rows: the last row moves
        # * with it.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(4)
        self.helper.assert_printed_pages(4)
        self.helper.assert_element_on_the_page(tid('row-67'), 3)
        self.helper.assert_element_on_the_page(tid('row-68'), 4)
        self.helper.assert_element_on_the_page(tid('foot'), 4)

    def test_03(self):
        # * The TFOOT does not fit under a tall text row: the row is cut,
        # * and only its last lines move with the TFOOT.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('line-10'), 1)
        self.helper.assert_element_on_the_page(tid('line-11'), 2)
        self.helper.assert_element_on_the_page(tid('foot'), 2)

    def test_04(self):
        # * The TFOOT does not fit under an image: the image is reduced,
        # * and the TFOOT stays under it on the same page.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(1)
        self.helper.assert_printed_pages(1)
        self.helper.assert_element_on_the_page(tid('image'), 1)
        self.helper.assert_element_on_the_page(tid('foot'), 1)

    def test_05(self):
        # * The image is the only row of its part: it is reduced, and the
        # * TFOOT does not go on alone.
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('image'), 2)
        self.helper.assert_element_on_the_page(tid('foot'), 2)

    def test_06(self):
        # * The image may not be reduced so much: its row moves with the TFOOT.
        # * The row moved the same way before the image could be reduced here:
        # * this case checks that the reduction keeps to the rules for images.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('row-10'), 1)
        self.helper.assert_element_on_the_page(tid('image'), 2)
        self.helper.assert_element_on_the_page(tid('foot'), 2)
