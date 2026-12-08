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
        #   does not start a part alone, apart from the rows it sums up.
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
