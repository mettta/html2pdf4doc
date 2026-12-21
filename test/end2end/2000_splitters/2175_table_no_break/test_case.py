import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

#   The purpose of this group of tests is to check the no-break rows of
#   a table: a TR that the user does not allow to split is not cut. It moves
#   to the next page whole, and it is reduced there only when it is taller
#   than a page, as a no-break cell is.
#   All cases fail on the build where a no-break TR was cut as any other.
#   The cases are made by test/end2end/generators/gen_table_no_break.py.

SUMMARIZE_ISSUE = "i => ({ kind: i.kind, testId: i.elementTestId, page: i.page })"


def tid(name):
    return f'//*[@data-testid="{name}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    def assert_no_overflow(self):
        issues = self.execute_script(f'return HTML2PDF4DOC.getLayoutIssues().map({SUMMARIZE_ISSUE})')
        assert not [i for i in issues if i['kind'] == 'pageOverflow'], issues

    def test_01(self):
        # * Taller than a page: whole on page 2, reduced to the page.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('r2'), 1)
        self.helper.assert_element_on_the_page(tid('p1'), 2)
        self.helper.assert_element_on_the_page(tid('p40'), 2)
        # * The height is the drawn one, with the transform of the reduced
        # * content.
        self.helper.assert_element_height_between(tid('r3'), 0, 500.5)
        self.assert_no_overflow()

    def test_02(self):
        # * Fits on a page: whole on page 2, not reduced.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('r10'), 1)
        self.helper.assert_element_on_the_page(tid('p1'), 2)
        self.helper.assert_element_on_the_page(tid('p15'), 2)
        self.helper.assert_element_height_between(tid('r11'), 299.5, 300.5)
        self.assert_no_overflow()

    def test_03(self):
        # * Before the TFOOT: not cut for it, moved with it.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('r10'), 1)
        self.helper.assert_element_on_the_page(tid('p1'), 2)
        self.helper.assert_element_on_the_page(tid('p15'), 2)
        self.helper.assert_element_on_the_page(tid('foot'), 2)
        self.assert_no_overflow()
