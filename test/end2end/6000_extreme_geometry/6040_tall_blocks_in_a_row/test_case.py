import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

FORMULA = '//*[@data-testid="formula"]'


def tid(name):
    return f'//*[@data-testid="{name}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check several blocks in a
        #   row, each taller than a page. Each of them starts a page of its
        #   own and is reduced to fit it, not only the first one.
        #   The cases are made by test/end2end/generators/gen_formulas.py.

    def test_10(self):
        # * A formula that starts a page and is taller than it is reduced too,
        # * not only the first of the tall blocks.
        self.helper.open_case(path_to_this_test_file_folder, '10')
        self.helper.assert_html2pdf4doc_success()
        for number in (1, 2, 3):
            self.helper.assert_element_on_the_page(tid(f'formula-{number}'), number)
            self.helper.assert_element_height_between(tid(f'formula-{number}'), 470, 501)
        self.helper.assert_element_on_the_page(tid('after'), 4)
        self.helper.assert_document_has_pages(4)

    def test_11(self):
        # * The same after an image that is taller than a page.
        self.helper.open_case(path_to_this_test_file_folder, '11')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('image'), 1)
        self.helper.assert_element_on_the_page(FORMULA, 2)
        self.helper.assert_element_height_between(FORMULA, 470, 501)
        self.helper.assert_document_has_pages(3)
