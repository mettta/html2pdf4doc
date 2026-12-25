import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

# * A JavaScript function that keeps the fields of a layout issue that a test
# * compares: all but the element itself, which is not plain data outside
# * the page, and the message, which is text for people.
SUMMARIZE_ISSUE = '({ element, message, ...issue }) => issue'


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
        # * The chain cannot move: on page 2 it would meet the same situation.
        # * So the chain breaks above its last label: label 13 moves to page 2
        # * with the field it introduces, and the rest stays on page 1.
        # * This is also a guard test for the rule that a grid at the top
        # * of a page never moves as a whole. Without that rule
        # * the grid moves to the next page again and again,
        # * until the loop guard of grid.split stops the render with an error.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="title"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="label-12"]', 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="label-13"]', 2)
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
        # * The block is reduced once, for the space where it ends up: asking
        # * whether the field starts on page 1 does not reduce it.
        self.helper.open_case(path_to_this_test_file_folder, '07')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="field-uid"]', 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="label-statement"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 2)
        self.helper.assert_element_reduced_once('//*[@data-testid="like_image"]')
        # 3 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 3)

    def test_08(self):
        # * The STATEMENT field starts with a block that fits on a full page,
        # * but not in the space under the label; long text follows the block.
        # * The field can be split only after the block, so its first piece
        # * is the block. The label moves to page 2 with the field.
        # * There the block is a little taller than the space under the label,
        # * and only the block is reduced to fit; the text starts on page 3.
        # * Case 12 is the same situation with the label at the top of a page.
        self.helper.open_case(path_to_this_test_file_folder, '08')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(4)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="field-uid"]', 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="label-statement"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 2)
        # 3 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 3)
        # 4 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 4)

    def test_09(self):
        # * The grid starts at the top of page 1.
        # * A chain of no-hanging rows leaves 41px under it, less than two
        # * lines, and the STATEMENT field after it is one line of text.
        # * Text is not reduced into the space left (docs/MEDIA_POLICY.md):
        # * it moves to page 2, and the last label of the chain goes with it.
        self.helper.open_case(path_to_this_test_file_folder, '09')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="label-11"]', 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="label-12"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 2)
        self.helper.assert_element_height_between('//*[@data-testid="chunk-1"]', 19, 21)

    def test_10(self):
        # * The grid starts at the top of page 1.
        # * The no-hanging title is tall, and a no-hanging label follows it.
        # * The image does not fit under both, even reduced by 20%,
        # * but more than half of the page is left under them.
        # * Breaking the chain above the label would leave the title almost
        # * alone on page 1, so the image is reduced into the space under
        # * the chain instead, and all three stay on page 1.
        # * Case 13 is the same with less than half of the page left.
        self.helper.open_case(path_to_this_test_file_folder, '10')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="title"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="label-image"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 1)
        self.helper.assert_element_attribute_contains('//*[@data-testid="like_image"]', 'style', 'scale(')
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 2)

    def test_11(self):
        # * The grid starts at the top of page 1.
        # * A tall no-hanging title is followed by an image that does not fit
        # * under it, even reduced by 20%. More than half of the page is left
        # * under the title, so the image is reduced into it by the usual rule
        # * and stays under the title on page 1.
        self.helper.open_case(path_to_this_test_file_folder, '11')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="title"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 2)
        # * The console warning is not checked here: opening the case
        # * already reads the browser log, and reading it again returns nothing.

    def test_12(self):
        # * The grid starts at the top of page 1 with a no-hanging label.
        # * The STATEMENT field starts with a block that fits on a full page,
        # * but not in the space under the label; long text follows the block.
        # * The field can be split only after the block, so its first piece
        # * is the block. Moving the label gives nothing: on page 2 the space
        # * under it is the same. Only the block is reduced to fit under
        # * the label on page 1, and the text goes on from page 2.
        # * Case 08 is the same situation with the label in the middle of a page.
        self.helper.open_case(path_to_this_test_file_folder, '12')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="label-statement"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 2)
        # 3 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 3)

    def test_13(self):
        # * The grid starts at the top of page 1.
        # * The no-hanging title is very tall, and a no-hanging label follows it.
        # * The image does not fit under both, even reduced by 20%,
        # * and less than half of the page is left under them.
        # * The chain breaks above the label: the title stays on page 1,
        # * and the label moves to page 2 with the image it introduces.
        self.helper.open_case(path_to_this_test_file_folder, '13')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="title"]', 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="label-image"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 2)
        # 3 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 3)

    def test_14(self):
        # * The grid starts at the top of page 1.
        # * A chain of no-hanging rows leaves the row of the field 26px, less
        # * than two lines of text, so the row is not cut there. The field is
        # * an image of 30px, and the whole row would fit there only with the
        # * image at 10px, far below the usual limit of a reduction: it moves
        # * to page 2, and the last label of the chain goes with it.
        # * Case 18 differs only by a title 18px lower, and the image stays.
        self.helper.open_case(path_to_this_test_file_folder, '14')
        self.helper.assert_html2pdf4doc_success()
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="label-11"]', 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="label-12"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 2)
        self.helper.assert_element_height_between('//*[@data-testid="like_image"]', 29, 31)

    def test_15(self):
        # * A very tall no-hanging title leaves less than half of the page for
        # * the image after it. There is nothing to break above the title, so
        # * the image is reduced beyond the usual limit and stays under it.
        # * The journal records this as a warning, and the user gets it as
        # * a layout issue: in the html2pdf4doc:layout-issue event and in the
        # * list of HTML2PDF4DOC.getLayoutIssues().
        self.helper.open_case(path_to_this_test_file_folder, '15')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="title"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 1)
        records = self.execute_script('return HTML2PDF4DOC.getJournal()')['records']
        warned = [r for r in records if r['decision'] == 'rowReducedBeyondLimitAfterNoHanging']
        assert [r['level'] for r in warned] == ['warning'], records
        # * The element of the issue is the first cell of the grid row the
        # * issue is about: the field with the image.
        expected = [{
            'kind': 'rowReducedBeyondLimitAfterNoHanging',
            'group': 'layoutNotes',
            'page': 1,
            'tag': 'DIV',
            'elementId': None,
            'elementTestId': 'field-image',
            'difference': None,
            'scale': None,
        }]
        events = self.execute_script(f'return window.layoutIssueEvents.map({SUMMARIZE_ISSUE})')
        assert events == expected, events
        issues = self.execute_script(f'return HTML2PDF4DOC.getLayoutIssues().map({SUMMARIZE_ISSUE})')
        assert issues == expected, issues

    def test_16(self):
        # * A very tall no-hanging title leaves less than two lines of text
        # * under it, and the field after it starts with text, which cannot
        # * be reduced. There is nothing to break above the title, and moving
        # * both would leave the same situation on page 2. So the field moves
        # * to page 2 alone, and the title stays alone on page 1. The journal
        # * records this as a warning, and the user gets it as a layout issue.
        # * Case 15 is the same with an image, which is reduced instead.
        self.helper.open_case(path_to_this_test_file_folder, '16')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="title"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 2)
        records = self.execute_script('return HTML2PDF4DOC.getJournal()')['records']
        warned = [r for r in records if r['decision'] == 'noHangingRowMayStayAlone']
        assert [r['level'] for r in warned] == ['warning'], records
        # * The element of the issue is the no-hanging row that may stay
        # * alone: the title.
        expected = [{
            'kind': 'noHangingRowMayStayAlone',
            'group': 'layoutProblems',
            'page': 1,
            'tag': 'DIV',
            'elementId': None,
            'elementTestId': 'title',
            'difference': None,
            'scale': None,
        }]
        events = self.execute_script(f'return window.layoutIssueEvents.map({SUMMARIZE_ISSUE})')
        assert events == expected, events
        issues = self.execute_script(f'return HTML2PDF4DOC.getLayoutIssues().map({SUMMARIZE_ISSUE})')
        assert issues == expected, issues

    def test_17(self):
        # * A very tall no-hanging title would stay alone on the next page
        # * too: the text after it would not start under it there either.
        # * Moving it gives nothing, so it stays on page 1 under the UID
        # * field, the text goes to page 2 as usual, and the user is warned.
        # * The build that moves the title gives 3 pages: the UID field
        # * alone on page 1, the title alone on page 2, the text on page 3.
        self.helper.open_case(path_to_this_test_file_folder, '17')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page('//*[@data-testid="uid"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="title"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 2)
        self.helper.assert_layout_issue_recorded('noHangingRowMayStayAlone', count=1)

    def test_18(self):
        # * Case 14 with a title 18px lower, nothing else differs: the row of
        # * the field gets 44px instead of 26px, less than two lines of text,
        # * so it is not cut there, but the whole row, an image of 30px, fits
        # * there with the image at 26px, within the usual limit. Nothing is
        # * torn off the row, so it stays under the chain.
        self.helper.open_case(path_to_this_test_file_folder, '18')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="label-12"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="like_image"]', 1)
        self.helper.assert_element_attribute_contains('//*[@data-testid="like_image"]', 'style', 'scale(')
