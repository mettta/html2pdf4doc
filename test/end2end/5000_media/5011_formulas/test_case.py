import os

from selenium.webdriver.common.by import By
from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

FORMULA = '//*[@data-testid="formula"]'
FORMULA_PARTS = '//html2pdf4doc-content-flow//*[@data-testid="formula"]'


def tid(name):
    return f'//*[@data-testid="{name}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check formulas made by
        #   MathJax, KaTeX and MathML (isFormula, docs/MEDIA_POLICY.md).
        #   A formula is text, not a picture: it is not cut, and a formula on
        #   its own line is placed whole by the rules for text. It is reduced
        #   into the space left only by a little (it keeps more than 80% of
        #   its height); otherwise it moves on, even when more than half of
        #   a page is left, where an image would be reduced.
        #   The markup imitates what these libraries make.
        #   The cases are made by test/end2end/generators/gen_formulas.py.

    def assert_formula_not_cut(self):
        assert len(self.find_elements(FORMULA_PARTS, by=By.XPATH)) == 1, 'the formula is cut into parts'

    def test_01(self):
        # * MathJax: never reduced into the space left; moves and keeps its size.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(FORMULA, 2)
        # * The SVG is 200px; its line adds the space under the baseline.
        self.helper.assert_element_height_between(FORMULA, 200, 210)

    def test_02(self):
        # * MathJax: not reduced into half of a page; moves and keeps its size.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(FORMULA, 2)
        self.helper.assert_element_height_between(FORMULA, 398, 410)

    def test_03(self):
        # * KaTeX: never reduced into the space left; moves and keeps its size.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(FORMULA, 2)
        self.helper.assert_element_height_between(FORMULA, 198, 202)

    def test_04(self):
        # * KaTeX: not reduced into half of a page; moves and keeps its size.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(FORMULA, 2)
        self.helper.assert_element_height_between(FORMULA, 398, 402)

    def test_05(self):
        # * MathML: not cut between its rows; moves whole.
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(FORMULA, 2)
        self.assert_formula_not_cut()

    def test_06(self):
        # * A formula inside a line of text is part of the line.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_height_between(FORMULA, 15, 19)

    def test_07(self):
        # * In a table cell: the formula moves to the next part of the row
        # * and keeps its size.
        self.helper.open_case(path_to_this_test_file_folder, '07')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('before'), 1)
        self.helper.assert_element_on_the_page(FORMULA, 2)
        self.helper.assert_element_height_between(FORMULA, 398, 410)

    def test_08(self):
        # * Taller than a page: it moves and is fitted to the next page.
        self.helper.open_case(path_to_this_test_file_folder, '08')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(FORMULA, 2)
        self.helper.assert_element_height_between(FORMULA, 470, 501)

    def test_09(self):
        # * The container of the formula is inline: the page that it starts
        # * is measured by the container, not by its SVG.
        self.helper.open_case(path_to_this_test_file_folder, '09')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(FORMULA, 2)
        # * An inline container is as tall as its line: the drawing is checked.
        self.helper.assert_element_height_between(f'{FORMULA}/*[name()="svg"]', 199, 201)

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
