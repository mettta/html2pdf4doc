import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

target = '//*[@data-testid="target"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   A shadow host draws its shadow tree, which the layout cannot see or
        #   change. So it is laid out as one piece, like an inline-block: it
        #   moves whole, and it is reduced when it is wider or taller than the
        #   page (see getAtomicType in media.js).

    def wide_issues(self):
        return self.execute_script(
            "return HTML2PDF4DOC.getLayoutIssues()"
            ".filter(i => i.kind === 'contentWiderThanPage').map(i => i.elementTestId)"
        )

    def test_010(self):
        # A shadow tree wider than the page is reduced with its host.
        self.helper.open_case(path_to_this_test_file_folder, '010_wide_content')
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_fits_print_width(target)
        assert self.wide_issues() == [], self.wide_issues()

    def test_020(self):
        # A shadow tree taller than a page: the host moves whole to page 2,
        # after the paragraph, and is reduced to the height of the page.
        self.helper.open_case(path_to_this_test_file_folder, '020_tall_content')
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(target, 2)
        self.helper.assert_element_height_between(target, 0, self.helper.get_print_area_height() + 0.5)
        issues = self.execute_script("return HTML2PDF4DOC.getLayoutIssues().map(i => i.kind)")
        assert 'pageOverflow' not in issues, issues

    def test_030(self):
        # A long article in the slot of a web component is not split by the
        # children in the slot: the host moves whole to page 2 and is reduced
        # to the height of the page (decided, see docs/MEDIA_POLICY.md).
        self.helper.open_case(path_to_this_test_file_folder, '030_slot_long_article')
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(target, 2)
        self.helper.assert_element_height_between(target, 0, self.helper.get_print_area_height() + 0.5)
        issues = self.execute_script("return HTML2PDF4DOC.getLayoutIssues().map(i => i.kind)")
        assert 'pageOverflow' not in issues, issues

    def test_040(self):
        # An SVG or a formula right inside a web component stays in its slot
        # and is drawn, with the styles that the component gives it.
        self.helper.open_case(path_to_this_test_file_folder, '040_slotted_media')
        self.helper.assert_document_has_pages(1)
        for test_id in ('open-named', 'closed-named', 'open-default'):
            icon = f'//*[@data-testid="{test_id}"]'
            self.helper.assert_element_height_between(icon, 59.5, 60.5)
        self.helper.assert_element_height_between('//*[@data-testid="closed-math"]', 10, 60)

    def test_041(self):
        # A slot attribute outside a web component does not keep an SVG or a
        # formula from being reduced to fit a page.
        self.helper.open_case(path_to_this_test_file_folder, '041_slot_attribute_without_host')
        self.helper.assert_element_height_between('//*[@data-testid="svg"]', 400, 500.5)
        self.helper.assert_element_height_between('//*[@data-testid="math"]', 400, 500.5)
        # The same right in the document, where the parent is the content flow
        # of the library, an element with a hyphen in its name.
        self.helper.assert_element_height_between('//*[@data-testid="root-svg"]', 400, 500.5)
        self.helper.assert_element_height_between('//*[@data-testid="root-math"]', 400, 500.5)
        kinds = [i['kind'] for i in self.execute_script("return HTML2PDF4DOC.getLayoutIssues()")]
        assert 'pageOverflow' not in kinds, kinds

    def test_042(self):
        # A block that starts the document and does not fit page 1 with its
        # margin is reduced there: it has no page before it to leave empty.
        self.helper.open_case(path_to_this_test_file_folder, '042_margin_at_document_start')
        self.helper.assert_element_on_the_page('//*[@data-testid="host"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="after"]', 2)
        self.helper.assert_document_has_pages(2)
        kinds = [i['kind'] for i in self.execute_script("return HTML2PDF4DOC.getLayoutIssues()")]
        assert 'pageOverflow' not in kinds, kinds
