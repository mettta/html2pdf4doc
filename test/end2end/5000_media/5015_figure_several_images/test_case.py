import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))


def tid(name):
    return f'//*[@data-testid="{name}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check a figure with
        #   several images and one caption (groupFigures, docs/MEDIA_POLICY.md).
        #   Such a figure may be cut between its images, but its caption is
        #   not left without the image next to it: the caption is placed with
        #   the image right before it, or right after it if the caption comes
        #   first. Images side by side in one line are one picture and are
        #   not separated.
        #   The cases are made by claude/cases/gen_figure_images.py.

    def test_01(self):
        # * The caption does not fit under the last image: the image is
        # * reduced a little, and the caption stays with it on page 1.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('picture-2'), 1)
        self.helper.assert_element_height_between(tid('picture-2'), 160, 194)
        self.helper.assert_element_on_the_page(tid('caption'), 1)
        self.helper.assert_element_height_between(tid('caption'), 19, 21)

    def test_02(self):
        # * The caption comes first: it moves to page 2 with the first image,
        # * and is not left alone at the bottom of page 1.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('caption'), 2)
        self.helper.assert_element_on_the_page(tid('picture-1'), 2)
        self.helper.assert_element_on_the_page(tid('picture-2'), 2)

    def test_03(self):
        # * Images side by side are one picture: on one page, with the caption.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('picture-1'), 2)
        self.helper.assert_element_on_the_page(tid('picture-2'), 2)
        self.helper.assert_element_on_the_page(tid('caption'), 2)

    def test_04(self):
        # * A figure taller than a page is cut between its images.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('picture-1'), 1)
        self.helper.assert_element_on_the_page(tid('picture-2'), 1)
        self.helper.assert_element_height_between(tid('picture-2'), 199, 201)
        self.helper.assert_element_on_the_page(tid('picture-3'), 2)
        self.helper.assert_element_on_the_page(tid('caption'), 2)
