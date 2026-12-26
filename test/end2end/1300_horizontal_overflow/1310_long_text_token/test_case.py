import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

target = '//*[@data-testid="target"]'
table = '//*[@data-testid="table"]'
has_overflow = '//*[@data-testid="has_overflow"]'
soft_token = '//html2pdf4doc-soft-token'
soft_token_without_style = '//html2pdf4doc-soft-token[not(@style)]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    def _assert_soft_token_case(self, case_name: str, container_xpath: str):
        self.helper.open_case(path_to_this_test_file_folder, case_name)
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_fits_print_width(container_xpath)
        self.helper.assert_element(soft_token_without_style)
        self.helper.assert_children_present(container_xpath, soft_token)

    def test_010(self):
        # Long token in a plain paragraph.
        self._assert_soft_token_case('010_paragraph', has_overflow)

    def test_020(self):
        # Long token between regular text.
        self._assert_soft_token_case('020_inline_text', target)

    def test_030(self):
        # Long token inside an inline link.
        self._assert_soft_token_case('030_inline_element', target)

    def test_040(self):
        # Long token inside inline code.
        self._assert_soft_token_case('040_inline_code', target)

    def test_050(self):
        # Long token inside a table cell.
        self._assert_soft_token_case('050_table', table)

    def test_060(self):
        # Long token inside a grid cell.
        self._assert_soft_token_case('060_grid_cell', target)

    def test_070(self):
        # Long token inside a flex item.
        self._assert_soft_token_case('070_flex_item', target)

    def test_080(self):
        # Long token inside a nested flow child.
        self._assert_soft_token_case('080_nested_child', target)

    def test_090(self):
        # Adjacent long tokens.
        self._assert_soft_token_case('090_adjacent_tokens', target)

    def test_100(self):
        # Long URL token.
        self._assert_soft_token_case('100_url', target)

    def test_110(self):
        # Long hash-like token.
        self._assert_soft_token_case('110_hash', target)

    def wide_issues(self):
        return self.execute_script(
            "return HTML2PDF4DOC.getLayoutIssues()"
            ".filter(i => i.kind === 'contentWiderThanPage').map(i => i.elementTestId)"
        )

    def test_120(self):
        # A long word in text that does not wrap breaks all the same.
        self._assert_soft_token_case('120_nowrap_token', target)
        assert self.wide_issues() == [], self.wide_issues()

    def test_130(self):
        # Short words in text that does not wrap: nothing to wrap, the text
        # stays wide, and the user is told.
        self.helper.open_case(path_to_this_test_file_folder, '130_nowrap_short_words')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_no_element(soft_token)
        assert self.wide_issues() == ['target'], self.wide_issues()

    def test_140(self):
        # A long word in a paragraph that fits the page is not wrapped.
        self.helper.open_case(path_to_this_test_file_folder, '140_fitting_token')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_no_element(soft_token)

    def test_150(self):
        # A long word in a PRE is not wrapped one by one: the whole PRE is
        # adapted, and the word breaks in it.
        self.helper.open_case(path_to_this_test_file_folder, '150_pre_token')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_no_element(soft_token)
        self.helper.assert_element_fits_print_width(target)
        self.helper.assert_layout_issue_recorded('wideContentAdapted', count=1)

    def test_160(self):
        # A paragraph with long words on several pages is split as usual:
        # its lines with the soft tokens fit the width and the pages.
        self.helper.open_case(path_to_this_test_file_folder, '160_paragraph_on_two_pages')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element(soft_token)
        assert self.helper._get_amount_of_virtual_paper() >= 2
        issues = self.execute_script("return HTML2PDF4DOC.getLayoutIssues().map(i => i.kind)")
        assert issues == [], issues
