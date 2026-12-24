import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper, case_url

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

# * A ROWSPAN group taller than a page is told to the user as a layout issue,
# * and recorded in the journal of decisions as a warning (see
# * _startSpanGroupBlock in table.js).
GROUP_ISSUE = 'spanGroupReducedAsBlock'
GROUP_WARNING = 'A group of table rows joined by a cell with ROWSPAN is taller than a page'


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
        #   its rows are not cut. A group taller than a page takes a part of
        #   its own and is reduced as one block, with a warning.
        #   The cases are made by test/end2end/generators/gen_table_rowspan_groups.py.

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

    def test_07(self):
        # * Case 01 with rowspan=0: the cell spans to the end of the TBODY,
        # * and the group of rows 8 to 10 moves whole.
        self.helper.open_case(path_to_this_test_file_folder, '07')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('r7-line-3'), 1)
        self.helper.assert_element_on_the_page(tid('span-8'), 2)
        self.helper.assert_element_on_the_page(tid('r8-line-1'), 2)
        self.helper.assert_element_on_the_page(tid('r10-line-1'), 2)

    def test_08(self):
        # * Two groups share row 8: the ROWSPAN of row 7 covers row 8, and
        # * the ROWSPAN of row 8 covers row 9. They are one group of rows 7
        # * to 9, and it moves whole. Counted as two groups, the part would
        # * start at row 9 and cut the cell of row 8.
        self.helper.open_case(path_to_this_test_file_folder, '08')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('r6-line-3'), 1)
        self.helper.assert_element_on_the_page(tid('span-7'), 2)
        self.helper.assert_element_on_the_page(tid('span-8'), 2)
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
        # * A group taller than a page at the start of the table: it is
        # * reduced as one block on page 1.
        self.open_case_with_logs('04')
        self.assert_group_warning()
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('span-1'), 1)
        self.helper.assert_element_on_the_page(tid('r3-line-10'), 1)
        self.helper.assert_element_on_the_page(tid('r4-line-1'), 2)

    def test_05(self):
        # * A group taller than a page in the middle of the table: it moves
        # * to a new page and is reduced there as one block.
        self.open_case_with_logs('05')
        self.assert_group_warning()
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        self.helper.assert_printed_pages(3)
        self.helper.assert_element_on_the_page(tid('r3-line-3'), 1)
        self.helper.assert_element_on_the_page(tid('span-4'), 2)
        self.helper.assert_element_on_the_page(tid('r6-line-10'), 2)
        self.helper.assert_element_on_the_page(tid('r7-line-1'), 3)

    def test_06(self):
        # * A group taller than a page before the TFOOT: the TFOOT stays in
        # * the part of the group, which is reduced as one block.
        self.open_case_with_logs('06')
        self.assert_group_warning()
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('r2-line-3'), 1)
        self.helper.assert_element_on_the_page(tid('span-3'), 2)
        self.helper.assert_element_on_the_page(tid('r5-line-10'), 2)
        self.helper.assert_element_on_the_page(tid('foot'), 2)

    def open_case_with_logs(self, n):
        # * The group is checked by its record (see assert_group_warning),
        # * not by the console: the usual way to open a case is enough.
        self.helper.open_case(path_to_this_test_file_folder, n)
        # LEGACY(issue-with-record): the case was opened without reading the
        # console logs, which the check of the warning read:
        # self.open(case_url(path_to_this_test_file_folder, n))
        # self.wait_for_ready_state_complete()
        # self.assert_no_404_errors()

    def assert_group_warning(self):
        self.helper.assert_layout_issue_recorded(GROUP_ISSUE, text=GROUP_WARNING, reason='spanGroupTallerThanPart')
