import itertools
import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

#   The purpose of this group of tests is to check that a block that cannot
#   be split, in a table or grid row, follows the media policy
#   (docs/MEDIA_POLICY.md) the same way wherever it is.
#   The cases are every combination of:
#   - the container: table, grid;
#   - where the block is in its cell: start, middle (between paragraphs),
#     end (after paragraphs);
#   - where its row is: the only row, the first row, a row in the middle,
#     the last row;
#   - the outcome:
#     - reduce: more than half of a page is left for the block, so it is
#       reduced into that space and stays on page 1;
#     - move: less than half of a page is left, and the block would keep
#       less than 80% of its height, so it moves to page 2 and keeps its size;
#     - noscale: as reduce, but the block must keep its size
#       (data-no-scale-selectors), so it moves to page 2 and keeps it.
#   A pusher before the table puts the top of the block at the same place on
#   page 1 in all cases with the same outcome, so they all get the same space.
#   Two paragraphs before the block (middle, end) are part of that place:
#   the pusher is fitted to them, and they must stay on page 1.
#   One paragraph after the block (start, middle) must follow the block.
#   Nothing else is in the cell: more content after the block would only add
#   cuts that the test does not check.
#   The cases are made by test/end2end/generators/gen_table_grid_row_block_matrix.py.
#   Other groups test each position in more detail: 2340_table_grid_row_first_block,
#   2355_table_grid_row_no_scale, 2345_table_grid_row_middle_block, 2350_table_grid_row_end_block.

CONTAINERS = ['table', 'grid']
POSITIONS = ['start', 'middle', 'end']
ROWS = ['only', 'first', 'middle', 'last']
OUTCOMES = {'reduce': 480, 'move': 300, 'noscale': 400}

BLOCK = '//*[@data-testid="like_image"]'


def tid(name):
    return f'//*[@data-testid="{name}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    def check_case(self, container, position, row, outcome):
        self.helper.open_case(path_to_this_test_file_folder, f'{container}_{position}_{row}_{outcome}')
        self.helper.assert_html2pdf4doc_success()
        height = OUTCOMES[outcome]
        if outcome == 'reduce':
            self.helper.assert_element_on_the_page(BLOCK, 1)
            self.helper.assert_element_height_between(BLOCK, 250, 345)
        else:
            self.helper.assert_element_on_the_page(BLOCK, 2)
            self.helper.assert_element_height_between(BLOCK, height - 2, height + 2)
        # * The content before the block stays on page 1.
        if position != 'start':
            self.helper.assert_element_on_the_page(tid('before-2'), 1)
        if row in ('middle', 'last'):
            self.helper.assert_element_on_the_page(tid('row-before-2'), 1)
        # * The content after the block goes to page 2: after the reduced
        # * block, or with the block that moved.
        if position != 'end':
            self.helper.assert_element_on_the_page(tid('after-1'), 2)
        if row in ('first', 'middle') and outcome != 'noscale':
            self.helper.assert_element_on_the_page(tid('row-after-1'), 2)


def _make_test(container, position, row, outcome):
    def test(self):
        self.check_case(container, position, row, outcome)
    return test


for _container, _position, _row, _outcome in itertools.product(CONTAINERS, POSITIONS, ROWS, OUTCOMES):
    setattr(
        Test,
        f'test_{_container}_{_position}_{_row}_{_outcome}',
        _make_test(_container, _position, _row, _outcome),
    )
