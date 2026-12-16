import os

from selenium.webdriver.common.by import By
from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

IMAGE = '//*[@data-testid="image"]'
AFTER = '//*[@data-testid="after"]'
CONTENT_FLOW = '//html2pdf4doc-content-flow'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check that an image is
        #   reduced with a CSS transform in a wrapper of the reduced height
        #   (fitElementWithinHeight, docs/MEDIA_POLICY.md), not by a new size.
        #   The styles of the document may set the size of an image with
        #   !important or with a minimum height, and a new size would not
        #   take effect; a transform works in any case.
        #   A reduced image keeps its alignment in its line. An image wider
        #   than a page is fitted to its width, and only the reduction beyond
        #   that counts for the rules of the space left on a page.
        #   The cases are made by test/end2end/generators/gen_reduce_by_transform.py.

    def get_drawn_edges(self, xpath):
        # The left and right edges of the drawn box, including a transform.
        element = self.find_element(xpath, by=By.XPATH)
        return self.execute_script(
            'const r = arguments[0].getBoundingClientRect(); return [r.left, r.right];',
            element,
        )

    def test_01(self):
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(IMAGE, 1)
        self.helper.assert_element_height_between(IMAGE, 340, 350)
        self.helper.assert_element_on_the_page(AFTER, 2)

    def test_02(self):
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(IMAGE, 1)
        self.helper.assert_element_height_between(IMAGE, 340, 350)
        self.helper.assert_element_on_the_page(AFTER, 2)

    def test_03(self):
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(IMAGE, 2)
        self.helper.assert_element_height_between(IMAGE, 490, 500)
        self.helper.assert_element_on_the_page(AFTER, 3)

    def test_04(self):
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(IMAGE, 1)
        self.helper.assert_element_height_between(IMAGE, 335, 350)
        flow_left, flow_right = self.get_drawn_edges(CONTENT_FLOW)
        left, right = self.get_drawn_edges(f'{CONTENT_FLOW}{IMAGE}')
        assert abs((left + right) / 2 - (flow_left + flow_right) / 2) <= 2, \
            'the reduced image is not in the center of its line'

    def test_05(self):
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(IMAGE, 1)
        self.helper.assert_element_height_between(IMAGE, 335, 350)
        _, flow_right = self.get_drawn_edges(CONTENT_FLOW)
        _, right = self.get_drawn_edges(f'{CONTENT_FLOW}{IMAGE}')
        assert abs(right - flow_right) <= 2, \
            'the reduced image is not at the right edge of its line'

    def test_06(self):
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(IMAGE, 1)
        self.helper.assert_element_width_between(IMAGE, 495, 500)
        self.helper.assert_element_height_between(IMAGE, 283, 286)

    def test_07(self):
        self.helper.open_case(path_to_this_test_file_folder, '07')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(IMAGE, 1)
        self.helper.assert_element_height_between(IMAGE, 235, 240)
        self.helper.assert_element_on_the_page(AFTER, 2)
