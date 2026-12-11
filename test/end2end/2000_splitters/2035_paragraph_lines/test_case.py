import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

# For each paragraph of the case (see its comment): the number of its lines
# counted before the layout, the number of groups of lines it was divided
# into, and how many letters stand in another place than before.
CHECK = """
return [...document.querySelectorAll('[data-check]')].map(p => {
  const name = p.dataset.check;
  const before = window.before[name];
  const after = letterPlaces(p);
  const groups = [...p.querySelectorAll('html2pdf4doc-text-group')].length;
  const lines = before.lines + Number(p.dataset.emptyLines);
  const moved = after.places.filter((x, i) => Math.abs(x - before.places[i]) > 0.5).length;
  return { name, lines, groups, moved, letters: [before.places.length, after.places.length] };
});
"""


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    def test_01(self):
        # Each paragraph is divided exactly between its lines, whatever the
        # line height, the inline elements, the alignment or the direction:
        # no letter moves, and every line is found.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        results = self.execute_script(CHECK)
        assert len(results) > 20, results

        wrong = []
        for r in results:
            # * The first two and the last two lines make one group each.
            expected_groups = r['lines'] - 2
            if r['groups'] != expected_groups or r['moved'] or r['letters'][0] != r['letters'][1]:
                wrong.append(r)
        assert not wrong, wrong
