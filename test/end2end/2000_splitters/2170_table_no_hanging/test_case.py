import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

#   The purpose of this group of tests is to check the no-hanging rows of
#   a table: a no-hanging row must not stay alone at the bottom of a page,
#   so it moves with the row after it when that row does not start on the
#   page. A TR is no-hanging when it is marked itself, or when any of its
#   cells is. The rule is shared with grids (2270_grid_no_hanging).
#   Cases 01-03, 05 and 06 fail on the build where the table had no such
#   rule. Case 04 shows that nothing moves when the row after starts on
#   the page. Case 07 checks that the rule changes nothing in such a row,
#   also in its later parts: the layout is the one of case 08, the same
#   table without the mark.
#   The cases are made by test/end2end/generators/gen_table_no_hanging.py.

SUMMARIZE_ISSUE = "i => ({ kind: i.kind, testId: i.elementTestId, page: i.page })"


def tid(name):
    return f'//*[@data-testid="{name}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    def assert_no_overflow(self):
        issues = self.execute_script(f'return HTML2PDF4DOC.getLayoutIssues().map({SUMMARIZE_ISSUE})')
        assert not [i for i in issues if i['kind'] == 'pageOverflow'], issues

    def check_moves_with_next(self, case, last_on_page_1, first_moved):
        self.helper.open_case(path_to_this_test_file_folder, case)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid(f'r{last_on_page_1}'), 1)
        self.helper.assert_element_on_the_page(tid(f'r{first_moved}'), 2)
        self.helper.assert_element_on_the_page(tid('r21'), 2)
        self.assert_no_overflow()

    def test_01(self):
        # * A marked TR moves with the row after it.
        self.check_moves_with_next('01', 19, 20)

    def test_02(self):
        # * A marked cell makes its TR no-hanging.
        self.check_moves_with_next('02', 19, 20)

    def test_03(self):
        # * A chain of marked TRs moves whole.
        self.check_moves_with_next('03', 18, 19)

    def test_04(self):
        # * The row after starts on the page: it is cut as usual.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('r20'), 1)
        self.helper.assert_element_on_the_page(tid('p1'), 1)
        self.helper.assert_element_on_the_page(tid('p10'), 2)
        self.assert_no_overflow()

    def test_05(self):
        # * All rows marked, the table at the top of a page: the chain
        # * breaks above its last row.
        self.check_moves_with_next('05', 19, 20)

    def test_06(self):
        # * The marked first row: the table moves whole.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('pusher'), 1)
        self.helper.assert_element_on_the_page(tid('r1'), 2)
        self.helper.assert_element_on_the_page(tid('r2'), 2)
        self.assert_no_overflow()

    def layout(self, case):
        self.helper.open_case(path_to_this_test_file_folder, case)
        self.helper.assert_html2pdf4doc_success()
        self.assert_no_overflow()
        return self.execute_script("""
          const root = document.querySelector('html2pdf4doc-content-flow');
          const top = el => el.getBoundingClientRect().top - root.getBoundingClientRect().top;
          const box = document.querySelector('[data-testid="tail-box"]');
          return {
            p12: top(document.querySelector('[data-testid="p12"]')),
            p13: top(document.querySelector('[data-testid="p13"]')),
            boxTop: top(box),
            boxHeight: box.getBoundingClientRect().height,
          };""")

    def test_07(self):
        # * A marked TR before a row that starts on the page changes nothing:
        # * the row is cut as in the same table without the mark (case 08),
        # * also the block in its last part.
        marked = self.layout('07')
        plain = self.layout('08')
        assert marked == plain, (marked, plain)
