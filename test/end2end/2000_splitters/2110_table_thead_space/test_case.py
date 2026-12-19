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
        #   Cases 05 and 06 check the other side: a row that moves to a new
        #   page whole and is cut there starts its part as a whole row, with
        #   the top padding of its cells and no space under the THEAD, so
        #   the padding is counted once in the room of its first piece.
        #   Cases 07-12 check that the space takes its room where the part
        #   has it, once: in the plan of the next pieces of a cut row (07,
        #   08), in the window the rows after the piece are checked against
        #   (09, 10), and in the room of the first piece of a row cut in that
        #   window (11, 12). Each pair is a case where the content fits
        #   exactly and the same case 1px taller.
        #   The cases are made by test/end2end/generators/gen_table_thead_space.py.

    def get_gaps(self):
        # * For each part of the table: from the bottom of the line of the
        # * THEAD (or from the top of the part, without a THEAD) to the top
        # * of the first line of the cell, in px. The space under the THEAD
        # * is a row inside the THEAD, so the line of the THEAD is its first
        # * row. The first line is the first line of the cut row, or the
        # * block it starts with; a part with neither gives None.
        return self.execute_script('''
            return [...document.querySelectorAll('html2pdf4doc-content-flow [data-testid="table"]')].map(part => {
              const above = part.tHead
                ? part.tHead.rows[0].getBoundingClientRect().bottom
                : part.getBoundingClientRect().top;
              const line = part.querySelector('[data-testid="block"], [data-testid^="p"]');
              if (!line) return null;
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

    def lines_on_pages(self, lines):
        # * lines: {line: page} for the lines of the cell of the cut row.
        for line, page in lines.items():
            self.helper.assert_element_on_the_page(f'//*[@data-testid="p{line}"]', page)

    def test_05(self):
        # * A row that starts a new page whole has its top padding once in
        # * the room of its first piece: the block and 6 lines fit exactly.
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="r1"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="block"]', 2)
        self.lines_on_pages({1: 2, 6: 2, 7: 3})
        # * The part on page 2 starts with the whole row: the block stands
        # * 10px under the THEAD, by the padding of the cell only, with no
        # * space. The parts after it start with pieces of the row, and get
        # * the space instead of the padding. The part on page 1 has only r1.
        assert self.get_gaps() == [None, 10, 10, 10]

    def test_06(self):
        # * 1px less room than in case 05: line 6 goes to page 3.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="block"]', 2)
        self.lines_on_pages({5: 2, 6: 3})

    def test_07(self):
        # * The next pieces of a cut row are planned for the room of their
        # * part less the space under the THEAD: 21 lines fit exactly.
        self.helper.open_case(path_to_this_test_file_folder, '07')
        self.helper.assert_html2pdf4doc_success()
        self.lines_on_pages({17: 1, 18: 2, 38: 2, 39: 3})

    def test_08(self):
        # * 1px less room than in case 07: line 38 goes to page 3.
        self.helper.open_case(path_to_this_test_file_folder, '08')
        self.helper.assert_html2pdf4doc_success()
        self.lines_on_pages({18: 2, 37: 2, 38: 3})

    def r2_lines_on_pages(self, lines):
        # * lines: {line: page} for the lines of r2.
        for line, page in lines.items():
            self.helper.assert_element_on_the_page(f'//*[@data-testid="q{line}"]', page)

    def test_09(self):
        # * The row after a piece of a cut row is checked against the window
        # * of its part less the space: r2 fills it exactly, and stays whole.
        self.helper.open_case(path_to_this_test_file_folder, '09')
        self.helper.assert_html2pdf4doc_success()
        self.lines_on_pages({38: 2, 39: 3, 48: 3})
        self.r2_lines_on_pages({1: 3, 10: 3})
        self.helper.assert_element_on_the_page('//*[@data-testid="r3"]', 4)

    def test_10(self):
        # * r2 1px taller than in case 09: it is cut, line 10 goes to page 4.
        self.helper.open_case(path_to_this_test_file_folder, '10')
        self.helper.assert_html2pdf4doc_success()
        self.lines_on_pages({39: 3, 48: 3})
        self.r2_lines_on_pages({1: 3, 9: 3, 10: 4})

    def test_11(self):
        # * A row cut in the window of a part that starts with a piece: the
        # * space is taken from its first piece once, and 10 lines fit.
        self.helper.open_case(path_to_this_test_file_folder, '11')
        self.helper.assert_html2pdf4doc_success()
        self.lines_on_pages({39: 3, 48: 3})
        self.r2_lines_on_pages({1: 3, 10: 3, 11: 4})

    def test_12(self):
        # * 1px less room than in case 11: line 10 of r2 goes to page 4.
        self.helper.open_case(path_to_this_test_file_folder, '12')
        self.helper.assert_html2pdf4doc_success()
        self.r2_lines_on_pages({9: 3, 10: 4})
