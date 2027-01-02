import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

TARGET = '//*[@data-testid="target"]'
AFTER = '//*[@data-testid="after"]'

#   The tests in this group check where a block goes when it does not fit into
#   the space left at the bottom of a page, and the config does not allow to
#   cut it (no-break) or to leave it as the last element of a page (no-hanging).
#   See docs/MEDIA_POLICY.md and docs/KEEP_TOGETHER.md.
#
#   - A no-break block that holds text is never made smaller to fit into the
#     space left. It moves to the next page. This is the same when the library
#     itself does not allow the cut, as for a grid that it cannot split.
#   - A block with a set height is placed as one piece, also when it is
#     no-hanging.
#   - A no-hanging image or box moves to the next page, so that the content
#     after it follows it there. If needed, it is made smaller on that page to
#     leave room for the start of that content. It is made smaller and stays
#     on page 1 only when on the next page it would be the last element anyway:
#     the start of the content after it does not fit even under a smaller one.
#
#   Every page of these cases holds 500px of content.
#   The cases are made by test/end2end/generators/gen_kept_whole.py.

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

    # * The block is on page 1, made as tall as the 350px left there (a few
    # * pixels less are allowed for rounding), and the paragraph after it
    # * starts page 2.
    def assert_reduced_into_space_left(self, case):
        self.helper.open_case(path_to_this_test_file_folder, case)
        self.helper.assert_element_on_the_page(TARGET, 1)
        self.helper.assert_element_height_between(TARGET, 340, 351)
        self.helper.assert_element_on_the_page(AFTER, 2)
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

    # * A no-hanging block with a set height of 300px, with 200px left: it is
    # * not cut between its paragraphs, it moves with the paragraph after it.
    def test_no_hanging_sized_block_moves(self):
        self.assert_moved_whole('no_hanging_sized_block_moves', 300)
        self.helper.assert_element_on_the_page(AFTER, 2)

    # * A no-hanging image of 440px: on page 2, 60px are left under it, enough
    # * for the first two lines of the paragraph (40px), so the image moves.
    def test_no_hanging_image_room_for_text_moves(self):
        self.assert_moved_whole('no_hanging_image_room_for_text_moves', 440)
        self.helper.assert_element_on_the_page(AFTER, 2)

    # * A no-hanging image of 470px: on page 2 only 30px are left under it, and
    # * the first two lines of the paragraph need 40px. So the image moves and
    # * is made 460px tall.
    def test_no_hanging_image_reduced_for_text_moves(self):
        self.assert_moved_whole('no_hanging_image_reduced_for_text_moves', 460)
        self.helper.assert_element_on_the_page(AFTER, 2)

    # * A no-hanging empty box as tall as the page: it moves and is made 460px
    # * tall, so that two lines of the paragraph fit under it. A box is placed
    # * by other code than an image, so it has its own test.
    def test_no_hanging_box_page_tall_moves(self):
        self.assert_moved_whole('no_hanging_box_page_tall_moves', 460)
        self.helper.assert_element_on_the_page(AFTER, 2)

    # * A no-hanging image of 450px followed by a block of 300px that must not
    # * be cut: the block never fits under the image, so the image is made
    # * smaller and stays.
    def test_no_hanging_image_no_room_for_next_block_stays(self):
        self.assert_reduced_into_space_left('no_hanging_image_no_room_for_next_block_stays')
