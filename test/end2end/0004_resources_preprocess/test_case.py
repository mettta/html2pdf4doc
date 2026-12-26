import os

from selenium.webdriver.common.by import By
from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper
from test.end2end.helpers.held_resources import HeldResourceServer

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

img_timeout = '//*[@data-testid="img_timeout"]'
img_error = '//*[@data-testid="img_error"]'
bg_timeout = '//*[@data-testid="bg_timeout"]'
svg_timeout = '//*[@data-testid="svg_timeout"]'
object_timeout = '//*[@data-testid="object_timeout"]'
inside_img = '//*[@data-testid="inside_img"]'
outside_img = '//*[@data-testid="outside_img"]'
resource_issue_count = '//*[@data-testid="resource_issue_count"]'
object_svg = '//*[@data-testid="object_svg"]'
embed_svg = '//*[@data-testid="embed_svg"]'
object_png = '//*[@data-testid="object_png"]'
object_png_missing = '//*[@data-testid="object_png_missing"]'
object_failed_empty = '//*[@data-testid="object_failed_empty"]'
embed_missing = '//*[@data-testid="embed_missing"]'
late_img = '//*[@data-testid="late_img"]'
late_object = '//*[@data-testid="late_object"]'
after_late = '//*[@data-testid="after_late"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    def test001_img_timeout(self):
        # Status note: "error" is typical for missing file:// resources,
        # while "timeout" happens when a request stalls (e.g. slow/blocked URL).
        # Missing IMG should be marked as timeout.
        self.helper.open_case_allow_resource_404(path_to_this_test_file_folder, 'img_timeout')
        self.helper.assert_element_attribute_in_direct(
            img_timeout,
            'html2pdf4doc-resource-status',
            ['timeout', 'error'],
        )

    def test002_img_error(self):
        # Broken IMG should be marked as error.
        self.helper.open_case_allow_resource_404(path_to_this_test_file_folder, 'img_error')
        self.helper.assert_element_attribute_equals_direct(img_error, 'html2pdf4doc-resource-status', 'error')

    def test003_background_timeout(self):
        # Status note: background image can report error or timeout depending on URL behavior.
        # Missing background image should be marked as timeout.
        self.helper.open_case_allow_resource_404(path_to_this_test_file_folder, 'bg_timeout')
        self.helper.assert_element_attribute_in_direct(
            bg_timeout,
            'html2pdf4doc-resource-status',
            ['timeout', 'error'],
        )

    def test004_svg_image_timeout(self):
        # Status note: SVG <image> missing href can resolve to error or timeout.
        # Missing SVG <image> href should be marked as timeout.
        self.helper.open_case_allow_resource_404(path_to_this_test_file_folder, 'svg_image_timeout')
        self.helper.assert_element_attribute_in_direct(
            svg_timeout,
            'html2pdf4doc-resource-status',
            ['timeout', 'error'],
        )

    def test005_object_timeout(self):
        # An OBJECT whose SVG picture is missing shows its fallback content.
        # It fires no event after the layout moves it, so it is found by the
        # fallback and marked as an error, not left to the timeout.
        self.helper.open_case_allow_resource_404(path_to_this_test_file_folder, 'object_timeout')
        self.helper.wait_for_preview()
        self.helper.assert_element_attribute_equals_direct(object_timeout, 'html2pdf4doc-resource-status', 'error')

    def test006_scope_initial_root(self):
        # Status note: file:// missing resources typically yield "error".
        # Only resources inside html2pdf4doc root should be tracked.
        self.helper.open_case_allow_resource_404(path_to_this_test_file_folder, 'scope_initial_root')
        self.helper.assert_element_attribute_in_direct(
            inside_img,
            'html2pdf4doc-resource-status',
            ['timeout', 'error'],
        )
        self.helper.assert_element_attribute_absent_direct(outside_img, 'html2pdf4doc-resource-status')

    def test008_object_and_embed_loaded(self):
        # The layout moves an OBJECT and an EMBED, and they load their SVG
        # picture again. The library listens for this second loading from
        # before the move, so it does not miss its event and wait until the
        # timeout. The elements are measured after it: without a set size
        # they take the size of the picture, and 300 by 150 px while it loads.
        self.helper.open_case(path_to_this_test_file_folder, 'object_loaded')
        self.helper.wait_for_preview()
        for element in (object_svg, embed_svg):
            self.helper.assert_element_attribute_absent_direct(element, 'html2pdf4doc-resource-status')
            rect = self.find_element(element, by=By.XPATH).rect
            assert (rect['width'], rect['height']) == (200, 100), f"{element}: {rect}"

    def test009_object_image(self):
        # An OBJECT with an image fires load or error again after the move.
        self.helper.open_case_allow_resource_404(path_to_this_test_file_folder, 'object_image')
        self.helper.wait_for_preview()
        self.helper.assert_element_attribute_absent_direct(object_png, 'html2pdf4doc-resource-status')
        self.helper.assert_element_attribute_equals_direct(object_png_missing, 'html2pdf4doc-resource-status', 'error')

    def test010_object_failed_without_fallback(self):
        # A failed OBJECT without fallback content fires no event after the
        # move. Its box is empty, and this marks it as an error. An empty box
        # is not visible, so the attribute is read without waiting for the
        # element to be visible.
        self.helper.open_case_allow_resource_404(path_to_this_test_file_folder, 'object_failed_empty')
        self.helper.wait_for_preview()
        status = self.get_attribute(object_failed_empty, 'html2pdf4doc-resource-status', by=By.XPATH)
        assert status == 'error', f"Expected [html2pdf4doc-resource-status]='error', got '{status}'"

    def test011_embed_missing(self):
        # Known limit: the browser fires load for an EMBED even when its
        # resource is missing, so it is not reported. What is checked is that
        # its event is not missed: it is not left to the timeout.
        self.helper.open_case_allow_resource_404(path_to_this_test_file_folder, 'embed_missing')
        self.helper.wait_for_preview()
        self.helper.assert_element_attribute_absent_direct(embed_missing, 'html2pdf4doc-resource-status')

    def _layout_of_late_resource(self, element):
        # The size of the element and the place of the paragraph after it.
        # The element is read without waiting for it to be visible: an image
        # that has not come has an empty box.
        rect = self.driver.find_element(By.XPATH, element).rect
        after = self.driver.find_element(By.XPATH, after_late).rect
        return (rect['width'], rect['height'], after['y'])

    def _assert_late_resource_does_not_move_content(self, case, element, tag, pass_first, came_script):
        # The resource is held until the layout has ended, so it comes after
        # the limit on every run. When it comes, the element keeps the size it
        # was laid out with, and the content after it does not move.
        case_path = os.path.join(path_to_this_test_file_folder, f'case_{case}.html')
        with HeldResourceServer(pass_first=pass_first) as server:
            self.open(server.url(case_path))
            self.helper.wait_for_preview()
            status = self.driver.find_element(By.XPATH, element).get_attribute('html2pdf4doc-resource-status')
            assert status == 'timeout', f"Expected [html2pdf4doc-resource-status]='timeout', got '{status}'"
            assert server.held_paths(), "The resource was not requested, so it was not held"
            laid_out = self._layout_of_late_resource(element)
            # The user is told on which page the element was laid out without
            # its resource.
            messages = [log['message'] for log in self.helper.collect_console_logs_until_the_end()]
            assert any(
                f'Resources: Page 1: {tag} did not load in time:' in message
                and 'The page is laid out without it.' in message
                for message in messages
            ), messages
            server.release()
            self.helper.wait_until_script_is_true(came_script)
            assert self._layout_of_late_resource(element) == laid_out

    def test013_late_image_keeps_its_box(self):
        self._assert_late_resource_does_not_move_content(
            'late_image', late_img, 'IMG', 0,
            "const img = document.querySelector('[data-testid=late_img]');"
            " return img.complete && img.naturalWidth > 0;",
        )

    def test014_late_object_keeps_its_box(self):
        # The first loading of the OBJECT, with the HTML, goes through; its
        # second loading, after the layout moves it, is held.
        self._assert_late_resource_does_not_move_content(
            'late_object', late_object, 'OBJECT', 1,
            "const object = document.querySelector('[data-testid=late_object]');"
            " const doc = object.contentDocument;"
            " return !!doc && doc.readyState === 'complete' && !!doc.querySelector('svg');",
        )

    def test015_declared_font_is_loaded(self):
        # A font that no text uses yet is loaded before the layout too.
        self.helper.open_case(path_to_this_test_file_folder, 'font_declared')
        self.helper.wait_for_preview()
        status = self.execute_script(
            "return [...document.fonts].find(face => face.family === 'DeclaredFont').status;"
        )
        assert status == 'loaded', status

    def test016_late_font_is_reported(self):
        # The font is held until the work has ended, so it does not come
        # within the limit. The layout goes on, and the font is reported.
        case_path = os.path.join(path_to_this_test_file_folder, 'case_font_late.html')
        with HeldResourceServer() as server:
            self.open(server.url(case_path))
            messages = [log['message'] for log in self.helper.collect_console_logs_until_the_end()]
            assert server.held_paths(), "The font was not requested, so it was not held"
            assert any(
                'Resources: The font DeclaredFont did not load in time. The page is laid out without it.' in message
                for message in messages
            ), messages

    def test007_resource_issue_event(self):
        # Resource issue event should increment the counter.
        self.helper.open_case_allow_resource_404(path_to_this_test_file_folder, 'resource_event')
        self.helper.assert_element_has_text(resource_issue_count, '2')
