import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests
        #   is to check that no-hanging GRID rows do not end a page.
        #   The grids mirror the StrictDoc "simple" requirement view:
        #   one column, where each label is a separate row
        #   and is marked as no-hanging.

        #   In cases 01 and 02 an empty "pusher" block above the grid
        #   places the page break at the point under test.
        #   Its height is chosen in the middle of the range where
        #   the result differs with and without the no-hanging rule,
        #   so the tests stay stable after small layout changes.
        #   If the page or font metrics change, the height may need a new value.

    def test_01(self):
        # * The STATEMENT field does not start on page 1.
        # * Its label moves to page 2 together with it,
        # * while the rows above the label stay on page 1.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="pusher"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="title"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="field-uid"]', 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="label-statement"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 2)
        # 3 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 3)

    def test_02(self):
        # * Only no-hanging rows (the title and the label)
        # * fit on page 1 before the STATEMENT field.
        # * The whole grid moves to page 2.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="pusher"]', 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="title"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="label-statement"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 2)
        # 3 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 3)

    def test_03(self):
        # * The grid starts at the top of page 1.
        # * The image row cannot be split and does not fit after
        # * the no-hanging title and label, so it moves to page 2.
        # * The title and the label stay on page 1, although the label hangs:
        # * moving the whole grid would put it at the top of page 2
        # * in the same situation.
        # * This row goes through the split failure path, where the
        # * no-hanging rule is checked. The result is the same as without
        # * the rule. Even if images learn to shrink under their label,
        # * a chain of no-hanging rows can leave too little space for them,
        # * so this expectation stays.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="title"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="label-image"]', 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 2)

    def test_04(self):
        # * The grid starts at the top of page 1.
        # * A chain of no-hanging rows (the title and 13 labels)
        # * fills almost the whole page and leaves no space
        # * for the start of the STATEMENT field.
        # * The chain stays on page 1, and the field starts on page 2.
        # * This is a guard test for the rule that a grid at the top
        # * of a page never moves as a whole. Without that rule
        # * the grid moves to the next page again and again,
        # * until the loop guard of grid.split stops the render with an error.
        # * The same layout is produced without the no-hanging rule.
        # * With 12 labels the field starts on page 1,
        # * and with 15 labels the chain itself does not fit on page 1.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="title"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="label-13"]', 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 2)
        # 3 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 3)
