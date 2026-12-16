import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

case1_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "case1.html")
)
case2_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "case2.html")
)
case3_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "case3.html")
)
case4_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "case4.html")
)
case5_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "case5.html")
)
case6_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "case6.html")
)
case10_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "case10.html")
)
case11_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "case11.html")
)
case12_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "case12.html")
)
case13_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "case13.html")
)
case14_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "case14.html")
)
case20_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "case20.html")
)

case21_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "case21.html")
)
case22_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "case22.html")
)
case23_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "case23.html")
)
case24_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "case24.html")
)


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    def test_1(self):
        # 3 pages
        # The first red row of the table fits entirely on the first page.
        # The second green row begins on the second page,
        # but due to service break labels it doesn’t fit completely,
        # so its two green content lines are moved to the final third page,
        # where they appear together with the last blue row, which fits entirely.
        self.helper.do_open(case1_html_file_url)
        self.helper.assert_document_has_pages(3)
        # 1
        self.helper.assert_element_on_the_page('//*[@data-testid="R0"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="R11"]', 1)
        # 2
        self.helper.assert_element_on_the_page('//*[@data-testid="G_0"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="G_7"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="G0"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="G11"]', 2)
        # 3
        self.helper.assert_element_on_the_page('//*[@data-testid="B_0"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="B_3"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="B0"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="B5"]', 3)

    def test_2(self):
        # 3 pages: the cut edges of the cells have no border and no padding,
        # so each part of a cut row holds one more line than with them.
        self.helper.do_open(case2_html_file_url)
        self.helper.assert_document_has_pages(3)
        # 1
        self.helper.assert_element_on_the_page('//*[@data-testid="R0"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="R3"]', 1)
        # 2
        self.helper.assert_element_on_the_page('//*[@data-testid="R4"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="R11"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="G0"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="G3"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="G_0"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="G_3"]', 2)
        # 3
        self.helper.assert_element_on_the_page('//*[@data-testid="G4"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="G11"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="G_4"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="G_7"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="B0"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="B5"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="B_0"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="B_3"]', 3)

    def test_3(self):
        # 3 pages; a part of a cut row holds one more line than with the
        # border and padding of the cells at the cut (see test_2).
        self.helper.do_open(case3_html_file_url)
        self.helper.assert_document_has_pages(3)
        # 1
        self.helper.assert_element_on_the_page('//*[@data-testid="R0"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="R8"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="R_0"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="R_6"]', 1)
        # 2
        self.helper.assert_element_on_the_page('//*[@data-testid="R9"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="R11"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="G0"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="G8"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="G_0"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="G_7"]', 2)
        # 3
        self.helper.assert_element_on_the_page('//*[@data-testid="G9"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="G11"]', 3)

        self.helper.assert_element_on_the_page('//*[@data-testid="B_0"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="B_3"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="B0"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="B5"]', 3)

    def test_4(self):
        # 4 pages
        # The second row contains a large unbreakable object.
        # It is expected that it will be transformed, and the second row
        # will occupy the entire second page, the rest of the rows
        # will be distributed as in the base variant.
        self.helper.do_open(case4_html_file_url)
        self.helper.assert_document_has_pages(4)
        # 1
        self.helper.assert_element_on_the_page('//*[@data-testid="R0"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="R11"]', 1)
        # 2
        self.helper.assert_element_on_the_page('//*[@data-testid="box"]', 2)
        # 3
        self.helper.assert_element_on_the_page('//*[@data-testid="G0"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="G11"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="G_0"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="G_7"]', 3)
        # 4
        self.helper.assert_element_on_the_page('//*[@data-testid="B0"]', 4)
        self.helper.assert_element_on_the_page('//*[@data-testid="B5"]', 4)

    def test_5(self):
        # 4 pages
        # The service element moves the beginning of the table downwards.
        # The first row has a large unbreakable object taller than a page.
        # More than half of a page is left under the service element, so the
        # object is reduced into that space and the table starts on page 1:
        # on a new page the object would be reduced to the page in any case,
        # and moving it on would leave the space on page 1 empty.
        # Case 04 in 2340_table_grid_row_first_block has less than half of a page left,
        # and there the row moves on and the object takes a whole page.
        self.helper.do_open(case5_html_file_url)
        self.helper.assert_document_has_pages(4)
        # 1
        self.helper.assert_element_on_the_page('//*[@data-testid="pusher"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="box"]', 1)
        # 2
        self.helper.assert_element_on_the_page('//*[@data-testid="R0"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="R11"]', 2)
        # 3
        self.helper.assert_element_on_the_page('//*[@data-testid="G0"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="G11"]', 3)
        # 4
        self.helper.assert_element_on_the_page('//*[@data-testid="B0"]', 4)
        self.helper.assert_element_on_the_page('//*[@data-testid="B5"]', 4)

    def test_6(self):
        # 1 page
        # The first row leaves a blank space on the 1st page, more than half
        # of a page. The second row contains a large unbreakable object
        # taller than a page. It is reduced into the space left on page 1
        # instead of moving on and leaving that space empty.
        # The table has one part and no signposts, so the box takes all
        # the room left on page 1, with the room a bottom signpost would
        # take, and the closer goes to page 2.
        self.helper.do_open(case6_html_file_url)
        self.helper.assert_document_has_pages(2)
        # 1
        self.helper.assert_element_on_the_page('//*[@data-testid="B0"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="B5"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="box"]', 1)
        # 2
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 2)

    # TODO: Not implemented: #unbreakableOversized
        # on the first and last row of the table the element will be scaled
        # with a smaller coefficient than in the middle (due to break service
        # labels - there are probably none at the beginning and end).

    def test_10(self):
        # 3 pages.

        # Case on the 1st page:
        # * Accurate height budget calculation.
        # if (filler's height = 99px [Chrome] / 98px [FF])
        # => 1st page has 5 lines
        # else if (filler's height +2px [Chrome] / +1px [FF]) -> 4 lines on 1st page
        # * use 98 in the test

        # Case on the last (3rd) page:
        # * Without a closing label in the last part.
        # The label “(table continues on the next page)” does not appear on the
        # last part of the table and is not included in the budget calculations.
        # Therefore, the last blue row B5 will not be moved to the 4th page,
        # but will occupy this place at the end of the 3rd page.

        self.helper.do_open(case10_html_file_url)
        self.helper.assert_document_has_pages(3)
        # 1
        self.helper.assert_element_on_the_page('//*[@data-testid="R_0"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="R_4"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="R0"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="R4"]', 1)
        # 2
        self.helper.assert_element_on_the_page('//*[@data-testid="R_5"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="R5"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="G4"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="G_4"]', 2)
        # 3
        self.helper.assert_element_on_the_page('//*[@data-testid="G_5"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="G5"]', 3)
        # The last line B5 is here:
        self.helper.assert_element_on_the_page('//*[@data-testid="B5"]', 3)

    def test_11(self):
        # 3 pages.
        self.helper.do_open(case11_html_file_url)
        self.helper.assert_document_has_pages(3)
        # 3
        self.helper.assert_element_on_the_page('//*[@data-testid="G_5"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="G5"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="B4"]', 3)
        # The last TR "A" (1 line) is here:
        self.helper.assert_element_on_the_page('//*[@data-testid="A_0"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="A0"]', 3)

    def test_12(self):
        # 4 pages.
        self.helper.do_open(case12_html_file_url)
        self.helper.assert_document_has_pages(4)
        # 3
        self.helper.assert_element_on_the_page('//*[@data-testid="G_5"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="G5"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="B4"]', 3)
        # 4
        # The last TR "A" (4 lines) is here in its entirety:
        self.helper.assert_element_on_the_page('//*[@data-testid="A_0"]', 4)
        self.helper.assert_element_on_the_page('//*[@data-testid="A0"]', 4)
        self.helper.assert_element_on_the_page('//*[@data-testid="A3"]', 4)

    def test_13(self):
        # 3 pages.
        self.helper.do_open(case13_html_file_url)
        self.helper.assert_document_has_pages(1)
        # 3
        self.helper.assert_element_on_the_page('//*[@data-testid="R16"]', 1)

    def test_14(self):
        # 3 pages.
        self.helper.do_open(case14_html_file_url)
        self.helper.assert_document_has_pages(3)
        # 2: the last line of the page.
        self.helper.assert_element_on_the_page('//*[@data-testid="R26"]', 2)
        # 3
        self.helper.assert_element_on_the_page('//*[@data-testid="R27"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="R39"]', 3)

    def test_20(self):
        # 2 pages.
        self.helper.do_open(case20_html_file_url)
        self.helper.assert_document_has_pages(2)
        # Element with text '(table continued)' is on the 2nd page:
        self.helper.assert_text_on_the_page('(table continued)', 2)

    def test_21(self):
        # * STYLE and INPUT type=hidden directly inside TABLE.
        # * Before the fix, getTableEntries spread these elements
        # * and threw "TypeError: t is not iterable".
        self.helper.do_open(case21_html_file_url)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        self.helper.assert_element_on_the_page('//*[@data-testid="row-1"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="row-40"]', 3)


    def test_22(self):
        # * After the split, a CSS rule makes the last row of every
        # * non-final part 20px taller, so the part and its bottom signpost
        # * no longer fit on the page. This stands for any difference between
        # * the split and the page layout, such as other fonts.
        # * Before the fix, each bottom signpost moved to a page of its own,
        # * and the document had 7 pages. Now the part is drawn a little
        # * smaller, and the signpost stays under it on the same page.
        self.helper.do_open(case22_html_file_url)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(4)
        self.helper.assert_element_on_the_page('//*[@data-testid="row-1"]', 1)
        self.helper.assert_text_on_the_page('(table continues on the next page)', 1, element_order=1)
        self.helper.assert_text_on_the_page('(table continues on the next page)', 2, element_order=2)
        self.helper.assert_text_on_the_page('(table continues on the next page)', 3, element_order=3)
        self.helper.assert_element_on_the_page('//*[@data-testid="row-40"]', 4)

    def test_23(self):
        # * The second row is cut into parts sized for a full page,
        # * and each part takes its own page. Each part ends a little above
        # * the bottom of its page, because the slicer keeps space for
        # * the padding that the cut removes.
        # * A part that does not fit in the space left on a page moves
        # * to the next page and is not cut again: two parts of the same row
        # * on one page would show a row border through the text.
        self.helper.do_open(case23_html_file_url)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(5)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="block"]', 2)
        # 3 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-8"]', 3)
        # 4 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-9"]', 4)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-16"]', 4)
        # 5 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-17"]', 5)
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 5)

    def test_24(self):
        # * Under the block, page 2 has space for the first paragraph,
        # * but not for its bottom margin. The cut removes the bottom margin
        # * of the last element of a part, so the paragraph stays on page 2.
        self.helper.do_open(case24_html_file_url)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(4)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="block"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-1"]', 2)
        # 3 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-2"]', 3)
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-13"]', 3)
        # 4 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="chunk-14"]', 4)
        self.helper.assert_element_on_the_page('//*[@data-testid="closer"]', 4)
