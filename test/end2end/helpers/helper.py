import base64
import os
from typing import List, Dict

from selenium.webdriver.common.by import By
from selenium.common.exceptions import WebDriverException
from selenium.webdriver.support.ui import WebDriverWait
from seleniumbase import BaseCase

from test.end2end.helpers import pdf, screen

# Elements should appear in the DOM on success:
# only once
_root_ = '//html2pdf4doc-root'
_content_flow_ = '//html2pdf4doc-content-flow'
_content_flow_start_ = '//html2pdf4doc-content-flow-start'
_content_flow_end_ = '//html2pdf4doc-content-flow-end'
_paper_flow_ = '//html2pdf4doc-paper-flow'
_overlay_flow_ = '//html2pdf4doc-overlay-flow'
# in number of printed pages
_page_start_ = _content_flow_ + '//html2pdf4doc-page'
_paper_ = _paper_flow_ + '/html2pdf4doc-virtual-paper'
_page_chrome_ = _overlay_flow_ + '/html2pdf4doc-page-chrome'
_page_body_ = _page_chrome_ + '/html2pdf4doc-page-body-spacer'
_page_header_ = _page_chrome_ + '/html2pdf4doc-page-header'
_page_footer_ = _page_chrome_ + '/html2pdf4doc-page-footer'

# Elements with content, empty ones don't appear
# _frontpage_content_ = _content_flow_ + '//html2pdf4doc-frontpage'
# _header_content_ = _overlay_flow_ + '//html2pdf4doc-header'
# _footer_content_ = _overlay_flow_ + '//html2pdf4doc-footer'

# --- Local file URL helpers ---------------------------------------------------

def make_file_url(base_folder: str, filename: str) -> str:
    """Build a file:/// URL for a given filename residing in base_folder.

    Example:
        make_file_url("/path/to/cases", "case001.html")
        -> "file:////path/to/cases/case001.html"
    """
    return f"file:///{os.path.join(base_folder, filename)}"


def case_url_num(base_folder: str, n: int, prefix: str = "case", ext: str = "html") -> str:
    """Build a canonical test-case URL like case001.html in base_folder.

    Args:
        base_folder: directory that contains the HTML fixtures
        n: case number (will be zero‑padded to 3 digits)
        prefix: filename prefix (default: "case")
        ext: file extension (default: "html")

        Format f"case{n:03}.html":
        n = 1  → case001.html
        n = 10 → case010.html
        n = 100 → case100.html
    """
    return make_file_url(base_folder, f"{prefix}{n:03}.{ext}")

def case_url(base_folder: str, n, prefix: str = "case", ext: str = "html") -> str:
    # n is str: "001", "010", "100" ... → case_001.html
    return make_file_url(base_folder, f"{prefix}_{n}.{ext}")

# See Helper.wait_for_the_end_of_the_work. A page saved after the layout
# may have the root of an older version, named html2pdf-root.
_THE_WORK_HAS_ENDED = """
return !!document.querySelector('html2pdf4doc-root[success], html2pdf-root[success]')
  || !!document.querySelector('html2pdf4doc-status-panel[result="failure"]');
"""


class Helper:
    def __init__(self, test_case: BaseCase) -> None:
        assert isinstance(test_case, BaseCase)
        self.test_case: BaseCase = test_case

    def is_chrome(self) -> bool:
        return self.test_case.browser == "chrome"

    def do_open(self, file: str, verify_logs: bool = False, wait_for_the_end: bool = True) -> None:
        # wait_for_the_end=False is for a page where the library does not
        # start at all, or that does not use it (see
        # wait_for_the_end_of_the_work).
        self.test_case.open(file)
        self.test_case.wait_for_ready_state_complete()
        if wait_for_the_end:
            self.wait_for_the_end_of_the_work()
        self.test_case.assert_no_404_errors()

        #
        # Verify that the logs only contain the expected messages and nothing else.
        #
        if not self.is_chrome():
            # Getting browser logs is not yet supported on non-Chrome browsers.
            return

        if verify_logs:
            logs = self.get_all_console_logs()
            info_logs = []
            error_logs = []
            for log_ in logs:
                # The library writes its progress to the console about
                # once a second, so a slow machine gets progress lines even
                # on a short document, and a fast one gets none. They are
                # not counted.
                if "[HTML2PDF4DOC] Progress:" in log_["message"]:
                    continue
                if log_["level"] in ("INFO", "DEBUG"):
                    info_logs.append(log_)
                elif log_["level"] != "WARNING":
                    error_logs.append(log_)

            if len(info_logs) != 4 or len(error_logs) > 0:
                print("Unexpected logs:")
                for line_idx_, line_ in enumerate(logs):
                    print(f"L{line_idx_} => {line_}")
                assert False

            assert "[HTML2PDF4DOC] Version:" in logs[0]["message"]
            assert "[HTML2PDF4DOC] Config:" in logs[1]["message"]
            # Between these stable and expected log lines, some warning lines
            # can appear, for example the typical:
            # "The printable area is currently unspecified..." warning.
            assert "[HTML2PDF4DOC] Page count:" in logs[-2]["message"]
            assert "[HTML2PDF4DOC] Total time:" in logs[-1]["message"]
        else:
            self.test_case.assert_no_js_errors()

    def do_open_and_assert(self, file: str, text: str, verify_logs: bool = False, wait_for_the_end: bool = True) -> None:
        self.do_open(file, verify_logs=verify_logs, wait_for_the_end=wait_for_the_end)
        self.test_case.assert_text(text)

    def do_open_and_assert_title(self, file: str, title: str, wait_for_the_end: bool = True) -> None:
        self.do_open(file, wait_for_the_end=wait_for_the_end)
        self.test_case.assert_title(title)

    def do_print_page_to_pdf(self, path_to_output_pdf: str) -> None:
        """
        Uses Chrome DevTools Protocol to save the current page as PDF.
        """

        driver = self.test_case.driver

        # Ensure your driver is Chrome
        if "chrome" not in driver.capabilities["browserName"].lower():
            raise RuntimeError("PDF printing only works in Chrome")

        # Send command to Chrome
        result = driver.execute_cdp_cmd("Page.printToPDF", {
            "printBackground": True,  # Include background graphics
            "landscape": False,  # Portrait mode
            "paperWidth": 8.27,  # A4 width in inches
            "paperHeight": 11.69,  # A4 height in inches
        })

        # Save PDF
        pdf_data = base64.b64decode(result["data"])
        with open(path_to_output_pdf, "wb") as f:
            f.write(pdf_data)
        print(f"PDF saved to {path_to_output_pdf}")

    # Print
    # The DOM shows the layout, but Chrome may still print it differently:
    # it may cut a reduced block across two pages, or print a page empty.
    # These checks print the open page to PDF and read what is drawn on each
    # page (see helpers/pdf.py). They work in Chrome only.

    def get_printed_pages(self):
        return pdf.read_pages(pdf.print_to_pdf(self.test_case.driver))

    def assert_printed_pages(self, count: int) -> None:
        printed = len(pdf.print_to_pdf(self.test_case.driver).pages)
        assert printed == count, f'{printed} pages are printed, expected {count}'

    def assert_color_printed_on_page(self, color, page_number: int) -> None:
        # A block with this solid background color is printed whole on the
        # given page: it is drawn on that page and on no other.
        pages = [i + 1 for i, page in enumerate(self.get_printed_pages()) if tuple(color) in page['colors']]
        assert pages == [page_number], \
            f'the color {color} is printed on pages {pages}, expected only on page {page_number}'

    def assert_color_printed_between(self, color, page_number: int, bottom: float, top: float) -> None:
        # The fills of this color on the printed page reach from `bottom` to
        # `top`, in CSS px from the bottom of the sheet: nothing that must
        # be seen is cut away, and nothing goes past.
        boxes = self.get_printed_pages()[page_number - 1].get('boxes', {}).get(tuple(color), [])
        assert boxes, f'the color {color} is not printed on page {page_number}'
        points_per_px = 0.75
        printed = (min(box[1] for box in boxes) / points_per_px,
                   max(box[3] for box in boxes) / points_per_px)
        assert abs(printed[0] - bottom) <= 1 and abs(printed[1] - top) <= 1, \
            f'the color {color} is printed from {printed[0]:.1f}px to {printed[1]:.1f}px, expected {bottom} to {top}'

    def assert_blue_on_screen(self, selector: str, height: float) -> None:
        # The preview shows the blue of the element from its top down to
        # `height` px below it, and no further.
        x, y = self.test_case.execute_script(
            """
            const element = document.querySelector(arguments[0]);
            element.scrollIntoView({ block: 'center' });
            const box = element.getBoundingClientRect();
            return [box.left + box.width / 2, box.top];
            """, selector)
        png = self.test_case.driver.get_screenshot_as_png()
        ratio = self.test_case.execute_script("return devicePixelRatio")

        def is_blue(offset):
            r, g, b = screen.pixel(png, int(x * ratio), int((y + offset) * ratio))
            return b - r > 60 and b - g > 60

        assert is_blue(height - 3), f'nothing blue is shown {height - 3}px below the top of {selector}'
        assert not is_blue(height + 3), f'blue is shown {height + 3}px below the top of {selector}'

    def assert_images_printed_whole(self) -> None:
        # Every image of the document is drawn once: none is cut across
        # pages, which Chrome draws twice, once on each page.
        drawn = sum(page['images'] for page in self.get_printed_pages())
        images = self.test_case.execute_script(
            "return document.querySelectorAll('html2pdf4doc-content-flow img').length"
        )
        assert drawn == images, f'{images} images are printed {drawn} times: some are cut across pages'

    def open_case_num(self, base_folder: str, n: int, prefix: str = "case", ext: str = "html") -> None:
        """Open a numbered HTML test case from base_folder.

        Example usage in tests:
            self.helper.open_case(path_to_this_test_file_folder, 1)
            OR
            self.helper.open_case(path_to_this_test_file_folder, 7, prefix="grid", ext="htm")
            # -> file:///.../grid007.htm
        """
        self.do_open(case_url(base_folder, n, prefix, ext))

    def open_case(self, base_folder: str, n: str, prefix: str = "case", ext: str = "html", wait_for_the_end: bool = True) -> None:
        self.do_open(case_url(base_folder, n, prefix, ext), wait_for_the_end=wait_for_the_end)

    def open_case_allow_resource_404(self, base_folder: str, n: str, prefix: str = "case", ext: str = "html") -> None:
        self.test_case.open(case_url(base_folder, n, prefix, ext))
        self.test_case.wait_for_ready_state_complete()
        self.wait_for_the_end_of_the_work()

    def wait_for_the_end_of_the_work(self, timeout: float = 60) -> None:
        # The library starts its work at the load event of the window, which
        # is all that wait_for_ready_state_complete waits for, and then works
        # on: it waits for the resources, lays out the pages and draws the
        # preview. A test that looks at the result right after the load can
        # look in the middle of the work, on a busy machine more often.
        #
        # The work has ended when the root has the success attribute, or
        # when the status panel shows a failure. The library sets the
        # attribute and then, in the same task of the browser, shows the
        # result in the panel and writes the issues, the page count and the
        # total time to the console. A script of the test runs in a task of
        # its own, so when it sees the attribute, all of that is done too.
        #
        # The timeout only stops a test whose page never ends its work; a
        # page that ends goes on at once.
        WebDriverWait(self.test_case.driver, timeout).until(
            lambda driver: driver.execute_script(_THE_WORK_HAS_ENDED)
        )

    # html2pdf4doc elements

    def assert_no_html2pdf4doc_elements(self) -> None:
        self.test_case.assert_no_404_errors()
        self.test_case.assert_element_not_present(_root_, by=By.XPATH)

    def assert_html2pdf4doc_elements(self) -> None:
        self.test_case.assert_element_present(_root_, by=By.XPATH)

        self.test_case.assert_element_present(_content_flow_, by=By.XPATH)
        self.test_case.assert_element_present(_content_flow_start_, by=By.XPATH)
        self.test_case.assert_element_present(_content_flow_end_, by=By.XPATH)
        self.test_case.assert_element_present(_page_start_, by=By.XPATH)

        self.test_case.assert_element_present(_paper_flow_, by=By.XPATH)
        self.test_case.assert_element_present(_paper_, by=By.XPATH)

        self.test_case.assert_element_present(_overlay_flow_, by=By.XPATH)
        self.test_case.assert_element_present(_page_chrome_, by=By.XPATH)
        self.test_case.assert_element_present(_page_body_, by=By.XPATH)
        self.test_case.assert_element_present(_page_header_, by=By.XPATH)
        self.test_case.assert_element_present(_page_footer_, by=By.XPATH)

    def assert_html2pdf4doc_success(self) -> None:
        self.test_case.assert_attribute(_root_, 'success')

    #
    # Layout issues and the journal of decisions
    #
    def get_layout_issues(self) -> List[Dict]:
        """The layout issues the user gets (HTML2PDF4DOC.getLayoutIssues),
        without their elements, which are not plain data. A cause of an
        overflow is inside the issue of the overflow, in `causes`."""
        return self.test_case.execute_script(
            'return HTML2PDF4DOC.getLayoutIssues().map(({ element, causes, ...issue }) =>'
            ' ({ ...issue, causes: (causes || []).map(({ element, ...cause }) => cause) }))')

    def get_journal_warnings(self, decision: str) -> List[Dict]:
        """The warnings of the journal of decisions with this decision."""
        records = self.test_case.execute_script('return HTML2PDF4DOC.getJournal()')['records']
        return [r for r in records if r['decision'] == decision and r['level'] == 'warning']

    def assert_layout_issue_recorded(self, kind: str, *, decision: str = None, reason: str = None,
                                     text: str = None, count: int = None) -> None:
        """A problem of the layout is told to the user and recorded: the user
        gets a layout issue of this kind (on its own, or as a cause of an
        overflow of its page), and the journal of decisions has it as
        a warning (decision: the kind, unless the code names another one).
        reason: the reason in the journal; text: a part of the message the
        user reads; count: how many such issues. The console is not checked:
        which issues go there is still to be decided."""
        issues = self.get_layout_issues()
        found = [i for i in issues if i['kind'] == kind]
        found += [c for i in issues for c in i['causes'] if c['kind'] == kind]
        assert found, f'no layout issue {kind}: {issues}'
        if text is not None:
            assert [i for i in found if text in i['message']], f'no layout issue {kind} with the text: {text}: {found}'
        warnings = self.get_journal_warnings(decision or kind)
        assert warnings, f'no warning {decision or kind} in the journal'
        if reason is not None:
            assert [r for r in warnings if r['reason'] == reason], f'no warning with the reason {reason}: {warnings}'
        if count is not None:
            assert len(found) == count, f'{len(found)} layout issues {kind}, expected {count}: {found}'
            assert len(warnings) == count, f'{len(warnings)} warnings {decision or kind}, expected {count}: {warnings}'

    def assert_no_layout_issue(self, kind: str, *, decision: str = None) -> None:
        """No layout issue of this kind, and no such warning in the journal."""
        issues = self.get_layout_issues()
        found = [i for i in issues if i['kind'] == kind]
        found += [c for i in issues for c in i['causes'] if c['kind'] == kind]
        assert not found, f'unexpected layout issue {kind}: {found}'
        assert not self.get_journal_warnings(decision or kind), f'unexpected warning {decision or kind} in the journal'

    #
    # Console logs
    #
    def get_all_console_logs(self) -> List[Dict[str, str]]:
        """
        Get all console logs collected by the browser until now.

        It is important that pytest is run with --log-cdp flag (see tasks.py).

        IMPORTANT: The behavior of get_log() is DESTRUCTIVE! If it is called
        again, the returned array will always be empty. This method must only
        be called by tests that do not call assert_no_js_errors() because it also
        calls get_log() under the hood and that clears all the logs.

        EXAMPLE: A typical object returned by get_log looks like this:
        [
            {
                'level': 'INFO',
                'message': 'file:///.../bundle.js 6:28130 "[HTML2PDF4DOC] Version:" "0.2.3"',
                'source': 'console-api',
                'timestamp': 1763338530327
            },
            ...
        ]
        """

        logs = self.test_case.driver.get_log("browser")
        return logs

    def collect_console_logs_until_the_end(self, timeout: float = 10) -> List[Dict[str, str]]:
        # The library writes the summary of the issues to the console at the
        # very end of its work, after the page count. The logs are collected
        # until that line comes. Like get_all_console_logs, this takes the
        # logs away from the browser.
        logs = []

        def ended(driver):
            logs.extend(driver.get_log("browser"))
            return any("[HTML2PDF4DOC] Page count:" in log["message"] for log in logs)

        WebDriverWait(self.test_case.driver, timeout).until(ended)
        return logs

    # Pages & Paper

    def get_print_area_height(self) -> int:
        paper_body = self.test_case.find_element(
            f'{_page_body_}',
            by=By.XPATH,
        )
        return paper_body.size['height']

    def get_print_area_width(self) -> int:
        paper_body = self.test_case.find_elements(
            f'{_page_body_}',
            by=By.XPATH,
            limit=1
        )
        return paper_body.size['width']

    def _get_amount_of_virtual_paper(self) -> int:
        all_papers = self.test_case.find_elements(
            f'{_paper_}',
            by=By.XPATH,
        )
        return len(all_papers)

    def _get_amount_of_virtual_pages(self) -> int:
        all_pages = self.test_case.find_elements(
            f'{_page_start_}',
            by=By.XPATH,
        )
        return len(all_pages)

    def assert_document_has_pages(
        self,
        count: int,
        *,
        report: bool = False
    ) -> None:
        paper = self._get_amount_of_virtual_paper()
        pages = self._get_amount_of_virtual_pages()
        if report:
            print('-> paper:', paper)
            print('-> pages:', pages)
        assert paper == count, f"{paper} == {count}, pages: {pages}"
        assert pages == count, f"{pages} == {count}, paper: {paper}"

    # Element

    def assert_element(self, element_xpath) -> None:
        self.test_case.assert_element_present(element_xpath, by=By.XPATH)

    def assert_element_absent(self, element_xpath) -> None:
        self.test_case.assert_element_absent(element_xpath, by=By.XPATH)

    def assert_no_element(self, element_xpath: str) -> None:
        self.test_case.assert_element_not_present(element_xpath, by=By.XPATH)

    def assert_element_has_text(self, element_xpath, text: str) -> None:
        self.test_case.assert_element(
            f"{element_xpath}"
            f"[contains(., '{text}')]",
            by=By.XPATH,
        )

    def assert_element_contains(self, element_xpath, text: str) -> None:
        # The text may be right in the element or in an element inside it.
        self.test_case.assert_element(
            f"{element_xpath}"
            f"/descendant-or-self::*[contains(., '{text}')]",
            by=By.XPATH,
        )

    def assert_element_has_attribute(self, element_xpath, attribute: str) -> None:
        target = self.test_case.find_element(
            f'{element_xpath}',
            by=By.XPATH,
        )
        attr_value = self.test_case.get_attribute(
            f'{element_xpath}',
            attribute,
            by=By.XPATH
        )
        assert attr_value is not None, \
            f"Expected element to have [{attribute}]"

    def assert_element_attribute_equals(self, element_xpath, attribute: str, expected: str) -> None:
        attr_value = self.test_case.get_attribute(
            f'{element_xpath}',
            attribute,
            by=By.XPATH
        )
        assert attr_value is not None, \
            f"Expected element to have [{attribute}]"
        assert attr_value == expected, \
            f"Expected [{attribute}]='{expected}', got '{attr_value}'"

    # We use get_attribute('textContent') on the <style> tag to read the CSS text inside it
    # (Selenium returns DOM properties as “attributes”).
    # the same: in assert_element_attribute_contains
    def assert_style_contains_text(self, element_xpath, attribute: str, expected_substring: str) -> None:
        attr_value = self.test_case.get_attribute(
            f'{element_xpath}',
            attribute,
            by=By.XPATH
        )
        assert attr_value is not None, \
            f"Expected element to have [{attribute}]"
        assert expected_substring in attr_value, \
            f"Expected [{attribute}] to contain '{expected_substring}', got '{attr_value}'"

    def assert_element_attribute_contains(self, element_xpath, attribute: str, expected_substring: str) -> None:
        attr_value = self.test_case.get_attribute(
            f'{element_xpath}',
            attribute,
            by=By.XPATH
        )
        assert attr_value is not None, \
            f"Expected element to have [{attribute}]"
        assert expected_substring in attr_value, \
            f"Expected [{attribute}] to contain '{expected_substring}', got '{attr_value}'"

    # Direct attribute helpers use Selenium's element.get_attribute().
    # SeleniumBase get_attribute() raises when an attribute is missing by default,
    # while direct WebElement.get_attribute() returns None. This is required for
    # absence checks and keeps equals/in/in/absent helpers consistent.
    # TODO: Consider replacing direct helpers with SeleniumBase get_attribute(..., hard_fail=False).
    def assert_element_attribute_equals_direct(self, element_xpath, attribute: str, expected: str) -> None:
        target = self.test_case.find_element(
            f'{element_xpath}',
            by=By.XPATH,
        )
        attr_value = target.get_attribute(attribute)
        assert attr_value is not None, \
            f"Expected element to have [{attribute}]"
        assert attr_value == expected, \
            f"Expected [{attribute}]='{expected}', got '{attr_value}'"

    def assert_element_attribute_in_direct(self, element_xpath, attribute: str, expected_values) -> None:
        target = self.test_case.find_element(
            f'{element_xpath}',
            by=By.XPATH,
        )
        attr_value = target.get_attribute(attribute)
        assert attr_value is not None, \
            f"Expected element to have [{attribute}]"
        assert attr_value in expected_values, \
            f"Expected [{attribute}] in {expected_values}, got '{attr_value}'"

    def assert_element_attribute_absent_direct(self, element_xpath, attribute: str) -> None:
        target = self.test_case.find_element(
            f'{element_xpath}',
            by=By.XPATH,
        )
        attr_value = target.get_attribute(attribute)
        assert attr_value is None, \
            f"Expected element to not have [{attribute}], got '{attr_value}'"

    def assert_elements_attribute_not_contains(
        self,
        selector_attribute: str,
        attribute_to_check: str,
        forbidden_substring: str
    ) -> None:
        # Find all elements with the selector attribute and ensure the checked
        # attribute does not contain the forbidden substring.
        elements = self.test_case.find_elements(
            f'//*[@{selector_attribute}]',
            by=By.XPATH,
        )
        for element in elements:
            attr_value = element.get_attribute(attribute_to_check) or ''
            assert forbidden_substring not in attr_value, \
                (
                    f"Expected [{attribute_to_check}] to not contain '{forbidden_substring}', "
                    f"got '{attr_value}' in element: {element.get_attribute('outerHTML')}"
                )

    def assert_elements_attribute_contains(
        self,
        selector_attribute: str,
        attribute_to_check: str,
        expected_substring: str
    ) -> None:
        # Find all elements with the selector attribute and ensure the checked
        # attribute contains the expected substring.
        elements = self.test_case.find_elements(
            f'//*[@{selector_attribute}]',
            by=By.XPATH,
        )
        for element in elements:
            attr_value = element.get_attribute(attribute_to_check)
            assert attr_value is not None, \
                f"Expected element to have [{attribute_to_check}]"
            assert expected_substring in attr_value, \
                (
                    f"Expected [{attribute_to_check}] to contain '{expected_substring}', "
                    f"got '{attr_value}' in element: {element.get_attribute('outerHTML')}"
                )

    def assert_element_starts_page(self, element_xpath: str, page_number: int, element_order: int = 1) -> None:
        attr_value = self.test_case.get_attribute(
            f'({_content_flow_}{element_xpath})[{element_order}]',
            'html2pdf4doc-page-start',
            by=By.XPATH
        )
        expected = str(page_number)
        assert attr_value == expected, f"Expected html2pdf4doc-page-start='{expected}', got '{attr_value}'"

    def assert_element_ends_page(self, element_xpath: str, page_number: int, element_order: int = 1) -> None:
        attr_value = self.test_case.get_attribute(
            f'({_content_flow_}{element_xpath})[{element_order}]',
            'html2pdf4doc-page-end',
            by=By.XPATH
        )
        expected = str(page_number)
        assert attr_value == expected, f"Expected html2pdf4doc-page-end='{expected}', got '{attr_value}'"

    def assert_element_on_the_page(
        self,
        element_xpath,
        page_number,
        element_order: int = 1,
        *,
        report: bool = False,
    ) -> None:
        element = self.test_case.find_element(
            f'({_content_flow_}{element_xpath})[{element_order}]',
            by=By.XPATH,
        )
        self._assert_element_position_on_page(element, page_number, report=report)

    def assert_text_on_the_page(
        self,
        text: str,
        page_number: int,
        *,
        element_order: int = 1,
        report: bool = False
    ) -> None:
        element = self.test_case.find_element(
            f"({_content_flow_}//*[contains(., {self._xpath_literal(text)})])[{element_order}]",
            by=By.XPATH,
        )
        self._assert_element_position_on_page(element, page_number, report=report)

    def assert_every_table_part_has_rows(self, count: int) -> None:
        # A table that is cut across pages becomes several tables, one per part.
        # For a table of one long row, one row per part means that each page
        # holds one piece of that row, and no piece was cut again.
        tables = self.test_case.find_elements(f'{_content_flow_}//table', by=By.XPATH)
        assert tables, 'No tables found'
        for index, table in enumerate(tables):
            rows = table.find_elements(By.XPATH, './tr | ./tbody/tr')
            assert len(rows) == count, \
                f'Table part {index + 1} has {len(rows)} rows, expected {count}'

    def assert_elements_share_page_with_next(self, element_xpath) -> None:
        # Each matching element must be on the same page as the element
        # that follows it, for example a heading that must not end a page.
        elements = self.test_case.find_elements(f'{_content_flow_}{element_xpath}', by=By.XPATH)
        assert elements, f'No elements found: {element_xpath}'
        for element in elements:
            following = element.find_elements(By.XPATH, './following-sibling::*[1]')
            assert following, f'No element after: {element.get_attribute("outerHTML")[:80]}'
            page = self._get_page_number(element)
            next_page = self._get_page_number(following[0])
            assert page == next_page, \
                f'"{element.text}" is on page {page}, the element after it on page {next_page}'

    def assert_element_reduced_once(self, element_xpath) -> None:
        # A reduced element gets a transform with scale(), on itself or on a
        # wrapper around it. Reducing it again would add a second transform
        # around the first one: the result may look the same, but the element
        # was reduced for a window it did not end up in.
        elements = self.test_case.find_elements(f'{_content_flow_}{element_xpath}', by=By.XPATH)
        assert len(elements) == 1, f'Expected one element: {element_xpath}, found {len(elements)}'
        scaled = elements[0].find_elements(By.XPATH, './ancestor-or-self::*[contains(@style, "scale(")]')
        assert len(scaled) == 1, \
            f'{element_xpath} has {len(scaled)} transforms with scale() on it and its wrappers, expected 1'

    def _get_page_number(self, element) -> int:
        # Pages after the first one start with a gap element;
        # the page number is 1 + the number of gaps above the element.
        gaps = self.test_case.find_elements(
            f'{_page_start_}/html2pdf4doc-virtual-paper-gap',
            by=By.XPATH,
        )
        element_y = element.location["y"]
        return 1 + sum(1 for gap in gaps if gap.location["y"] < element_y)

    def assert_elements_order(self, element1_xpath, element2_xpath) -> None:
        element1 = self.test_case.find_element(
            f'{_content_flow_}{element1_xpath}',
            by=By.XPATH,
        )
        element1_y = element1.location["y"]
        element2 = self.test_case.find_element(
            f'{_content_flow_}{element2_xpath}',
            by=By.XPATH,
        )
        element2_y = element2.location["y"]
        assert element1_y < element2_y

    def _assert_element_position_on_page(
        self,
        element,
        page_number: int,
        report: bool = False
    ) -> None:
        # Check that the object is shifted to the specific page.
        # That is, it is lower than the top of the specific page.
        element_y = element.location["y"]

        # pages
        pages = self._get_amount_of_virtual_pages()

        # page_anchor
        if page_number == 1:
            page_anchor = self.test_case.find_element(
                f'{_page_start_}[@page="{page_number}"]',
                by=By.XPATH,
            )
        else:
            page_anchor = self.test_case.find_element(
                f'{_page_start_}[@page="{page_number}"]/html2pdf4doc-virtual-paper-gap',
                by=By.XPATH,
            )
        page_y = page_anchor.location["y"]

        # next_page_anchor
        if page_number < pages:
            next_page_anchor = self.test_case.find_element(
                f'{_page_start_}[@page="{page_number + 1}"]/html2pdf4doc-virtual-paper-gap',
                by=By.XPATH,
            )
            next_page_y = next_page_anchor.location["y"]
        else:
            next_page_y = None

        if next_page_y is not None:
            cond1 = page_y < element_y
            cond2 = next_page_y > element_y
            if report:
                print('-> page_y: ', page_y)
                print('-> element_y: ', element_y)
                print('-> next_page_y: ', next_page_y)
            assert cond1 & cond2
        else:
            # The last page
            cond1 = page_y < element_y
            if report:
                print('-> page_y: ', page_y)
                print('-> element_y: ', element_y)
            assert cond1

    def _xpath_literal(self, text: str) -> str:
        if "'" not in text:
            return f"'{text}'"
        if '"' not in text:
            return f'"{text}"'
        parts = text.split("'")
        quoted_parts = []
        for i, part in enumerate(parts):
            if part:
                quoted_parts.append(f"'{part}'")
            else:
                quoted_parts.append("''")
            if i < len(parts) - 1:
                quoted_parts.append('"\'"')
        return f"concat({', '.join(quoted_parts)})"

    # Element direct children

    def _as_list(self, value):
        # Child helpers accept a single XPath or a list of XPaths.
        if isinstance(value, str):
            return [value]
        return value

    def _normalize_relative_xpath(self, xpath: str) -> str:
        # Tests sometimes pass full-looking XPath fragments such as
        # //*[@data-testid="x"]. Child helpers search from a known parent,
        # so the leading document/relative prefix is removed first.
        if xpath.startswith('.//'):
            return xpath[3:]
        if xpath.startswith('./'):
            return xpath[2:]
        if xpath.startswith('//'):
            return xpath[2:]
        return xpath

    def assert_direct_children_absent(self, parent_xpath: str, child_xpaths) -> None:
        """
        Assert that the parent element does not have the specified direct children.

        Args:
            parent_xpath: XPath of the parent element
            child_xpaths: XPath expression or list of XPath expressions for direct children to check absence of
        """
        parent = self.test_case.find_element(parent_xpath, by=By.XPATH)
        for cx in self._as_list(child_xpaths):
            relative_xpath = self._normalize_relative_xpath(cx)
            # Direct child only: ./tag or ./*[@attr="value"].
            found = parent.find_elements(By.XPATH, f"./{relative_xpath}")
            assert len(found) == 0, f"Expected no direct child {cx} under {parent_xpath}"

    def assert_direct_children_present(self, parent_xpath: str, child_xpaths) -> None:
        """
        Assert that the parent element has the specified direct children.

        Args:
            parent_xpath: XPath of the parent element
            child_xpaths: XPath expression or list of XPath expressions for direct children to check presence of
        """
        parent = self.test_case.find_element(parent_xpath, by=By.XPATH)
        for cx in self._as_list(child_xpaths):
            relative_xpath = self._normalize_relative_xpath(cx)
            # Direct child only: ./tag or ./*[@attr="value"].
            found = parent.find_elements(By.XPATH, f"./{relative_xpath}")
            assert len(found) > 0, f"Expected direct child {cx} under {parent_xpath}"

    def assert_children_absent(self, parent_xpath: str, child_xpaths) -> None:
        """
        Assert that the parent element does not have the specified descendants.

        Args:
            parent_xpath: XPath of the parent element
            child_xpaths: XPath expression or list of XPath expressions for descendants to check absence of
        """
        parent = self.test_case.find_element(parent_xpath, by=By.XPATH)
        for cx in self._as_list(child_xpaths):
            relative_xpath = self._normalize_relative_xpath(cx)
            # Any descendant under parent, not only immediate children.
            found = parent.find_elements(By.XPATH, f".//{relative_xpath}")
            assert len(found) == 0, f"Expected no child {cx} under {parent_xpath}"

    def assert_children_present(self, parent_xpath: str, child_xpaths) -> None:
        """
        Assert that the parent element has the specified descendants.

        Args:
            parent_xpath: XPath of the parent element
            child_xpaths: XPath expression or list of XPath expressions for descendants to check presence of
        """
        parent = self.test_case.find_element(parent_xpath, by=By.XPATH)
        for cx in self._as_list(child_xpaths):
            relative_xpath = self._normalize_relative_xpath(cx)
            # Any descendant under parent, not only immediate children.
            found = parent.find_elements(By.XPATH, f".//{relative_xpath}")
            assert len(found) > 0, f"Expected child {cx} under {parent_xpath}"

    # Element dimensions

    def assert_element_fit_height(self, element_xpath) -> None:
        # Check if the element fits in the printable area in height
        element = self.test_case.find_element(
            f'{_content_flow_}{element_xpath}',
            by=By.XPATH,
        )
        printAreaHeight = self.get_print_area_height()
        print('printAreaHeight', printAreaHeight)
        elementHeight = self._get_element_height(element)
        print('elementHeight', elementHeight)
        assert elementHeight <= printAreaHeight

    def assert_element_height_between(self, element_xpath, low: float, high: float) -> None:
        # The height the element is drawn with, including a transform with
        # scale(): for example, the natural height of an image that must not
        # be reduced, or a range for one that must be.
        # Selenium's element size does not include the transforms of the
        # wrappers around the element, so the height is taken from its
        # bounding box in the browser.
        element = self.test_case.find_element(f'{_content_flow_}{element_xpath}', by=By.XPATH)
        height = self.test_case.execute_script(
            'return arguments[0].getBoundingClientRect().height', element
        )
        assert low <= height <= high, \
            f'{element_xpath} is drawn {height}px high, expected from {low} to {high}'

    def assert_element_width_between(self, element_xpath, low: float, high: float) -> None:
        # The width the element is drawn with, including a transform with
        # scale(), taken from its bounding box (see assert_element_height_between).
        element = self.test_case.find_element(f'{_content_flow_}{element_xpath}', by=By.XPATH)
        width = self.test_case.execute_script(
            'return arguments[0].getBoundingClientRect().width', element
        )
        assert low <= width <= high, \
            f'{element_xpath} is drawn {width}px wide, expected from {low} to {high}'

    def get_element_width(self, element_xpath: str) -> int:
        element = self.test_case.find_element(
            element_xpath,
            by=By.XPATH,
        )
        return self._get_element_width(element)

    def assert_element_fits_print_width(self, element_xpath: str) -> None:
        # The element is drawn inside the printed area, and its content does
        # not go past its own box.
        # The box is taken as it is drawn (getBoundingClientRect), so an
        # element reduced with a transform counts with its reduced width.
        # The content is checked by scrollWidth: a grid as wide as its parent
        # whose columns go past it, or a cell with a long word, has a box
        # that fits and a scrollWidth wider than the box. One pixel is a
        # rounding of the layout.
        # The whole content flow is checked too. An element reduced with a
        # transform is drawn small, but keeps its full width in the layout,
        # and when the layout of the flow is wider than the printed area,
        # Chrome prints every page of the document smaller. scrollWidth
        # counts the layout, not the drawing, so it shows this.
        element = self.test_case.find_element(f'{_content_flow_}{element_xpath}', by=By.XPATH)
        result = self.test_case.execute_script(
            """
            const el = arguments[0];
            const flowElement = el.closest('html2pdf4doc-content-flow');
            const flow = flowElement.getBoundingClientRect();
            const box = el.getBoundingClientRect();
            return {
              left: box.left - flow.left,
              right: box.right - flow.left,
              area: flow.width,
              // * scrollWidth and clientWidth are in the units of the element
              // * before a transform or a zoom; the ratio of the box on the
              // * screen to offsetWidth turns them into drawn pixels, so that
              // * an element reduced with a transform is checked as drawn.
              scrollWidth: el.scrollWidth * (el.offsetWidth ? box.width / el.offsetWidth : 1),
              clientWidth: el.clientWidth * (el.offsetWidth ? box.width / el.offsetWidth : 1),
              flowScrollWidth: flowElement.scrollWidth,
              flowClientWidth: flowElement.clientWidth,
            };
            """,
            element,
        )
        assert result['left'] >= -1 and result['right'] <= result['area'] + 1, \
            f'{element_xpath} is drawn from {result["left"]}px to {result["right"]}px, outside the printed area of {result["area"]}px'
        # * The drawn content may go past the box of the element, as the shadow
        # * tree of a shadow host does, but not past the printed area.
        content_right = result['left'] + result['scrollWidth'] + (result['right'] - result['left'] - result['clientWidth'])
        assert content_right <= result['area'] + 1, \
            f'The content of {element_xpath} is drawn to {content_right}px, past the printed area of {result["area"]}px'
        assert result['flowScrollWidth'] <= result['flowClientWidth'] + 1, \
            f'The layout of the content flow is {result["flowScrollWidth"]}px wide, wider than the printed area of {result["flowClientWidth"]}px: the browser would print every page smaller'

    def assert_element_fit_width(
        self,
        element_xpath: str,
        *,
        container_xpath: str = _content_flow_,
        tolerance: int = 0
    ) -> None:
        element_width = self.get_element_width(f'{_content_flow_}{element_xpath}')
        container_width = self.get_element_width(container_xpath)
        assert element_width <= container_width + tolerance, \
            (
                f"Expected element width to fit container width: "
                f"{element_width}px <= {container_width}px"
                f" for XPath: {_content_flow_}{element_xpath}"
            )

    def assert_elements_have_no_scrollbars(self, element_xpath) -> None:
        # Check that no matching element shows scrollbars.
        # A scrollbar takes space inside the border box, so the space
        # between the border box and the client box grows beyond the borders.
        elements = self.test_case.find_elements(
            f'{_content_flow_}{element_xpath}',
            by=By.XPATH,
        )
        assert elements, f'No elements found: {element_xpath}'
        for element in elements:
            scrollbars = self.test_case.execute_script(
                """
                const el = arguments[0];
                const style = getComputedStyle(el);
                const bordersX = parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);
                const bordersY = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
                return {
                  vertical: el.offsetWidth - el.clientWidth - bordersX,
                  horizontal: el.offsetHeight - el.clientHeight - bordersY,
                };
                """,
                element,
            )
            assert scrollbars['vertical'] < 1 and scrollbars['horizontal'] < 1, \
                f'Element has scrollbars: {scrollbars}'

    def _get_element_width(self, element) -> int:
        return element.size['width']

    def _get_element_height(self, element) -> int:
        return element.size['height']

        # /*[@data-content-flow-end]
        # /html2pdf4doc-content-flow-end

    # SIMPLE

    def assert_text(self, text: str) -> None:
        self.test_case.assert_text(text)

    def wait_for(self, element_xpath: str) -> None:
        self.test_case.wait_for_element(element_xpath, by=By.XPATH)

    def wait_until_script_is_true(self, script: str, timeout: float = 10) -> None:
        # Waits until the script returns a true value, for something that has
        # no element to wait for, such as an image that has come. A script
        # that runs while the page reloads may fail: that counts as "not yet".
        def is_true(driver):
            try:
                return driver.execute_script(script)
            except WebDriverException:
                return False

        WebDriverWait(self.test_case.driver, timeout).until(is_true)

    def wait_for_preview(self) -> None:
        # The sheets of paper are drawn only after the resources of the page
        # have been awaited. A test that checks that a resource is NOT
        # reported waits for them, so that it does not look before the
        # library has decided.
        self.test_case.wait_for_element(_paper_, by=By.XPATH)
