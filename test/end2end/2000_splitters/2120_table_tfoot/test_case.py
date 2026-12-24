import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper, case_url

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))


# * A TFOOT accident is told to the user as a layout issue, and recorded in
# * the journal of decisions as a warning with its reason (see
# * _reportTfootAccident in table.js): the TFOOT alone is taller than a page,
# * or the TFOOT and the smallest piece of the last row do not fit together.
# * The message says the reason too. Each case checks the reason it has.
TFOOT_ACCIDENT = 'tfootAccident'
TFOOT_TALLER_THAN_PAGE = ('tfootTallerThanPart', 'The footer of a table (TFOOT) is taller than a page')
TFOOT_AND_ROW_PIECE = ('tfootAndRowPieceDoNotFit',
                       'The footer of a table (TFOOT) and the smallest piece of the last row do not fit')


def tid(name):
    return f'//*[@data-testid="{name}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check the room for rows
        #   in each part of a split table. The TFOOT is only in the last part
        #   of the table: the parts before it keep no room for it. It takes
        #   its room in the last part as the last row of the table, and it
        #   does not start a part alone, apart from the rows it sums up:
        #   the last row is cut, or its image is reduced, or it moves with
        #   the TFOOT, and there it is reduced if they do not fit together.
        #   A TFOOT that leaves no room for a row even on a new page is an
        #   accident: the last part is reduced as a whole, with a warning.
        #   The cases are made by test/end2end/generators/gen_table_tfoot.py.

    def test_01(self):
        # * The parts before the last one keep no room for a tall TFOOT.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(4)
        self.helper.assert_printed_pages(4)
        self.helper.assert_element_on_the_page(tid('row-24'), 1)
        self.helper.assert_element_on_the_page(tid('row-25'), 2)
        self.helper.assert_element_on_the_page(tid('row-47'), 3)
        self.helper.assert_element_on_the_page(tid('row-69'), 4)
        self.helper.assert_element_on_the_page(tid('foot'), 4)

    def test_02(self):
        # * The TFOOT does not fit under the last rows: the last row moves
        # * with it.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(4)
        self.helper.assert_printed_pages(4)
        self.helper.assert_element_on_the_page(tid('row-67'), 3)
        self.helper.assert_element_on_the_page(tid('row-68'), 4)
        self.helper.assert_element_on_the_page(tid('foot'), 4)

    def test_03(self):
        # * The TFOOT does not fit under a tall text row: the row is cut,
        # * and only its last lines move with the TFOOT.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('line-10'), 1)
        self.helper.assert_element_on_the_page(tid('line-11'), 2)
        self.helper.assert_element_on_the_page(tid('foot'), 2)

    def test_04(self):
        # * The TFOOT does not fit under an image: the image is reduced,
        # * and the TFOOT stays under it on the same page.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(1)
        self.helper.assert_printed_pages(1)
        self.helper.assert_element_on_the_page(tid('image'), 1)
        self.helper.assert_element_on_the_page(tid('foot'), 1)

    def test_05(self):
        # * The image is the only row of its part: it is reduced, and the
        # * TFOOT does not go on alone.
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('image'), 2)
        self.helper.assert_element_on_the_page(tid('foot'), 2)

    def test_06(self):
        # * The image may not be reduced so much: its row moves with the TFOOT.
        # * The row moved the same way before the image could be reduced here:
        # * this case checks that the reduction keeps to the rules for images.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('row-10'), 1)
        self.helper.assert_element_on_the_page(tid('image'), 2)
        self.helper.assert_element_on_the_page(tid('foot'), 2)

    def test_07(self):
        # * The image must keep its size, and the image row and the TFOOT do
        # * not fit together on a new page either: the image is reduced in any
        # * case. The room on page 1 is close to the room on a new page, so it
        # * is reduced on page 1.
        self.helper.open_case(path_to_this_test_file_folder, '07')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(1)
        self.helper.assert_printed_pages(1)
        self.helper.assert_element_on_the_page(tid('image'), 1)
        self.helper.assert_element_on_the_page(tid('foot'), 1)

    def test_08(self):
        # * A short text row at the top of a page cannot be cut: its content
        # * is reduced to the room the TFOOT leaves.
        self.open_case_with_logs('08')
        self.assert_no_tfoot_warning()
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('line-1'), 2)
        self.helper.assert_element_on_the_page(tid('line-3'), 2)
        self.helper.assert_element_on_the_page(tid('foot'), 2)

    def test_09(self):
        # * Accident: a TFOOT taller than a page. The last part of the table
        # * is reduced as a whole, and the user is warned.
        self.open_case_with_logs('09')
        self.assert_tfoot_warning(TFOOT_TALLER_THAN_PAGE)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('line-2'), 1)
        self.helper.assert_element_on_the_page(tid('line-3'), 2)
        self.helper.assert_element_on_the_page(tid('foot'), 2)

    def test_10(self):
        # * Accident with a table of one row: the whole table is reduced.
        self.open_case_with_logs('10')
        self.assert_tfoot_warning(TFOOT_AND_ROW_PIECE)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(1)
        self.helper.assert_printed_pages(1)
        self.helper.assert_element_on_the_page(tid('image'), 1)
        self.helper.assert_element_on_the_page(tid('foot'), 1)

    def test_11(self):
        # * Accident under a piece of a row that starts a page: the piece is
        # * not cut again, it is reduced together with the TFOOT.
        self.open_case_with_logs('11')
        self.assert_tfoot_warning(TFOOT_AND_ROW_PIECE)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('line-4'), 1)
        self.helper.assert_element_on_the_page(tid('line-5'), 2)
        self.helper.assert_element_on_the_page(tid('foot'), 2)

    def test_12(self):
        # * The last row has a set height lower than a page, but with the
        # * TFOOT it is taller than any part: its set height is reduced to
        # * half of the room it has in the last part, with no accident.
        # * Case 26 is the same row held by the padding of its cell, which
        # * cannot be reduced: there it is an accident.
        self.open_case_with_logs('12')
        self.assert_no_tfoot_warning()
        self.helper.assert_layout_issue_recorded('cellHeightReleased')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('empty-row'), 2)
        self.helper.assert_element_height_between(tid('empty-row'), 120, 140)
        self.helper.assert_element_on_the_page(tid('foot'), 2)
        # LEGACY(set-height-to-part): the set height was kept, and the row and
        # the TFOOT were reduced together as one block, as an accident:
        # self.assert_tfoot_warning(TFOOT_AND_ROW_PIECE)

    def test_26(self):
        # * The last row has nothing to reduce: its height is held by the
        # * padding of its cell, not by a set height. The TFOOT does not fit
        # * under it: an accident, the last part is reduced as a whole.
        self.open_case_with_logs('26')
        self.assert_tfoot_warning(TFOOT_AND_ROW_PIECE)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('empty-row'), 2)
        self.helper.assert_element_on_the_page(tid('foot'), 2)

    def test_13(self):
        # * The last row is row 0: the whole table moves to the next page
        # * with its caption and its TFOOT of two rows.
        self.open_case_with_logs('13')
        self.assert_no_tfoot_warning()
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('filler'), 1)
        self.helper.assert_element_on_the_page(tid('image'), 2)
        self.helper.assert_element_on_the_page(tid('foot'), 2)

    def test_14(self):
        # * Accident with a table of one row low on the page: the reduced
        # * table is one block that is not split again, and it moves to the
        # * next page whole.
        self.open_case_with_logs('14')
        self.assert_tfoot_warning(TFOOT_AND_ROW_PIECE)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('filler'), 1)
        self.helper.assert_element_on_the_page(tid('image'), 2)
        self.helper.assert_element_on_the_page(tid('foot'), 2)

    def test_15(self):
        # * Case 07 without signposts: the image is reduced on page 1 too;
        # * the rooms are compared with no room given back for a signpost.
        self.open_case_with_logs('15')
        self.assert_no_tfoot_warning()
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(1)
        self.helper.assert_printed_pages(1)
        self.helper.assert_element_on_the_page(tid('image'), 1)
        self.helper.assert_element_on_the_page(tid('foot'), 1)

    def test_16(self):
        # * Case 09 without signposts: the last part gets a whole page.
        self.open_case_with_logs('16')
        self.assert_tfoot_warning(TFOOT_TALLER_THAN_PAGE)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('line-2'), 1)
        self.helper.assert_element_on_the_page(tid('line-3'), 2)
        self.helper.assert_element_on_the_page(tid('foot'), 2)

    def test_17(self):
        # * The last row has ROWSPAN: it is not cut, it moves with the TFOOT.
        # * The row moved the same way before it could be cut here: this case
        # * checks that a row with ROWSPAN is still not cut.
        self.open_case_with_logs('17')
        self.assert_no_tfoot_warning()
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('r7-line-3'), 1)
        self.helper.assert_element_on_the_page(tid('r8-line-1'), 2)
        self.helper.assert_element_on_the_page(tid('r8-line-3'), 2)
        self.helper.assert_element_on_the_page(tid('foot'), 2)

    def test_18(self):
        # * In the separate border model, the vertical border-spacing above
        # * the first row of a part is counted once.
        self.helper.open_case(path_to_this_test_file_folder, '18')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(4)
        self.helper.assert_printed_pages(4)
        self.helper.assert_element_on_the_page(tid('row-13'), 1)
        self.helper.assert_element_on_the_page(tid('row-14'), 2)
        self.helper.assert_element_on_the_page(tid('row-25'), 2)
        self.helper.assert_element_on_the_page(tid('row-26'), 3)
        self.helper.assert_element_on_the_page(tid('row-37'), 3)
        self.helper.assert_element_on_the_page(tid('row-38'), 4)

    def test_19(self):
        # * The bottom margin of the last part of the table, at the end of
        # * the document, is reset and does not go past the bottom of the page.
        self.helper.open_case(path_to_this_test_file_folder, '19')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('row-47'), 2)

    def test_20(self):
        # * Case 07 with little room on page 1: the row moves with the TFOOT
        # * and the image is reduced to the room the TFOOT leaves on page 2.
        self.helper.open_case(path_to_this_test_file_folder, '20')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('row-1'), 1)
        self.helper.assert_element_on_the_page(tid('image'), 2)
        self.helper.assert_element_on_the_page(tid('foot'), 2)

    def test_21(self):
        # * Case 20 without signposts: the row moves with the TFOOT and is
        # * reduced in a part that has no signpost above it.
        self.open_case_with_logs('21')
        self.assert_no_tfoot_warning()
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('row-1'), 1)
        self.helper.assert_element_on_the_page(tid('image'), 2)
        self.helper.assert_element_on_the_page(tid('foot'), 2)

    def test_22(self):
        # * The image row does not fit on page 2 and would be reduced on
        # * page 3 anyway: with enough room on page 2, it is reduced there.
        self.helper.open_case(path_to_this_test_file_folder, '22')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('row-26'), 2)
        self.helper.assert_element_on_the_page(tid('image'), 2)
        self.helper.assert_element_on_the_page(tid('foot'), 2)

    def test_23(self):
        # * Case 22 with little room on page 2: the row moves with the TFOOT.
        self.helper.open_case(path_to_this_test_file_folder, '23')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        self.helper.assert_printed_pages(3)
        self.helper.assert_element_on_the_page(tid('row-32'), 2)
        self.helper.assert_element_on_the_page(tid('image'), 3)
        self.helper.assert_element_on_the_page(tid('foot'), 3)

    def test_24(self):
        # * A row that cannot be cut and does not fit on page 2, and would be
        # * reduced on page 3 anyway: with enough room on page 2, it is
        # * reduced there.
        self.helper.open_case(path_to_this_test_file_folder, '24')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_printed_pages(2)
        self.helper.assert_element_on_the_page(tid('row-26'), 2)
        self.helper.assert_element_on_the_page(tid('image'), 2)
        self.helper.assert_element_on_the_page(tid('foot'), 2)

    def test_25(self):
        # * Case 24 with little room on page 2: the row moves with the TFOOT.
        self.helper.open_case(path_to_this_test_file_folder, '25')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        self.helper.assert_printed_pages(3)
        self.helper.assert_element_on_the_page(tid('row-32'), 2)
        self.helper.assert_element_on_the_page(tid('image'), 3)
        self.helper.assert_element_on_the_page(tid('foot'), 3)

    def open_case_with_logs(self, n):
        # * The accident is checked by its record (see assert_tfoot_warning),
        # * not by the console: the usual way to open a case is enough.
        self.helper.open_case(path_to_this_test_file_folder, n)
        # LEGACY(issue-with-record): the case was opened without reading the
        # console logs, which the check of the warning read:
        # self.open(case_url(path_to_this_test_file_folder, n))
        # self.wait_for_ready_state_complete()
        # self.assert_no_404_errors()

    def assert_tfoot_warning(self, reason):
        # * reason: the reason of the accident in this case and the start of
        # * the text the user reads about it.
        code, text = reason
        self.helper.assert_layout_issue_recorded(TFOOT_ACCIDENT, reason=code, text=text)

    def assert_no_tfoot_warning(self):
        self.helper.assert_no_layout_issue(TFOOT_ACCIDENT)
