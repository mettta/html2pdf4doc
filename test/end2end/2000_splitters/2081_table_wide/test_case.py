import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

table = '//*[@data-testid="table"]'
# * The second part of the table, as a path that follows the path of the
# * content flow, which the helpers put before it.
table_chunk_2 = '/descendant::*[@data-testid="table"][2]'

class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    def test_002(self):
        self.helper.open_case(path_to_this_test_file_folder, '002_long_token')
        # The long word breaks in its cell, so its row is two lines of text
        # high, and the table takes two pages of 300px.
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(table_chunk_2, 2)
        self.helper.assert_element_fits_print_width(table_chunk_2)
