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

        #   The purpose of this group of tests is to check an element that
        #   moves to the next page whole together with the title before it
        #   (issue #123 of html2pdf4doc_python). The title must not end a page,
        #   so it moves with the element, and the element gets only the room
        #   under the title. A grid or a table must be measured for that room,
        #   not for a whole page: otherwise it is kept whole and goes past the
        #   bottom of the page, and Chrome prints an extra page.
        #   With data-console-assert, a part that goes past the bottom of a
        #   page fails the test ("Page overflow detected").
        #   The cases are made by claude/cases/gen_moves_with_title.py.

    def test_01(self):
        # * A grid of field labels and fields, as a StrictDoc node.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        self.helper.assert_printed_pages(3)
        self.helper.assert_element_on_the_page(tid('title'), 2)
        self.helper.assert_element_on_the_page(tid('uid'), 2)
        self.helper.assert_element_on_the_page(tid('item-1'), 2)
        self.helper.assert_element_on_the_page(tid('item-19'), 3)

    def test_02(self):
        # * A table after a title.
        # * The table moves to page 2 whole, with the title. Its first part
        # * starts the page and has no signpost above it, so it gets the room
        # * of that signpost: row 17 fits there.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        self.helper.assert_printed_pages(3)
        self.helper.assert_element_on_the_page(tid('title'), 2)
        self.helper.assert_element_on_the_page(tid('row-1'), 2)
        self.helper.assert_element_on_the_page(tid('row-17'), 2)
        self.helper.assert_element_on_the_page(tid('row-18'), 3)
        self.helper.assert_element_on_the_page(tid('row-20'), 3)

    def test_03(self):
        # * A long table after a title that stays on page 1: every next part
        # * gets a whole page, not a page less the title.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(4)
        self.helper.assert_element_on_the_page(tid('row-9'), 1)
        self.helper.assert_element_on_the_page(tid('row-10'), 2)
        self.helper.assert_element_on_the_page(tid('row-28'), 3)
        self.helper.assert_element_on_the_page(tid('row-46'), 4)
