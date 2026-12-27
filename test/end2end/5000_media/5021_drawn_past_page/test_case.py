import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

TARGET = '//*[@data-testid="target"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check that content drawn
        #   outside the box of its element past the bottom of a page is
        #   reported, when it goes past the bottom margin of the sheet
        #   (_reportContentDrawnPastPages in validator.js). The layout places
        #   the boxes of the elements and does not see such content; in print
        #   it makes the printer add a page. The bottom margin takes in what
        #   goes past the body by less than the margin.
        #   The printed pages are checked too: cases 01, 03 and 04 print one
        #   page more than the layout has. This is the problem that is reported,
        #   and it stays until a way to place such content is found.

    def drawn_issues(self):
        return self.execute_script(
            "return HTML2PDF4DOC.getLayoutIssues()"
            ".filter(i => i.kind === 'contentDrawnPastPage').map(i => i.elementTestId)")

    def test_01(self):
        self.helper.open_case(path_to_this_test_file_folder, '01_margin_0_by_1px')
        self.helper.assert_document_has_pages(1)
        assert self.drawn_issues() == ['target'], self.drawn_issues()
        self.helper.assert_printed_pages(2)

    def test_02(self):
        # * This case guards the margin that takes the shift in: a check that
        # * reported any content past the body would report it.
        self.helper.open_case(path_to_this_test_file_folder, '02_margin_50_by_5px')
        self.helper.assert_document_has_pages(1)
        assert self.drawn_issues() == [], self.drawn_issues()
        self.helper.assert_printed_pages(1)

    def test_03(self):
        self.helper.open_case(path_to_this_test_file_folder, '03_margin_50_by_60px')
        self.helper.assert_document_has_pages(1)
        assert self.drawn_issues() == ['target'], self.drawn_issues()
        self.helper.assert_printed_pages(2)

    def test_04(self):
        # * The smallest overflow past the bottom margin.
        self.helper.open_case(path_to_this_test_file_folder, '04_margin_50_by_50_25px')
        self.helper.assert_document_has_pages(1)
        assert self.drawn_issues() == ['target'], self.drawn_issues()
        self.helper.assert_printed_pages(2)

    def test_05(self):
        # * A bottom margin of 0 without any overflow prints one page.
        self.helper.open_case(path_to_this_test_file_folder, '05_margin_0_no_overflow')
        self.helper.assert_document_has_pages(1)
        assert self.drawn_issues() == [], self.drawn_issues()
        self.helper.assert_printed_pages(1)
