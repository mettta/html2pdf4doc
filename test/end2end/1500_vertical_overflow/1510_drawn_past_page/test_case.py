import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

TARGET = '//*[@data-testid="target"]'
BLUE = (0, 0, 255)


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check content drawn
        #   outside the box of its element past the bottom of a page, when it
        #   goes past the bottom margin of the sheet (_reportContentDrawnPastPages
        #   in validator.js). The layout places the boxes of the elements and
        #   does not see such content; in print it made the printer add a page.
        #   The bottom margin takes in what goes past the body by less than the
        #   margin. What goes further is now cut at the bottom of the body
        #   (_cutAtBottomOfBodies) and reported, and the printed pages are as
        #   many as the pages of the layout.

    def drawn_issues(self):
        return self.execute_script(
            "return HTML2PDF4DOC.getLayoutIssues()"
            ".filter(i => i.kind === 'contentCutAtPageBottom' && i.group === 'layoutNotes')"
            ".map(i => i.elementTestId)")

    def test_01(self):
        self.helper.open_case(path_to_this_test_file_folder, '01_margin_0_by_1px')
        self.helper.assert_document_has_pages(1)
        assert self.drawn_issues() == ['target'], self.drawn_issues()
        self.helper.assert_printed_pages(1)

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
        self.helper.assert_printed_pages(1)

    def test_04(self):
        # * The smallest overflow past the bottom margin.
        self.helper.open_case(path_to_this_test_file_folder, '04_margin_50_by_50_25px')
        self.helper.assert_document_has_pages(1)
        assert self.drawn_issues() == ['target'], self.drawn_issues()
        self.helper.assert_printed_pages(1)

    def test_05(self):
        # * A bottom margin of 0 without any overflow prints one page.
        self.helper.open_case(path_to_this_test_file_folder, '05_margin_0_no_overflow')
        self.helper.assert_document_has_pages(1)
        assert self.drawn_issues() == [], self.drawn_issues()
        self.helper.assert_printed_pages(1)

    def check_cut(self, case, pages, seen):
        # * The block is cut and reported; the printed pages are the pages of
        # * the layout, and the solid color of the block is printed only on
        # * page 1: nothing of it goes on to the next sheet.
        # * `seen` is the height of the part of the block above the bottom of
        # * the body: all of it is printed, the cut takes nothing more. The
        # * body ends 50px above the bottom of the sheet.
        self.helper.open_case(path_to_this_test_file_folder, case)
        self.helper.assert_document_has_pages(pages)
        assert self.drawn_issues() == ['target'], self.drawn_issues()
        # * The checks of the pages see the block as it is printed, cut: the
        # * last element of page 1 does not go past it.
        issues = self.execute_script("return HTML2PDF4DOC.getLayoutIssues().map(i => i.kind)")
        assert 'pageOverflow' not in issues, issues
        # * The preview shows the same part as the print.
        self.helper.assert_blue_on_screen(
            'html2pdf4doc-content-flow [data-testid="target"]', seen)
        self.helper.assert_printed_pages(pages)
        self.helper.assert_color_printed_on_page(BLUE, 1)
        self.helper.assert_color_printed_between(BLUE, 1, bottom=50, top=50 + seen)

    def test_06(self):
        self.check_cut('06_content_end', 1, seen=100)

    def test_07(self):
        self.check_cut('07_transform_end', 1, seen=20)

    def test_08(self):
        self.check_cut('08_content_middle', 2, seen=100)

    def test_09(self):
        self.check_cut('09_transform_middle', 2, seen=20)

    def test_10(self):
        self.check_cut('10_relative_middle', 2, seen=20)

    def test_11(self):
        # * The block starts 350px down the body, and 150px of it are seen.
        self.check_cut('11_cut_below_the_block', 2, seen=150)

    def check_room(self, case, pages):
        # * The exact room of a page with a bottom margin of 0.
        self.helper.open_case(path_to_this_test_file_folder, case)
        self.helper.assert_document_has_pages(pages)
        self.helper.assert_element_on_the_page('//*[@data-testid="second"]', pages)
        issues = self.execute_script("return HTML2PDF4DOC.getLayoutIssues().map(i => i.kind)")
        assert issues == [], issues
        self.helper.assert_printed_pages(pages)

    def test_12(self):
        self.check_room('12_margin_0_full_page', 1)

    def test_13(self):
        self.check_room('13_margin_0_over_by_1px', 2)

    def test_14(self):
        self.check_room('14_margin_0_full_page_with_chrome', 1)

    def test_15(self):
        self.check_room('15_margin_0_over_by_1px_with_chrome', 2)

    def test_16(self):
        # * Two blocks of one box go past the page, one of them deeper.
        self.helper.open_case(path_to_this_test_file_folder, '16_two_children_past')
        self.helper.assert_document_has_pages(1)
        kinds = [i['kind'] for i in self.execute_script("return HTML2PDF4DOC.getLayoutIssues()")]
        assert set(kinds) == {'contentCutAtPageBottom'}, kinds
        self.helper.assert_printed_pages(1)

    def test_17(self):
        # * The bottom of the content counts the top border of its box.
        self.helper.open_case(path_to_this_test_file_folder, '17_border_top')
        self.helper.assert_document_has_pages(1)
        kinds = [i['kind'] for i in self.execute_script("return HTML2PDF4DOC.getLayoutIssues()")]
        assert kinds == ['contentCutAtPageBottom'], kinds
        self.helper.assert_printed_pages(1)

    def test_18(self):
        # * What a box of the author already cuts is not a problem.
        self.helper.open_case(path_to_this_test_file_folder, '18_already_clipped')
        self.helper.assert_document_has_pages(1)
        issues = self.execute_script("return HTML2PDF4DOC.getLayoutIssues()")
        assert issues == [], issues
        self.helper.assert_printed_pages(1)
