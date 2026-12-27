import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

BLOCK = '//*[@data-testid="block"]'
INNER = '//*[@data-testid="inner"]'
AFTER = '//*[@data-testid="after"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check a block whose
        #   padding or border, above its content or below it, is taller than
        #   a page (docs/UNSUPPORTED.md). A page break is inserted between the
        #   children of a block, so such a space stays in one piece, and the
        #   block cannot be split by its children. This is not supported: the
        #   block is placed whole, moves to a new page and is reduced with its
        #   content to fit it (hasEdgeTallerThan and _parseNode in pages.js).
        #   The user is told, with the page of the block.
        #   Before, the space was split between pages, and the content after
        #   it went past the bottom of a page.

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

    def test_01(self):
        self.helper.open_case(path_to_this_test_file_folder, '01_padding_top')
        self.assert_reduced_on_own_page()

    def test_02(self):
        self.helper.open_case(path_to_this_test_file_folder, '02_padding_bottom')
        self.assert_reduced_on_own_page()

    def test_03(self):
        self.helper.open_case(path_to_this_test_file_folder, '03_border_top')
        self.assert_reduced_on_own_page()

    def test_04(self):
        #   A padding that fits on a page: the block is laid out as usual.
        self.helper.open_case(path_to_this_test_file_folder, '04_padding_fits')
        self.helper.assert_element_on_the_page(BLOCK, 2)
        kinds = [i['kind'] for i in self.get_issues()]
        assert 'oversizedEdgeMitigated' not in kinds, kinds
        assert 'wholeElementReduced' not in kinds, kinds
        assert 'pageOverflow' not in kinds, kinds

    def test_05(self):
        #   A chain of headings moves with an ordinary block and takes most
        #   of its room: the block is split as usual, not reduced.
        self.helper.open_case(path_to_this_test_file_folder, '05_headings_before')
        kinds = [i['kind'] for i in self.get_issues()]
        assert 'oversizedEdgeMitigated' not in kinds, kinds
        assert 'pageOverflow' not in kinds, kinds
        # * The block is split over three pages at its own size.
        self.helper.assert_element_on_the_page(AFTER, 5)
