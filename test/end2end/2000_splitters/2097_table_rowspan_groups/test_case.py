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

        #   The purpose of this group of tests is to check table rows joined
        #   by a cell with ROWSPAN. A part of a split table does not start
        #   inside such a group: in the next part, the rows of the group
        #   would lose the cell that spans them, and their own cells would
        #   move to its column. The group goes to the next part whole, and
        #   its rows are not cut.
        #   The cases are made by claude/cases/gen_table_rowspan_groups.py.

    def test_01(self):
        # * A page break would fall inside the group: the group moves whole.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('r7-line-3'), 1)
        self.helper.assert_element_on_the_page(tid('span-8'), 2)
        self.helper.assert_element_on_the_page(tid('r8-line-1'), 2)
        self.helper.assert_element_on_the_page(tid('r9-line-1'), 2)

    def test_02(self):
        # * A tall row of the group is not cut: the group moves whole.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        self.helper.assert_printed_pages(3)
        self.helper.assert_element_on_the_page(tid('r4-line-3'), 1)
        self.helper.assert_element_on_the_page(tid('span-5'), 2)
        self.helper.assert_element_on_the_page(tid('r6-line-1'), 2)
        self.helper.assert_element_on_the_page(tid('r6-line-20'), 2)
        self.helper.assert_element_on_the_page(tid('r7-line-1'), 3)

    def test_03(self):
        # * The last row goes to the TFOOT, and the rest of its group goes too.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('r6-line-3'), 1)
        self.helper.assert_element_on_the_page(tid('span-7'), 2)
        self.helper.assert_element_on_the_page(tid('r8-line-1'), 2)
        self.helper.assert_element_on_the_page(tid('foot'), 2)

    def test_04(self):
        # * A group taller than a page cannot move whole: it is split, and
        # * the split ends with all the rows in place.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('r1-line-1'), 1)
        self.helper.assert_element_on_the_page(tid('r4-line-1'), 2)
