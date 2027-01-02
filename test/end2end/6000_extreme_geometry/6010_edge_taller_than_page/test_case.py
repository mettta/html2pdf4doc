import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

BLOCK = '//*[@data-testid="block"]'
INNER = '//*[@data-testid="inner"]'
AFTER = '//*[@data-testid="after"]'
WRAPPER = '//*[@data-testid="wrapper"]'
HEADING = '//*[@data-testid="heading"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check a block whose
        #   padding or border, above its content or below it, is too tall for
        #   a page. A page break is inserted between the children of a block,
        #   so such a space stays in one piece.
        #   The space is cut off into a piece of its own, and the block is
        #   split as usual. A piece above the content that does not fit on
        #   the page is reduced into the space left there when an image would
        #   be; otherwise it moves on, and is reduced only when it is taller
        #   than a page
        #   (findEdgeToCut in media.js, _cutEdge in pages.js, "An edge that
        #   is too tall" in docs/OVERFLOW.md). A block with nothing to split
        #   by is placed whole and reduced to fit a page.
        #   In both cases the user is told, with the page.

    def get_issues(self):
        return self.execute_script("return HTML2PDF4DOC.getLayoutIssues()")

    def assert_reduced_on_own_page(self):
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_on_the_page(INNER, 2)
        self.helper.assert_element_height_between(BLOCK, 400, self.helper.get_print_area_height() + 0.5)
        self.helper.assert_element_on_the_page(AFTER, 3)
        self.helper.assert_document_has_pages(3)
        issues = self.get_issues()
        assert 'pageOverflow' not in [i['kind'] for i in issues], issues
        self.helper.assert_layout_issue_recorded('oversizedEdgeMitigated', count=1)
        # * The issue names the page of the block.
        pages = [i['page'] for i in issues if i['kind'] == 'oversizedEdgeMitigated']
        assert pages == [2], issues

    def assert_edge_cut(self, piece_page, text_page, pages):
        #   The piece is a copy of the block, so it is the first BLOCK.
        self.helper.assert_element_on_the_page(BLOCK, piece_page)
        self.helper.assert_element_on_the_page(INNER, text_page)
        self.helper.assert_document_has_pages(pages)
        issues = self.get_issues()
        assert 'pageOverflow' not in [i['kind'] for i in issues], issues
        self.helper.assert_layout_issue_recorded('oversizedEdgeMitigated', count=1)
        noted = [i['page'] for i in issues if i['kind'] == 'oversizedEdgeMitigated']
        assert noted == [piece_page], issues

    def assert_bottom_edge_cut(self, piece_page, pages):
        #   `pages` is also the page of the paragraph after the block: it
        #   follows the piece on its page when it fits under it.
        #   The content stays where it was, and the piece, a copy of the block
        #   after it, is the second BLOCK.
        self.helper.assert_element_on_the_page(INNER, piece_page - 1)
        self.helper.assert_element_on_the_page(BLOCK, piece_page, element_order=2)
        self.helper.assert_element_on_the_page(AFTER, pages)
        self.helper.assert_document_has_pages(pages)
        issues = self.get_issues()
        assert 'pageOverflow' not in [i['kind'] for i in issues], issues
        noted = [i['page'] for i in issues if i['kind'] == 'oversizedEdgeMitigated']
        assert noted == [piece_page], issues

    def assert_not_cut(self):
        kinds = [i['kind'] for i in self.get_issues()]
        assert 'oversizedEdgeMitigated' not in kinds, kinds
        assert 'pageOverflow' not in kinds, kinds

    def assert_block_starts_page_without_headings(self):
        self.helper.assert_element_on_the_page(HEADING, 1)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_on_the_page(INNER, 2)
        self.assert_not_cut()

    def test_01(self):
        self.helper.open_case(path_to_this_test_file_folder, '01_padding_top')
        self.assert_edge_cut(piece_page=1, text_page=2, pages=2)
        #   The piece is reduced into the 350px left under the block of 150px.
        self.helper.assert_element_height_between(BLOCK, 340, 350.5)

    def test_02(self):
        self.helper.open_case(path_to_this_test_file_folder, '02_padding_bottom')
        self.assert_bottom_edge_cut(piece_page=2, pages=3)

    def test_03(self):
        self.helper.open_case(path_to_this_test_file_folder, '03_border_top')
        self.assert_edge_cut(piece_page=1, text_page=2, pages=2)

    def test_04(self):
        #   A padding that fits on a page: the block is laid out as usual.
        self.helper.open_case(path_to_this_test_file_folder, '04_padding_fits')
        self.helper.assert_element_on_the_page(BLOCK, 2)
        kinds = [i['kind'] for i in self.get_issues()]
        assert 'oversizedEdgeMitigated' not in kinds, kinds
        assert 'wholeElementReduced' not in kinds, kinds
        assert 'pageOverflow' not in kinds, kinds

    def test_05(self):
        #   A chain of headings is too long to move with an ordinary block:
        #   the last heading moves with it, and the block is split as usual,
        #   not reduced.
        self.helper.open_case(path_to_this_test_file_folder, '05_headings_before')
        kinds = [i['kind'] for i in self.get_issues()]
        assert 'oversizedEdgeMitigated' not in kinds, kinds
        assert 'pageOverflow' not in kinds, kinds
        self.helper.assert_element_on_the_page(HEADING, 2)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        # * The block is split over three pages at its own size.
        self.helper.assert_element_on_the_page(AFTER, 4)

    def test_06(self):
        self.helper.open_case(path_to_this_test_file_folder, '06_edge_and_line_fit')
        self.helper.assert_element_on_the_page(INNER, 2)
        self.helper.assert_document_has_pages(3)
        self.assert_not_cut()

    def test_07(self):
        self.helper.open_case(path_to_this_test_file_folder, '07_edge_and_line_over')
        self.assert_edge_cut(piece_page=1, text_page=2, pages=2)

    def test_08(self):
        self.helper.open_case(path_to_this_test_file_folder, '08_edge_of_a_page')
        self.assert_edge_cut(piece_page=1, text_page=2, pages=2)

    def test_09(self):
        self.helper.open_case(path_to_this_test_file_folder, '09_heading_stays')
        self.helper.assert_element_on_the_page('//h1', 1)
        self.assert_edge_cut(piece_page=2, text_page=3, pages=3)

    def test_10(self):
        self.helper.open_case(path_to_this_test_file_folder, '10_heading_moves')
        self.helper.assert_element_on_the_page('//h1', 2)
        self.assert_edge_cut(piece_page=2, text_page=3, pages=3)

    def test_11(self):
        self.helper.open_case(path_to_this_test_file_folder, '11_image_reduced_next_to_edge')
        self.helper.assert_element_on_the_page('//*[@data-testid="image"]', 2)
        self.helper.assert_element_height_between('//*[@data-testid="image"]', 250, 300.5)
        self.assert_not_cut()

    def test_12(self):
        self.helper.open_case(path_to_this_test_file_folder, '12_image_edge_cut')
        self.helper.assert_element_height_between('//*[@data-testid="image"]', 399.5, 400.5)
        self.assert_edge_cut(piece_page=1, text_page=2, pages=2)

    def test_13(self):
        self.helper.open_case(path_to_this_test_file_folder, '13_important_edge')
        self.assert_reduced_on_own_page()

    def test_14(self):
        self.helper.open_case(path_to_this_test_file_folder, '14_two_wrappers_fit')
        self.helper.assert_element_on_the_page(INNER, 2)
        self.helper.assert_document_has_pages(3)
        self.assert_not_cut()

    def test_15(self):
        self.helper.open_case(path_to_this_test_file_folder, '15_two_wrappers_over')
        self.assert_edge_cut(piece_page=1, text_page=2, pages=2)
        self.helper.assert_element_on_the_page(WRAPPER, 1)

    def test_16(self):
        self.helper.open_case(path_to_this_test_file_folder, '16_two_wrappers_taller')
        self.assert_edge_cut(piece_page=1, text_page=2, pages=2)
        self.helper.assert_element_on_the_page(WRAPPER, 1)

    def test_17(self):
        self.helper.open_case(path_to_this_test_file_folder, '17_inner_wrapper_edge')
        #   One piece holds the edges of both: the outer block is cut too.
        assert len(self.find_elements('[data-testid="block"]')) == 2
        self.assert_edge_cut(piece_page=1, text_page=2, pages=2)
        self.helper.assert_element_on_the_page(WRAPPER, 1)

    def test_18(self):
        self.helper.open_case(path_to_this_test_file_folder, '18_bottom_line_and_edge_fit')
        self.assert_not_cut()

    def test_19(self):
        self.helper.open_case(path_to_this_test_file_folder, '19_bottom_line_and_edge_over')
        #   The piece of 473px leaves room for the paragraph after the block.
        self.assert_bottom_edge_cut(piece_page=2, pages=2)

    def test_20(self):
        self.helper.open_case(path_to_this_test_file_folder, '20_bottom_two_wrappers')
        self.assert_bottom_edge_cut(piece_page=2, pages=3)

    def test_21(self):
        self.helper.open_case(path_to_this_test_file_folder, '21_both_edges')
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_on_the_page(INNER, 2)
        self.helper.assert_element_on_the_page(BLOCK, 3, element_order=3)
        self.helper.assert_element_on_the_page(AFTER, 4)
        self.helper.assert_document_has_pages(4)
        issues = self.get_issues()
        assert [i['page'] for i in issues] == [1, 3], issues

    def test_22(self):
        self.helper.open_case(path_to_this_test_file_folder, '22_both_edges_nothing_to_split')
        self.assert_reduced_on_own_page()

    def test_23(self):
        self.helper.open_case(path_to_this_test_file_folder, '23_reduced_block_at_wrapper_end')
        self.helper.assert_element_on_the_page(INNER, 1)
        self.helper.assert_element_on_the_page(AFTER, 2)
        self.helper.assert_document_has_pages(2)
        #   The wrapper holds the reduced box and the margin below it, in the
        #   460px left under the block of 40px.
        self.helper.assert_element_height_between(WRAPPER, 400, 460.5)
        kinds = [i['kind'] for i in self.get_issues()]
        assert 'pageOverflow' not in kinds, kinds

    def test_24(self):
        self.helper.open_case(path_to_this_test_file_folder, '24_heading_stays')
        self.assert_block_starts_page_without_headings()

    def test_25(self):
        self.helper.open_case(path_to_this_test_file_folder, '25_heading_chain_stays')
        self.assert_block_starts_page_without_headings()

    def test_26(self):
        #   Exactly half of a page is left: the piece is reduced into it.
        self.helper.open_case(path_to_this_test_file_folder, '26_half_a_page_left')
        self.assert_edge_cut(piece_page=1, text_page=2, pages=2)
        self.helper.assert_element_height_between(BLOCK, 240, 250.5)

    def test_27(self):
        #   A little less than half of a page is left: the piece moves on.
        self.helper.open_case(path_to_this_test_file_folder, '27_under_half_a_page_left')
        self.assert_edge_cut(piece_page=2, text_page=3, pages=3)

    def assert_image_kept(self, name, page, pages, cuts):
        #   The image is all that the block holds, or it is with its caption:
        #   it keeps its size, and the edges are cut off around it.
        self.helper.open_case(path_to_this_test_file_folder, name)
        image = '//*[@data-testid="image"]'
        self.helper.assert_element_on_the_page(image, page)
        self.helper.assert_element_height_between(image, 419.5, 420.5)
        self.helper.assert_document_has_pages(pages)
        kinds = [i['kind'] for i in self.get_issues()]
        assert kinds == ['oversizedEdgeMitigated'] * cuts, kinds

    def test_28(self):
        self.assert_image_kept('28_image_only_top', page=2, pages=2, cuts=1)

    def test_29(self):
        self.assert_image_kept('29_svg_only_top', page=2, pages=2, cuts=1)

    def test_30(self):
        self.assert_image_kept('30_image_only_bottom', page=1, pages=3, cuts=1)

    def test_31(self):
        self.assert_image_kept('31_image_only_both', page=2, pages=4, cuts=2)

    def test_32(self):
        self.assert_image_kept('32_figure_caption_top', page=2, pages=2, cuts=1)
        self.helper.assert_element_on_the_page(INNER, 2)

    def test_33(self):
        # * A block reduced after its top edge is cut off starts its page as
        # * a whole.
        self.helper.open_case(path_to_this_test_file_folder, '33_top_cut_then_reduced')
        kinds = [i['kind'] for i in self.get_issues()]
        assert 'pageOverflow' not in kinds, kinds
        self.helper.assert_element_on_the_page(AFTER, 3)
        self.helper.assert_document_has_pages(3)

    def test_34(self):
        # * An edge of less than half a page is not cut off a short text: the
        # * block is reduced with it.
        self.helper.open_case(path_to_this_test_file_folder, '34_thin_edge_of_short_text')
        self.assert_not_cut()
        self.helper.assert_element_on_the_page(AFTER, 2)
        self.helper.assert_document_has_pages(2)

    def test_35(self):
        # * An edge of less than half a page is not cut off a short text: the
        # * block is reduced with it.
        self.helper.open_case(path_to_this_test_file_folder, '35_edge_of_short_text')
        self.assert_not_cut()
        self.helper.assert_element_on_the_page(AFTER, 2)
        self.helper.assert_document_has_pages(2)

    def test_36(self):
        # * Text that goes past the box of its wrapper counts in what must
        # * fit under the headings.
        self.helper.open_case(path_to_this_test_file_folder, '36_heading_text_past_its_wrapper')
        self.helper.assert_element_on_the_page(HEADING, 1)
        self.helper.assert_element_on_the_page(INNER, 2)
        kinds = [i['kind'] for i in self.get_issues()]
        assert 'contentCutAtPageBottom' not in kinds, kinds
        assert 'pageOverflow' not in kinds, kinds
