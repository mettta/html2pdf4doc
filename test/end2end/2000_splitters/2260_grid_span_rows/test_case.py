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

        #   The purpose of this group of tests is to check that a grid with
        #   cells that span several rows or columns is split as any other
        #   grid. A cell that spans rows joins them into one grid row: the
        #   rows of the span stay together in one part, and the spanning
        #   cell is not cut. The result does not depend on how the span is
        #   written. A cell that names its row line keeps its place in its
        #   part, where the lines are counted from the first track of the
        #   part.
        #   The grid is taller than two pages, and the pusher leaves room on
        #   page 1 for one row under row 1, but not for two: row 2 alone
        #   would stay on page 1 (case 05, the measure), the rows of a span
        #   move to page 2 together. With data-console-assert, a part that
        #   goes past the bottom of its page fails the test.
        #   Cases 02-04 and 06 fail on the build before a grid with spans
        #   was split: the grid moved whole and went past its pages, or its
        #   parts started with empty tracks (06). Cases 01 and 05 are laid
        #   out the same there.
        #   The cases are made by test/end2end/generators/gen_grid_span_rows.py.

    def get_span_rows(self):
        # * The tops and bottoms of the spanning cell and of the cells of
        # * rows 2 and 3 in the second column, in px from the top of the
        # * spanning cell.
        return self.execute_script('''
            const flow = document.querySelector('html2pdf4doc-content-flow');
            const box = id => flow.querySelector(`[data-testid="${id}"]`).getBoundingClientRect();
            const span = box('r2-a'), second = box('r2-b'), third = box('r3-b');
            const at = value => Math.round((value - span.top) * 10) / 10;
            return {
              span: [0, at(span.bottom)],
              row2: [at(second.top), at(second.bottom)],
              row3: [at(third.top), at(third.bottom)],
            };
        ''')

    def check_rows_together(self, name):
        self.helper.open_case(path_to_this_test_file_folder, name)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(4)
        self.helper.assert_element_on_the_page(tid('r1-a'), 1)
        self.helper.assert_element_on_the_page(tid('r2-a'), 2)
        self.helper.assert_element_on_the_page(tid('r2-b'), 2)
        self.helper.assert_element_on_the_page(tid('r3-b'), 2)
        self.helper.assert_element_on_the_page(tid('r30-b'), 4)
        # * The spanning cell starts with row 2 and ends with row 3: it is
        # * whole, and the rows keep their places beside it.
        rows = self.get_span_rows()
        assert rows['row2'][0] == 0, rows
        assert rows['row3'][1] == rows['span'][1], rows
        assert rows['row2'][1] < rows['row3'][0], rows

    def test_01(self):
        # * grid-row: span 2. The rows of the span move to page 2 together.
        self.check_rows_together('01')

    def test_02(self):
        # * grid-row: 2 / span 2. The same as case 01.
        self.check_rows_together('02')

    def test_03(self):
        # * Every cell names its lines, with the span. The same as case 01.
        self.check_rows_together('03')

    def test_04(self):
        # * A cell across both columns stays in its row on page 1.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(4)
        self.helper.assert_element_on_the_page(tid('r2-a'), 1)
        self.helper.assert_element_on_the_page(tid('r3-a'), 2)

    def test_05(self):
        # * No span: row 2 alone fits on page 1. The measure for 01-03.
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(4)
        self.helper.assert_element_on_the_page(tid('r2-a'), 1)
        self.helper.assert_element_on_the_page(tid('r3-a'), 2)

    def test_06(self):
        # * Every cell names its lines, no span: the parts start with their
        # * first rows, and the grid is laid out as in case 05.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(4)
        self.helper.assert_element_on_the_page(tid('r2-a'), 1)
        self.helper.assert_element_on_the_page(tid('r3-a'), 2)
        self.helper.assert_element_on_the_page(tid('r30-b'), 4)
