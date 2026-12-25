import os

from seleniumbase import BaseCase

from test.end2end.helpers import pdf
from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

PANEL = "document.querySelector('html2pdf4doc-status-panel')"


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check that the styles of
        #   the document do not break the status panel (see statusPanel.js),
        #   and that the panel is never printed.

    def probe_panel(self):
        return self.execute_script(f"""
            const host = {PANEL};
            const text = host.shadowRoot.querySelector('.text');
            const style = getComputedStyle(text);
            const rect = host.getBoundingClientRect();
            const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
            return {{
                height: rect.height,
                clickable: hit === host,
                fontSize: style.fontSize,
                fontStyle: style.fontStyle,
                direction: style.direction,
                textTransform: style.textTransform,
            }};
        """)

    def test_hostile(self):
        # * On screen, the panel looks and works as usual.
        self.helper.open_case(path_to_this_test_file_folder, 'hostile')
        self.helper.assert_html2pdf4doc_success()
        panel = self.probe_panel()
        assert panel['height'] > 0, panel
        assert panel['clickable'], panel
        assert panel['fontSize'] == '13px', panel
        assert panel['fontStyle'] == 'normal', panel
        assert panel['direction'] == 'ltr', panel
        assert panel['textTransform'] == 'none', panel

        # * In print, the panel has no height, and its text is not in the PDF.
        self.execute_cdp_cmd('Emulation.setEmulatedMedia', {'media': 'print'})
        assert self.probe_panel()['height'] == 0
        self.execute_cdp_cmd('Emulation.setEmulatedMedia', {'media': ''})
        text = ' '.join(page.extract_text() for page in pdf.print_to_pdf(self.driver).pages)
        assert 'html2pdf4doc' not in text.lower(), text

    def test_old_panel_off(self):
        # * With the panel turned off, an old panel of a saved copy is still
        # * removed.
        self.helper.open_case(path_to_this_test_file_folder, 'old_panel_off')
        self.helper.assert_html2pdf4doc_success()
        assert self.execute_script("return document.querySelectorAll('html2pdf4doc-status-panel').length") == 0

    def test_issue_link(self):
        # * An issue on a known page starts with a link to that page: its
        # * href is the id of the page divider with the same number. The link
        # * is the number of the page.
        self.helper.open_case(path_to_this_test_file_folder, 'issue_link')
        self.helper.assert_html2pdf4doc_success()
        link = self.execute_script(f"""
            const link = {PANEL}.shadowRoot.querySelector('.issues a');
            const target = document.querySelector(link.getAttribute('href'));
            return {{
                text: link.textContent,
                href: link.getAttribute('href'),
                tag: target.tagName,
                page: target.getAttribute('page'),
            }};
        """)
        assert link == {
            'text': '2',
            'href': '#html2pdf4docPage2',
            'tag': 'HTML2PDF4DOC-PAGE',
            'page': '2',
        }, link

    def test_zone(self):
        # * With a selector in data-status-panel, the panel is inside that
        # * element, not a popup.
        self.helper.open_case(path_to_this_test_file_folder, 'zone')
        self.helper.assert_html2pdf4doc_success()
        placed = self.execute_script(f"""
            const host = {PANEL};
            return {{
                parent: host.parentElement.id,
                placement: host.getAttribute('placement'),
                position: getComputedStyle(host).position,
            }};
        """)
        assert placed == {'parent': 'toolbar', 'placement': 'zone', 'position': 'static'}, placed

    def test_issue_groups(self):
        # * The issues are shown by their groups, the more serious first, and
        # * the page can style the panel with CSS variables and ::part().
        self.helper.open_case(path_to_this_test_file_folder, 'issue_groups')
        self.helper.assert_html2pdf4doc_success()
        groups = self.execute_script(f"""
            return [...{PANEL}.shadowRoot.querySelectorAll('.group')].map(group => ({{
                part: group.getAttribute('part'),
                title: group.querySelector('.group-title').textContent,
                items: group.querySelectorAll('li').length,
                color: getComputedStyle(group).color,
                titleTransform: getComputedStyle(group.querySelector('.group-title')).textTransform,
            }}));
        """)
        assert [g['part'] for g in groups] == [
            'issue-group issue-group-resources',
            'issue-group issue-group-not-supported-yet',
        ], groups
        assert [g['title'] for g in groups] == ['Resources', 'Not supported yet'], groups
        assert [g['items'] for g in groups] == [1, 1], groups
        assert groups[0]['color'] == 'rgb(1, 2, 3)', groups
        assert groups[1]['color'] != 'rgb(1, 2, 3)', groups
        assert all(g['titleTransform'] == 'uppercase' for g in groups), groups
