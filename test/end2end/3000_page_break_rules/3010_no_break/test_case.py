import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

TARGET = '//*[@data-testid="target"]'
AFTER = '//*[@data-testid="after"]'
test_element = '//*[@data-testid="testPoint"]'

#   The tests in this group check where a block goes when it does not fit into
#   the space left at the bottom of a page and must not be cut (no-break):
#   because the config says so (data-no-break-selectors), or because the
#   library cannot split it. Such a block with text is never made smaller to
#   fit into the space left: it moves to the next page.
#   See docs/MEDIA_POLICY.md and docs/KEEP_TOGETHER.md.
#
#   The element case (test_no_break_element_moves) is written by hand.
#   Every page of the generated cases holds 500px of content.
#   They are made by test/end2end/generators/gen_page_break_rules.py.


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    def assert_no_overflow(self):
        issues = [issue['kind'] for issue in self.helper.get_layout_issues()]
        assert 'pageOverflow' not in issues, issues

    # * The block is on page 2 and has its own height: it is not made smaller.
    def assert_moved_whole(self, case, height):
        self.helper.open_case(path_to_this_test_file_folder, case)
        self.helper.assert_element_on_the_page(TARGET, 2)
        self.helper.assert_element_height_between(TARGET, height - 1, height + 1)
        self.assert_no_overflow()

    # * A table of 400px with text, no-break, with 350px left: it moves.
    def test_no_break_table_moves(self):
        self.assert_moved_whole('no_break_table_moves', 400)

    # * A grid of 400px with text, no-break, with 350px left: it moves.
    def test_no_break_grid_moves(self):
        self.assert_moved_whole('no_break_grid_moves', 400)

    # * The library cannot split a grid with rows of set heights, so it moves
    # * the whole grid and tells the user.
    def test_unsupported_grid_moves(self):
        self.assert_moved_whole('unsupported_grid_moves', 400)
        self.helper.assert_layout_issue_recorded('unsupportedGridLayout', count=1)

    # T012_no_page_break
    def test_no_break_element_moves(self):
        self.helper.open_case(path_to_this_test_file_folder, 'no_break_element_moves')
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(test_element, 2)
