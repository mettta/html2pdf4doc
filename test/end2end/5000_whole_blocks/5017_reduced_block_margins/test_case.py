import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check that a reduced
        #   block keeps the spaces above and below it as they were, and is
        #   drawn inside the room it was reduced into. A reduced block
        #   stands in a wrapper of its reduced height, and the wrapper keeps
        #   the spaces that the margins of the block gave (see
        #   wrapReducedElement in src/node/modules/fitters.js).
        #   Cases 01-02 are in the flow of the page, 03-04 in a table cell:
        #   the block is reduced by different code there. In 01 and 03 the
        #   paragraph above the block has a bottom margin too, in 02 and 04
        #   it has none.
        #   Cases 05-06 give the block a bottom margin: at the end of a table
        #   cell, the space below the block stays (05); at the end of a page
        #   in the flow, the margin takes no room, and the block is not
        #   reduced for it (06). Both fail on the build before the wrapper
        #   kept the space below the block.
        #   Cases 06-09 check that the margins the wrapper gets from the
        #   block are taken away at the edges, as for any element: at the
        #   end of a page (06), at the start and the end of a page (07), at
        #   a cut below the block in a table row (08), and at cuts above and
        #   below it (09). Where the wrapper is not at an edge, its margin
        #   stays (08, above the block). These cases pass on the older
        #   builds too: they keep the wrapper among the elements whose
        #   margins are taken away at an edge.
        #   Cases 10-12 reduce media with a top margin of its own: an inline
        #   SVG, an image and a block formula. The SVG and the formula stand
        #   in a wrapper of the library, and 10 and 12 fail on the build where
        #   that wrapper did not take their margins.
        #   The cases are made by test/end2end/generators/gen_reduced_block_margins.py.

    def get_block(self):
        # * The space above the drawn block, and how far the drawn block
        # * goes below its wrapper, in px.
        return self.execute_script('''
            const flow = document.querySelector('html2pdf4doc-content-flow');
            const block = flow.querySelector('[data-testid="block"]');
            const above = flow.querySelector('[data-testid="above"]').getBoundingClientRect();
            const drawn = block.getBoundingClientRect();
            // * An SVG or a formula is reduced with the wrapper around it.
            const reduced = block.style.transform ? block : block.parentElement;
            const wrapper = reduced.parentElement.getBoundingClientRect();
            return {
              reduced: Boolean(reduced.style.transform),
              space: Math.round((drawn.top - above.bottom) * 10) / 10,
              pastWrapper: Math.round((drawn.bottom - wrapper.bottom) * 10) / 10,
            };
        ''')

    def get_wrapper_margins(self):
        # * The top and bottom margins of the wrapper of the reduced block,
        # * as the browser lays them out, in px.
        return self.execute_script('''
            const block = document.querySelector('html2pdf4doc-content-flow [data-testid="block"]');
            const style = getComputedStyle(block.parentElement);
            return [parseFloat(style.marginTop), parseFloat(style.marginBottom)];
        ''')

    def check_case(self, name):
        self.helper.open_case(path_to_this_test_file_folder, name)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="block"]', 1)
        block = self.get_block()
        assert block['reduced'], block
        assert block['space'] == 8, block
        assert block['pastWrapper'] <= 0, block

    def test_01(self):
        # * In the flow, both margins: they collapse into 8px.
        self.check_case('01')

    def test_02(self):
        # * In the flow, only the top margin of the block.
        self.check_case('02')

    def test_03(self):
        # * In a table cell, both margins.
        self.check_case('03')

    def test_04(self):
        # * In a table cell, only the top margin of the block.
        self.check_case('04')

    def test_05(self):
        # * At the end of a table cell: the cell ends 20px below the drawn
        # * block (its bottom margin), as the reduction planned, and the next
        # * row moves to page 2.
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="block"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="next-row"]', 2)
        below = self.execute_script('''
            const flow = document.querySelector('html2pdf4doc-content-flow');
            const block = flow.querySelector('[data-testid="block"]');
            const cell = flow.querySelector('[data-testid="cell"]');
            return Math.round((cell.getBoundingClientRect().bottom
              - block.getBoundingClientRect().bottom) * 10) / 10;
        ''')
        assert below == 20, below

    def test_06(self):
        # * In the flow, at the end of page 1: the block is reduced only by
        # * the 30px it goes past the page, to 270px.
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="block"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="after"]', 2)
        assert self.get_block()['reduced']
        self.helper.assert_element_height_between('//*[@data-testid="block"]', 269.5, 270.5)
        # * The wrapper ends page 1: no bottom margin there.
        assert self.get_wrapper_margins()[1] == 0

    def test_07(self):
        # * In the flow, the block moves to page 2 and is reduced to the
        # * whole page: its wrapper starts and ends the page, with no margins.
        self.helper.open_case(path_to_this_test_file_folder, '07')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="block"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="after"]', 3)
        assert self.get_block()['reduced']
        assert self.get_wrapper_margins() == [0, 0]

    def test_08(self):
        # * In a table cell, the block ends the first part of the row: its
        # * wrapper has no bottom margin at the cut, and keeps its top margin
        # * inside the cell.
        self.helper.open_case(path_to_this_test_file_folder, '08')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="block"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="after"]', 2)
        assert self.get_block()['reduced']
        assert self.get_wrapper_margins() == [8, 0]

    def test_09(self):
        # * In a table cell, the block starts and ends the part of the row on
        # * page 2: its wrapper has no margins at the cuts.
        self.helper.open_case(path_to_this_test_file_folder, '09')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="above"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="block"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="after"]', 3)
        assert self.get_block()['reduced']
        assert self.get_wrapper_margins() == [0, 0]

    def check_media_on_first_page(self, name):
        self.helper.open_case(path_to_this_test_file_folder, name)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page('//*[@data-testid="after"]', 2)
        block = self.get_block()
        assert block['reduced'], block
        assert abs(block['space'] - 100) <= 1, block
        assert block['pastWrapper'] <= 0.5, block

    def test_10(self):
        # * An inline SVG: the space above it is its margin of 100px, which
        # * collapses with the 8px of the paragraph.
        self.check_media_on_first_page('10')

    def test_11(self):
        # * An image is placed as the SVG is.
        self.check_media_on_first_page('11')

    def test_12(self):
        # * A block formula moves to page 2 and is drawn inside it.
        self.helper.open_case(path_to_this_test_file_folder, '12')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        self.helper.assert_element_on_the_page('//*[@data-testid="after"]', 3)
        block = self.get_block()
        assert block['reduced'], block
        assert block['pastWrapper'] <= 0.5, block
