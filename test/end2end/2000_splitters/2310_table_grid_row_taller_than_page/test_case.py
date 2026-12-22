import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

closer = '//*[@data-testid="closer"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   A TABLE or GRID row that is taller than a page and cannot be
        #   scaled down, because it has an explicit height.
        #   Before the fix, the paginator re-evaluated the row forever:
        #   the TABLE hung the browser tab, the GRID threw
        #   "[grid.split] loop guard triggered".
        #   Now the row stays in place and overflows its page.
        #   The tests check that the render finishes with all content in
        #   order; they do not fix the page placement of the tall row.

    def test_table_last_row(self):
        self.helper.open_case(path_to_this_test_file_folder, 'table_last_row')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_elements_order('//*[@data-testid="row-1"]', '//*[@data-testid="row-2"]')
        self.helper.assert_elements_order('//*[@data-testid="row-2"]', closer)

    def test_table_first_row(self):
        self.helper.open_case(path_to_this_test_file_folder, 'table_first_row')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_elements_order('//*[@data-testid="row-1"]', '//*[@data-testid="row-2"]')
        self.helper.assert_elements_order('//*[@data-testid="row-2"]', closer)

    def test_grid_row(self):
        self.helper.open_case(path_to_this_test_file_folder, 'grid_row')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="cell-a"]', 1)
        self.helper.assert_elements_order('//*[@data-testid="cell-c"]', closer)

    def test_table_reduced_under_first_row(self):
        # * A row taller than a page that does not start its part: the room
        # * under the short first row of the first part is not smaller than
        # * the room of a new part, so the row is reduced where it stands.
        # * The case is described in its fixture.
        self.helper.open_case(path_to_this_test_file_folder, 'table_reduced_under_first_row')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page('//*[@data-testid="row-1"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="row-2"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="row-3"]', 1)
        self.helper.assert_element_on_the_page(closer, 2)

    def check_kept_row(self, case):
        # * The row stays and goes past the bottom of its page: the user gets
        # * the overflow of that page with its cause, once; the journal has
        # * the cause and the overflow as warnings.
        self.helper.open_case(path_to_this_test_file_folder, case)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_elements_order('//*[@data-testid="row-2"]', '//*[@data-testid="row-3"]')
        self.helper.assert_layout_issue_recorded('rowTallerThanPageKept', text='taller than a page')
        overflows = [i for i in self.helper.get_layout_issues()
                     if [c for c in i['causes'] if c['kind'] == 'rowTallerThanPageKept']]
        assert len(overflows) == 1 and overflows[0]['kind'] == 'pageOverflow', self.helper.get_layout_issues()
        assert len(overflows[0]['causes']) == 1, overflows
        assert not [i for i in self.helper.get_layout_issues() if i['kind'] == 'rowTallerThanPageKept'], \
            'the cause is told inside the overflow of its page, not on its own'

    def test_table_padding_taller_than_page(self):
        self.check_kept_row('table_padding_taller_than_page')

    def test_grid_padding_taller_than_page(self):
        self.check_kept_row('grid_padding_taller_than_page')
