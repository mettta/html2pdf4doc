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
        #   The cases are made by test/end2end/generators/gen_figure_images.py.

    def get_drawn_box(self, name):
        # * The right edge and the height of an element as it is drawn,
        # * with the transforms of its wrappers.
        return self.execute_script(
            'const e = document.querySelector('
            '`html2pdf4doc-content-flow [data-testid="${arguments[0]}"]`);'
            'const r = e.getBoundingClientRect(); return [r.right, r.height];',
            name,
        )

    def assert_same_size(self, *names):
        boxes = [self.get_drawn_box(name) for name in names]
        assert all(abs(box[0] - boxes[0][0]) < 1 and abs(box[1] - boxes[0][1]) < 1 for box in boxes), \
            f'the images have different sizes or right edges: {boxes}'

    def test_01(self):
        # * The caption does not fit under the last image: both images are
        # * reduced a little with one scale, and the caption stays on page 1.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('picture-2'), 1)
        self.helper.assert_element_height_between(tid('picture-1'), 180, 194)
        self.assert_same_size('picture-1', 'picture-2')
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

    def test_05(self):
        # * A cut figure: the images on page 2 share one scale, and the images
        # * on page 1 keep their size.
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        # * Image 3 starts page 2 and is reduced after the page is found:
        # * the page must not start inside the wrapper of the reduced image.
        # * A page break inside an inline-block is not made when printing,
        # * and the page after it is printed empty.
        self.helper.assert_document_has_pages(3)
        breaks_in_inline_blocks = self.execute_script('''
            return [...document.querySelectorAll('html2pdf4doc-print-page-break')]
              .filter(b => {
                for (let e = b.parentElement; e && !e.matches('html2pdf4doc-content-flow'); e = e.parentElement) {
                  if (getComputedStyle(e).display === 'inline-block') return true;
                }
                return false;
              }).length;
        ''')
        assert breaks_in_inline_blocks == 0, 'a page starts inside the wrapper of a reduced image'
        self.helper.assert_element_on_the_page(tid('picture-2'), 1)
        self.helper.assert_element_height_between(tid('picture-1'), 244, 246)
        self.helper.assert_element_height_between(tid('picture-2'), 244, 246)
        self.helper.assert_element_on_the_page(tid('picture-3'), 2)
        self.helper.assert_element_on_the_page(tid('caption'), 2)
        self.helper.assert_element_height_between(tid('picture-3'), 230, 243)
        self.assert_same_size('picture-3', 'picture-4')

    def test_06(self):
        # * The figure of case 01 in a table cell: both images share one scale.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('picture-2'), 1)
        self.helper.assert_element_height_between(tid('picture-1'), 170, 194)
        self.assert_same_size('picture-1', 'picture-2')
        self.helper.assert_element_on_the_page(tid('caption'), 1)
        self.helper.assert_element_height_between(tid('caption'), 19, 21)
        self.helper.assert_element_on_the_page(tid('next'), 2)

    def test_07(self):
        # * Images side by side are reduced as one picture, with one scale.
        self.helper.open_case(path_to_this_test_file_folder, '07')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('picture-1'), 1)
        self.helper.assert_element_on_the_page(tid('picture-2'), 1)
        self.helper.assert_element_height_between(tid('picture-1'), 240, 299)
        self.helper.assert_element_height_between(tid('picture-2'), 240, 299)
        self.helper.assert_element_on_the_page(tid('caption'), 1)
        self.helper.assert_element_height_between(tid('caption'), 19, 21)
