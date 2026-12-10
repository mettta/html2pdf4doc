import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check the journal of the
        #   decisions of the layout (src/journal/decisionJournal.js): it is
        #   given outside the page by HTML2PDF4DOC.getJournal() as plain data
        #   and by HTML2PDF4DOC.journal as a live object, it is complete when
        #   the layout is finished, and it tells what a table decided.

    def test_01(self):
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        journal = self.execute_script('return HTML2PDF4DOC.getJournal()')
        assert journal['isComplete'], journal
        live_count = self.execute_script('return HTML2PDF4DOC.journal.records.length')
        assert live_count == len(journal['records']), (live_count, len(journal['records']))

        # * The rows that fit are left out: the rest is the story of the split.
        story = [
            (record['owner'], record['target'], record['decision'])
            for record in journal['records']
            if record['decision'] != 'rowFits'
        ]
        assert story == [
            ('table-1', 'row-2', 'lastRowMovesWithTfoot'),
            ('table-1', 'row-2', 'partStartsAtRow'),
            ('table-1', 'row-2', 'lastRowReducedForTfoot'),
            ('table-1', 'row-2', 'rowReduced'),
            ('table-1', 'tfoot', 'lastRowFitsWithoutBottomSignpost'),
            ('table-1', None, 'elementLaidOut'),
        ], story

        # * Each record has the exact values and the rounded ones.
        reduced = next(r for r in journal['records'] if r['decision'] == 'rowReduced')
        assert reduced['rounded']['targetHeight'] == round(reduced['values']['targetHeight']), reduced
