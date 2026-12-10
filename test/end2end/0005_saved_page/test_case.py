import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check a page that the
        #   browser saved after the layout ("Save page as", the whole page).
        #   Such a copy holds the result of the layout and the script of the
        #   library. The library must show it as it is: laid out again, it
        #   would take its own pages as the content and break them.
        #   case_saved.html is made from case_source.html by gen_saved_page.py.

    def test_source(self):
        # * The source document has 3 pages.
        self.helper.open_case(path_to_this_test_file_folder, 'source')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)

    def test_saved(self):
        # * The saved copy keeps its 3 pages, with one root of the layout,
        # * and prints 3 pages. The status panel tells that the copy was laid
        # * out before.
        self.helper.open_case(path_to_this_test_file_folder, 'saved')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        assert self.execute_script("return document.querySelectorAll('html2pdf4doc-root').length") == 1
        panel_text = self.execute_script(
            "return document.querySelector('html2pdf4doc-status-panel').shadowRoot.querySelector('.text').textContent"
        )
        assert 'laid out before' in panel_text, panel_text
        self.helper.assert_printed_pages(3)
