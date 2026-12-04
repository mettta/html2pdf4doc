import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check table and grid rows
        #   that start with a block that cannot be split, when the block is
        #   taller than the space left on the page.
        #   Like an image in the main flow, the block is reduced to fit
        #   if it keeps more than 80% of its height. It is also reduced when
        #   the space it gets is at least half of a page, because moving it on
        #   would leave that space empty. Otherwise the row moves on.
        #   Only the block is reduced, not the content after it.

        #   Blocks marked like_image stand in for images:
        #   they cannot be split and can only be reduced.
        #   A reduced block gets a transform with scale() in its style.

        #   An empty "pusher" block above the table or grid sets the space
        #   left on page 1: more than half of a page with a 200px pusher,
        #   less than half with a 290px pusher. The block heights are chosen
        #   in the middle of the range for the expected result.

    def test_01(self):
        # * The block is a little taller than the space left on page 1.
        # * It is reduced and stays there; the text starts on page 2.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 1)
        self.helper.assert_element_attribute_contains('//*[@data-testid="like_image"]', 'style', 'scale(')
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 2)

    def test_02(self):
        # * The block does not fit on page 1 even reduced by 20%,
        # * and less than half of a page is left there.
        # * The row moves to page 2, and the block is not reduced.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 2)
        # * The block keeps its size. (A short paragraph near the bottom of
        # * page 2 may be reduced a little by the rule for text, so the check
        # * is on the block only.)
        self.helper.assert_element_height_between('//*[@data-testid="like_image"]', 338, 342)
        # 3 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 3)

    def test_03(self):
        # * The same as case 02, with the block inside a wrapper.
        # * The block must not be squeezed into the space left on page 1.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 2)
        # * The block keeps its size. (A short paragraph near the bottom of
        # * page 2 may be reduced a little by the rule for text, so the check
        # * is on the block only.)
        self.helper.assert_element_height_between('//*[@data-testid="like_image"]', 338, 342)
        # 3 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 3)

    def test_04(self):
        # * The block is taller than a full page, and less than half of a page
        # * is left on page 1. Only the block is reduced to fit page 2;
        # * the text after it is not reduced and starts on page 3.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 2)
        self.helper.assert_element_attribute_contains('//*[@data-testid="like_image"]', 'style', 'scale(')
        # 3 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 3)

    def test_05(self):
        # * The block in the second column is reduced, so the row starts
        # * on page 1, and the text in the first column is cut at the same place.
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 1)
        self.helper.assert_element_attribute_contains('//*[@data-testid="like_image"]', 'style', 'scale(')
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-10"]', 2)

    def test_06(self):
        # * Both blocks are reduced and stay on page 1.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image_1"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image_2"]', 1)
        self.helper.assert_element_attribute_contains('//*[@data-testid="like_image_1"]', 'style', 'scale(')
        self.helper.assert_element_attribute_contains('//*[@data-testid="like_image_2"]', 'style', 'scale(')
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 2)

    def test_07(self):
        # * Less than half of a page is left on page 1. The second block
        # * cannot be reduced enough, so the row moves to page 2,
        # * and the first block is not reduced either.
        self.helper.open_case(path_to_this_test_file_folder, '07')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image_1"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image_2"]', 2)
        self.helper.assert_elements_attribute_not_contains('data-testid', 'style', 'scale(')

    def test_08(self):
        # * The last row of the table is only a block, a little taller than
        # * the space left on page 1. It is reduced, and then the whole table
        # * fits there and needs no cut. The table must stay on page 1:
        # * moving it whole to page 2 would leave page 1 empty under the pusher.
        self.helper.open_case(path_to_this_test_file_folder, '08')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(1)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="table-under-test"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 1)
        self.helper.assert_element_attribute_contains('//*[@data-testid="like_image"]', 'style', 'scale(')

    def test_09(self):
        # * The same as case 08 with a grid: the grid stays on page 1
        # * with the block reduced.
        self.helper.open_case(path_to_this_test_file_folder, '09')
        self.helper.assert_html2pdf4doc_success()
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="grid-under-test"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 1)
        self.helper.assert_element_attribute_contains('//*[@data-testid="like_image"]', 'style', 'scale(')

    def test_10(self):
        # * The block does not fit on page 1 even reduced by 20%,
        # * but more than half of a page is left there. The block is reduced
        # * into that space instead of leaving it empty;
        # * the text starts on page 2 without being reduced.
        self.helper.open_case(path_to_this_test_file_folder, '10')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 1)
        self.helper.assert_element_attribute_contains('//*[@data-testid="like_image"]', 'style', 'scale(')
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 2)

    def test_11(self):
        # * The same as case 10 in a grid with text in the other column:
        # * the block is reduced, and the row starts on page 1.
        self.helper.open_case(path_to_this_test_file_folder, '11')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 1)
        self.helper.assert_element_attribute_contains('//*[@data-testid="like_image"]', 'style', 'scale(')
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 1)

    def test_12(self):
        # * The same as case 04 with more than half of a page left on page 1.
        # * The block is taller than a full page: on page 2 it would be
        # * reduced to the page in any case, so it is reduced into the space
        # * left on page 1 instead of leaving it empty.
        # * The text starts on page 2 without being reduced.
        self.helper.open_case(path_to_this_test_file_folder, '12')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 1)
        self.helper.assert_element_attribute_contains('//*[@data-testid="like_image"]', 'style', 'scale(')
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 2)
