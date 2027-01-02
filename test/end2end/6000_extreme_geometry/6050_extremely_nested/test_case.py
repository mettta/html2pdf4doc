import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))
index1_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "index1.html")
)
index2_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "index2.html")
)
index3_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "index3.html")
)
index3_zero_height_start_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "index3_zero_height_start.html")
)
index4_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "index4.html")
)
index5_html_file_url = (
    "file:///" + os.path.join(path_to_this_test_file_folder, "index5.html")
)

admonitionTitle = '//*[@data-testid="admonitionTitle"]'
test_element1 = '//*[@data-testid="testPointParent1"]'
point_inside_p2 = '//*[@data-testid="point-inside-p2"]'
parent2 = '//*[@data-testid="parent-2"]'
parent3 = '//*[@data-testid="parent-3"]'
p1 = '//*[@data-testid="p1"]'
p2 = '//*[@data-testid="p2"]'
p9last = '//*[@data-testid="p9_last"]'
p10 = '//*[@data-testid="p10"]'
neutral = '//html2pdf4doc-neutral' # [@html2pdf4doc-page-start="5"]


# findBetterPageStart
#   The tests in this group lay out documents in which many wrappers stand one
#   inside another, with large margins between them, on small pages. Often a
#   break cannot be moved to a better place for the meaning there. The tests
#   fix where the wrappers and the end of the document go.


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    def test_001(self):
        helper = Helper(self)
        helper.do_open(index1_html_file_url)

        self.helper.assert_document_has_pages(5)
        self.helper.assert_element_starts_page(test_element1, 2)
        self.helper.assert_element_on_the_page(test_element1, 2)
        self.helper.assert_element_on_the_page(point_inside_p2, 3)

    def test_002(self):
        helper = Helper(self)
        helper.do_open(index2_html_file_url)

        self.helper.assert_document_has_pages(7)
        self.helper.assert_element_starts_page(test_element1, 2)
        self.helper.assert_element_on_the_page(test_element1, 2)
        self.helper.assert_element_on_the_page(parent2, 2)
        self.helper.assert_element_on_the_page(parent3, 3)
        self.helper.assert_element_starts_page(neutral, 5)
        self.helper.assert_element_on_the_page(p9last, 5)

    def test_003(self):
        helper = Helper(self)
        helper.do_open(index3_html_file_url)

        self.helper.assert_document_has_pages(6)
        self.helper.assert_element_on_the_page(parent2, 1)
        self.helper.assert_element_on_the_page(parent3, 2)
        self.helper.assert_element_starts_page(parent3, 2)
        self.helper.assert_element_on_the_page(p1, 2)
        self.helper.assert_element_on_the_page(p2, 2)
        self.helper.assert_element_on_the_page(p9last, 4)
        self.helper.assert_element_starts_page(neutral, 4)

    def test_003_zero_height_start(self):
        # Same as test_003, but an empty DIV without height starts the content.
        # Before the fix, the page break climbed to the outer wrapper
        # after the empty DIV: page 1 held only the empty DIV, and the
        # wrapper overflowed page 2.
        helper = Helper(self)
        helper.do_open(index3_zero_height_start_html_file_url)

        self.helper.assert_document_has_pages(6)
        self.helper.assert_element_on_the_page(parent2, 1)
        self.helper.assert_element_on_the_page(parent3, 2)
        self.helper.assert_element_starts_page(parent3, 2)
        self.helper.assert_element_on_the_page(p1, 2)
        self.helper.assert_element_on_the_page(p2, 2)
        self.helper.assert_element_on_the_page(p9last, 4)
        self.helper.assert_element_starts_page(neutral, 4)

    # * Empty wrappers with large margins take much of each page, and the page
    # * is 300px. The title is a no-hanging H3. The paragraph after it (p1) is
    # * no-hanging too: its bold element holds all its text. The next
    # * paragraph (p2) is long.
    # *
    # * Page 1 holds the tops of the outer wrappers. Page 2 holds the tops of
    # * the inner wrappers (parent3 starts it) and the title. p1 fits under
    # * the title, but it must not end a page and p2 does not start there, so
    # * p1 goes on. The title cannot go with it: it already starts the content
    # * of page 2 and would meet the same on page 3. So the chain is broken
    # * above its last element, and the title stays alone on page 2
    # * (docs/KEEP_TOGETHER.md). p1 and p2 start on page 3. The bottoms of the
    # * wrappers take pages 4 and 5, and the plain paragraphs after them
    # * (p9_last, p10) start on page 6. There are 9 pages.
    def test_004(self):
        helper = Helper(self)
        helper.do_open(index4_html_file_url)

        self.helper.assert_document_has_pages(9)
        self.helper.assert_element_on_the_page(parent2, 1)
        self.helper.assert_element_on_the_page(parent3, 2)
        self.helper.assert_element_starts_page(parent3, 2)
        self.helper.assert_element_on_the_page(p1, 3)
        self.helper.assert_element_starts_page(p1, 3)
        self.helper.assert_element_on_the_page(p2, 3)
        # 1-st break by neutral service element (in tail at the end):
        self.helper.assert_element_starts_page('//html2pdf4doc-neutral', 5, 1)
        self.helper.assert_element_on_the_page(p9last, 6)
        self.helper.assert_element_on_the_page(p10, 6)

    def test_005(self):
        helper = Helper(self)
        helper.do_open(index5_html_file_url)

        self.helper.assert_document_has_pages(9)
        self.helper.assert_element_on_the_page(parent2, 1)
        self.helper.assert_element_on_the_page(parent3, 2)
        self.helper.assert_element_starts_page(parent3, 2)
        self.helper.assert_element_starts_page(admonitionTitle, 3)
        self.helper.assert_element_on_the_page(p1, 3)
        self.helper.assert_element_on_the_page(p2, 3)
        # 1-st break by neutral service element (in tail at the end):
        self.helper.assert_element_starts_page('//html2pdf4doc-neutral', 5, 1)
        # 2-st break by neutral service element (in tail at the end):
        self.helper.assert_element_starts_page('//html2pdf4doc-neutral', 6, 2)
        self.helper.assert_element_on_the_page(p9last, 6)
        self.helper.assert_element_on_the_page(p10, 6)
