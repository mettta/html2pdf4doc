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

        #   The purpose of this group of tests is to check how a grid looks
        #   where it is cut, and the room its parts leave for that:
        #   - cut between rows: the row-gap is shown on both sides of the
        #     cut, as padding of the parts, and the cells stay closed;
        #   - cut inside a row: nothing is shown, the cells are open there;
        #   - the grid keeps its own padding and border at its start and end.
        #   The heights are set by the fixtures, and the pushers put row 3
        #   at the edge where it stops fitting, so an error of 1px in the
        #   room changes the result.
        #   The cases are made by test/end2end/generators/gen_grid_row_gap_at_cut.py.

    def get_edges(self):
        # * For each part of the grid: its padding and border at the top and
        # * bottom, and those of its first and last cell, as
        # * [padding-top, padding-bottom, border-top, border-bottom] in px.
        return self.execute_script('''
            const px = el => {
              const s = getComputedStyle(el);
              return [s.paddingTop, s.paddingBottom, s.borderTopWidth, s.borderBottomWidth].map(parseFloat);
            };
            return [...document.querySelectorAll('html2pdf4doc-content-flow [data-testid="grid"]')].map(part => {
              const cells = [...part.children].filter(c => c.dataset.testid);
              return { grid: px(part), first: px(cells[0]), last: px(cells.at(-1)) };
            });
        ''')

    def test_01(self):
        # * Row 3 fits with the gap below it to the pixel. The cut between
        # * rows 3 and 4 shows the gap; the cut inside row 5 shows nothing.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        self.helper.assert_element_on_the_page(tid('r3-a'), 1)
        self.helper.assert_element_on_the_page(tid('r4-a'), 2)
        self.helper.assert_element_on_the_page(tid('r6-a'), 3)
        closed = [4, 4, 1, 1]
        assert self.get_edges() == [
            # * The start of the grid; the gap at the cut between rows.
            {'grid': [6, 10, 2, 0], 'first': closed, 'last': closed},
            # * The gap at the cut between rows; nothing at the cut inside
            # * row 5, where its cell is open.
            {'grid': [10, 0, 0, 0], 'first': closed, 'last': [4, 0, 1, 0]},
            # * Nothing at the cut inside row 5; the end of the grid.
            {'grid': [0, 6, 0, 2], 'first': [0, 4, 0, 1], 'last': closed},
        ]

    def test_02(self):
        # * Row 3 is 1px too low to fit with the gap below it: it moves.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('r2-a'), 1)
        self.helper.assert_element_on_the_page(tid('r3-a'), 2)

    def test_03(self):
        # * No row-gap: nothing is added at the cut between rows, and row 3
        # * fits to the pixel without it.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('r3-a'), 1)
        self.helper.assert_element_on_the_page(tid('r4-a'), 2)
        edges = self.get_edges()
        assert edges[0]['grid'] == [6, 0, 2, 0]
        assert edges[1]['grid'][0] == 0
