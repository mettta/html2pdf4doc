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
#   Cases 09-11 are the cases of the grid group where the room under the
#   no-hanging rows is too small (grid cases 14-16): the rule is shared,
#   and these cases check the parts of it that a table has of its own:
#   the least piece of a row and the start of a row in a cell. Case 09
#   (a whole row of an image fits in the small room, reduced) fails on the
#   build where a row is never reduced into a room smaller than its least
#   piece; cases 11 and 13 (a row that would be cut there) fail on a build
#   where the slicer is asked to fit the row in any room; case 10 fails on
#   a build that does not reduce the image beyond the usual limit.
#   Case 12 checks that a no-hanging row that would stay alone on the next
#   page too does not move. It fails on a build that moves it.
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

    def test_09(self):
        # * Under the chain of no-hanging rows there is less room than the
        # * least piece of a row, so the row is not cut there. But the whole
        # * row, an image, fits there reduced within the usual limit: nothing
        # * is torn off the row, so it stays, and no row of the chain moves.
        self.helper.open_case(path_to_this_test_file_folder, '09')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('r22'), 1)
        self.helper.assert_element_on_the_page(tid('image'), 1)
        self.helper.assert_element_attribute_contains(tid('image'), 'style', 'scale(')
        self.assert_no_overflow()
        # LEGACY(small-room-whole-row): nothing was reduced into a room
        # smaller than the least piece of a row, also when the whole row fit
        # there: row 22 went to page 2 with the image, which kept 44px. Case
        # 13 keeps this for a row that would have to be cut.
        # self.helper.assert_element_on_the_page(tid('r21'), 1)
        # self.helper.assert_element_on_the_page(tid('r22'), 2)
        # self.helper.assert_element_on_the_page(tid('image'), 2)
        # self.helper.assert_element_height_between(tid('image'), 43.5, 44.5)

    def test_10(self):
        # * A tall no-hanging first row leaves little room for the image
        # * after it, and there is nothing above it to break at: the image is
        # * reduced beyond the usual limit and stays under it, with a warning.
        self.helper.open_case(path_to_this_test_file_folder, '10')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('title'), 1)
        self.helper.assert_element_on_the_page(tid('image'), 1)
        self.helper.assert_element_attribute_contains(tid('image'), 'style', 'scale(')
        self.helper.assert_layout_issue_recorded('rowReducedBeyondLimitAfterNoHanging', count=1)
        self.assert_no_overflow()

    def test_11(self):
        # * A very tall no-hanging first row leaves less than two lines for
        # * the text after it, and text is not reduced: the text moves to
        # * page 2 alone, with a warning that the no-hanging row may stay
        # * alone.
        self.helper.open_case(path_to_this_test_file_folder, '11')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('title'), 1)
        self.helper.assert_element_on_the_page(tid('p1'), 2)
        self.helper.assert_layout_issue_recorded('noHangingRowMayStayAlone', count=1)
        self.assert_no_overflow()

    def test_12(self):
        # * A tall no-hanging row would stay alone on the next page too: the
        # * row after it would not start under it there either. Moving it
        # * gives nothing, so it stays on page 1 with the rows above it, the
        # * row after it goes to page 2 as usual, and the user is warned.
        self.helper.open_case(path_to_this_test_file_folder, '12')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(tid('r2'), 1)
        self.helper.assert_element_on_the_page(tid('title'), 1)
        self.helper.assert_element_on_the_page(tid('p1'), 2)
        self.helper.assert_layout_issue_recorded('noHangingRowMayStayAlone', count=1)
        self.assert_no_overflow()

    def test_13(self):
        # * Case 09 with text after the image: the row does not fit in the
        # * small room whole and would have to be cut there, so nothing is
        # * reduced into it: the last no-hanging row moves to page 2 with
        # * the row, and the image keeps its size.
        self.helper.open_case(path_to_this_test_file_folder, '13')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('r21'), 1)
        self.helper.assert_element_on_the_page(tid('r22'), 2)
        self.helper.assert_element_on_the_page(tid('image'), 2)
        self.helper.assert_element_height_between(tid('image'), 43.5, 44.5)
        self.assert_no_overflow()
