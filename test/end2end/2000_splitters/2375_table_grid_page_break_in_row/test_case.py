import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

#   The purpose of this group of tests is to check that a page break inside
#   a row of a table or a grid is not followed: a forced page break is
#   a break of the flow of the page, not a break of a structure of several
#   columns. The row is laid out as without the break, and the user is told
#   (a layout issue). A break before the first element of a table is the
#   break before the table, and it is followed (case 06). When the search
#   for a better place of the break climbs from the element to a row or
#   a section of the table (cases 07-09), or to an item of a grid (case 10),
#   the break is still inside the table or the grid, and it is not followed
#   either.
#   Cases 01-05 fail on the build where the break was followed in a row,
#   in the page layout and in the cut of the row. Cases 07-09 fail on the
#   build where only a cell counted as the inside of a row.
#   The cases are made by test/end2end/generators/gen_table_grid_page_break_in_row.py.

SUMMARIZE_ISSUE = "i => ({ kind: i.kind, testId: i.elementTestId, page: i.page })"


def tid(name):
    return f'//*[@data-testid="{name}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    def issues(self):
        return self.execute_script(f'return HTML2PDF4DOC.getLayoutIssues().map({SUMMARIZE_ISSUE})')

    def assert_break_ignored(self, count=1):
        issues = self.issues()
        assert not [i for i in issues if i['kind'] == 'pageOverflow'], issues
        ignored = [i for i in issues if i['kind'] == 'pageBreakInRowIgnored']
        assert len(ignored) == count, issues
        # * Each issue is a warning in the journal of decisions too.
        assert len(self.helper.get_journal_warnings('pageBreakInRowIgnored')) == count

    def test_01(self):
        # * The table fits: it stays whole on page 1.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_on_the_page(tid('p6'), 1)
        self.assert_break_ignored()

    def test_02(self):
        # * The grid fits: it stays whole on page 1.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_on_the_page(tid('p6'), 1)
        self.assert_break_ignored()

    def test_03(self):
        # * The tall row is cut by the page, not at the break.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(tid('p6'), 1)
        self.helper.assert_element_on_the_page(tid('p40'), 2)
        self.assert_break_ignored()

    def test_04(self):
        # * Breaks in two columns that do not match: the row is cut by the
        # * page, not at the breaks.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(tid('p6'), 1)
        self.helper.assert_element_on_the_page(tid('q16'), 1)
        self.assert_break_ignored(2)

    def test_05(self):
        # * A break asked before an element in the middle of a cell is not
        # * followed.
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_on_the_page(tid('p6'), 1)
        self.assert_break_ignored()

    def test_06(self):
        # * A break before the first element of the table is a break before
        # * the table: it is followed.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(tid('before'), 1)
        self.helper.assert_element_on_the_page(tid('p1'), 2)
        self.assert_break_ignored(0)

    def test_07(self):
        # * A break before the first element of a row that is not the first
        # * climbs to the row: it is still inside the table.
        self.helper.open_case(path_to_this_test_file_folder, '07')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_on_the_page(tid('p1'), 1)
        self.assert_break_ignored()

    def test_08(self):
        # * A break before the first element of the TBODY climbs to the TBODY,
        # * after the THEAD: it is still inside the table.
        self.helper.open_case(path_to_this_test_file_folder, '08')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_on_the_page(tid('p1'), 1)
        self.assert_break_ignored()

    def test_09(self):
        # * A break after the last element of a row that is not the last
        # * climbs to the row: it is still inside the table.
        self.helper.open_case(path_to_this_test_file_folder, '09')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_on_the_page(tid('closer'), 1)
        self.assert_break_ignored()

    def test_10(self):
        # * A break before the first element of an item that starts a row of
        # * a grid climbs to the item: it is still inside the grid.
        self.helper.open_case(path_to_this_test_file_folder, '10')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_on_the_page(tid('p1'), 1)
        self.assert_break_ignored()
