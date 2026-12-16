import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

BLOCK = '//*[@data-testid="like_image"]'

# * The frame has a padding of 12px and a border of 4px on every side.
WHOLE = {'top': [12, 4], 'bottom': [12, 4]}


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check the edges of the
        #   elements where a table or grid row is cut into parts
        #   (normalizeContentCuts). An element that is cut, and goes on from
        #   one part to the next, loses its padding and border on the side of
        #   the cut. An element that starts or ends in a part, at the edge of
        #   the part, is whole there: it keeps its padding and border, so
        #   that its frame is drawn closed.
        #   The cases are made by test/end2end/generators/gen_table_grid_row_cut_edges.py.

    def get_frame_edges(self):
        # * For each part of the frame in the laid out document: its padding
        # * and border at the top and at the bottom.
        return self.execute_script('''
            return [...document.querySelectorAll(
              'html2pdf4doc-content-flow [data-testid="frame"]'
            )].map(e => {
              const s = getComputedStyle(e);
              const n = v => Math.round(parseFloat(v));
              return {
                top: [n(s.paddingTop), n(s.borderTopWidth)],
                bottom: [n(s.paddingBottom), n(s.borderBottomWidth)],
              };
            });
        ''')

    def check_frame_ends_the_part(self, case):
        self.helper.open_case(path_to_this_test_file_folder, case)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="frame"]', 1)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        assert self.get_frame_edges() == [WHOLE]

    def test_01(self):
        # * The frame ends the first part of a table row: it keeps its
        # * bottom edge.
        self.check_frame_ends_the_part('01')

    def test_02(self):
        # * The frame starts the second part of a table row: it keeps its
        # * top edge.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="frame"]', 2)
        assert self.get_frame_edges() == [WHOLE]

    def test_03(self):
        # * The frame is cut between two parts: it has no bottom edge in the
        # * first part and no top edge in the second.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        assert self.get_frame_edges() == [
            {'top': [12, 4], 'bottom': [0, 0]},
            {'top': [0, 0], 'bottom': [12, 4]},
        ]

    def test_04(self):
        # * The same as case 01, in a grid item.
        self.check_frame_ends_the_part('04')

    def test_05(self):
        # * The same as case 02, in a grid item: the frame starts the second
        # * part of the row and keeps its top edge.
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="frame"]', 2)
        assert self.get_frame_edges() == [WHOLE]

    def test_06(self):
        # * The same as case 03, in a grid item: the frame is cut between two
        # * parts, with no edge at the cut.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        assert self.get_frame_edges() == [
            {'top': [12, 4], 'bottom': [0, 0]},
            {'top': [0, 0], 'bottom': [12, 4]},
        ]
