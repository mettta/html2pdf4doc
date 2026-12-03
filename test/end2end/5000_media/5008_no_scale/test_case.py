import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

IMAGE = '//*[@data-testid="image"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check images and blocks
        #   that must keep their size (data-no-scale-selectors, here the
        #   "no-scale" class). Such a block is not reduced to fit the space
        #   left on a page, except by a few pixels. It moves to the next page
        #   with at most one element before it that must not be separated
        #   from it, such as a heading or a field label. There it is reduced
        #   only if it does not fit, to the room under that element.
        #   The same blocks without the class are in 5007_reduce_into_half_page.

        #   An empty "pusher" block sets the space left on page 1.
        #   The page has 500px for content. The image is 480px unless said
        #   otherwise, so "not reduced" means drawn about 480px high.

    def test_01(self):
        # * More than half of a page is left, but the image is not reduced
        # * into it: it moves to page 2 and keeps its size.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(IMAGE, 2)
        self.helper.assert_element_height_between(IMAGE, 478, 482)

    def test_02(self):
        # * The image would keep about 90% of its height; it moves on instead.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(IMAGE, 2)
        self.helper.assert_element_height_between(IMAGE, 478, 482)

    def test_03(self):
        # * The image is 2px taller than the space: a reduction of a few
        # * pixels is allowed, and it stays on page 1.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(IMAGE, 1)
        self.helper.assert_element_height_between(IMAGE, 476, 479)

    def test_04(self):
        # * The image moves with the heading; under the heading it is
        # * reduced to fit, since that is the largest room it can get.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="heading"]', 2)
        self.helper.assert_element_on_the_page(IMAGE, 2)
        self.helper.assert_element_height_between(IMAGE, 400, 470)

    def test_05(self):
        # * The chain of a heading and a label breaks before the label:
        # * the label goes with the image, the heading stays.
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="heading"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="label"]', 2)
        self.helper.assert_element_on_the_page(IMAGE, 2)
        self.helper.assert_element_height_between(IMAGE, 438, 442)

    def test_06(self):
        # * The label starts the page: moving on gives the image no more room,
        # * so it is reduced under the label here.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="label"]', 1)
        self.helper.assert_element_on_the_page(IMAGE, 1)
        self.helper.assert_element_height_between(IMAGE, 400, 482)

    def test_07(self):
        # * The image is taller than a page: it moves to page 2 and is
        # * fitted to the whole page there.
        self.helper.open_case(path_to_this_test_file_folder, '07')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(IMAGE, 2)
        self.helper.assert_element_height_between(IMAGE, 470, 500)

    def test_08(self):
        # * The no-scale class is on a wrapper: the image inside keeps its size.
        self.helper.open_case(path_to_this_test_file_folder, '08')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(IMAGE, 2)
        self.helper.assert_element_height_between(IMAGE, 478, 482)

    def test_09(self):
        # * A block with a set height follows the same rule as an image.
        self.helper.open_case(path_to_this_test_file_folder, '09')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(IMAGE, 2)
        self.helper.assert_element_height_between(IMAGE, 478, 482)

    def test_10(self):
        # * A block with a set height moves with the heading, and is reduced
        # * to the room under the heading.
        self.helper.open_case(path_to_this_test_file_folder, '10')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="heading"]', 2)
        self.helper.assert_element_on_the_page(IMAGE, 2)
        self.helper.assert_element_height_between(IMAGE, 400, 470)

    def test_11(self):
        # * The counterpart of case 05: an ordinary image moves with the whole
        # * chain before it, the heading and the label.
        self.helper.open_case(path_to_this_test_file_folder, '11')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="pusher"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="heading"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="label"]', 2)
        self.helper.assert_element_on_the_page(IMAGE, 2)
        self.helper.assert_element_height_between(IMAGE, 438, 442)
