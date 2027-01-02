import os

from selenium.webdriver.common.by import By
from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

h1 = '//*[@data-testid="h1"]'
img_wrapper = '//*[@data-testid="img-wrapper"]'
img = '//*[@data-testid="img"]'
text2 = '//*[@data-testid="text2"]'
IMAGE = '//*[@data-testid="image"]'

# T011_forced_page_break
class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    def test_001(self):
        self.helper.open_case(path_to_this_test_file_folder, '001')
        self.helper.assert_document_has_pages(3)
        self.helper.assert_element_starts_page(h1, 2)
        self.helper.assert_element_on_the_page(img_wrapper, 2)
        self.helper.assert_element_starts_page(text2, 3)

    # * An image that moves to the next page takes with it the chain of
    # * no-hanging elements before it (headings, labels): they must not
    # * be left at the bottom of a page apart from the content they introduce.

    def test_002(self):
        # * A heading and a label: the whole chain moves with the image.
        self.helper.open_case(path_to_this_test_file_folder, '002')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="pusher"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="heading"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="label"]', 2)
        self.helper.assert_element_on_the_page(IMAGE, 2)
        self.helper.assert_element_height_between(IMAGE, 438, 442)

    def test_003(self):
        # * A long chain moves whole, and the image is reduced to the room under it.
        self.helper.open_case(path_to_this_test_file_folder, '003')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="heading"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="label_1"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="label_00"]', 2)
        self.helper.assert_element_on_the_page(IMAGE, 2)
        self.helper.assert_element_height_between(IMAGE, 200, 260)

    def test_004(self):
        # * The chain starts page 2: it breaks before its last label,
        # * which goes to page 3 with the image.
        self.helper.open_case(path_to_this_test_file_folder, '004')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="heading"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="label_11"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="label_00"]', 3)
        self.helper.assert_element_on_the_page(IMAGE, 3)
        self.helper.assert_element_height_between(IMAGE, 438, 442)
