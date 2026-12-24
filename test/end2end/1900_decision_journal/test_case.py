import math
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
        # * The slicer first reduces the image to the room of a part that
        # * starts a page, while it plans the cut of the row; the row is not
        # * cut. The image is taller than that room, so it is reduced on any
        # * page, and the slicer reduces it here, to the room the TFOOT leaves.
        assert story == [
            ('table-1', 'row-2', 'blockReducedInRow'),
            ('table-1', 'row-2', 'lastRowReducedInPlaceForTfoot'),
            ('table-1', 'tfoot', 'lastRowFitsWithoutBottomSignpost'),
            ('table-1', None, 'elementLaidOut'),
        ], story

        # * Each record has the exact values and the rounded ones.
        # * The journal rounds as Math.round does: a half goes up. Python's
        # * round() takes a half to the even number, so it is not used here.
        reduced = next(r for r in journal['records'] if r['decision'] == 'blockReducedInRow')
        assert reduced['rounded']['reducedHeight'] == math.floor(reduced['values']['reducedHeight'] + 0.5), reduced

    def test_02(self):
        # * A block that the slicer reduces while it plans the cut of a row
        # * is in the journal, with the height it is reduced to.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="tall-box"]', 2)
        records = self.execute_script('return HTML2PDF4DOC.getJournal()')['records']
        reduced = [r for r in records if r['decision'] == 'blockReducedInRow']
        assert [r['target'] for r in reduced] == ['row-2'], records
        height = self.execute_script(
            "return document.querySelector('[data-testid=tall-box]').getBoundingClientRect().height")
        assert abs(reduced[0]['values']['reducedHeight'] - height) <= 1, (reduced, height)

    def test_03(self):
        # * Each block that the slicer reduces while it plans the cut of a
        # * row is in the journal, and the record tells whether the block is
        # * in the first piece of the row (inFirstPart). Block 1 ends the
        # * first piece, block 2 ends the second one.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page('//*[@data-testid="block-1"]', 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="block-2"]', 2)
        self.helper.assert_element_on_the_page('//*[@data-testid="p-13"]', 3)
        records = self.execute_script('return HTML2PDF4DOC.getJournal()')['records']
        reduced = [r for r in records if r['decision'] == 'blockReducedInRow']
        assert [(r['target'], r['values']['inFirstPart']) for r in reduced] == [
            ('row-1', True),
            ('row-1', False),
        ], reduced
        # * The heights in the records are the heights of the blocks on
        # * their pages, in the same order.
        heights = self.execute_script(
            "return ['block-1', 'block-2'].map(id => "
            "document.querySelector(`[data-testid=${id}]`).getBoundingClientRect().height)")
        for record, height in zip(reduced, heights):
            assert abs(record['values']['reducedHeight'] - height) <= 1, (reduced, heights)

