import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check the space under
        #   the THEAD of a part of a table that starts with a piece of a cut
        #   row. A cut takes away the top padding of the cells of the piece,
        #   and the part gives it back under the THEAD, so the piece starts
        #   under the THEAD as the row does at its start.
        #   The heights are set by the fixtures (a THEAD of 20px, lines of
        #   20px, cells with a top padding of 10px).
        #   Case 04 is case 01 with a caption above the THEAD.
        #   Cases 01, 02 and 04 fail on the build before the space was added
        #   (80d9d3df). Case 03 is the other side of case 01, and it is laid
        #   out the same on that build: a table without a THEAD gets no
        #   space.
        #   The cases are made by test/end2end/generators/gen_table_thead_space.py.

    def get_gaps(self):
        # * For each part of the table: from the bottom of the line of the
        # * THEAD (or from the top of the part, without a THEAD) to the top
        # * of the first line of the cell, in px. The space under the THEAD
        # * is a row inside the THEAD, so the line of the THEAD is its first
        # * row.
        return self.execute_script('''
            return [...document.querySelectorAll('html2pdf4doc-content-flow [data-testid="table"]')].map(part => {
              const above = part.tHead
                ? part.tHead.rows[0].getBoundingClientRect().bottom
                : part.getBoundingClientRect().top;
              const line = part.querySelector('[data-testid^="p"]');
              return Math.round((line.getBoundingClientRect().top - above) * 10) / 10;
            });
        ''')

    def test_01(self):
        # * Collapsed borders: each piece starts 10px under the THEAD, as
        # * the row does on page 1.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        assert self.get_gaps() == [10, 10, 10]

    def test_02(self):
        # * Separate borders: each piece starts 14px under the THEAD (the
        # * spacing of 4px and the padding of 10px), as the row does on
        # * page 1.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        gaps = self.get_gaps()
        assert len(gaps) >= 3
        assert gaps == [14] * len(gaps)

    def test_03(self):
        # * No THEAD: the pieces start at the top of their parts.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        assert self.get_gaps() == [10, 0, 0]

    def test_04(self):
        # * With a caption: each piece starts 10px under the THEAD, as in
        # * case 01.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        gaps = self.get_gaps()
        assert len(gaps) >= 3
        assert gaps == [10] * len(gaps)
