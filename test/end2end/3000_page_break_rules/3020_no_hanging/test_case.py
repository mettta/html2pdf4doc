import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

TARGET = '//*[@data-testid="target"]'
AFTER = '//*[@data-testid="after"]'

#   The tests in this group check where a block goes when it does not fit into
#   the space left at the bottom of a page and must not be the last element of
#   a page (no-hanging). See docs/KEEP_TOGETHER.md.
#
#   - A block with a set height is placed as one piece, also when it is
#     no-hanging.
#   - A no-hanging image or box moves to the next page, so that the content
#     after it follows it there. If needed, it is made smaller on that page to
#     leave room for the start of that content. It is made smaller and stays
#     on page 1 only when on the next page it would be the last element anyway:
#     the start of the content after it does not fit even under a smaller one.
#
#   The big image and admonition cases are written by hand. The other cases
#   are made by a generator, and every page of them holds 500px of content:
#   test/end2end/generators/gen_page_break_rules.py.

h1 = '//*[@data-testid="h1"]'
img_wrapper = '//*[@data-testid="img-wrapper"]'
img = '//*[@data-testid="img"]'
text2 = '//*[@data-testid="text2"]'
IMAGE = '//*[@data-testid="image"]'

# pre1 = '//*[@data-testid="p10"]'
pre1 = "//*[contains(@class, 'html2pdf4doc-bottom-cut')]"
pre = "//pre"
admonition = "//*[contains(@class, 'admonition')]"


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

    # T011_forced_page_break
    def test_no_hanging_big_image_title_moves_with_image(self):
        self.helper.open_case(path_to_this_test_file_folder, 'no_hanging_big_image_title_moves_with_image')
        self.helper.assert_document_has_pages(3)
        self.helper.assert_element_starts_page(h1, 2)
        self.helper.assert_element_on_the_page(img_wrapper, 2)
        self.helper.assert_element_starts_page(text2, 3)

    # * An image that moves to the next page takes with it the chain of
    # * no-hanging elements before it (headings, labels): they must not
    # * be left at the bottom of a page apart from the content they introduce.

    def test_no_hanging_big_image_heading_label_move_with_image(self):
        # * A heading and a label: the whole chain moves with the image.
        self.helper.open_case(path_to_this_test_file_folder, 'no_hanging_big_image_heading_label_move_with_image')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="pusher"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="heading"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="label"]', 2)
        self.helper.assert_element_on_the_page(IMAGE, 2)
        self.helper.assert_element_height_between(IMAGE, 438, 442)

    def test_no_hanging_big_image_long_chain_image_reduced(self):
        # * A long chain moves whole, and the image is reduced to the room under it.
        self.helper.open_case(path_to_this_test_file_folder, 'no_hanging_big_image_long_chain_image_reduced')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="heading"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="label_1"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="label_00"]', 2)
        self.helper.assert_element_on_the_page(IMAGE, 2)
        self.helper.assert_element_height_between(IMAGE, 200, 260)

    def test_no_hanging_big_image_chain_starting_a_page_breaks(self):
        # * The chain starts page 2: it breaks before its last label,
        # * which goes to page 3 with the image.
        self.helper.open_case(path_to_this_test_file_folder, 'no_hanging_big_image_chain_starting_a_page_breaks')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="heading"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="label_11"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="label_00"]', 3)
        self.helper.assert_element_on_the_page(IMAGE, 3)
        self.helper.assert_element_height_between(IMAGE, 438, 442)

    def test_no_hanging_admonition_long_moves(self):
        self.helper.open_case(path_to_this_test_file_folder, 'no_hanging_admonition_long_moves')
        self.helper.assert_document_has_pages(3)
        self.helper.assert_element_on_the_page(admonition, 3)
        self.helper.assert_element_starts_page(admonition, 3)

    def test_no_hanging_admonition_short_moves(self):
        self.helper.open_case(path_to_this_test_file_folder, 'no_hanging_admonition_short_moves')
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(admonition, 2)
        self.helper.assert_element_starts_page(admonition, 2)
