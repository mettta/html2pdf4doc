import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check when an image
        #   (or a block with a set height, which is treated like an image)
        #   is reduced to stay in the space left on a page.
        #   It is reduced if it keeps more than 80% of its height,
        #   or if the space left is at least half of a page: moving it on
        #   would leave that space empty. This holds for an image taller
        #   than a page too: on the next page it would be reduced anyway.

        #   An empty "pusher" block sets the space left on page 1.
        #   The page has 500px for content, so half of the page is 250px.

    def test_01(self):
        # * 350px are left on page 1; the 480px image needs more than 20%
        # * of reduction, but the space is more than half of a page.
        # * The image is reduced and stays on page 1.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="image"]', 1)

    def test_02(self):
        # * 200px are left on page 1, less than half of a page, and the
        # * 300px image needs more than 20% of reduction. It moves to page 2.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="image"]', 2)

    def test_03(self):
        # * The same as case 01 with a block that has a set height.
        # * It is reduced (by a transform) and stays on page 1.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="image"]', 1)
        self.helper.assert_element_attribute_contains('//*[@data-testid="image"]', 'style', 'scale(')

    def test_04(self):
        # * More than half of a page is left on page 1, and the image is
        # * taller than a page. On page 2 it would be reduced to the page
        # * in any case, so it is reduced into the space left on page 1.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="image"]', 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="after"]', 2)

    def test_05(self):
        # * The same image with less than half of a page left on page 1.
        # * It moves to page 2 and is fitted to the whole page there.
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="image"]', 2)

    def test_06(self):
        # * Less than half of a page is left: the block with a set height
        # * moves to page 2 with the heading before it, and is reduced to the
        # * room under the heading, so that the page does not overflow.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="heading"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="image"]', 2)
        self.helper.assert_element_height_between('//*[@data-testid="image"]', 400, 470)
