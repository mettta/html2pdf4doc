import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

#   The tests in this group check the no-hanging rule for elements inside
#   text, such as a bold label or a bold word (docs/KEEP_TOGETHER.md).
#
#   - An element that is all the content of its parent makes the parent
#     no-hanging.
#   - An inline element with other text around it does not.
#   - A page does not end right after a no-hanging element: a paragraph is
#     not cut there, and a paragraph that ends with one sends its last lines
#     on together with the content after it.
#
#   Every page of these cases holds 500px of content.
#   The cases are made by test/end2end/generators/gen_no_hanging_inline.py.

TEXT = '//*[@data-testid="text"]'
CARRIER = '//*[@data-testid="carrier"]'
TITLE = '//*[@data-testid="title"]'
AFTER = '//*[@data-testid="after"]'
LINE3 = '//*[@data-testid="line3"]'
LINE4 = '//*[@data-testid="line4"]'
LINE5 = '//*[@data-testid="line5"]'
ROW2 = '//*[@data-testid="row-2"]'
ROW3 = '//*[@data-testid="row-3"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    def open_and_check(self, case):
        self.helper.open_case(path_to_this_test_file_folder, case)
        self.helper.assert_html2pdf4doc_success()
        issues = [issue['kind'] for issue in self.helper.get_layout_issues()]
        assert 'pageOverflow' not in issues, issues

    # * The paragraph with the label stays, and only the title moves.
    def assert_parent_not_no_hanging(self, case):
        self.open_and_check(case)
        self.helper.assert_element_on_the_page(CARRIER, 1)
        self.helper.assert_element_on_the_page(TITLE, 2)
        self.helper.assert_element_on_the_page(AFTER, 2)

    # * The first four lines stay, the last two go on with the text after.
    def assert_last_lines_move(self, case):
        self.open_and_check(case)
        self.helper.assert_element_on_the_page(LINE4, 1)
        self.helper.assert_element_on_the_page(LINE5, 2)
        self.helper.assert_element_on_the_page(CARRIER, 2)
        self.helper.assert_element_on_the_page(AFTER, 2)

    # The element is all the content of its parent.

    def test_whole_paragraph_moves(self):
        self.open_and_check('whole_paragraph_moves')
        self.helper.assert_element_on_the_page(CARRIER, 2)
        self.helper.assert_element_on_the_page(AFTER, 2)

    # Other text is around the element: the parent is not no-hanging.

    def test_label_starts_paragraph(self):
        self.assert_parent_not_no_hanging('label_starts_paragraph')

    def test_word_in_text(self):
        self.assert_parent_not_no_hanging('word_in_text')

    def test_block_label_starts_paragraph(self):
        self.assert_parent_not_no_hanging('block_label_starts_paragraph')

    # The element ends a paragraph that has other text before it.

    def test_ending_moves_last_lines(self):
        self.assert_last_lines_move('ending_moves_last_lines')

    def test_ending_at_page_bottom_moves_last_lines(self):
        self.assert_last_lines_move('ending_at_page_bottom_moves_last_lines')

    def test_ending_of_short_paragraph_moves_it(self):
        self.open_and_check('ending_of_short_paragraph_moves_it')
        self.helper.assert_element_on_the_page(TEXT, 2)
        self.helper.assert_element_on_the_page(AFTER, 2)

    def test_ending_stays_when_text_fits(self):
        self.open_and_check('ending_stays_when_text_fits')
        self.helper.assert_element_on_the_page(CARRIER, 1)
        self.helper.assert_element_on_the_page(AFTER, 1)

    # A page break inside the paragraph, near the element.

    def test_label_of_two_lines_is_not_cut_off(self):
        self.open_and_check('label_of_two_lines_is_not_cut_off')
        self.helper.assert_element_on_the_page(CARRIER, 2)

    def test_label_of_two_lines_keeps_a_line(self):
        self.open_and_check('label_of_two_lines_keeps_a_line')
        self.helper.assert_element_on_the_page(CARRIER, 1)
        self.helper.assert_element_on_the_page(LINE3, 1)

    def test_label_ending_inside_a_line(self):
        self.open_and_check('label_ending_inside_a_line')
        self.helper.assert_element_on_the_page(CARRIER, 1)

    # Rows of tables and grids: a phrase that ends a cell holds the row.

    def assert_rows(self, case, second_row_page):
        self.open_and_check(case)
        self.helper.assert_element_on_the_page(ROW2, second_row_page)
        self.helper.assert_element_on_the_page(ROW3, 2)

    def test_cell_ending_moves_row(self):
        self.assert_rows('cell_ending_moves_row', 2)

    def test_paragraph_in_cell_ending_moves_row(self):
        self.assert_rows('paragraph_in_cell_ending_moves_row', 2)

    def test_label_in_cell_keeps_row(self):
        self.assert_rows('label_in_cell_keeps_row', 1)

    def test_grid_items_ending_move_row(self):
        self.assert_rows('grid_items_ending_move_row', 2)

    def test_table_ending_moves_table(self):
        self.open_and_check('table_ending_moves_table')
        self.helper.assert_element_on_the_page('//*[@data-testid="row-1"]', 2)
        self.helper.assert_element_on_the_page(AFTER, 2)

    def test_paragraph_table_ending_moves_table(self):
        self.open_and_check('paragraph_table_ending_moves_table')
        self.helper.assert_element_on_the_page('//*[@data-testid="row-1"]', 2)
        self.helper.assert_element_on_the_page(AFTER, 2)
