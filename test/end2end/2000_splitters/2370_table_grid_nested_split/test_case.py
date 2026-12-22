import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

#   The purpose of this group of tests is to check an element in a cell of
#   a cut row that is split by its own splitter: a table in a grid cell,
#   a grid in a table cell. The slicer asks such an element to split itself
#   in the part of the cell where it starts, and the element gets the
#   window of that part, counted from the box of the cell, as the element
#   measures its own top.
#   Cases 01 and 02: the element starts in the second part of the cell,
#   and its first part is in that part, not on the next page.
#   Cases 03 and 04: the cell has a top padding, which is counted once in
#   the window of the element. Case 03 fills the window exactly, case 04
#   is 1px taller.
#   Cases 01-04 fail on the build where the element got the window of the
#   first part of the cell, counted from the top of its content.
#   Cases 05-07: a cell that is itself a table or a grid (an item of a
#   grid) is not split yet. It is laid out as one block, moved or reduced
#   whole, and the user is told (a layout issue). On the build before that
#   fallback, the layout stopped with an error.
#   Cases 08-10: a grid inside a grid, at any depth, is not split yet, by
#   the rule of a table inside a table cell: a short one is kept whole and
#   placed like an image, a long one is replaced with a note. On the build
#   before that, the layout stopped with an error.
#   Case 12: a grid that is kept whole (a layout that is not split yet) does
#   not split its inner grids, so a long inner grid keeps its content and
#   gets no note. It fails on the build where the inner grids were handled
#   before the check of the layout of the outer grid.
#   Case 13: a table that starts a cell and moves whole to the part where
#   the row starts a new page gets the room of that part, with the top
#   padding of the cell above it. It fails on the build where the table
#   got the room of a part where the row goes on.
#   Cases 14-16: two tables in one grid row, where only one of them cannot
#   keep its first row with the signpost on the page: the plan moves the
#   row before anything is split, whatever the order of the cells. Cases 14
#   and 15 fail on the build where the plan did not count the signpost.
#   Case 17 guards the order of the grouping of grid cells into rows and the
#   notes that replace long inner grids: no build is known where it fails.
#   Case 18: a table that starts a cell with a tall first row starts in the
#   rest of the page with a piece of that row, as its splitter cuts it. It
#   fails on the build where the plan moved the table whole whenever its
#   first row did not fit.
#   Case 19: the same with a no-break first row, which the splitter does not
#   cut, next to another table: the row starts on the next page before the
#   other table is split. It fails on the build where the plan counted
#   a piece of any first row.
#   Case 11: a nested table is split only for the plan of its row that is
#   used. On the build where it was split while the row was planned, it
#   stood in two parts on one page.
#   The cases are made by test/end2end/generators/gen_table_grid_nested_split.py.


NOTE = '//html2pdf4doc-unsupported'
SUMMARIZE_ISSUE = "i => ({ kind: i.kind, testId: i.elementTestId, page: i.page })"


def tid(name):
    return f'//*[@data-testid="{name}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    def test_01(self):
        # * The nested table starts on page 2, right under line 30 of the
        # * cell, not on page 3.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('p30'), 2)
        self.helper.assert_element_on_the_page(tid('n1'), 2)

    def test_02(self):
        # * The nested grid starts on page 2, right under line 30 of the
        # * cell, not on page 3.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('p30'), 2)
        self.helper.assert_element_on_the_page(tid('g1'), 2)

    def test_03(self):
        # * Rows 1-16 of the nested table fill page 1 exactly.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('n16'), 1)
        self.helper.assert_element_on_the_page(tid('n17'), 2)

    def test_04(self):
        # * 1px more: row 16 starts page 2.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('n15'), 1)
        self.helper.assert_element_on_the_page(tid('n16'), 2)

    def check_item_kept_whole(self, case):
        self.helper.open_case(path_to_this_test_file_folder, case)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('r1'), 1)
        self.helper.assert_element_on_the_page(tid('nested'), 2)
        # * The height is the drawn one, with the transform of the reduced
        # * element.
        self.helper.assert_element_height_between(tid('nested'), 0, 500.5)
        issues = self.execute_script(f'return HTML2PDF4DOC.getLayoutIssues().map({SUMMARIZE_ISSUE})')
        assert not [i for i in issues if i['kind'] == 'pageOverflow'], issues
        assert [i for i in issues if i['kind'] == 'unsupportedCellLayout' and i['testId'] == 'nested'], issues
        self.helper.assert_layout_issue_recorded('unsupportedCellLayout', count=1)

    def test_05(self):
        # * A table that is a grid item, taller than a page: whole on page 2,
        # * reduced to the page, with a layout issue.
        self.check_item_kept_whole('05')

    def test_06(self):
        # * A short table that is a grid item: the row is cut by the lines
        # * of the other item, and the table is whole on page 1.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('p25'), 1)
        self.helper.assert_element_on_the_page(tid('p26'), 2)
        self.helper.assert_element_on_the_page(tid('n1'), 1)
        self.helper.assert_element_on_the_page(tid('n5'), 1)

    def test_07(self):
        # * A grid that is a grid item, taller than a page: the same as
        # * case 05.
        self.check_item_kept_whole('07')

    def check_grid_replaced(self, case):
        self.helper.open_case(path_to_this_test_file_folder, case)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_absent(tid('nested'))
        self.helper.assert_element_has_text(NOTE, 'A long grid inside a grid is not supported yet.')
        self.helper.assert_element_on_the_page(NOTE, 1)
        # * The user is told on the page of the note, and the journal has it.
        self.helper.assert_layout_issue_recorded('unsupportedElementReplaced', count=1)
        assert [i['page'] for i in self.helper.get_layout_issues() if i['kind'] == 'unsupportedElementReplaced'] == [1]

    def test_08(self):
        # * A long grid in a grid cell: replaced with the note.
        self.check_grid_replaced('08')

    def test_09(self):
        # * A short grid in a grid cell: kept whole, not reduced, and moved
        # * to page 2, as there is less than half of a page for it on page 1.
        self.helper.open_case(path_to_this_test_file_folder, '09')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_absent(NOTE)
        self.helper.assert_element_on_the_page(tid('p15'), 1)
        self.helper.assert_element_on_the_page(tid('g1'), 2)
        self.helper.assert_element_on_the_page(tid('g20'), 2)
        self.helper.assert_element_height_between(tid('nested'), 399.5, 400.5)

    def test_10(self):
        # * A long grid in a table in a grid cell: replaced with the note.
        self.check_grid_replaced('10')

    def test_11(self):
        # * The row moves to page 2, and its nested table is whole there:
        # * one table, with all its rows on page 2.
        self.helper.open_case(path_to_this_test_file_folder, '11')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('box'), 2)
        self.helper.assert_element_on_the_page(tid('n1'), 2)
        self.helper.assert_element_on_the_page(tid('n20'), 2)
        count = self.execute_script(
            'return document.querySelectorAll(\'html2pdf4doc-content-flow [data-testid="nested"]\').length')
        assert count == 1, count


    def test_12(self):
        # * The outer grid is kept whole (named areas): its long inner grid
        # * is not replaced with the note, it stays in the reduced grid.
        self.helper.open_case(path_to_this_test_file_folder, '12')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_absent(NOTE)
        self.helper.assert_element_on_the_page(tid('g40'), 1)
        self.helper.assert_element_on_the_page(tid('closer'), 2)
        issues = self.execute_script(f'return HTML2PDF4DOC.getLayoutIssues().map({SUMMARIZE_ISSUE})')
        assert not [i for i in issues if i['kind'] == 'pageOverflow'], issues
        assert [i for i in issues if i['kind'] == 'unsupportedGridLayout' and i['testId'] == 'grid'], issues
        self.helper.assert_layout_issue_recorded('unsupportedGridLayout', count=1)

    def test_13(self):
        # * The table moves whole with the row to page 2, under the top
        # * padding of the cell: rows 1-20 and their signpost on page 2.
        self.helper.open_case(path_to_this_test_file_folder, '13')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('n1'), 2)
        self.helper.assert_element_on_the_page(tid('n20'), 2)
        self.helper.assert_element_on_the_page(tid('n21'), 3)
        self.helper.assert_element_on_the_page('//*[@html2pdf4doc-flag-bottom-signpost]', 2)
        issues = self.execute_script(f'return HTML2PDF4DOC.getLayoutIssues().map({SUMMARIZE_ISSUE})')
        assert not [i for i in issues if i['kind'] == 'pageOverflow'], issues


    def check_two_tables(self, case, page):
        self.helper.open_case(path_to_this_test_file_folder, case)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('a1'), page)
        self.helper.assert_element_on_the_page(tid('a2'), page)
        self.helper.assert_element_on_the_page(tid('b1'), page)
        # * No signpost stands in the middle of a page: each one ends a part
        # * at the bottom of its page, so a page holds at most one pair.
        pages_of_signposts = self.execute_script("""
          const root = document.querySelector('html2pdf4doc-content-flow');
          const pages = [...root.querySelectorAll('html2pdf4doc-page')].map(p => p.getBoundingClientRect().top);
          return [...root.querySelectorAll('[html2pdf4doc-flag-bottom-signpost]')]
            .map(e => pages.filter(t => t <= e.getBoundingClientRect().top + 0.5).length);""")
        assert all(pages_of_signposts.count(p) <= 2 for p in pages_of_signposts), pages_of_signposts
        issues = self.execute_script(f'return HTML2PDF4DOC.getLayoutIssues().map({SUMMARIZE_ISSUE})')
        assert not [i for i in issues if i['kind'] == 'pageOverflow'], issues

    def test_14(self):
        # * Table B cannot keep its first row on page 1: the row starts page 2,
        # * and table A is not split for page 1.
        self.check_two_tables('14', 2)

    def test_15(self):
        # * The other order of the cells: the same.
        self.check_two_tables('15', 2)

    def test_16(self):
        # * Both tables keep their first row on page 1.
        self.check_two_tables('16', 1)


    def test_17(self):
        # * The note replaces the inner grid; the spanning cell and the cells
        # * of its two rows stay together on page 1.
        self.helper.open_case(path_to_this_test_file_folder, '17')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_has_text(NOTE, 'A long grid inside a grid is not supported yet.')
        self.helper.assert_element_on_the_page(tid('span'), 1)
        self.helper.assert_element_on_the_page(tid('v1'), 1)
        self.helper.assert_element_on_the_page(tid('v2'), 1)
        self.helper.assert_element_on_the_page(tid('k24'), 2)
        issues = self.execute_script(f'return HTML2PDF4DOC.getLayoutIssues().map({SUMMARIZE_ISSUE})')
        assert not [i for i in issues if i['kind'] == 'pageOverflow'], issues


    def test_18(self):
        # * The table starts on page 1 with a piece of its first row.
        self.helper.open_case(path_to_this_test_file_folder, '18')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('l1'), 1)
        self.helper.assert_element_on_the_page('//*[@html2pdf4doc-flag-bottom-signpost]', 1)
        self.helper.assert_element_on_the_page(tid('l20'), 2)
        issues = self.execute_script(f'return HTML2PDF4DOC.getLayoutIssues().map({SUMMARIZE_ISSUE})')
        assert not [i for i in issues if i['kind'] == 'pageOverflow'], issues


    def test_19(self):
        # * Table B cannot start on page 1 (its first row is no-break): both
        # * tables start on page 2, table A is not split for page 1.
        self.helper.open_case(path_to_this_test_file_folder, '19')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('a1'), 2)
        self.helper.assert_element_on_the_page(tid('b1'), 2)
        # * Table A fills page 2: its first part is not the short one made for
        # * page 1.
        self.helper.assert_element_on_the_page(tid('a20'), 2)
        issues = self.execute_script(f'return HTML2PDF4DOC.getLayoutIssues().map({SUMMARIZE_ISSUE})')
        assert not [i for i in issues if i['kind'] == 'pageOverflow'], issues
