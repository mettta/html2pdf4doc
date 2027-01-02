import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

BLOCK = '//*[@data-testid="like_image"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check table and grid rows
        #   that start with a block that must keep its size
        #   (data-no-scale-selectors, here the "no-scale" class).
        #   Such a block is not reduced to fit the space left on a page.
        #   Its row moves to the next page with at most one no-hanging row
        #   before it (the last one of a chain); the rest of the chain stays.
        #   When the block already has the largest room it can get, under
        #   a no-hanging row that starts the page, it is reduced to fit there.
        #   The same rule in the main flow is tested in 5000_whole_blocks/5008_no_scale.

        #   Blocks marked like_image stand in for images. "Not reduced" means
        #   drawn at their own height, 420px.

    def test_01(self):
        # * A table row starting with the block moves to page 2,
        # * and the block keeps its size.
        # * The page of the text after the block is not checked: it depends
        # * on whether the rest of the row fits under the block, which is
        # * not the subject of this test.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="row-1"]', 1)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 418, 422)

    def test_02(self):
        # * The title starts the page: the chain breaks before the label,
        # * and the label goes to page 2 with the block.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="title"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="label-image"]', 2)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 418, 422)

    def test_03(self):
        # * The chain does not start the page: still only the label moves
        # * with the block, and the title stays.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="title"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="label-image"]', 2)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 418, 422)

    def test_04(self):
        # * The label starts the page: the block is reduced under it.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="label-image"]', 1)
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 400, 480)

    def test_05(self):
        # * A block taller than a page is reduced on any page: with at
        # * least 3/4 of the room of a new part left, it is reduced here.
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="row-1"]', 1)
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 2)

    def test_06(self):
        # * With less room left, the block moves on and is reduced there.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="row-1"]', 1)
        self.helper.assert_element_on_the_page(BLOCK, 2)
