import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

intro = '//*[@data-testid="intro"]'
section = '//*[@data-testid="section"]'

test_element11 = '//*[@data-testid="testPoint11"]'
test_element12 = '//*[@data-testid="testPoint12"]'
test_element21 = '//*[@data-testid="testPoint21"]'
test_element22 = '//*[@data-testid="testPoint22"]'
test_element30 = '//*[@data-testid="testPoint30"]'
test_element41 = '//*[@data-testid="testPoint41"]'
test_element42 = '//*[@data-testid="testPoint42"]'
test_element50 = '//*[@data-testid="testPoint50"]'
test_element60 = '//*[@data-testid="testPoint60"]'
test_element71 = '//*[@data-testid="testPoint71"]'
test_element72 = '//*[@data-testid="testPoint72"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   Several page break rules can resolve to the same element.
        #   They must insert only one page break, so no empty page appears.

    def test_nested(self):
        # "section h2": the H2 climbs to its SECTION parent.
        self.helper.open_case(path_to_this_test_file_folder, 'nested')
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(intro, 1)
        self.helper.assert_element_on_the_page(section, 2)

    def test_before_and_forced(self):
        # The same element matches a "before" and a forced selector.
        self.helper.open_case(path_to_this_test_file_folder, 'before_and_forced')
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(intro, 1)
        self.helper.assert_element_on_the_page(section, 2)

    def test_selector_order(self):
        # The element that starts the content is not the first match in
        # the list, because the matches are grouped by selector.
        self.helper.open_case(path_to_this_test_file_folder, 'selector_order')
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(intro, 1)
        self.helper.assert_element_on_the_page(section, 2)

    # 071_pagebreak
    def test_after_before_and_forced(self):
        self.helper.open_case(path_to_this_test_file_folder, 'after_before_and_forced')

        self.helper.assert_document_has_pages(7)
        # first "before" is the first in content flow
        # so it shouldn't trigger and create a blank page
        self.helper.assert_element_on_the_page(test_element11, 1)

        # counter "after" and "before" create only 1 page break
        self.helper.assert_element_on_the_page(test_element12, 1)
        self.helper.assert_element_on_the_page(test_element21, 2)
        self.helper.assert_element_on_the_page(test_element22, 2)
        self.helper.assert_element_on_the_page(test_element30, 3)
        self.helper.assert_element_on_the_page(test_element41, 4)
        self.helper.assert_element_on_the_page(test_element42, 4)
        self.helper.assert_element_on_the_page(test_element50, 5)

        # "forced" always creates a new page
        self.helper.assert_element_on_the_page(test_element60, 6)
        self.helper.assert_element_on_the_page(test_element71, 7)

        # last "after" is the last in content flow,
        # so it shouldn't trigger and create a blank page
        self.helper.assert_element_on_the_page(test_element72, 7)

    def test_invisible_before_first_child(self):
        self.helper.open_case(path_to_this_test_file_folder, 'invisible_before_first_child')
        # Before the page start trigger, there is an invisible element that
        # should not prevent climbing up the “first children” and assigning
        # the outermost wrapper as the best candidate for page break.
        self.helper.assert_document_has_pages(1)

    def test_after_last_with_script(self):
        self.helper.open_case(path_to_this_test_file_folder, 'after_last_with_script')
        # After the last "after" element, there are an invisible element
        # and a SCRIPT. They do not take part in the flow, so the last
        # "after" element must not create an empty page.
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_on_the_page(test_element11, 1)
        self.helper.assert_element_on_the_page(test_element12, 1)

    def test_after_script_before(self):
        self.helper.open_case(path_to_this_test_file_folder, 'after_script_before')
        # A SCRIPT and an invisible element between "after" and "before"
        # must not produce a second page break and an empty page.
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(test_element11, 1)
        self.helper.assert_element_on_the_page(test_element21, 2)
