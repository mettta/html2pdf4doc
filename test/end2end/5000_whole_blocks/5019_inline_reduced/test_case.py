import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

TARGET = '//*[@data-testid="target"]'
AFTER = '//*[@data-testid="after"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check that an element
        #   placed whole is reduced also when a transform does not apply to
        #   it: an inline element that is not replaced, such as a custom
        #   element, and a shadow host. Such an element is reduced with zoom
        #   (setReductionScale in fitters.js). With a transform it kept its
        #   full size: its wrapper got the reduced height, and the element
        #   was drawn past it, over the next page. The tests measure the
        #   drawn element itself.

    def assert_no_overflow(self):
        issues = self.execute_script("return HTML2PDF4DOC.getLayoutIssues().map(i => i.kind)")
        assert 'pageOverflow' not in issues, issues

    def assert_reduced_into_space_left(self):
        # * 350px are left on page 1 under the block of 150px.
        self.helper.assert_element_on_the_page(TARGET, 1)
        self.helper.assert_element_height_between(TARGET, 300, 351)
        self.helper.assert_element_on_the_page(AFTER, 2)
        self.assert_no_overflow()

    def test_01(self):
        self.helper.open_case(path_to_this_test_file_folder, '01_open_host_tall')
        self.helper.assert_element_on_the_page(TARGET, 2)
        self.helper.assert_element_height_between(TARGET, 400, self.helper.get_print_area_height() + 0.5)
        self.assert_no_overflow()

    def test_02(self):
        self.helper.open_case(path_to_this_test_file_folder, '02_closed_host_no_break')
        self.assert_reduced_into_space_left()

    def test_03(self):
        # * A span 800px tall that the config does not allow to cut. It holds
        # * text, so it is not made smaller to fit into the 350px left on
        # * page 1. It moves to page 2, and there it is made 500px tall, the
        # * height of a page.
        self.helper.open_case(path_to_this_test_file_folder, '03_inline_span_no_break')
        self.helper.assert_element_on_the_page(TARGET, 2)
        self.helper.assert_element_height_between(TARGET, 400, self.helper.get_print_area_height() + 0.5)
        self.assert_no_overflow()
