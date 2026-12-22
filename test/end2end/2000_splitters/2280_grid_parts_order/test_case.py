import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check the order of the
        #   parts of a split grid. The original grid element stays as the
        #   first part, as for a table and a PRE, and the other parts are
        #   copies of it placed after it. Code that keeps a reference to the
        #   grid, such as the start of a page, then still points to the start
        #   of the grid. The first part has a cut only at its bottom, and the
        #   last part only at its top.

    def get_grid_parts(self):
        # * For each part of the grid in the laid out document: whether it is
        # * the grid element from before the layout, whether it holds the
        # * label of row 1, and its cut marks. A grid goes on across a cut,
        # * so the grid of a part is open there (clean cut classes).
        return self.execute_script('''
            return [...document.querySelectorAll(
              'html2pdf4doc-content-flow [data-testid="grid-under-test"]'
            )].map(part => ({
              isOriginal: part === window.gridBeforeLayout,
              hasRow1: Boolean(part.querySelector('[data-testid="label-1"]')),
              topCut: part.classList.contains('html2pdf4doc-clean-top-cut'),
              bottomCut: part.classList.contains('html2pdf4doc-clean-bottom-cut'),
            }));
        ''')

    def test_01(self):
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        parts = self.get_grid_parts()
        assert len(parts) > 2, parts
        first, *middle, last = parts
        assert first == {'isOriginal': True, 'hasRow1': True, 'topCut': False, 'bottomCut': True}
        for part in middle:
            assert part == {'isOriginal': False, 'hasRow1': False, 'topCut': True, 'bottomCut': True}
        assert last == {'isOriginal': False, 'hasRow1': False, 'topCut': True, 'bottomCut': False}
