import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))


def tid(name):
    return f'//*[@data-testid="{name}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check grid rows whose
        #   cells have margins. The margins of grid items do not collapse:
        #   a row ends below the bottom margin of its cells and starts above
        #   their top margin. A part of the grid must hold its rows with the
        #   margins. Measured by the borders of the cells, a row looks lower
        #   than it is, stays in a window it does not fit, and the part goes
        #   past the bottom of the page.
        #   With data-console-assert, a part that goes past the bottom of a
        #   page fails the test ("Page overflow detected").
        #   The cases are made by test/end2end/generators/gen_grid_cell_margins.py.

    def _check(self, case):
        self.helper.open_case(path_to_this_test_file_folder, case)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(5)
        self.helper.assert_printed_pages(5)
        self.helper.assert_element_on_the_page(tid('label-1'), 1)
        self.helper.assert_element_on_the_page(tid('label-12'), 5)

    def test_01(self):
        # * Every cell has a bottom margin.
        self._check('01')

    def test_02(self):
        # * Every cell has a top margin.
        self._check('02')

    def test_03(self):
        # * Only the texts have a bottom margin. With these heights no part
        # * ends on a whole row, so the parts were right before the margins
        # * were measured too; the case guards rows where only some cells
        # * have margins.
        self._check('03')

    def test_04(self):
        # * A cell whose content is reduced as a whole (see scaleCellsToHeight),
        # * with margins: the row is taller than a page by less than the
        # * margins. The margins were not counted in the height of the
        # * content, so it was not reduced, and the grid went past the bottom
        # * of page 2.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        self.helper.assert_element_on_the_page(tid('label'), 2)
        self.helper.assert_element_on_the_page(tid('after'), 3)
        issues = self.execute_script('return HTML2PDF4DOC.getLayoutIssues()')
        assert issues == [], issues
