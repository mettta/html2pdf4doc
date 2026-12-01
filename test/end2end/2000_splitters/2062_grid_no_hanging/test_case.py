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

        #   Blocks marked like_image stand in for images:
        #   they cannot be split and can only be reduced.

        #   In cases 01, 02 and 05-08 an empty "pusher" block above the grid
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
        # * The image row cannot be split and is a little taller than
        # * the space under the no-hanging title and label.
        # * Moving the whole grid would put it at the top of page 2
        # * in the same situation, so the image is reduced to fit
        # * under the label on page 1. It keeps more than 80% of its height.
        # * Without the reduction, the image moves to page 2
        # * and the label hangs at the bottom of page 1.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="title"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="label-image"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 1)
        # 2 ----------------------------------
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

    def test_05(self):
        # * The STATEMENT field starts with a block that cannot be split
        # * and does not fit on page 1; text follows the block.
        # * The slicer finds no first piece for page 1, so the field
        # * starts on page 2, and its label moves there with it.
        # * The block fits under the label without changes.
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="field-uid"]', 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="label-statement"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 2)
        # 3 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 3)

    def test_06(self):
        # * The STATEMENT field is a single block that cannot be split.
        # * It does not fit on page 1, and on page 2 it is a little taller
        # * than the space under the label.
        # * The label moves to page 2 with the field, and the block
        # * is reduced to fit under the label. It keeps more than 80% of its height.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="field-uid"]', 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="label-statement"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 2)
        # 3 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 3)

    def test_07(self):
        # * The STATEMENT field is a single block taller than a full page,
        # * so it is reduced to a page in any case.
        # * The label moves to page 2 with the field, and the block
        # * is reduced to the space under the label instead of a full page.
        # * Compared with a full page, it keeps more than 80% of that height.
        self.helper.open_case(path_to_this_test_file_folder, '07')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="field-uid"]', 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="label-statement"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 2)
        # 3 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 3)

    def test_08(self):
        # * The STATEMENT field starts with a block that fits on a full page,
        # * but not in the space under the label; long text follows the block.
        # * Only the whole field could be reduced, and it is much taller
        # * than the space, so the field moves to page 2 alone,
        # * and the label stays on page 1, as without the no-hanging rule.
        # * This is a known limit: reducing only the first block
        # * of a field is not supported.
        self.helper.open_case(path_to_this_test_file_folder, '08')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(4)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="field-uid"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="label-statement"]', 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 2)
        # 3 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 3)
        # 4 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 4)
