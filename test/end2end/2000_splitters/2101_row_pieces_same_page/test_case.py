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

        #   The purpose of this group of tests is to check that two pieces
        #   of one cut row do not stay apart in one part of a table: a piece
        #   that fits in the part of the piece before it is joined to it.

    def get_last_part(self):
        # * The rows of the last part of the table and their cut marks.
        return self.execute_script('''
            const parts = [...document.querySelectorAll(
              'html2pdf4doc-content-flow table'
            )];
            const rows = [...parts.at(-1).querySelectorAll(':scope > tbody > tr')];
            const cut = el => el.classList.contains('html2pdf4doc-clean-bottom-cut');
            return {
              parts: parts.length,
              rows: rows.length,
              lastRowOpenAtBottom: cut(rows.at(-1)) || [...rows.at(-1).children].some(cut),
            };
        ''')

    def test_01(self):
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        self.helper.assert_printed_pages(3)
        self.helper.assert_element_on_the_page(tid('p8'), 3)
        self.helper.assert_element_on_the_page(tid('after'), 3)
        assert self.get_last_part() == {'parts': 3, 'rows': 1, 'lastRowOpenAtBottom': False}

    def test_02(self):
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        part = self.get_last_part()
        assert part['lastRowOpenAtBottom'] is False, part

    def test_03(self):
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        self.helper.assert_printed_pages(3)
        self.helper.assert_element_on_the_page(tid('line-1'), 1)
        self.helper.assert_element_on_the_page(tid('line-20'), 2)
        self.helper.assert_element_on_the_page(tid('next-1'), 3)
        self.helper.assert_element_on_the_page(tid('after'), 3)
        assert self.get_last_part()['parts'] == 3
