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

        #   The purpose of this group of tests is to check the room a cut
        #   row of a table or grid has in each part, and that each piece of
        #   a cut row stands in its own part, on its own page.
        #   Each case shows one property with the least content: the
        #   heights are set by the fixtures (one-word lines of 20px, blocks
        #   of a set height), so the numbers in the comments of the cases
        #   are exact. Most cases sit near the edge where the result changes.
        #   The fixtures say what each case checks, and what happened before
        #   the code gave this property. They are made by
        #   test/end2end/generators/gen_table_grid_row_part_room.py.
        #   Cases 01-06 fail on the build before the commit that gives their
        #   rule. Case 07 is the other side of case 03, and it is laid out
        #   the same on the older builds: it keeps the rule that the margins
        #   of content are taken away only at a cut.

    def get_cut_marks(self, *names):
        # * The cut classes on the elements with these test ids.
        return self.execute_script('''
            const flow = document.querySelector('html2pdf4doc-content-flow');
            return arguments[0].map(name => {
              const el = flow.querySelector(`[data-testid="${name}"]`);
              return [name, [...el.classList].filter(c => c.includes('cut'))];
            });
        ''', list(names))

    def get_last_table_part(self):
        # * Whether the last row of the last part of the table is open at its
        # * bottom, as a row that is cut there.
        return self.execute_script('''
            const parts = [...document.querySelectorAll('html2pdf4doc-content-flow table')];
            const row = [...parts.at(-1).querySelectorAll(':scope > tbody > tr')].at(-1);
            const open = el => el.classList.contains('html2pdf4doc-clean-bottom-cut');
            return { parts: parts.length, lastRowOpenAtBottom: open(row) || [...row.children].some(open) };
        ''')

    def test_01(self):
        # * The end of the last row fits in the last part, which has no
        # * signpost below it: the row is not cut there.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(tid('p3'), 2)
        self.helper.assert_element_on_the_page(tid('p25'), 2)
        assert self.get_cut_marks('p24', 'p25') == [['p24', []], ['p25', []]]
        assert self.get_last_table_part() == {'parts': 2, 'lastRowOpenAtBottom': False}

    def test_02(self):
        # * The end of the row does not fit uncut: the block after the cut
        # * starts a part of its own on the next page.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('p20'), 2)
        self.helper.assert_element_on_the_page(tid('end-block'), 3)
        self.helper.assert_element_height_between(tid('end-block'), 51.5, 52.5)

    def test_03(self):
        # * In a grid, the piece after the cut starts a new page, though it
        # * would fit under the block: it fits only without its top margin,
        # * which the cut takes away because the piece starts a page. Its
        # * bottom margin is inside the closed cell and stays (see case 07
        # * for a paragraph that is not the last one).
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('block'), 2)
        self.helper.assert_element_height_between(tid('block'), 455.5, 456.5)
        self.helper.assert_element_on_the_page(tid('chunk-1'), 3)

    def test_04(self):
        # * A table that moves to the next page whole: its only part has
        # * the room of both signposts, and the row of a whole page fits.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(tid('block'), 2)
        self.helper.assert_element_height_between(tid('block'), 299.5, 300.5)
        self.helper.assert_element_on_the_page(tid('p10'), 2)

    def test_05(self):
        # * The row before the TFOOT has the room above the TFOOT in the
        # * last part: the end of the row and the TFOOT stay together.
        # * The TFOOT is made shorter than the signpost on purpose: only
        # * then is there any such room (see the fixture).
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(tid('p3'), 2)
        self.helper.assert_element_on_the_page(tid('p25'), 2)
        self.helper.assert_element_height_between(tid('p25'), 19.5, 20.5)
        self.helper.assert_element_on_the_page(tid('tfoot'), 2)

    def test_06(self):
        # * A row fits by its own bottom: the border-spacing below it is
        # * counted once, and the row fits to the pixel.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('row-3'), 1)
        self.helper.assert_element_height_between(tid('block-3'), 99.5, 100.5)
        self.helper.assert_element_on_the_page(tid('row-4'), 2)

    def test_07(self):
        # * A paragraph that is not the last one in its cell loses its
        # * bottom margin at the cut, and stays under the block (the other
        # * side of case 03).
        self.helper.open_case(path_to_this_test_file_folder, '07')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('block'), 2)
        self.helper.assert_element_height_between(tid('block'), 455.5, 456.5)
        self.helper.assert_element_on_the_page(tid('chunk-1'), 2)
        self.helper.assert_element_on_the_page(tid('chunk-2'), 3)

    def test_08(self):
        # * Case 07 in a table: the paragraph before the cut loses its bottom
        # * margin there, and fits exactly under the block, between the
        # * signposts of its part.
        self.helper.open_case(path_to_this_test_file_folder, '08')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('block'), 2)
        self.helper.assert_element_height_between(tid('block'), 415.5, 416.5)
        self.helper.assert_element_on_the_page(tid('chunk-1'), 2)
        self.helper.assert_element_on_the_page(tid('chunk-2'), 3)
