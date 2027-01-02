"""Generates the case catalog in demo/: index.html and one page per case.

The cases are described here, and the HTML files are made from them: a
change made by hand in a generated file is lost on the next run. See
demo/README.md.

A page of a case shows the description outside the printable area
([html2pdf4doc]), so it does not change the layout, and the case itself
inside it. Pages are 600px by 600px with margins of 50px: the content of
a page is 500px by 500px, as in the tests.

Usage: python3 demo/generate.py
"""
import html
import os

OUT = os.path.dirname(os.path.abspath(__file__))

PAGE = '''<!doctype html>
<!-- Made by demo/generate.py: change the case there, not here. -->
<html lang="en">

<head>
  <meta charset="utf-8" />
  <title>{title}</title>
  <link rel="stylesheet" href="../css/demo.css">
  <script
    defer
    data-console-assert="true"
    data-paper-height='600px'
    data-paper-width='600px'
    data-print-left-margin='50px'
    data-print-right-margin='50px'
    data-print-top-margin='50px'
    data-print-bottom-margin='50px'
    data-print-font-size='16px'{config}
    src="../../dist/bundle.js"></script>
{style}</head>

<body>
  <div class="demo-about">
    <p class="demo-nav"><a href="../index.html">All cases</a> / {section}</p>
    <h1>{title}</h1>
    <p class="demo-essence">{essence}</p>
    <h2>Expected</h2>
{expected}
{tests}  </div>
{original_switch}
  <div class="demo-stage">
{original}
    <div html2pdf4doc>
{body}
    </div>
  </div>
</body>

</html>
'''

INDEX = '''<!doctype html>
<!-- Made by demo/generate.py: change it there, not here. -->
<html lang="en">

<head>
  <meta charset="utf-8" />
  <title>Case catalog</title>
  <link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>🖼️</text></svg>">
  <link rel="stylesheet" href="css/demo.css">
</head>

<body class="demo-index">
  <h1>Case catalog</h1>
  <p>Each page shows one case of the layout, with what is expected of it.
    Pages of a case are 600px by 600px; the content of a page is 500px by
    500px. The description at the top of a case is outside the printed area
    and does not change the layout. Gray striped blocks only take space,
    to bring the case to the right place on the page.</p>
  <p>Open a page through a local server or as a file; the library is taken
    from <code>dist/bundle.js</code>, so build it first.</p>
{sections}
</body>

</html>
'''

STAR = '../assets/star.jpg'
STAR_WIDE = '../assets/star_wide.jpg'
STAR_TALL = '../assets/star_tall.jpg'
STAR_BIG = '../assets/star_big.jpg'
# * Pictures of stars with other proportions: 1344 x 768 and 768 x 1344.
STARS_HORIZONTAL = '../assets/stars_horizontal.png'
STARS_VERTICAL = '../assets/stars_vertical.png'


def pusher(h):
    return f'    <div class="demo-pusher" style="height: {h}px"></div>\n'


# * Paragraphs of ordinary text for the blocks of the cases, long enough to
# * fill the width of a block with several lines.
TEXT = [
    'A printed document is read page by page, so every page must hold whole '
    'pieces of content that make sense on their own. A paragraph can be cut '
    'between its lines, a table between its rows, and a list between its '
    'items, but an image or a chart cannot be cut at all.',
    'When a block does not fit in the space left at the bottom of a page, the '
    'layout has two choices: to make the block smaller so that it stays, or '
    'to move it to the next page and leave the space empty. Both choices have '
    'a cost, and the rules of the library weigh them.',
    'A small reduction is hardly seen by the reader, while an empty part of '
    'a page is seen at once. That is why a block that keeps most of its size '
    'is reduced and stays, and a block that would have to lose much of its '
    'size moves on and keeps it.',
    'Text is different from pictures. A reader expects all the text of a '
    'document to have the same size, and small text is hard to read. So the '
    'layout never makes text smaller to fit it in the space left on a page: '
    'text moves to the next page instead.',
    'The author of a page may give a block its own size, as a frame for a '
    'chart and its legend, or as a card with a short description. Such a '
    'block is meant to be seen as one piece, so the layout keeps it whole and '
    'does not cut it between pages.',
    'Some blocks are wider than a page, such as a wide image or a frame made '
    'for a large screen. They are reduced to the width of the page in any '
    'case, keeping their proportions, so that nothing goes past the right '
    'edge of the paper.',
    'Tables are cut between their rows, and a row is cut by the content of '
    'its cells. Each cell decides on its own blocks by the same rules as the '
    'main flow of the page, so a block behaves the same inside and outside '
    'a table.',
    'The library lays out any HTML, not only the markup made for it. It '
    'recognizes images, formulas and other special content by their tags and '
    'their geometry, and the configuration can help it where this is not '
    'enough.',
]


def text(n, start=0):
    return ''.join(f'<p>{TEXT[(start + i) % len(TEXT)]}</p>' for i in range(n))


def after():
    return ('    <p>The paragraph after the case.</p>\n'
            '    <p>One more paragraph after it.</p>\n')


def img(w, h, extra='', cls='demo-image', src=STAR):
    return f'<img class="{cls}" src="{src}" width="{w}" height="{h}" alt="star"{extra}>'


CHART = ('<svg class="demo-chart" width="300" height="280" viewBox="0 0 10 10">'
         '<rect width="10" height="10" fill="currentColor"/></svg>'
         '<p class="demo-legend">Legend: the first series and the second series.</p>')

SECTIONS = []


def section(folder, title, intro):
    SECTIONS.append(dict(folder=folder, title=title, intro=intro, cases=[]))


# * original: show the switch to the source HTML of the case. A long
# * document leaves it out, so that its content is not in the page twice.
def case(slug, title, essence, short, expected, body, style='', config='', tests=(), original=True):
    SECTIONS[-1]['cases'].append(dict(
        slug=slug, title=title, essence=essence, short=short, expected=expected,
        body=body, style=style, config=config, tests=tests, original=original))


ORIGINAL_SWITCH = '''
  <input type="checkbox" class="demo-original-switch" id="show-original">
  <label class="demo-original-label" for="show-original"></label>
'''

ORIGINAL = '''    <div class="demo-original">
      <div class="demo-original-content">
{body}
      </div>
    </div>
'''


# * ------------------------------------------------------------------
section('images', 'Images', '''An image is never cut. It stays on the page
reduced, or moves to the next page, by the base rule: it is reduced to stay
when it keeps more than 80% of its height, or when at least half of a page
is left; otherwise it moves on. An image is reduced with a CSS transform,
so the styles of the document cannot stop it.''')

case('reduced_a_little', 'Image reduced a little to stay',
     'An image of 300px with 260px left on the page.',
     'Reduced to 260px, stays on page 1.',
     ['The image keeps about 87% of its height, more than 80%, so it is '
      'reduced and stays on page 1. Moving it on would leave 260px empty '
      'for a small gain.',
      'The paragraphs after it start page 2.'],
     pusher(240) + f'    {img(300, 300)}\n' + after(),
     tests=['test/end2end/5000_whole_blocks/5007_reduce_into_half_page'])

case('reduced_into_half_page', 'Image reduced into half of a page',
     'An image of 480px with 350px left on the page, more than half of it.',
     'Reduced to 350px, stays on page 1.',
     ['The image would keep only 73% of its height, but more than half of the '
      'page is left. A smaller image is better than a half-empty page, so it '
      'is reduced and stays on page 1.'],
     pusher(150) + f'    {img(480, 480)}\n' + after(),
     tests=['test/end2end/5000_whole_blocks/5007_reduce_into_half_page'])

case('moves_on', 'Image moves to the next page',
     'An image of 300px with 150px left on the page, less than half of it.',
     'Moves to page 2 at its own size.',
     ['To stay, the image would keep only half of its height, and less than '
      'half of the page is left. It moves to page 2 and keeps its size.',
      'Page 1 ends with the space under the gray block.'],
     pusher(350) + f'    {img(300, 300)}\n' + after(),
     tests=['test/end2end/5000_whole_blocks/5007_reduce_into_half_page'])

case('taller_than_page', 'Image taller than a page',
     'An image 200px wide and 600px tall, taller than a page of 500px, with 200px left.',
     'Moves to page 2 and is reduced to the height of the page.',
     ['The image is reduced in any case, to fit a page. To stay on page 1 it '
      'would keep only 40% of the height it gets on a full page, and less '
      'than half of the page is left, so it moves to page 2 and is reduced '
      'to the height of that page, keeping its proportions.'],
     pusher(300) + f'    {img(200, 600, src=STAR_TALL)}\n' + after(),
     tests=['test/end2end/5000_whole_blocks/5007_reduce_into_half_page'])

case('wider_than_page', 'Image wider than a page',
     'An image 900px wide and 300px tall; a page is 500px wide.',
     'Stays on page 1, reduced to the width of the page.',
     ['The image is reduced to the width of the page, keeping its '
      'proportions: it becomes 500px by 167px and fits on page 1.'],
     pusher(50) + f'    {img(900, 300, src=STAR_WIDE)}\n' + after(),
     tests=['test/end2end/5000_whole_blocks/5012_reduce_by_transform'])

case('wider_than_page_reduced_more', 'Wide image reduced a little more to stay',
     'An image 900px by 300px, with 140px left on the page.',
     'Stays on page 1, reduced to 140px.',
     ['Fitted to the width of the page, the image is 167px tall, and it would '
      'be so on page 2 too. Only the reduction beyond that counts: in 140px '
      'it keeps 84% of 167px, more than 80%, so it stays on page 1.'],
     pusher(360) + f'    {img(900, 300, src=STAR_WIDE)}\n' + after(),
     tests=['test/end2end/5000_whole_blocks/5012_reduce_by_transform'])

case('bigger_than_page', 'Image bigger than a page both ways',
     'An image 900px by 900px, wider and taller than a page of 500px by 500px, with 200px left.',
     'Moves to page 2 and is reduced to fit the page.',
     ['On a full page the image is reduced to 500px by 500px in any case. '
      'To stay on page 1 it would keep only 40% of that, and less than half '
      'of the page is left, so it moves to page 2 and is reduced to fit it, '
      'keeping its proportions.'],
     pusher(300) + f'    {img(900, 900, src=STAR_BIG)}\n' + after(),
     tests=['test/end2end/5000_whole_blocks/5007_reduce_into_half_page'])

case('size_set_by_document', 'Image whose size is set by the document',
     'The stylesheet of the document sets the height of the image with !important.',
     'Reduced to the space left all the same, stays on page 1.',
     ['A new size in the style attribute of the image would lose to the '
      'stylesheet. The image is reduced with a CSS transform instead, so it '
      'is reduced to 350px and stays on page 1, without overflowing the page.'],
     pusher(150) + f'    {img(480, 480, cls="demo-image fixed-height")}\n' + after(),
     style='  <style>\n    .fixed-height {\n      display: block;\n      height: 480px !important;\n    }\n  </style>\n',
     tests=['test/end2end/5000_whole_blocks/5012_reduce_by_transform'])

case('alignment', 'Reduced images keep their alignment',
     'Two images, one in the center and one at the right edge of the line.',
     'Both reduced; the first stays in the center, the second at the right edge.',
     ['The images are in the lines of their paragraphs, aligned by '
      'text-align. The first image is reduced into the space left on page 1 '
      'and stays in the center of its line. The second one, on page 2, is '
      'reduced into the space left there and stays at the right edge of its '
      'line.'],
     pusher(150) + f'    <p style="text-align: center">{img(400, 400, cls="")}</p>\n'
     + pusher(150) + f'    <p style="text-align: right">{img(400, 400, cls="")}</p>\n' + after(),
     tests=['test/end2end/5000_whole_blocks/5012_reduce_by_transform'])

case('inline_svg', 'SVG on its own and SVG in a line of text',
     'An SVG drawing that stands on its own, and a small SVG icon in a line of text.',
     'The drawing is placed like an image; the icon stays in its line.',
     ['The SVG of 400px stands on its own with 300px left on page 1, more '
      'than half of the page: it is reduced to 300px and stays, like an '
      'image.',
      'The icon in the line of text after it is part of the line and is not '
      'changed.'],
     pusher(200)
     + '    <svg width="400" height="400" viewBox="0 0 10 10" style="display: block"><circle cx="5" cy="5" r="4.5" class="demo-svg-fill"/></svg>\n'
     + '    <p>A line with an icon <svg width="16" height="16" viewBox="0 0 10 10"><circle cx="5" cy="5" r="5" class="demo-svg-fill"/></svg> inside it.</p>\n'
     + after(),
     tests=['test/end2end/5000_whole_blocks/5009_inline_svg'])

case('image_with_margin', 'Image with a margin of its own',
     'An image of 400px with a top margin of 100px, with 300px left after the margin.',
     'Keeps its margin, is reduced to 300px and stays on page 1.',
     ['The image is drawn 100px below the gray block, its own margin, and '
      'ends at the bottom of page 1. The paragraphs after it start page 2.'],
     pusher(100) + '    ' + img(300, 400, " style='display: block; margin-top: 100px'") + '\n' + after(),
     tests=['test/end2end/5000_whole_blocks/5017_reduced_block_margins'])

case('svg_with_margin', 'Inline SVG with a margin of its own',
     'An SVG of 400px with a top margin of 100px, with 300px left after the margin.',
     'Placed as the image is: keeps its margin, is reduced and stays on page 1.',
     ['The SVG is drawn 100px below the gray block, its own margin, and ends '
      'at the bottom of page 1. The paragraphs after it start page 2.'],
     pusher(100) + '    <svg class="demo-chart" style="display: block; margin-top: 100px" '
     'width="300" height="400" viewBox="0 0 3 4"><rect width="3" height="4" '
     'fill="currentColor"/></svg>\n' + after(),
     tests=['test/end2end/5000_whole_blocks/5017_reduced_block_margins'])

case('figure_with_caption', 'Figure with its caption',
     'A figure: an image and a caption of two paragraphs, in the tags figure and figcaption.',
     'Placed as one block; only the image is reduced, the caption keeps its size.',
     ['The figure is one illustration, so it is placed as one block. It does '
      'not fit in the space left, and more than half of the page is left, so '
      'it is reduced and stays on page 1 with its caption.',
      'Only the image is reduced. The caption keeps the size of the text of '
      'the page, so that it stays readable.'],
     pusher(150)
     + f'    <figure style="margin: 0">{img(360, 360)}<figcaption><p>Figure 1. The caption of the image.</p>'
       '<p>A legend of the figure in a second paragraph.</p></figcaption></figure>\n'
     + after(),
     tests=['test/end2end/5000_whole_blocks/5010_media_recognition'])

case('figure_with_several_images', 'Figure with several images',
     'A figure of two images of the same size, one under another, and a caption after them; the caption does not fit under the second image.',
     'Both images are reduced with one scale and stay aligned; the caption stays with them on page 1.',
     ['The second image fits on page 1, but the caption under it does not. A '
      'caption is not left without the image next to it, so the image is '
      'reduced to keep the caption on the page.',
      'The figure on one page is one picture, and its author has likely '
      'aligned its images. So the reduction is shared by all the images of '
      'the figure on the page, with one scale: both images get a little '
      'smaller, and their right edges stay on one line. Whether the block '
      'stays on the page is decided by the last image alone, by the same '
      'rule as for any image.'],
     pusher(70)
     + f'    <figure style="margin: 0">{img(220, 220)}{img(220, 220)}'
       '<figcaption>Figure 3. Two stars of the same size, one under another.</figcaption></figure>\n'
     + after(),
     tests=['test/end2end/5000_whole_blocks/5015_figure_several_images'])

INLINE = ' style="display: inline-block; vertical-align: top"'

case('figure_with_images_in_a_line', 'Figure with images side by side',
     'A figure of two images side by side in one line and a caption; the line does not fit in the space left.',
     'The line of images is reduced as one picture, with one scale, and stays on page 1 with its caption.',
     ['Images that stand side by side in one line are one picture for the '
      'reader. They are placed as one block: they are not separated, and '
      'when the line does not fit, both images are reduced with one scale, '
      'so they stay the same size and on one line. The caption stays with '
      'them and keeps its size.'],
     pusher(230)
     + '    <figure style="margin: 0">' + img(171, 300, INLINE, cls='', src=STARS_VERTICAL)
     + ' ' + img(171, 300, INLINE, cls='', src=STARS_VERTICAL)
     + '<figcaption>Figure 5. Two pictures side by side.</figcaption></figure>\n'
     + after(),
     tests=['test/end2end/5000_whole_blocks/5015_figure_several_images'])

case('figure_cut_between_pages', 'Figure cut between pages',
     'A figure of four images of 245px, one under another, and a caption; it is taller than a page.',
     'Cut between its images; the images on page 2 share one scale, the images on page 1 keep their size.',
     ['The figure is taller than a page, so it is cut between its images. '
      'Each page holds its own part of the figure, and each part is a picture '
      'of its own.',
      'Images 1 and 2 fill page 1 and keep their size. Images 3 and 4 and the '
      'caption are on page 2. The caption does not fit under image 4, so the '
      'images on page 2 are reduced a little, both with one scale.'],
     f'    <figure style="margin: 0">{img(245, 245)}{img(245, 245)}{img(245, 245)}{img(245, 245)}'
     '<figcaption>Figure 4. Four stars of the same size.</figcaption></figure>\n'
     + after(),
     tests=['test/end2end/5000_whole_blocks/5015_figure_several_images'])

case('caption_from_config', 'Caption listed in the config',
     'A block holds a paragraph, an image, a caption p.caption and more paragraphs; the config lists .caption in data-caption-selectors.',
     'The caption moves to page 2 with the image, instead of staying alone on page 1.',
     ['Without the tags of a figure, the library cannot know that the line '
      'after the image is its caption. The config says so: a caption right '
      'before or right after an image is placed with it as one block.',
      'Here the caption stands before the image. The image keeps too little '
      'of its size in the space left, so it moves to page 2, and the caption '
      'moves with it. Only the image could be reduced: the caption keeps the '
      'size of the text.'],
     pusher(280)
     + '    <div><p>A paragraph before the figure.</p>'
       '<p class="caption"><b>Figure 2.</b> The caption above the image.</p>'
       f'{img(360, 360)}<p>A paragraph after the figure.</p></div>\n'
     + after(),
     config="\n    data-caption-selectors='.caption'",
     tests=['test/end2end/5000_whole_blocks/5014_media_config'])

case('no_scale', 'Image that must keep its size',
     'The config lists the image in data-no-scale-selectors.',
     'Not reduced into the space left: moves to page 2 at its own size.',
     ['The image of 300px would be reduced a little to stay in the 260px '
      'left, as in the first case. It must keep its size, so it moves to '
      'page 2 instead.'],
     pusher(240) + f'    {img(300, 300, " data-keep")}\n' + after(),
     config="\n    data-no-scale-selectors='[data-keep]'",
     tests=['test/end2end/5000_whole_blocks/5008_no_scale'])

# * ------------------------------------------------------------------
section('whole_blocks', 'Blocks placed whole', '''Some blocks are not cut
between pages, for different reasons. The type of the block tells why, and
how it is placed: an empty box with a set height is placed like an image;
a block with a set height and content, a formula and other content with
text move to the next page and are reduced only to fit a page.''')

case('box', 'Empty box with a set height',
     'An empty block 480px tall, where a chart is drawn in layers out of the flow.',
     'Placed like an image: reduced into the space left, stays on page 1.',
     ['The block has no content in the flow, so there is nothing to cut. It '
      'is placed like an image: 350px are left, more than half of the page, '
      'so it is reduced as a whole, with its layers, and stays on page 1.'],
     pusher(150)
     + '    <div class="demo-box layers" style="height: 480px; width: 300px">'
       '<div style="top: 20px"></div><div style="top: 200px"></div><div style="top: 400px"></div></div>\n'
     + after(),
     style='  <style>\n    .layers {\n      position: relative;\n    }\n\n    .layers > div {\n'
           '      position: absolute;\n      left: 20px;\n      width: 120px;\n      height: 50px;\n'
           '      background: var(--demo-layer);\n    }\n  </style>\n',
     tests=['test/end2end/5000_whole_blocks/5010_media_recognition'])

case('chart_with_legend', 'Chart with a legend in a block with a set height',
     'A block 360px tall holds a chart and a line of legend; 350px are left on the page.',
     'Moves to page 2 whole, at its own size.',
     ['The height set for the block holds its size, so the block is placed '
      'whole: the legend is not cut off from the chart.',
      'The block holds text, so it is not reduced into the space left, even '
      'into more than half of a page, as an image would be. It moves to page 2 '
      'and keeps its size.'],
     pusher(150) + f'    <div class="demo-sized" style="height: 360px">{CHART}</div>\n' + after(),
     tests=['test/end2end/5000_whole_blocks/5013_sized'])

case('card', 'Card with text and a set height',
     'A card 300px tall with two paragraphs of text, with 200px left on the page.',
     'Not cut: moves to page 2 whole.',
     ['The card is placed whole: its text is not cut between pages. It '
      'moves to page 2 and keeps its size.'],
     pusher(300) + f'    <div class="demo-sized" style="height: 300px">{text(2, 4)}</div>\n' + after(),
     tests=['test/end2end/5000_whole_blocks/5013_sized'])

case('frame_that_scrolls', 'Frame that scrolls',
     'A block 300px tall with overflow: auto, with more text than it shows.',
     'Not cut: moves to page 2 whole, printed as the browser shows it.',
     ['The frame is placed whole and printed as the browser shows it: with '
      'the part of the text that is visible in it.'],
     pusher(350) + f'    <div class="demo-sized" style="height: 300px; overflow: auto">{text(6)}</div>\n' + after(),
     tests=['test/end2end/5000_whole_blocks/5013_sized'])

case('taller_than_page', 'Block with a set height taller than a page',
     'A block 700px tall with an image of 400px in it.',
     'Moves to page 2 and is reduced as a whole to fit the page.',
     ['The layout works with the block, not with the image in it: the block '
      'is reduced as a whole, with its image, to the height of page 2.',
      'Planned: such a block is to be cut the way a printer would cut it.'],
     pusher(100) + f'    <div class="demo-sized" style="height: 700px">{img(400, 400)}</div>\n' + after(),
     tests=['test/end2end/6000_extreme_geometry/6030_set_height_taller_than_page'])

case('wider_than_page', 'Block with a set height wider than a page',
     'A block 800px wide and 300px tall, with 250px left on the page.',
     'Stays on page 1, reduced to the width of the page.',
     ['The block is reduced to the width of the page in any case, and then '
      'it is 188px tall, so it fits in the 250px left on page 1.'],
     pusher(250) + f'    <div class="demo-sized" style="height: 300px; width: 800px">{text(3, 5)}</div>\n' + after(),
     tests=['test/end2end/5000_whole_blocks/5013_sized'])

case('min_height', 'Minimum height: holds the block or not',
     'Two blocks with a minimum height: one with less text than that height, one with more.',
     'The first moves whole and is fitted to page 2; the second is cut by its text.',
     ['The first block has min-height: 700px and three paragraphs: it stands '
      'at its minimum height, which holds its size. It is placed whole, '
      'moves to page 2 and is reduced to fit it.',
      'The second block has min-height: 40px and ten paragraphs: it is '
      'as tall as its text, so it is laid out by its text, which is cut '
      'between pages and keeps its size.'],
     pusher(100)
     + f'    <div class="demo-sized" style="min-height: 700px">{text(3)}</div>\n'
     + f'    <div class="demo-sized-loose" style="min-height: 40px">{text(10, 3)}</div>\n'
     + after(),
     tests=['test/end2end/5000_whole_blocks/5013_sized'])

case('protected', 'Block that the user does not allow to cut',
     'The config lists the block in data-no-break-selectors; it holds a long text.',
     'Not reduced into the space left: moves to page 2.',
     ['The config does not allow to cut the block between pages.',
      'The block holds text, and text must stay readable, so the block is not '
      'made smaller to fit into the 350px left, though that is more than half '
      'of the page. It moves to page 2. It is taller than a page, so there it '
      'is made as tall as the page.'],
     pusher(150) + f'    <div class="demo-protected">{text(6)}</div>\n' + after(),
     config="\n    data-no-break-selectors='.demo-protected'",
     tests=['test/end2end/2000_splitters/2365_table_grid_row_block_types'])

KEPT_TABLE = ('    <table class="demo-kept keep-whole">\n'
              + ''.join(f'      <tr><td>Row {i}.</td></tr>\n' for i in range(1, 11))
              + '    </table>\n')


def kept_grid(classes, items=20):
    return (f'    <div class="{classes}">\n'
            + ''.join(f'      <div>Item {i}.</div>\n' for i in range(1, items + 1))
            + '    </div>\n')


KEPT = ('  <style>\n    .demo-kept {\n      width: 100%;\n      border-collapse: collapse;\n'
        '      background: var(--demo-protected);\n    }\n\n'
        '    .demo-kept td {\n      height: 40px;\n      padding: 0;\n    }\n\n'
        '    .demo-kept-grid {\n      display: grid;\n      grid-template-columns: 1fr 1fr;\n'
        '      line-height: 40px;\n      background: var(--demo-protected);\n    }\n\n'
        '    .set-rows {\n      grid-template-rows: 200px 200px;\n      line-height: 20px;\n    }\n  </style>\n')

case('no_break_table_moves', 'Table that the user does not allow to cut',
     'A table 400px tall, listed in data-no-break-selectors, with 350px left on the page.',
     'The table moves to page 2 and keeps its height.',
     ['The config does not allow to cut the table between pages.',
      'The table holds text, and text must stay readable, so the table is not made smaller to fit into the 350px. The whole table is on page 2.'],
     pusher(150) + KEPT_TABLE + after(),
     style=KEPT,
     config="\n    data-no-break-selectors='.keep-whole'",
     tests=['test/end2end/3000_page_break_rules/3010_no_break'])

case('no_break_grid_moves', 'Grid that the user does not allow to cut',
     'A grid 400px tall, listed in data-no-break-selectors, with 350px left on the page.',
     'The grid moves to page 2 and keeps its height.',
     ['The config does not allow to cut the grid between pages.',
      'The grid holds text, so it is not made smaller to fit into the 350px. The whole grid is on page 2.'],
     pusher(150) + kept_grid('demo-kept-grid keep-whole') + after(),
     style=KEPT,
     config="\n    data-no-break-selectors='.keep-whole'",
     tests=['test/end2end/3000_page_break_rules/3010_no_break'])

case('unsupported_grid_moves', 'Grid whose layout is not supported yet',
     'A grid 400px tall whose rows have heights set with grid-template-rows, with 350px left on the page.',
     'The grid moves to page 2, and the user gets a message.',
     ['The library cannot split a grid with rows of set heights yet. So it keeps the grid in one piece.',
      'The grid holds text, so it is not made smaller. The whole grid is on page 2, and the panel says that its layout is not supported.'],
     pusher(150) + kept_grid('demo-kept-grid set-rows', items=4) + after(),
     style=KEPT,
     tests=['test/end2end/3000_page_break_rules/3010_no_break'])

STAR_CONTAIN = ' style="object-fit: contain"'

# * Six lines: a split keeps at least two of them together, 40px.
AFTER_LINES = ('    <p>' + '<br>'.join(f'Line {i} of the paragraph after.' for i in range(1, 7))
               + '</p>\n')

NO_HANGING = "\n    data-no-hanging-selectors='.keep-with-next'"

case('no_hanging_sized_block_moves', 'No-hanging block with a set height',
     'A block with a set height of 300px, listed in data-no-hanging-selectors, with 200px left on the page.',
     'The block is not cut: it moves to page 2.',
     ['The block must not be the last element on a page. It also has a set height, and such a block is placed as one piece, so it is not cut between its paragraphs.',
      'The whole block is on page 2, and the paragraph after it follows it there.'],
     pusher(300) + f'    <div class="demo-sized keep-with-next" style="height: 300px">{text(2, 4)}</div>\n'
     + AFTER_LINES,
     config=NO_HANGING,
     tests=['test/end2end/3000_page_break_rules/3020_no_hanging'])

case('no_hanging_image_room_for_text_moves', 'No-hanging image that moves',
     'An image 440px tall that must not be the last element on a page, with 350px left on the page.',
     'The image moves to page 2 and keeps its height.',
     ['The image could be made 350px tall and stay on page 1, but then nothing would follow it there.',
      'On page 2, 60px are left under the image. The paragraph needs at least 40px, because its first two lines are not separated. So the paragraph starts right under the image.'],
     pusher(150) + f'    {img(300, 440, STAR_CONTAIN, cls='demo-image keep-with-next')}\n'
     + AFTER_LINES,
     config=NO_HANGING,
     tests=['test/end2end/3000_page_break_rules/3020_no_hanging'])

case('no_hanging_image_reduced_for_text_moves', 'No-hanging image that moves and gets smaller',
     'An image 470px tall that must not be the last element on a page, with 350px left on the page.',
     'The image moves to page 2 and is made 460px tall.',
     ['The paragraph after the image needs at least 40px under it, because its first two lines are not separated.',
      'On page 2, 30px are left under the image at its own height. So it is made 460px tall, and the paragraph starts right under it.'],
     pusher(150) + f'    {img(300, 470, STAR_CONTAIN, cls="demo-image keep-with-next")}\n'
     + AFTER_LINES,
     config=NO_HANGING,
     tests=['test/end2end/3000_page_break_rules/3020_no_hanging'])

case('no_hanging_box_page_tall_moves', 'No-hanging box as tall as a page',
     'An empty box 500px tall that must not be the last element on a page, with 350px left on the page.',
     'The box moves to page 2 and is made 460px tall.',
     ['The box is as tall as a whole page. The paragraph after it needs at least 40px under it.',
      'So the box is on page 2, made 460px tall, and the paragraph starts right under it.'],
     pusher(150) + '    <div class="demo-box keep-with-next" style="height: 500px; width: 300px"></div>\n'
     + AFTER_LINES,
     config=NO_HANGING,
     tests=['test/end2end/3000_page_break_rules/3020_no_hanging'])

case('no_hanging_image_no_room_for_next_block_stays', 'No-hanging image that stays',
     'An image 450px tall that must not be the last element on a page, followed by a block of 300px that must not be cut.',
     'The image is made smaller and stays on page 1.',
     ['To have the block under the image on page 2, the image would have to be 200px tall, less than half of its height. An image is not made that small.',
      'So on page 2 the image would be the last element as well. It is made 350px tall and stays on page 1.'],
     pusher(150) + f'    {img(300, 450, STAR_CONTAIN, cls="demo-image keep-with-next")}\n'
     + f'    <div class="demo-protected keep-whole" style="height: 300px">{text(2)}</div>\n',
     config=NO_HANGING + "\n    data-no-break-selectors='.keep-whole'",
     tests=['test/end2end/3000_page_break_rules/3020_no_hanging'])

case('formula', 'Formula on its own line',
     'A MathJax formula of 200px with 175px left on the page.',
     'Not reduced: moves to page 2 at its own size.',
     ['A formula is text, not a picture. An image would be reduced a little '
      'to stay, but a formula is never reduced into the space left: it moves '
      'to page 2 and keeps its size.',
      'The markup and the style imitate what MathJax makes.'],
     pusher(325)
     + '    <mjx-container class="MathJax" jax="SVG" display="true"><svg width="200" height="200" viewBox="0 0 10 10">'
       '<text x="1" y="6" font-size="3">x = y</text></svg></mjx-container>\n'
     + after(),
     style='  <style>\n    /* * As the MathJax stylesheet does for a formula on its own line. */\n'
           '    mjx-container[display="true"] {\n      display: block;\n      text-align: center;\n'
           '      margin: 0;\n    }\n  </style>\n',
     tests=['test/end2end/5000_whole_blocks/5011_formulas'])

case('listed_as_media', 'Block listed as media in the config',
     'A drawing made of lines of text in a div; the config lists it in data-media-selectors.',
     'Not cut between its lines: reduced into the space left as one picture.',
     ['By itself, the library takes the block for text and cuts it between '
      'its lines. The config says it is a picture, so it is placed like an '
      'image: more than half of the page is left, and the whole block is '
      'reduced into that space and stays on page 1.'],
     pusher(150)
     + '    <div class="drawing" style="width: 300px; background: var(--demo-box)">'
     + ''.join(f'<p>Line {i} of a drawing made of text.</p>' for i in range(1, 16)) + '</div>\n'
     + after(),
     config="\n    data-media-selectors='.drawing'",
     tests=['test/end2end/5000_whole_blocks/5014_media_config'])

# * ------------------------------------------------------------------
# * Blocks and lines taller than a page whose height does not come from a
# * set height or from children that the layout can split. An empty block is
# * a box whatever gives it its height (isEmptyBox), and an element of no
# * type with nothing to split by is reduced as a whole when it is taller
# * than a page (the end of _parseNode in pages.js). See docs/OVERFLOW.md.
TALL_STYLE = ('  <style>\n    .demo-tall {\n      background: var(--demo-box);\n'
              '      border: 4px solid var(--demo-line);\n    }\n\n'
              '    .demo-tall-before::before {\n      content: "";\n      display: block;\n'
              '      height: 800px;\n    }\n\n'
              '    .demo-tall-line {\n      background: rgba(255, 120, 0, 0.25);\n    }\n  </style>\n')

case('set_height', 'Empty block with a set height of 800px',
     'An empty block 800px tall by its height, after a block of 150px.',
     'Placed like an image: reduced into the 350px left, stays on page 1.',
     ['The block is an empty box: it has a set height and no content. It is '
      'placed whole, like an image: 350px are left on page 1, more than half '
      'of the page, so it is reduced into that space and stays. This is the '
      'block to compare the next cases with.'],
     pusher(150) + '    <div class="demo-tall" style="height: 800px"></div>\n' + after(),
     style=TALL_STYLE,
     tests=['test/end2end/5000_whole_blocks/5010_media_recognition'])

case('padding', 'Empty block 800px tall by its padding',
     'An empty block with a padding of 400px at the top and at the bottom, after a block of 150px.',
     'Placed like an image: reduced into the 350px left, stays on page 1.',
     ['The block has no content, so there is nothing to cut. Where its height '
      'comes from does not matter: it is a box, as the block with a set height '
      'is, and it is placed like an image. 350px are left on page 1, more than '
      'half of the page, so it is reduced into that space and stays.'],
     pusher(150) + '    <div class="demo-tall" style="padding: 400px 0"></div>\n' + after(),
     style=TALL_STYLE)

case('before_element', 'Block 800px tall by its ::before element',
     'A block whose only content is a ::before element 800px tall, after a block of 150px.',
     'Placed like an image: reduced into the 350px left, stays on page 1.',
     ['A ::before element is not a child that the library sees, so the block '
      'has no content to cut. It is a box, placed as the block with the '
      'padding is.'],
     pusher(150) + '    <div class="demo-tall demo-tall-before"></div>\n' + after(),
     style=TALL_STYLE)

case('tall_line', 'Line of text taller than a page',
     'A paragraph of one line with a line-height of 800px, after a block of 150px.',
     'Moves to page 2 and is reduced to the height of the page.',
     ['A line cannot be cut, and it is taller than a page. It is text, so it '
      'is not reduced into the space left on page 1: it moves to page 2 and '
      'is reduced to fit the page there. The status panel has a note about '
      'it. The orange background shows the box of the paragraph.'],
     pusher(150) + '    <p class="demo-tall-line" style="line-height: 800px">One tall line.</p>\n' + after(),
     style=TALL_STYLE)

case('tall_lines', 'Paragraph of lines taller than a page',
     'A paragraph of two lines, each with a line-height of 700px, after a block of 150px.',
     'Not cut between its lines: moves to page 2 whole and is reduced to fit the page.',
     ['Each line is taller than a page. A paragraph of fewer than four lines '
      'is not cut, so that a cut never leaves one line alone. So the paragraph '
      'has nothing to split by: it moves to page 2 whole and is reduced to fit '
      'the page there. The status panel has a note about it. The orange '
      'background shows the box of the paragraph.'],
     pusher(150)
     + '    <p class="demo-tall-line" style="line-height: 700px; width: 200px">'
       'First line of text. Second line of text.</p>\n'
     + after(),
     style=TALL_STYLE)

# * ------------------------------------------------------------------
section('oversized_edges', 'Extreme paddings and borders', '''A block whose own
padding or border does not fit a page is an extreme case: the layout cuts the
edge off the content, so that the document is still laid out and the content
keeps its size.''')

# * A padding or border too tall for a page is cut off into a piece of its own
# * (see "An edge that is too tall" in docs/OVERFLOW.md). The border shows
# * where the block is cut.
WRAPPER_EDGE_TEXT = ('      <p>Text of the block, a few words to make a line or two of ordinary text in it.</p>\n'
                     '      <p>Text of the block, a few words to make a line or two of ordinary text in it.</p>\n')
WRAPPER_EDGE_ABOUT = ('The {what} does not fit a page, so it is cut off into a separate piece, which is '
                      'reduced {rest} The status panel has a note with the number of the page.')
ABOVE_TEXT = ('into the space left on page 1, as an image would be. The text of the block starts '
              'page 2 at its own size.')
BELOW_TEXT = 'to fit page 2. The text of the block stays on page 1 at its own size.'
for slug, title, essence, what, rest, wrapper_style in [
    ('wrapper_padding_top', 'Wrapper with a padding taller than a page above its content',
     'A block with a padding-top of 700px and two paragraphs in it, after a block of 150px.',
     'padding above the first paragraph', ABOVE_TEXT, 'border: 4px solid #c60; padding-top: 700px'),
    ('wrapper_padding_bottom', 'Wrapper with a padding taller than a page below its content',
     'A block with two paragraphs in it and a padding-bottom of 700px, after a block of 150px.',
     'padding below the last paragraph', BELOW_TEXT, 'border: 4px solid #c60; padding-bottom: 700px'),
    ('wrapper_border_top', 'Wrapper with a border taller than a page',
     'A block with a border-top of 600px and two paragraphs in it, after a block of 150px.',
     'border above the first paragraph', ABOVE_TEXT,
     'border: 4px solid #c60; border-top: 600px solid rgba(0, 160, 0, 0.3)'),
]:
    case(slug, title, essence,
         'The edge is cut off into a separate piece and reduced; the text keeps its size.',
         [WRAPPER_EDGE_ABOUT.format(what=what, rest=rest)],
         pusher(150)
         + f'    <div class="demo-tall-line" style="{wrapper_style}">\n'
         + WRAPPER_EDGE_TEXT
         + '    </div>\n'
         + after(),
         style=TALL_STYLE,
         tests=['test/end2end/6000_extreme_geometry/6010_edge_taller_than_page'])

for slug, title, essence, body_html in [
    ('image_only_wrapper', 'Image in a block with a padding taller than a page',
     'A block whose only content is an image of 420px, with a padding-top of 700px, after a block of 150px.',
     '    <div class="demo-tall-line" style="border: 4px solid #c60; padding-top: 700px">\n'
     '      ' + img(420, 420, " style='display: block'") + '\n    </div>\n'),
    ('figure_in_oversized_edge', 'Figure with a padding taller than a page',
     'A figure with an image of 380px and its caption, with a padding-top of 700px, after a block of 150px.',
     '    <figure class="demo-tall-line" style="margin: 0; border: 4px solid #c60; padding-top: 700px">\n'
     '      ' + img(380, 380, " style='display: block'") + '\n'
     '      <figcaption>The caption of the image.</figcaption>\n    </figure>\n'),
]:
    case(slug, title, essence,
         'The padding is cut off into a separate piece; the image keeps its size.',
         ['The padding does not fit a page together with the image, so it is cut '
          'off into a piece of its own. The image starts the next page at its own '
          'size. The status panel has a note with the number of the page.'],
         pusher(150) + body_html + after(),
         style=TALL_STYLE,
         tests=['test/end2end/6000_extreme_geometry/6010_edge_taller_than_page'])

# * ------------------------------------------------------------------
# * Content drawn outside the box of its element. The layout places the box;
# * what is drawn past the bottom of the body by more than the bottom margin
# * is cut at the bottom of the body after the layout (_cutAtBottomOfBodies
# * in validator.js, see docs/OVERFLOW.md).
DRAWN_STYLE = ('  <style>\n    .demo-drawn {\n      background: rgba(0, 0, 255, 0.4);\n    }\n\n'
               '    .demo-drawn-box {\n      outline: 2px dashed #c60;\n    }\n  </style>\n')
DRAWN_KINDS = [
    ('content', 'Content past a set height',
     'A block 100px tall, its outline dashed, whose content is 200px tall',
     '<div class="demo-drawn-box" style="height: 100px"><div class="demo-drawn" style="height: 200px">'
     'The content of the block is 200px tall, 100px past its height.</div></div>'),
    ('relative', 'Block moved by position: relative',
     'A block 100px tall moved 80px down by position: relative',
     '<div class="demo-drawn" style="height: 100px; position: relative; top: 80px">'
     'This block is moved 80px down by position: relative.</div>'),
    ('transform', 'Block moved by a transform',
     'A block 100px tall moved 80px down by a transform',
     '<div class="demo-drawn" style="height: 100px; transform: translateY(80px)">'
     'This block is moved 80px down by a transform.</div>'),
]

section('drawn_outside', 'Content drawn outside its element', """Some content is
drawn outside the box of its element: content that goes past a set height,
or an element moved by position: relative or by a transform. The layout
places the box and does not see it. The bottom margin of the sheet takes in
what goes past the bottom of the body by less than the margin; what goes
further would make the printer add a page, or print its tail at the top of
the next sheet. The library cuts it at the bottom of the body after the
layout, and keeps what is drawn above that line as it is. See "Content drawn
outside the box of its element" in docs/OVERFLOW.md.""")

for slug, title, essence, block in DRAWN_KINDS:
    case(f'{slug}_end', f'{title}, at the end of the document',
         f'{essence}, ending the document at the bottom of the body of page 1.',
         'Cut at the bottom of the body; one page is printed.',
         ['The box of the block fits on page 1, and what it draws goes past the '
          'bottom of the body by more than the bottom margin of 50px. Without '
          'the cut, the printer would add a page for it. It is cut at the bottom '
          'of the body: what is drawn above that line stays, and one page is '
          'printed.'],
         pusher(400) + f'    {block}\n',
         style=DRAWN_STYLE,
         tests=['test/end2end/1500_vertical_overflow/1510_drawn_past_page'])
    case(f'{slug}_middle', f'{title}, in the middle of the document',
         f'{essence}, at the bottom of page 1, with paragraphs after it on page 2.',
         'Cut at the bottom of the body; nothing of it is printed on page 2.',
         ['The paragraphs after the block start page 2. Without the cut, the '
          'part of what the block draws past the bottom margin would be printed '
          'at the top of page 2, over them. It is cut at the bottom of the body, '
          'and page 2 starts clean.'],
         pusher(400) + f'    {block}\n' + after(),
         style=DRAWN_STYLE,
         tests=['test/end2end/1500_vertical_overflow/1510_drawn_past_page'])

# * ------------------------------------------------------------------
section('tables', 'Tables and grids', '''A table or a grid row is cut
between pages by the content of its cells. Each cell decides on its own
blocks, by the same rules as the main flow of the page.''')

TABLE_STYLE = ('  <style>\n    table {\n      width: 100%;\n      border-collapse: collapse;\n    }\n\n'
               '    td {\n      border: 1px solid var(--demo-line);\n      padding: 4px 8px;\n'
               '      vertical-align: top;\n    }\n  </style>\n')

case('less_than_two_lines', 'Less than two lines of text left',
     'A table row with an image of 30px starts with less than two lines of text left on the page.',
     'The row moves to page 2; nothing is reduced into the space left.',
     ['35px are left on page 1. Less than two lines of text is too little '
      'space for any content of a row. The image would keep more than 80% of '
      'its height there, but the row moves to page 2, and nothing is reduced '
      'into that space, not even a small image.'],
     pusher(465)
     + f'    <table><tr><td>{img(30, 30)}</td><td>Text next to the image.</td></tr></table>\n'
     + after(),
     style=TABLE_STYLE,
     tests=['test/end2end/2000_splitters/2270_grid_no_hanging'])

case('image_in_the_middle_of_a_cell', 'Image in the middle of a table cell',
     'A cell holds a paragraph, an image and more paragraphs; the image does not fit under the first paragraph.',
     'The image is reduced by the same rule as in the main flow; the rest of the cell goes to page 2.',
     ['The image is in the middle of the cell, after a paragraph. More than half '
      'of the page is left under them, so the image is reduced into that '
      'space and stays on page 1. The part of the row ends with it, and the '
      'paragraphs after it start the next part of the row on page 2.'],
     pusher(60)
     + f'    <table><tr><td>{text(1)}{img(420, 420)}{text(2, 1)}</td></tr></table>\n'
     + after(),
     style=TABLE_STYLE,
     tests=['test/end2end/2000_splitters/2345_table_grid_row_middle_block'])

FRAME = 'style="padding: 12px; border: 4px solid #c60; background: #fff3e0"'

case('framed_image_in_a_cell', 'Image in a frame in a table cell',
     'A cell holds a paragraph, an image in a frame (a wrapper with padding, a border and a background) and more paragraphs.',
     'The image is reduced inside its frame; the frame keeps its padding and border.',
     ['The image does not fit under the first paragraph, and it is reduced '
      'into the space left, as in the case of an image in the middle of a '
      'cell. Only the image is reduced: the frame around it keeps its '
      'padding and its border, as the author made them, and stays as wide '
      'as the cell.'],
     pusher(60)
     + f'    <table><tr><td>{text(1)}<div {FRAME}>{img(420, 420)}</div>{text(2, 1)}</td></tr></table>\n'
     + after(),
     style=TABLE_STYLE,
     tests=['test/end2end/5000_whole_blocks/5010_media_recognition'])

case('frame_at_the_end_of_a_part', 'Frame at the end of a part of a row',
     'A cell holds a paragraph, a note in a frame, and an image that does not fit under the note.',
     'The note stays on page 1 whole, with all its borders; the image moves to page 2.',
     ['The image keeps too little of its size in the space left, so it moves '
      'to the next part of the row, on page 2. The part on page 1 ends with '
      'the note. The note ends there: nothing of it goes on to page 2, so it '
      'keeps its bottom padding and border.',
      'Only an element that is cut, and goes on to the next part, loses its '
      'padding and border on the side of the cut. Here such an element is '
      'only the table cell.'],
     pusher(160)
     + f'    <table><tr><td>{text(1)}<div {FRAME}>{text(1, 4)}</div>{img(300, 300)}{text(1, 1)}</td></tr></table>\n'
     + after(),
     style=TABLE_STYLE,
     tests=['test/end2end/2000_splitters/2335_table_grid_row_cut_edges'])

case('card_in_a_cell', 'Card with a set height in a table cell',
     'A cell holds a paragraph and a card 200px tall; the card does not fit under the paragraph.',
     'The paragraph stays on page 1; the card moves to page 2 whole.',
     ['The card is placed whole in the cell, as in the main flow: it moves to '
      'the next part of the row on page 2 and keeps its size.'],
     pusher(250)
     + f'    <table><tr><td>{text(1, 6)}<div class="demo-sized" style="height: 200px">{text(1, 4)}</div></td></tr></table>\n'
     + after(),
     style=TABLE_STYLE,
     tests=['test/end2end/5000_whole_blocks/5013_sized'])

case('tall_cell', 'Table cell set taller than a page',
     'A table cell is 700px tall by a stylesheet, with an image of 300px.',
     'The height of the cell is removed with a warning; the row stays on page 1.',
     ['A cell is a part of a table and cannot be placed or reduced on its own, '
      'and such a height means nothing on a printed page. The height is '
      'removed before the layout, and the browser console gets a warning. '
      'The row is as tall as its image and stays on page 1.'],
     pusher(100)
     + f'    <table><tr><td class="tall">{img(300, 300)}</td><td>Text in the second cell.</td></tr></table>\n'
     + after(),
     style=TABLE_STYLE.replace('  </style>', '\n    td.tall {\n      height: 700px;\n    }\n  </style>'),
     tests=['test/end2end/6000_extreme_geometry/6030_set_height_taller_than_page'])

case('tall_grid_item', 'Grid item set taller than a page',
     'An item of a grid is 700px tall by a stylesheet, with a paragraph of text.',
     'The height of the item is removed with a warning; the grid stays on page 1.',
     ['As with a table cell: the height is removed before the layout, with a '
      'warning in the browser console, and the grid is as tall as its content.'],
     pusher(100)
     + f'    <div class="demo-grid"><div class="tall">{text(1, 6)}</div><div>The second item.</div></div>\n'
     + after(),
     style='  <style>\n    .demo-grid {\n      display: grid;\n      grid-template-columns: 1fr 1fr;\n'
           '      gap: 4px;\n    }\n\n    .demo-grid > * {\n      border: 1px solid var(--demo-line);\n    }\n\n'
           '    .demo-grid > .tall {\n      height: 700px;\n    }\n  </style>\n',
     tests=['test/end2end/6000_extreme_geometry/6030_set_height_taller_than_page'])

GRID_CUT_STYLE = ('  <style>\n    .demo-grid {\n      display: grid;\n      grid-template-columns: 120px minmax(0, 1fr);\n'
                  '      gap: 4px;\n      border: 3px solid var(--demo-line);\n      padding: 6px;\n'
                  '      background: #dcecfa;\n    }\n\n    .demo-grid > * {\n'
                  '      border: 1px solid var(--demo-line);\n      padding: 4px 8px;\n      background: #fff;\n    }\n{extra}  </style>\n')


GRID_CUT_NOTE = ('Where the grid is cut, it goes on to the next page, so it is open '
                 'there: the grid and the cells of the cut long row have no border '
                 'and no padding on the cut side. Where a part ends between two rows '
                 '(page 1), the rows above the cut are whole and keep their borders.')


# * A long cell of a grid row: numbered paragraphs of 6 to 8 lines, so that
# * it is seen where the cell goes on after a page; the first one starts
# * with bold words.
def grid_long_cell(paragraphs=14):
    return ''.join(
        f'<p>{"<b>Start of the cell.</b> " if i == 0 else ""}{i + 1}. {TEXT[i % len(TEXT)]} '
        f'{TEXT[(i + 3) % len(TEXT)].split(". ")[0]}.</p>'
        for i in range(paragraphs))


# * A grid of three short rows and a row with a long cell. A short row has
# * one line of text and is not cut. The space above the grid (pusher) is
# * chosen so that page 1 holds two short rows: the third moves to page 2
# * whole, so page 1 ends between two rows; the long row starts on page 2
# * and is cut, so the next pages end inside it.
def grid_rows_with_long_cell():
    short = lambda n: f'<div>Label {n}</div><div><p>A short row.</p></div>'
    return ('    <div class="demo-grid">'
            + ''.join(short(n) for n in (1, 2, 3))
            + f'<div>Label 4</div><div>{grid_long_cell(7)}</div>'
            + '</div>\n')


case('grid_row_cut_without_cell_margins', 'Grid row cut across pages, cells without margins',
     'A grid of three short rows and one long row; the cells have no margins.',
     'Each part of the row fills its page; the paragraphs are cut between their lines.',
     ['The short rows have one line of text and are not cut: row 3 does not '
      'fit at the end of page 1 and moves to page 2 whole, so page 1 ends '
      'between two rows. The long row (row 4) is cut '
      'between the lines of its text, one part per page. A paragraph is cut '
      'so that at least two of its lines stay on each page, so the space '
      'under a part is less than two lines. The grid has a border of 3px and '
      'a padding of 6px, it is light blue, and its cells are white. The paragraphs of the long cell are numbered, so it is seen '
      'where the cell goes on; it starts with bold words. This case is for '
      'comparison with the next one, where the cells have margins.',
      GRID_CUT_NOTE],
     pusher(390)
     + grid_rows_with_long_cell()
     + after(),
     style=GRID_CUT_STYLE.replace('{extra}', ''),
     tests=['test/end2end/2000_splitters/2240_grid_cell_margins'])

case('grid_row_cut_with_cell_margins', 'Grid row cut across pages, cells with margins',
     'The same grid; the cells have a margin of 20px above and below.',
     'The parts fill their pages as without margins; the margins are only above the start of the row and below its end.',
     ['The margins of grid items do not collapse, so they belong to the row: '
      'they are the blue bands above and below the white cells. The short '
      'rows are not cut and keep their margins, also where page 1 ends '
      'between rows 2 and 3. Where the long row is cut, the cut edges of its '
      'parts have no margins, so the margins take no room there: the long '
      'row has its margin above its start (the bold words) and below its '
      'end only. So the parts of the long row fill their pages as in the '
      'case without margins.',
      GRID_CUT_NOTE],
     pusher(320)
     + grid_rows_with_long_cell()
     + after(),
     style=GRID_CUT_STYLE.replace('{extra}', '\n    .demo-grid > * {\n      margin: 20px 0;\n    }\n'),
     tests=['test/end2end/2000_splitters/2240_grid_cell_margins'])

TABLE_CUT_STYLE = ('  <style>\n    .demo-table {\n      width: 100%;\n      border-spacing: 4px;\n'
                   '      background: #dcecfa;\n    }\n\n    .demo-table td {\n'
                   '      border: 1px solid var(--demo-line);\n      padding: 4px 8px;\n      background: #fff;\n'
                   '      vertical-align: top;\n    }\n\n    .demo-table td:first-child {\n      width: 120px;\n    }\n{extra}  </style>\n')


# * The table of the same rows as grid_rows_with_long_cell.
def table_rows_with_long_cell():
    short = lambda n: f'<tr><td>Label {n}</td><td><p>A short row.</p></td></tr>'
    return ('    <table class="demo-table"><tbody>'
            + ''.join(short(n) for n in (1, 2, 3))
            + f'<tr><td>Label 4</td><td>{grid_long_cell(7)}</td></tr>'
            + '</tbody></table>\n')


TABLE_CUT_NOTE = ('Where the long row is cut, its cells go on to the next page, so they '
                  'are open there: they have no border and no padding on the cut side. '
                  'The table of each part keeps its own borders.')

case('table_row_cut_with_cell_margins', 'Table row cut across pages, cells with margins',
     'The table of the grid cases; its cells have a margin of 20px above and below.',
     'The margins have no effect: a table cell has no margins in CSS.',
     ['CSS does not apply margins to table cells, so the margins of 20px '
      'take no room, and the table looks as if the cells had no margins. '
      'The space between the cells is the spacing of the table '
      '(border-spacing), light blue here. Row 3 does not fit at the end of '
      'page 1 and moves to page 2 whole. The long row (row 4) is cut '
      'between the lines of its text, one part per page.',
      TABLE_CUT_NOTE],
     pusher(380)
     + table_rows_with_long_cell()
     + after(),
     style=TABLE_CUT_STYLE.replace('{extra}', '\n    .demo-table td {\n      margin: 20px 0;\n    }\n'),
     tests=['test/end2end/2000_splitters/2335_table_grid_row_cut_edges'])

case('table_row_cut_with_cell_padding', 'Table row cut across pages, cells with padding',
     'The same table; the cells have a padding of 20px above and below instead of margins.',
     'The long row has the padding only above its start and below its end, not at the cuts.',
     ['The padding of 20px is above the start of the long row (the bold '
      'words) and below its end only. Where the row is cut, the cells have '
      'no padding, so the parts in the middle give all their room to the '
      'text, as in the case with margins.',
      TABLE_CUT_NOTE],
     pusher(320)
     + table_rows_with_long_cell()
     + after(),
     style=TABLE_CUT_STYLE.replace('{extra}', '\n    .demo-table td {\n      padding-top: 20px;\n      padding-bottom: 20px;\n    }\n'),
     tests=['test/end2end/2000_splitters/2335_table_grid_row_cut_edges'])

# * The same table with a THEAD, and with borders on the table and on
# * the cells.
def table_rows_with_head():
    return table_rows_with_long_cell().replace(
        '<table class="demo-table"><tbody>',
        '<table class="demo-table"><thead><tr><th>Label</th><th>Text</th></tr></thead><tbody>')


ALL_BORDERS_STYLE = ('\n    .demo-table {\n      border: 3px solid var(--demo-line);\n      padding: 6px;\n    }\n\n'
                     '    .demo-table th {\n      border: 1px solid var(--demo-line);\n      padding: 4px 8px;\n'
                     '      background: #fff;\n      text-align: left;\n    }\n')

case('table_row_cut_all_borders_separate', 'Table cut across pages, with all its borders',
     'The table has a border of 3px and a padding of 6px; the cells have borders; the table has a THEAD.',
     'Where the table is cut, the table and the cut cells are open: no border and no padding there.',
     ['The borders are not collapsed (border-collapse: separate), so the '
      'border and the padding of the table are seen apart from the cells. '
      'Each part is a table of its own, with the THEAD. Where a part ends '
      'or starts at a cut, the table has no border and no padding on that '
      'side, and the cells of the cut long row are open there too. Where a '
      'part ends between two rows (page 1), the rows above the cut are '
      'whole and keep their borders.'],
     pusher(320)
     + table_rows_with_head()
     + after(),
     style=TABLE_CUT_STYLE.replace('{extra}', ALL_BORDERS_STYLE),
     tests=['test/end2end/2000_splitters/2335_table_grid_row_cut_edges'])

case('table_row_cut_all_borders_collapsed', 'Table cut across pages, with all its borders collapsed',
     'The same table with collapsed borders (border-collapse: collapse).',
     'Where the table is cut, only the borders of the whole rows are drawn.',
     ['With collapsed borders, the border of the table and the borders of '
      'the cells are drawn as one line, and the padding of the table is not '
      'used. Where a part ends between two rows (page 1), the line under '
      'the last row is the border of its cells. Where the long row is cut, '
      'its cells and the table are open, and there is no line. Above the '
      'continued long row, the line is the border of the cells of the THEAD.'],
     pusher(320)
     + table_rows_with_head()
     + after(),
     style=TABLE_CUT_STYLE.replace('{extra}', ALL_BORDERS_STYLE + '\n    .demo-table {\n      border-collapse: collapse;\n    }\n'),
     tests=['test/end2end/2000_splitters/2335_table_grid_row_cut_edges'])

# * The styles cases: tables or grids of different styles one after another,
# * to see how each style looks where it is cut. Each one has short rows of
# * one line, which are never cut, and one long row, which is always cut:
# * so a page ends between two short rows (a cut between rows) and inside
# * the long row (a cut through a row). The next one starts on the page
# * where the one before it ends. The number of short rows before the long
# * row is chosen for each style, so that both kinds of cut happen.
STYLES_TEXT = ('    <p class="demo-style-name">{n}. {name}</p>\n')


def styled_table(n, name, cls, before, after_rows=4, head=False, foot=False, caption=''):
    short = lambda i: f'<tr><td>Row {i}</td><td>A short row.</td></tr>'
    head_html = '<thead><tr><th>Label</th><th>Text</th></tr></thead>' if head else ''
    foot_html = '<tfoot><tr><td>Foot</td><td>The foot of the table.</td></tr></tfoot>' if foot else ''
    caption_html = f'<caption>{caption}</caption>' if caption else ''
    return (STYLES_TEXT.format(n=n, name=name)
            + f'    <table class="{cls}">{caption_html}{head_html}<tbody>'
            + ''.join(short(i) for i in range(1, before + 1))
            + f'<tr><td>Row {before + 1}</td><td>{grid_long_cell(3)}</td></tr>'
            + ''.join(short(i) for i in range(before + 2, before + 2 + after_rows))
            + f'</tbody>{foot_html}</table>\n')


def styled_grid(n, name, cls, before, after_rows=4, head=False):
    short = lambda i: f'<div>Row {i}</div><div>A short row.</div>'
    head_html = '<div class="head">Label</div><div class="head">Text</div>' if head else ''
    return (STYLES_TEXT.format(n=n, name=name)
            + f'    <div class="{cls}">{head_html}'
            + ''.join(short(i) for i in range(1, before + 1))
            + f'<div>Row {before + 1}</div><div>{grid_long_cell(3)}</div>'
            + ''.join(short(i) for i in range(before + 2, before + 2 + after_rows))
            + '</div>\n')


# * (class, name, CSS, number of short rows before the long row, options)
TABLE_STYLES = [
    ('t-separate', 'Separate borders: border-spacing 4px, cells with a border of 1px, the table with a border of 3px and a padding of 6px',
     '.t-separate { border-spacing: 4px; border: 3px solid var(--demo-line); padding: 6px; background: #dcecfa; }\n'
     '.t-separate td, .t-separate th { border: 1px solid var(--demo-line); padding: 4px 8px; background: #fff; }',
     5, dict(head=True)),
    ('t-collapse', 'Collapsed borders of 1px, with a THEAD',
     '.t-collapse { border-collapse: collapse; }\n'
     '.t-collapse td, .t-collapse th { border: 1px solid var(--demo-line); padding: 4px 8px; }',
     8, dict(head=True)),
    ('t-thick', 'Collapsed borders of 4px, the top and bottom borders of the cells in other colors',
     '.t-thick { border-collapse: collapse; }\n'
     '.t-thick td { border: 4px solid #999; border-top-color: #c00; border-bottom-color: #00c; padding: 6px 8px; }',
     9, dict()),
    ('t-zebra', 'No borders, no spacing, rows in two colors (zebra)',
     '.t-zebra { border-spacing: 0; }\n'
     '.t-zebra td { padding: 6px 8px; }\n'
     '.t-zebra tr:nth-child(odd) td { background: #eef3fb; }',
     9, dict()),
    ('t-wide-spacing', 'Separate borders: border-spacing 10px, a double border of 3px, a padding of 16px in the cells',
     '.t-wide-spacing { border-spacing: 10px; background: #f3e8fb; }\n'
     '.t-wide-spacing td { border: 3px double var(--demo-line); padding: 16px; background: #fff; }',
     6, dict()),
    ('t-head-foot', 'Collapsed dashed borders, with a THEAD and a TFOOT',
     '.t-head-foot { border-collapse: collapse; }\n'
     '.t-head-foot td, .t-head-foot th { border: 1px dashed var(--demo-line); padding: 4px 8px; }\n'
     '.t-head-foot thead, .t-head-foot tfoot { background: #eee; }',
     9, dict(head=True, foot=True)),
    ('t-margins', 'No padding in the cells; the paragraphs in the cells have margins of 12px',
     '.t-margins { border-collapse: collapse; }\n'
     '.t-margins td { border: 1px solid var(--demo-line); padding: 0 8px; }\n'
     '.t-margins td p { margin: 12px 0; }',
     9, dict()),
    ('t-lines', 'Only lines under the rows: a bottom border of 2px, a dotted border of 2px around the table, a caption',
     '.t-lines { border-collapse: collapse; border: 2px dotted var(--demo-line); }\n'
     '.t-lines td { border-bottom: 2px solid #999; padding: 6px 8px; }',
     9, dict(caption='The caption of the table')),
]

TABLE_STYLES_CSS = ('  <style>\n    .demo-stage table {\n      width: 100%;\n      margin: 0;\n    }\n\n'
                    '    .demo-stage td {\n      vertical-align: top;\n    }\n\n'
                    '    .demo-stage td:first-child {\n      width: 90px;\n    }\n\n'
                    '    .demo-style-name {\n      font-size: 13px;\n      color: var(--demo-muted);\n      margin: 12px 0 4px;\n    }\n\n'
                    + ''.join(f'    {css}\n'.replace('\n', '\n    ').rstrip(' ') + '\n' for _, _, css, _, _ in TABLE_STYLES)
                    + '  </style>\n')


# * Without signposts the parts take more of a page, so the same tables are
# * cut in other places: the numbers of short rows before the long row are
# * chosen for that case apart.
TABLE_STYLES_BEFORE_NO_SIGNPOSTS = [7, 10, 9, 15, 6, 9, 21, 6]


def table_styles_body(befores=None):
    return ''.join(styled_table(i + 1, name, cls, befores[i] if befores else before, **opts)
                   for i, (cls, name, _, before, opts) in enumerate(TABLE_STYLES)) + after()


TABLE_STYLES_EXPECTED = [
    'Each table has short rows of one line and a long row of numbered '
    'paragraphs. A page ends between two short rows (a cut between rows) '
    'and inside the long row (a cut through a row). Each table starts on the '
    'page where the one before it ends.',
    'At a cut, the table goes on, so the table of each part is open there: '
    'no border and no padding of the table on the cut side. At a cut between '
    'rows, the cells of the rows are whole and keep their borders and '
    'padding. At a cut through a row, the cells of the row are open: no '
    'border and no padding on the cut side. The spacing of a table '
    '(border-spacing) stays at both kinds of cut.',
]

case('table_styles_cut', 'Tables of different styles, cut',
     'Eight tables of different borders, spacing, padding and margins, one after another; signposts on.',
     'Each table is cut between rows and through a row; the cut sides are open.',
     TABLE_STYLES_EXPECTED + [
         'Each part that is not the last one ends with the signpost "(table '
         'continues on the next page)", and each part that is not the first '
         'one starts with the signpost "(table continued)". The THEAD is '
         'repeated in each part.'],
     table_styles_body(),
     style=TABLE_STYLES_CSS)

case('table_styles_cut_no_signposts', 'Tables of different styles, cut, without signposts',
     'The same tables with the signposts turned off.',
     'As with signposts; the parts have no signposts, so they take more of the page.',
     TABLE_STYLES_EXPECTED + [
         'The signposts are turned off (data-split-label-height is 0), so the '
         'cut sides of the parts are seen without them.'],
     table_styles_body(TABLE_STYLES_BEFORE_NO_SIGNPOSTS),
     style=TABLE_STYLES_CSS,
     config="\n    data-split-label-height='0'")

GRID_STYLES = [
    ('g-framed', 'Row gap 4px, a border of 3px and a padding of 6px around the grid, cells with a border of 1px',
     '.g-framed { gap: 4px; border: 3px solid var(--demo-line); padding: 6px; background: #dcecfa; }\n'
     '.g-framed > * { border: 1px solid var(--demo-line); padding: 4px 8px; background: #fff; }',
     11, dict()),
    ('g-no-gap', 'No gap, cells with a border of 1px (the borders of neighbors are drawn side by side)',
     '.g-no-gap { gap: 0; }\n'
     '.g-no-gap > * { border: 1px solid var(--demo-line); padding: 4px 8px; }',
     17, dict()),
    ('g-line-gap', 'Gap 1px on a dark background as the lines between the cells, no borders on the cells',
     '.g-line-gap { gap: 1px; background: var(--demo-line); border: 1px solid var(--demo-line); }\n'
     '.g-line-gap > * { padding: 4px 8px; background: #fff; }',
     12, dict(head=True)),
    ('g-wide-gap', 'Row gap 12px on a grey background, no borders on the cells',
     '.g-wide-gap { gap: 12px; background: #e4e4e4; }\n'
     '.g-wide-gap > * { padding: 6px 8px; background: #fff; }',
     4, dict()),
    ('g-margins', 'Row gap 10px and column gap 2px, a padding of 16px and a margin of 6px above and below the cells',
     '.g-margins { row-gap: 10px; column-gap: 2px; background: #f3e8fb; }\n'
     '.g-margins > * { padding: 16px; margin: 6px 0; background: #fff; border: 1px solid #999; }',
     2, dict()),
    ('g-lines', 'No gap, only a bottom border of 2px under the cells',
     '.g-lines { gap: 0; }\n'
     '.g-lines > * { border-bottom: 2px solid #999; padding: 6px 8px; }',
     14, dict()),
    ('g-dashed-head', 'Row gap 2px, a dashed border of 2px around the grid, a head row',
     '.g-dashed-head { gap: 2px; border: 2px dashed var(--demo-line); background: #dcecfa; }\n'
     '.g-dashed-head > * { padding: 4px 8px; background: #fff; }\n'
     '.g-dashed-head > .head { font-weight: bold; background: #eee; }',
     11, dict(head=True)),
    ('g-zebra', 'No gap, no borders, rows in two colors (zebra by :nth-child(4n+1) and :nth-child(4n+2))',
     '.g-zebra { gap: 0; }\n'
     '.g-zebra > * { padding: 6px 8px; }\n'
     '.g-zebra > :nth-child(4n+1), .g-zebra > :nth-child(4n+2) { background: #eef3fb; }',
     12, dict()),
    ('g-em-gap', 'Row gap 0.75em (in em, not px), cells with a border of 1px',
     '.g-em-gap { gap: 0.75em; background: #dcecfa; }\n'
     '.g-em-gap > * { border: 1px solid var(--demo-line); padding: 4px 8px; background: #fff; }',
     8, dict()),
]

GRID_STYLES_CSS = ('  <style>\n    .demo-stage [class^="g-"] {\n      display: grid;\n'
                   '      grid-template-columns: 90px minmax(0, 1fr);\n    }\n\n'
                   '    .demo-style-name {\n      font-size: 13px;\n      color: var(--demo-muted);\n      margin: 12px 0 4px;\n    }\n\n'
                   + ''.join(f'    {css}\n'.replace('\n', '\n    ').rstrip(' ') + '\n' for _, _, css, _, _ in GRID_STYLES)
                   + '  </style>\n')

case('grid_styles_cut', 'Grids of different styles, cut',
     'Nine grids of different gaps, borders, padding and margins, one after another.',
     'Each grid is cut between rows and through a row; a cut between rows shows the row gap.',
     ['Each grid has short rows of one line and a long row of numbered '
      'paragraphs. A page ends between two short rows (a cut between rows) '
      'and inside the long row (a cut through a row). Each grid starts on the '
      'page where the one before it ends. Grid parts have no signposts.',
      'At a cut, the grid goes on, so the grid of each part is open there: no '
      'border and no padding of the grid on the cut side. A cut between rows '
      'shows the row gap on both sides, so the background of the grid is seen '
      'there as between the rows, and the cells keep their borders and '
      'padding. A cut through a row shows no gap: the cells are open, with no '
      'border and no padding on the cut side, and reach the edge of the part. '
      'A grid with no gap adds nothing at a cut.'],
     ''.join(styled_grid(i + 1, name, cls, before, **opts)
             for i, (cls, name, _, before, opts) in enumerate(GRID_STYLES)) + after(),
     style=GRID_STYLES_CSS)

case('field_under_labels', 'Field under labels that must not end a page',
     'A grid of a requirement: a title and labels that must not end a page, then a field of one line.',
     'The last label moves to page 2 with its field.',
     ['The labels must not be left at the bottom of a page without their '
      'field. Under the last label there is less than two lines of text, so '
      'the field moves to page 2, and the last label goes with it.'],
     '    <div class="demo-req">\n'
     '      <div class="title html2pdf4doc-no-hanging" style="height: 95px">Requirement title</div>\n'
     + ''.join(f'      <div class="label html2pdf4doc-no-hanging">LABEL {i}:</div>\n' for i in range(1, 13))
     + '      <div class="field"><p>The text of the field.</p></div>\n'
     '    </div>\n' + after(),
     style='  <style>\n    .demo-req {\n      display: grid;\n      grid-template-columns: minmax(0, 1fr);\n'
           '      gap: 1px;\n      border: 1px solid var(--demo-line);\n      background: var(--demo-line-light);\n    }\n\n'
           '    .demo-req > * {\n      background: #fff;\n      padding: 8px 16px;\n    }\n\n'
           '    .demo-req .title {\n      font-weight: bold;\n    }\n\n'
           '    .demo-req .label {\n      padding-top: 14px;\n      padding-bottom: 0;\n'
           '      font-family: monospace;\n      font-size: 13px;\n    }\n\n'
           '    .demo-req .field p {\n      margin: 0;\n    }\n  </style>\n',
     config="\n    data-no-hanging-selectors='.html2pdf4doc-no-hanging'",
     tests=['test/end2end/2000_splitters/2270_grid_no_hanging'])

case('nested_table', 'Table inside a table cell',
     'A short table and a long table, each inside a cell of another table.',
     'The short one is kept whole; the long one is replaced with a note.',
     ['A table inside a table cell is not cut yet. The short one fits on a '
      'page and is kept whole: it moves with its row.',
      'The long one would need too much reduction to fit on a page and stay '
      'readable, so it is replaced with the note "A long table inside a table '
      'cell is not supported yet."'],
     pusher(300)
     + '    <table><tr><td><table>'
     + ''.join(f'<tr><td>Short {i}</td><td>Value {i}</td></tr>' for i in range(1, 8))
     + '</table></td></tr></table>\n'
     + '    <table><tr><td><table>'
     + ''.join(f'<tr><td>Long {i}</td><td>Value {i}</td></tr>' for i in range(1, 41))
     + '</table></td></tr></table>\n'
     + after(),
     style=TABLE_STYLE,
     tests=['test/end2end/2000_splitters/2140_table_nested'])


case('block_at_the_start_of_a_row', 'Image at the start of a table row',
     'A table row starts with an image of 265px, followed by paragraphs; the image is a little taller than the space left.',
     'The image is reduced a little and stays on page 1; the paragraphs go to page 2.',
     ['The row is cut after the image. The image keeps more than 80% of its '
      'height in the space left, so it is reduced and starts the row on '
      'page 1, as it would in the main flow. The paragraphs after it are not '
      'reduced: they go on in the next part of the row, on page 2.'],
     pusher(200)
     + f'    <table><tr><td>Row 1</td></tr><tr><td>{img(265, 265)}{text(3)}</td></tr></table>\n'
     + after(),
     style=TABLE_STYLE,
     tests=['test/end2end/2000_splitters/2340_table_grid_row_first_block'])

case('no_scale_in_a_row_reduced_here', 'Image that must keep its size, in a row, reduced here',
     'A table row starts with an image of 700px that must keep its size; it is taller than a page, and page 1 has most of a page left.',
     'The image is reduced on page 1; the text after it goes to page 2.',
     ['The image is taller than the room a row gets on any page, so it is '
      'reduced in any case. The room left on page 1 is at least 3/4 of the '
      'room on a new page, so moving the image would keep almost nothing of '
      'its size and would leave page 1 empty. It is reduced on page 1.'],
     pusher(40)
     + f'    <table><tr><td>Row 1</td></tr><tr><td>{img(233, 700, " data-keep", src=STAR_TALL)}<p>Text after the image.</p></td></tr></table>\n'
     + after(),
     style=TABLE_STYLE,
     config="\n    data-no-scale-selectors='[data-keep]'",
     tests=['test/end2end/2000_splitters/2355_table_grid_row_no_scale'])

case('no_scale_in_a_row_moves', 'Image that must keep its size, in a row, moves',
     'The same row, lower on page 1: the room left is less than 3/4 of the room on a new page.',
     'The image moves to page 2 with its row and is reduced there.',
     ['On page 2 the image keeps noticeably more of its size than on page 1, '
      'so it moves there with its row, and is reduced to the room of a '
      'part. Page 1 ends with row 1.'],
     pusher(200)
     + f'    <table><tr><td>Row 1</td></tr><tr><td>{img(233, 700, " data-keep", src=STAR_TALL)}<p>Text after the image.</p></td></tr></table>\n'
     + after(),
     style=TABLE_STYLE,
     config="\n    data-no-scale-selectors='[data-keep]'",
     tests=['test/end2end/2000_splitters/2355_table_grid_row_no_scale'])

# * ------------------------------------------------------------------
section('parts', 'Parts of tables', """A table taller than the space left is
cut between its rows into parts, one part per page. Each part repeats the
THEAD, and short notes (signposts) say that the table goes on. A row taller
than the space left is cut too, between the lines of its cells. Some rows
belong together: the last row and the TFOOT that sums it up, the rows of a
ROWSPAN group, a table and its heading.""")

PARTS_STYLE = ('  <style>\n    table {\n      width: 100%;\n      border-collapse: collapse;\n    }\n\n'
               '    th,\n    td {\n      border: 1px solid var(--demo-line);\n      padding: 0 8px;\n'
               '      line-height: 18px;\n      vertical-align: top;\n    }\n\n'
               '    tfoot td {\n      height: 100px;\n      background: var(--demo-box);\n    }\n  </style>\n')


def rows(n, start=1):
    return ''.join(f'<tr><td>Row {i}</td><td>Value {i}</td></tr>' for i in range(start, start + n))


def lines(n, prefix='Line'):
    return '<br>'.join(f'{prefix} {i}' for i in range(1, n + 1))


def table(body, foot=False):
    tfoot = '<tfoot><tr><td>Footer</td><td>Total</td></tr></tfoot>' if foot else ''
    return f'    <table><thead><tr><th>Name</th><th>Value</th></tr></thead><tbody>{body}</tbody>{tfoot}</table>\n'


case('last_lines_go_with_the_footer', 'Last lines of a row go with the TFOOT',
     'The last row of a table has 10 lines of text; it fits on page 1, but the TFOOT of 100px does not fit under it.',
     'The row is cut: its last lines go to page 2 with the TFOOT.',
     ['A TFOOT sums up the rows above it, so it must not start a page alone. '
      'The last row is text and can be cut, so it is cut as low as possible: '
      'page 1 stays full, and only the last lines of the row go to page 2 '
      'with the TFOOT.'],
     pusher(150) + table(rows(3) + f'<tr><td>Text</td><td>{lines(10)}</td></tr>', foot=True) + after(),
     style=PARTS_STYLE,
     tests=['test/end2end/2000_splitters/2120_table_tfoot'])

case('last_row_goes_with_the_footer', 'Last row goes with the TFOOT',
     'The rows of a table end low on page 1; the TFOOT of 100px does not fit under them, and the last row has one line.',
     'The last row moves to page 2 with the TFOOT.',
     ['A row of one line cannot be cut. So that the TFOOT does not start '
      'page 2 alone, apart from the rows it sums up, the last row moves to '
      'page 2 with it.'],
     pusher(330) + table(rows(6), foot=True) + after(),
     style=PARTS_STYLE,
     tests=['test/end2end/2000_splitters/2120_table_tfoot'])

case('image_reduced_for_the_footer', 'Image reduced to keep the TFOOT on the page',
     'The last row of a table holds an image of 380px; the row fits on page 1, but the TFOOT does not fit under it.',
     'The image is reduced a little, and the TFOOT stays under it on page 1.',
     ['An image cannot be cut. It keeps more than 80% of its height when it '
      'is reduced to leave room for the TFOOT, so by the rules for images it '
      'is reduced, and the whole table stays on page 1.'],
     table(rows(3) + f'<tr><td>Image</td><td>{img(380, 380)}</td></tr>', foot=True) + after(),
     style=PARTS_STYLE,
     tests=['test/end2end/2000_splitters/2120_table_tfoot'])

case('rowspan_group_stays_together', 'Rows of a ROWSPAN group stay together',
     'A table of rows of 3 lines; a cell of row 8 spans rows 8 and 9, and page 1 has room up to row 8.',
     'Rows 8 and 9 go to page 2 together.',
     ['A cell with ROWSPAN belongs to all the rows it spans, and a page break '
      'between them would break the table. So a part never starts inside such '
      'a group: rows 8 and 9 move to page 2 together, and page 1 ends with '
      'row 7.'],
     '    <table><thead><tr><th>Name</th><th>Value</th></tr></thead><tbody>'
     + ''.join(f'<tr><td>Row {i}</td><td>{lines(3, f"Row {i}, line")}</td></tr>' for i in range(1, 8))
     + f'<tr><td rowspan="2">Rows 8 and 9</td><td>{lines(3, "Row 8, line")}</td></tr>'
     + f'<tr><td>{lines(3, "Row 9, line")}</td></tr>'
     + f'<tr><td>Row 10</td><td>{lines(3, "Row 10, line")}</td></tr>'
     + '</tbody></table>\n' + after(),
     style=PARTS_STYLE,
     tests=['test/end2end/2000_splitters/2130_table_rowspan_groups'])

case('table_moves_with_its_heading', 'Table moves with its heading',
     'A heading and a long table start at the bottom of page 1, with room for the heading only.',
     'The heading moves to page 2 with the table; the part on page 2 fits under the heading.',
     ['A heading must not end a page without the content it introduces, so it '
      'moves to page 2 with the table. The first part of the table then has '
      'less room than a whole page: the room under the heading. The table is '
      'cut for that room, and nothing goes past the bottom of page 2.'],
     pusher(440) + '    <h2>A table under a heading</h2>\n' + table(rows(30)) + after(),
     style=PARTS_STYLE,
     tests=['test/end2end/2000_splitters/2400_block_moves_with_title'])

case('row_taller_than_a_page', 'Row of text taller than a page',
     'A table row holds paragraphs of text taller than a page.',
     'The row is cut between lines of text into parts, one part per page.',
     ['A row is cut at the same place in all its cells, between lines of '
      'text. Each part of the row is on its own page, with the signposts of '
      'the table above and below it, and no line is cut through.'],
     pusher(100) + f'    <table><tbody><tr><td>{text(5)}</td><td>{text(3, 5)}</td></tr></tbody></table>\n' + after(),
     style=PARTS_STYLE,
     tests=['test/end2end/2000_splitters/2315_table_grid_row_text'])

case('grid_cells_aligned_to_the_bottom', 'Grid with labels aligned to the bottom',
     'A grid of short labels and texts of 8 lines; each label is at the bottom of its text (align-items: end).',
     'The grid is cut into parts, rows are cut between lines; no part goes past the bottom of a page.',
     ['A row that does not fit is cut between the lines of its text, and its '
      'label stays at the bottom of each piece. A part of the grid starts at '
      'the top of its first row, which is the top of the text, not of the '
      'label. The room of a part is counted from there, so each part fits on '
      'its page.'],
     '    <div class="demo-labels">\n'
     + ''.join(f'      <div class="label">Label {i}</div><div class="text">{lines(8, f"Text {i}, line")}</div>\n'
               for i in range(1, 13))
     + '    </div>\n' + after(),
     style='  <style>\n    .demo-labels {\n      display: grid;\n      grid-template-columns: 120px 1fr;\n'
           '      gap: 0 8px;\n      align-items: end;\n    }\n\n'
           '    .demo-labels .label {\n      background: var(--demo-protected);\n      line-height: 18px;\n    }\n\n'
           '    .demo-labels .text {\n      background: var(--demo-box);\n      line-height: 18px;\n    }\n  </style>\n',
     tests=['test/end2end/2000_splitters/2230_grid_row_window'])

case('no_signposts', 'Table without signposts',
     'A long table, with the signposts turned off: data-split-label-height="0".',
     'The table is cut into parts with no "continued" notes; each part has more rows.',
     ['Without the signposts, a part of the table takes the whole page, and '
      'the room they would take goes to the rows. The THEAD is repeated in '
      'each part as usual.'],
     pusher(200) + table(rows(45)) + after(),
     style=PARTS_STYLE,
     config="\n    data-split-label-height='0'",
     tests=['test/end2end/2000_splitters/2120_table_tfoot',
            'test/end2end/2000_splitters/2100_table_base'])

# * ------------------------------------------------------------------
section('wide', 'Content wider than the page', """Content that goes past the
right edge of the printed area is cut there in print, and Chrome then prints
every page of the document smaller. Before the layout, the library finds
such content and makes it fit where the document allows it: a media element
is made no wider than its parent, a long word such as a URL may break, a
block, a table or a grid with its own width is narrowed so that its content
wraps, the lines of a PRE wrap with their indents kept, and a table, a grid
or a flex container that still does not fit is reduced as a whole. What stays wider than the
page is reported in the status panel. See "Content wider
than the page" in docs/developer/LAYOUT.md.""")

WIDE_WORD = 'Supercalifragilisticexpialidocious' * 3
WIDE_LINE = 'for (let index = 0; index < items.length; index++) { process(items[index], options); }'
WIDE_NOWRAP = '<span style="white-space: nowrap">' + 'a long line of text that does not wrap ' * 3 + '</span>'
WIDE_STYLE = ('  <style>\n'
              '    .demo-stage table {\n      border-collapse: collapse;\n    }\n\n'
              '    .demo-stage td,\n    .demo-stage th {\n      border: 1px solid #889;\n      padding: 2px 4px;\n'
              '      font-size: 12px;\n      line-height: 16px;\n      vertical-align: top;\n    }\n\n'
              '    .demo-stage th {\n      background: #dde;\n    }\n\n'
              '    .demo-wide-grid {\n      display: grid;\n    }\n\n'
              '    .demo-wide-grid > div {\n      box-shadow: inset 0 0 0 1px #889;\n      padding: 2px 4px;\n'
              '      font-size: 12px;\n      line-height: 16px;\n    }\n\n'
              '    .demo-wide-scroll {\n      overflow-x: auto;\n    }\n'
              '  </style>\n')


def wide_table(cols=3, cell=None, attrs='', rows=3):
    cell = cell or (lambda r, c: f'r{r} c{c}')
    head = ''.join(f'<th>Head {c}</th>' for c in range(1, cols + 1))
    body = ''.join('<tr>' + ''.join(f'<td>{cell(r, c)}</td>' for c in range(1, cols + 1)) + '</tr>'
                   for r in range(1, rows + 1))
    return f'<table{attrs}><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table>'


def wide_grid(columns='repeat(3, 1fr)', n=3, cell=None, style='', rows=3):
    cell = cell or (lambda r, c: f'r{r} c{c}')
    items = ''.join(f'<div>Head {c}</div>' for c in range(1, n + 1))
    items += ''.join(f'<div>{cell(r, c)}</div>' for r in range(1, rows + 1) for c in range(1, n + 1))
    return f'<div class="demo-wide-grid" style="grid-template-columns: {columns}; {style}">{items}</div>'


def numbers(r, c):
    return f'{r * 1000 + c * 37}0'


def at(row, col, content):
    return lambda r, c: content if (r, c) == (row, col) else f'r{r} c{c}'


WIDE_CASES = [
    ('Table: many columns of numbers',
     'A table of 14 columns of numbers, which do not break: the smallest width of the table is more than the page. '
     'Expected: it is reduced as a whole with CSS zoom to the width of the page, and the status panel has a note about it.',
     wide_table(14, numbers)),
    ('Table: a long word in a cell',
     'One cell holds a word of about 100 letters without spaces, which made its column as wide as the word. '
     'Expected: the word may break anywhere, and the table fits the page.',
     wide_table(3, at(2, 2, WIDE_WORD))),
    ('Table: a long URL in a cell',
     'One cell holds a long URL as a link. '
     'Expected: the browser breaks it at its slashes and hyphens; the table fits the page without help.',
     wide_table(3, at(2, 3, '<a href="https://example.com/a/very/long/path/without/any/spaces/segment-segment-segment-end.html">'
                            'https://example.com/a/very/long/path/without/any/spaces/segment-segment-segment-end.html</a>'))),
    ('Table: an image 900px wide in a cell',
     'One cell holds an image wider than the page, which made its column as wide as the image. '
     'Expected: the image is made no wider than its cell before the layout, and the table fits the page.',
     wide_table(3, at(2, 2, img(900, 300, cls='', src=STAR_WIDE)))),
    ('Table: min-width: 800px',
     'The table has a minimum width wider than the page. '
     'Expected: its set width is limited to the width of the page, its text wraps, and the status panel has a note that it is adapted for print.',
     wide_table(3, attrs=' style="min-width: 800px"')),
    ('Table: width: 160%',
     'The table is set wider than its parent, in percent. A zoom would not reduce it: a percentage is counted from the parent after the zoom. '
     'Expected: its set width is limited to the width of the page, its text wraps, and the status panel has a note that it is adapted for print.',
     wide_table(3, attrs=' style="width: 160%"')),
    ('Table: table-layout: fixed; width: 800px',
     'A table with fixed layout and a set width of 800px. '
     'Expected: its set width is limited to the width of the page, its text wraps, and the status panel has a note that it is adapted for print.',
     wide_table(4, attrs=' style="table-layout: fixed; width: 800px"')),
    ('Table: text that must not wrap',
     'The cells of the second column hold text with white-space: nowrap, longer than the page. The words are short, so there is nothing to break: the document asks not to wrap this text. '
     'Expected: it is reduced as a whole with CSS zoom to the width of the page, and the status panel has a note about it.',
     wide_table(3, lambda r, c: WIDE_NOWRAP if c == 2 else f'r{r} c{c}')),
    ('Table: a PRE with a long line in a cell',
     'One cell holds a PRE with a line of code longer than the page. '
     'Expected: the lines of the PRE wrap, with its spaces kept, and the table fits the page; the status panel has a note that the PRE is adapted for print.',
     wide_table(3, at(2, 2, f'<pre style="margin: 0">{WIDE_LINE}</pre>'))),
    ('Table: a wide table in a wrapper that scrolls',
     'A common pattern for wide tables on the screen: the table scrolls in a wrapper with overflow-x: auto. Paper cannot be scrolled. '
     'Expected: it is reduced as a whole with CSS zoom to the width of the page, and the status panel has a note about it.',
     f'<div class="demo-wide-scroll">{wide_table(14, numbers)}</div>'),
    ('Table: a table of numbers inside a cell',
     'A table of the width of the page; one cell holds a table of 10 columns of numbers. '
     'Expected: the browser squeezes both tables into the page; nothing to do.',
     wide_table(2, at(2, 2, wide_table(10, numbers, rows=2)), attrs=' style="width: 100%"')),
    ('Table: fixed layout of the width of the page, with a long word',
     'With table-layout: fixed the table keeps the width of the page, and the long word went out of its cell. '
     'Expected: the word may break anywhere, and it stays in its cell.',
     wide_table(3, at(2, 2, WIDE_WORD), attrs=' style="table-layout: fixed; width: 100%"')),
    ('Grid: 10 columns of 100px',
     'grid-template-columns: repeat(10, 100px): the grid is 1000px wide. '
     'Expected: it is reduced as a whole with CSS zoom to the width of the page, and the status panel has a note about it.',
     wide_grid('repeat(10, 100px)', 10)),
    ('Grid: 1fr columns and a long word',
     'A 1fr column cannot be narrower than its content, so the long word made the grid wider than the page. '
     'Expected: the word may break anywhere, and the grid fits the page.',
     wide_grid(cell=at(2, 2, WIDE_WORD))),
    ('Grid: an image 900px wide in a cell',
     'One item holds an image wider than the page. '
     'Expected: the image is made no wider than its item before the layout, and the grid fits the page.',
     wide_grid(cell=at(2, 2, img(900, 300, cls='', src=STAR_WIDE)))),
    ('Grid: min-width: 800px',
     'The grid has a minimum width wider than the page. '
     'Expected: its set width is limited to the width of the page, its text wraps, and the status panel has a note that it is adapted for print.',
     wide_grid(style='min-width: 800px')),
    ('Grid: text that must not wrap',
     'The items of the second column hold text with white-space: nowrap. '
     'Expected: it is reduced as a whole with CSS zoom to the width of the page, and the status panel has a note about it.',
     wide_grid(cell=lambda r, c: WIDE_NOWRAP if c == 2 else f'r{r} c{c}')),
    ('Grid: a wide grid in a wrapper that scrolls',
     'A grid of 10 columns of 100px in a wrapper with overflow-x: auto. '
     'Expected: it is reduced as a whole with CSS zoom to the width of the page, and the status panel has a note about it.',
     f'<div class="demo-wide-scroll">{wide_grid("repeat(10, 100px)", 10)}</div>'),
    ('Grid: columns that may shrink, with a long word',
     'grid-template-columns: repeat(3, minmax(0, 1fr)): the grid keeps the width of the page, and the long word went out of its item. '
     'Expected: the word may break anywhere, and it stays in its item.',
     wide_grid('repeat(3, minmax(0, 1fr))', cell=at(2, 2, WIDE_WORD))),
    ('An image 900px wide',
     'An image wider than the page, on its own. '
     'Expected: it is reduced to the width of the page, in the layout too, so the other pages are not printed smaller.',
     img(900, 300, src=STAR_WIDE)),
    ('A block of text with min-width: 800px',
     'A block of text whose minimum width is wider than the page. '
     'Expected: the block is narrowed to the width of the page, and its text wraps in it; nothing is reduced.',
     '<div style="min-width: 800px; background: #eef">' + 'Some text in a wide block. ' * 30 + '</div>'),
    ('A long word in a paragraph',
     'A paragraph with a word of about 100 letters. '
     'Expected: the word may break anywhere, and the paragraph fits the page.',
     f'<p>Before the word {WIDE_WORD} after the word.</p>'),
    ('A PRE with long lines',
     'A PRE of code whose lines are longer than the page, with indents. '
     'Expected: its long lines wrap, its indents stay, and the status panel has a note that it is adapted for print.',
     f'<pre>function example() {{\n    if (condition) {{\n        {WIDE_LINE}\n    }}\n}}</pre>'),
]


def wide_cases():
    return ''.join(f'    <h2 class="demo-wide-case">{n}. {html.escape(title)}</h2>\n'
                   f'    <p>{html.escape(text)}</p>\n'
                   f'    {content}\n'
                   for n, (title, text, content) in enumerate(WIDE_CASES, 1))


case('all_cases', 'Wide tables, grids and blocks, one case on each page',
     f'{len(WIDE_CASES)} cases of content wider than the page, each on a page of its own, with its title and what is expected.',
     'Each case says on its page what is expected; the status panel lists what was adapted or reduced.',
     ['Each case starts a new page, with its title and a description of '
      'what is expected for it now. Turn on the source HTML to compare: the '
      'source of a wide case goes past the right edge of the printed area.',
      'The elements that the library adapted or reduced have a note in the '
      'status panel, each with a link to its page. Nothing stays wider than '
      'the page, so Chrome prints this document at its own size.'],
     wide_cases(),
     style=WIDE_STYLE,
     config="\n    data-page-break-before-selectors='.demo-wide-case'",
     tests=['test/end2end/1300_horizontal_overflow'])

# * ------------------------------------------------------------------
section('reports', 'Reports', """While the library works, a panel at the
bottom right of the window shows its progress; at the end it shows the
number of pages and the time, and the issues, if there were any. An issue is
a result worse than planned. The panel shows the issues by their groups, from
the problems on the pages, in red, to the notes about the layout, in gray, and
a link leads to each page. The issues are also sent as the
html2pdf4doc:layout-issue event, and written to the browser console once at
the end. The panel is never printed. A page can show the panel inside one of
its elements and style it. See "Status panel" and "Reporting issues" in the
README.""")

case('issue_in_the_panel', 'Issue shown in the status panel',
     'A grid of a requirement: a title 300px tall that must not end a page, then an image that does not fit under it.',
     'The image is reduced beyond the usual limit; the panel shows 1 issue.',
     ['By the usual rule the image would move to page 2: less than half of '
      'the page is left under the title. But the title must not end a page, '
      'and moving both would bring the same problem to page 2. So the image '
      'is reduced more than usual and stays under the title.',
      'This result is worse than planned, so it is reported: the panel shows '
      '"1 issue" with the page and the reason.'],
     '    <div class="demo-req">\n'
     '      <div class="title html2pdf4doc-no-hanging" style="height: 300px">Requirement title</div>\n'
     f'      <div>{img(400, 400)}</div>\n'
     '    </div>\n' + after(),
     style='  <style>\n    .demo-req {\n      display: grid;\n      grid-template-columns: minmax(0, 1fr);\n'
           '      gap: 1px;\n      border: 1px solid var(--demo-line);\n      background: var(--demo-line-light);\n    }\n\n'
           '    .demo-req > * {\n      background: #fff;\n      padding: 8px 16px;\n    }\n\n'
           '    .demo-req .title {\n      font-weight: bold;\n    }\n  </style>\n',
     config="\n    data-no-hanging-selectors='.html2pdf4doc-no-hanging'",
     tests=['test/end2end/2000_splitters/2270_grid_no_hanging'])

REQ_STYLE = (
    '    .demo-req {\n      display: grid;\n      grid-template-columns: minmax(0, 1fr);\n'
    '      gap: 1px;\n      border: 1px solid var(--demo-line);\n      background: var(--demo-line-light);\n    }\n\n'
    '    .demo-req > * {\n      background: #fff;\n      padding: 8px 16px;\n    }\n\n'
    '    .demo-req .title {\n      font-weight: bold;\n    }\n')

ISSUES_CONFIG = ("\n    data-no-hanging-selectors='.html2pdf4doc-no-hanging'"
                 "\n    data-page-break-before-selectors='.demo-break-here'")


# * A document with issues of all four groups, in the order of the pages:
# * - layout problems: a very tall no-hanging title at the top of the
# *   document, before text that cannot start under it: the title stays alone;
# * - resources: an image that cannot be loaded (broken data, not a missing
# *   file);
# * - not supported yet: a page break asked inside a row of a table;
# * - layout notes: twice, a no-hanging title leaves too little room for the
# *   image under it, which is reduced more than usual: one message, two pages.
def issues_of_all_groups():
    note = ('    <html2pdf4doc-print-forced-page-break></html2pdf4doc-print-forced-page-break>\n'
            '    <div class="demo-req">\n'
            '      <div class="title html2pdf4doc-no-hanging" style="height: 300px">Requirement title</div>\n'
            f'      <div>{img(400, 400)}</div>\n'
            '    </div>\n')
    return ('    <div class="demo-req">\n'
            '      <div class="title html2pdf4doc-no-hanging" style="height: 450px">Requirement title that stays alone</div>\n'
            f'      <div><p>The text of the requirement, on the next page.</p>{text(1)}</div>\n'
            '    </div>\n'
            f'    {text(2, 1)}\n'
            '    <p><img src="data:image/png;base64,AAAA" width="80" height="40" alt="broken image"></p>\n'
            f'    {text(2, 3)}\n'
            '    <table>\n'
            '      <tr><td>A cell</td><td><p>Before the break</p>'
            '<p class="demo-break-here">A page break is asked before this paragraph.</p></td></tr>\n'
            '    </table>\n'
            f'    {text(2, 5)}\n'
            + note + f'    {text(2, 7)}\n' + note + after())


case('issues_by_group', 'Issues by their groups',
     'A document with issues of all four groups: a title left alone, an image that does not load, '
     'a page break in a table row, and two images reduced more than usual.',
     'The panel shows four groups, from red to gray; the two reduced images are one line with two pages.',
     ['At the end the panel lists the issues by their groups, the most serious '
      'first: Layout problems, Resources, Not supported yet, Layout notes. '
      'Each group has its own color.',
      'The same message on two pages is shown once, "Pages 4, 6: ...". Each '
      'number is a link to its page.',
      'The browser console has the same list in one collapsed group, '
      '"[HTML2PDF4DOC] 5 layout issues".'],
     issues_of_all_groups(),
     style='  <style>\n' + REQ_STYLE + '  </style>\n',
     config=ISSUES_CONFIG,
     tests=['test/end2end/0006_status_panel'])

case('panel_in_page', 'Status panel inside the page',
     'The same document, with the panel shown inside the description at the top of this page.',
     'The panel is at the end of the description, not at the bottom right of the window.',
     ['data-status-panel takes a CSS selector of an element of the page, '
      'outside the content that is laid out. Here it is the description of '
      'the case, so the panel is shown at its end, with its usual look.'],
     issues_of_all_groups(),
     style='  <style>\n' + REQ_STYLE + '  </style>\n',
     config=ISSUES_CONFIG + "\n    data-status-panel='.demo-about'",
     tests=['test/end2end/0006_status_panel'])

# * The page styles the panel on purpose: the colors with CSS variables, the
# * rest with ::part().
PANEL_STYLE = (
    '\n'
    '    html2pdf4doc-status-panel {\n'
    '      --html2pdf4doc-bar-color: #8ddb8c;\n'
    '      --html2pdf4doc-bar-preview-color: #1a7f37;\n'
    '      --html2pdf4doc-layout-problems-color: #a40e26;\n'
    '      --html2pdf4doc-resources-color: #953800;\n'
    '      --html2pdf4doc-not-supported-yet-color: #6639ba;\n'
    '      --html2pdf4doc-layout-notes-color: #24292f;\n'
    '    }\n\n'
    '    html2pdf4doc-status-panel::part(panel) {\n'
    '      border-radius: 0;\n'
    '      box-shadow: none;\n'
    '      border: 2px solid #24292f;\n'
    '    }\n\n'
    '    html2pdf4doc-status-panel::part(title),\n'
    '    html2pdf4doc-status-panel::part(issue-group-title) {\n'
    '      text-transform: uppercase;\n'
    '      letter-spacing: 0.06em;\n'
    '    }\n\n'
    '    html2pdf4doc-status-panel::part(issue-page) {\n'
    '      text-decoration: none;\n'
    '      background: #24292f;\n'
    '      color: #fff;\n'
    '      padding: 0 4px;\n'
    '      border-radius: 3px;\n'
    '    }\n')

case('panel_styled', 'Status panel styled by the page',
     'The same document and the same place of the panel, styled by the page.',
     'Other colors of the bar and of the groups, a square frame, the pages as dark labels.',
     ['The panel keeps its look in a shadow root, so the styles of the page '
      'do not change it by chance. The page styles it on purpose: CSS '
      'variables set the colors, and ::part() styles the parts of the panel. '
      'The rules are in the style of this page; the names are in the README, '
      '"Status panel".'],
     issues_of_all_groups(),
     style='  <style>\n' + REQ_STYLE + PANEL_STYLE + '  </style>\n',
     config=ISSUES_CONFIG + "\n    data-status-panel='.demo-about'",
     tests=['test/end2end/0006_status_panel'])

# * ------------------------------------------------------------------
section('progress', 'Progress', """On a long document the layout takes
time. While it works, the panel at the bottom right of the window shows the
stage and a progress bar. The layout fills the bar in light blue, with the
share of the document laid out and the last page found. The preview is
short: only when it takes long enough to be seen, a dark blue fill grows
over the light one. The same steps are sent as the html2pdf4doc:progress
event, and written to the browser console about once a second. See
"Progress" in the README and docs/developer/PROGRESS.md.""")


def long_document(chapters):
    parts = []
    for i in range(1, chapters + 1):
        parts.append(f'    <h2>Chapter {i}</h2>\n    {text(8, i)}\n')
    return ''.join(parts)


case('long_document', 'Long document',
     'A document of text with 960 chapters of 8 paragraphs each, about 1400 pages.',
     'The panel shows the progress of the layout and of the preview, then the number of pages.',
     ['Reload the page and watch the panel. While the pages are found, it '
      'shows "Laying out the pages" with the share of the document and the '
      'number of the last page, and the light blue fill grows to the end of '
      'the bar. The preview of this document is too short to be seen. At the '
      'end the panel shows the number of pages and the time.',
      'The whole run takes several seconds even on a fast computer. The '
      'source HTML is not shown here, so that the long text is not in the '
      'page twice.'],
     long_document(960),
     tests=['test/performance'],
     original=False)


def many_pages(chapters):
    return ''.join(f'    <h2>Chapter {i}</h2>\n    <p>{TEXT[i % len(TEXT)][:120]}</p>\n'
                   for i in range(1, chapters + 1))


case('many_pages', 'Many short pages',
     'A document of 8000 short chapters, each on a page of its own.',
     'After the layout, the dark blue fill of the preview grows over the light blue bar.',
     ['A page that holds one short chapter is laid out fast, but the preview '
      'still builds each page, so here the preview takes long enough to be '
      'seen. Reload the page and watch the bar: the layout fills it in light '
      'blue, then "Building the preview: page N of M" shows, and a dark blue '
      'fill grows over the light one. It may jump to a large share and stay '
      'there: most of the time of the preview is taken by the browser, in '
      'one piece (see "Known limits" in docs/developer/PROGRESS.md).',
      'Before the layout the panel shows "Preparing the layout" for a while: '
      'putting in a page break before each of the 8000 chapters is slow for '
      'now.'],
     many_pages(8000),
     config="\n    data-page-break-before-selectors='h2'",
     tests=['test/end2end/0007_long_document'],
     original=False)


# * ------------------------------------------------------------------
section('components', 'Web components and inline elements', """A shadow host
draws its shadow tree, which the library does not split: it is placed whole
and reduced to fit when it is taller than the room. A custom element is
inline by default, and a transform does not reduce an inline element, so
such an element is reduced with zoom. Children that no slot takes are not
drawn, and the library does not split by them.""")

COMPONENTS = '''  <script>
    // * Web components defined before the document is parsed, as on a real
    // * page. A custom element is inline by default.
    function component(name, mode, inner) {
      customElements.define(name, class extends HTMLElement {
        constructor() {
          super();
          this.attachShadow({ mode }).innerHTML = inner;
        }
      });
    }
    component('tall-open', 'open',
      '<div style="height: 900px; background: rgba(255, 120, 0, 0.25)">a shadow tree 900px tall</div>');
    component('tall-closed', 'closed',
      '<div style="height: 800px; background: rgba(255, 120, 0, 0.25)">a closed shadow tree 800px tall</div>');
    component('data-chart', 'closed',
      '<div style="height: 800px; background: rgba(255, 120, 0, 0.25)">drawn from the data, no slot</div>');
  </script>
'''

case('open_host_tall', 'Shadow host taller than a page',
     'A custom element with an open shadow root, inline by default, whose shadow tree is 900px tall, after a block of 150px.',
     'Moves to page 2 and is reduced with zoom to the height of the page.',
     ['A shadow host is placed whole. It is inline, and a transform does not '
      'reduce an inline element, so it is reduced with zoom, in a wrapper '
      'that the layout measures. Nothing goes past the bottom of a page.'],
     pusher(150) + '    <tall-open></tall-open>\n' + after(),
     style=COMPONENTS,
     tests=['test/end2end/5000_whole_blocks/5019_inline_reduced'])

case('closed_host_no_break', 'Closed shadow host listed as not to split',
     'A custom element with a closed shadow root, 800px tall, listed in data-no-break-selectors, after a block of 150px.',
     'Reduced with zoom into the 350px left, stays on page 1.',
     ['The library cannot see a closed shadow root and finds no content in '
      'the element: it is an empty box, placed like an image, and the selector '
      'does not change that. More than half of the page is left, so it is '
      'reduced into it.'],
     pusher(150) + '    <tall-closed class="keep-whole"></tall-closed>\n' + after(),
     style=COMPONENTS,
     config="\n    data-no-break-selectors='.keep-whole'",
     tests=['test/end2end/5000_whole_blocks/5019_inline_reduced'])

case('inline_span_no_break', 'Inline element listed as not to split',
     'A span that holds a block 800px tall, listed in data-no-break-selectors, after a block of 150px.',
     'Moves to page 2, reduced with zoom to fit it.',
     ['The config does not allow to cut the span, and it holds text, so it is '
      'not made smaller to fit into the 350px left on page 1. It moves to page 2.',
      'It is 800px tall, and a page holds 500px, so there it is made smaller. '
      'A span is an inline element, and a CSS transform does not work on it, so '
      'the library uses the CSS property zoom.'],
     pusher(150) + '    <span class="keep-whole"><div style="height: 800px; background: rgba(255, 120, 0, 0.25)">'
     'a block in a span</div></span>\n' + after(),
     config="\n    data-no-break-selectors='.keep-whole'",
     tests=['test/end2end/5000_whole_blocks/5019_inline_reduced'])

case('children_not_drawn', 'Component whose children no slot takes',
     'A web component with a closed shadow root that draws a block 800px tall, with three paragraphs of data as its children, after a block of 150px.',
     'A box: reduced into the 350px left, stays on page 1.',
     ['The paragraphs are not drawn: no slot takes them, and they have no '
      'box. The layout does not split the component by them. It has no '
      'content that is drawn, so it is a box, placed like an image.'],
     pusher(150) + '    <data-chart>' + '<p>A line of the data of the component, which no slot takes.</p>' * 3
     + '</data-chart>\n' + after(),
     style=COMPONENTS,
     tests=['test/end2end/1600_shadow_dom/1620_not_drawn_children'])

case('slot_long_article', 'Shadow host with a long article in its slot',
     'A web component whose own children are a long article, drawn in the slot of its shadow tree inside a frame.',
     'Placed whole: moves to page 2 and is reduced to the height of one page.',
     ['A shadow host is placed whole, also when its slot holds a long text. '
      'Only the author of a component knows how its children and its shadow '
      'tree go together, so splitting it by the children would be a guess '
      '(see docs/MEDIA_POLICY.md). The article does not go on to the next '
      'pages: the whole component is reduced to fit page 2.'],
     '    <p>A web component with a long article in its slot.</p>\n'
     '    <div class="demo-slot-host">' + text(12) + '</div>\n'
     # * The shadow tree is made while the page is read, before the
     # * library starts (its script is deferred).
     '    <script>\n'
     "      for (const host of document.querySelectorAll('.demo-slot-host')) {\n"
     "        host.shadowRoot || (host.attachShadow({ mode: 'open' }).innerHTML =\n"
     "          '<div style=\"border: 4px solid #789; padding: 8px\"><slot></slot></div>');\n"
     '      }\n'
     '    </script>\n' + after(),
     tests=['test/end2end/1600_shadow_dom/1610_host_is_one_piece'])

# * ------------------------------------------------------------------
section('smallest_piece', 'The smallest piece does not fit the room', """The
smallest piece of an element that can start a page is its top edge (border
and padding, also of the wrappers it is the first child of) with the
smallest piece of its content: two lines of a long paragraph, a short
paragraph whole, a line. The last piece is the same at the bottom. A page
here has a room of 500px, a paragraph is a line of 20px with a margin of
8px, a heading is 40px. Each case is one value at a threshold: the pages
say what the library does now and what is expected. The cases are listed
in docs/OVERFLOW.md (C1 to C7).""")

SP_STYLE = '''  <style>
    .sp > p, .sp-in > p, p.sp-line { margin: 0 0 8px 0; line-height: 20px; }
    .sp { background: rgba(255, 120, 0, 0.25); }
    .sp-in { background: rgba(0, 120, 255, 0.2); }
    h2.sp-h { margin: 0; height: 40px; line-height: 40px; font-size: 20px; }
  </style>
'''


def sp_paras(n):
    return ''.join(f'      <p>Paragraph {i}.</p>\n' for i in range(1, n + 1))


def sp_block(style, n=40):
    return f'    <div class="sp" style="{style}">\n{sp_paras(n)}    </div>\n'


def sp_headings(n):
    return ''.join(f'    <h2 class="sp-h">Heading {i}</h2>\n' for i in range(1, n + 1))


def sp_case(slug, title, essence, short, now, expected, body, tests=()):
    case(slug, title, essence, short, [f'Now: {now}', f'Expected: {expected}'], body,
         style=SP_STYLE, tests=tests)


sp_case('c1_top_fits', 'C1. Padding and the first line fit a page',
        'A block with padding-top 480px and 40 paragraphs, after a block of 40px.',
        'The block starts page 2 with its padding and the first paragraph.',
        'the padding and the first line take 500px: the block moves to page 2 and is split by its paragraphs as usual.',
        'the same.',
        pusher(40) + sp_block('padding-top: 480px'),
        tests=['test/end2end/6000_extreme_geometry/6010_edge_taller_than_page'])

sp_case('c2_heading_padding_page', 'C2. A heading and a padding on a page without content',
        'A heading of 40px, then a block with padding-top 441px and 40 paragraphs, after a block of 40px.',
        'The heading stays on page 1, the block starts page 2.',
        'the padding and the first line take 501px under the heading, so the heading does not move with the block.',
        'the same.',
        pusher(40) + sp_headings(1) + sp_block('padding-top: 441px'))

sp_case('c2_heading_overflow', 'C2. A heading, a padding and the first line go past the page',
        'A heading of 40px, then a block with padding-top 499px and 40 paragraphs, after a block of 40px.',
        'The padding is a separate piece under the heading on page 1, the text starts page 2.',
        'the padding and the first line do not fit a page, so the padding is cut off into a separate piece. More than half of page 1 is left under the heading, so the piece is reduced into it. The status panel has a note.',
        'the same.',
        pusher(40) + sp_headings(1) + sp_block('padding-top: 499px'),
        tests=['test/end2end/6000_extreme_geometry/6010_edge_taller_than_page'])

sp_case('c2_chain_overflow', 'C2. A chain of headings before a block',
        'Ten headings of 40px, then a block with padding-top 450px and 40 paragraphs, after a block of 40px.',
        'The headings stay on page 1, the block starts page 2.',
        'the headings and the first line of the block do not fit a page, not even with the last heading alone, so they do not move with the block.',
        'the same.',
        pusher(40) + sp_headings(10) + sp_block('padding-top: 450px'))

sp_case('c3_padding_page', 'C3. The padding fits a page, the first line does not',
        'A block with padding-top 481px and 40 paragraphs, after a block of 40px.',
        'The padding is a separate piece on page 1, the text starts page 2.',
        'the padding and the first line take 501px, so the padding is cut off into a separate piece and reduced into the space left on page 1. The status panel has a note.',
        'the same.',
        pusher(40) + sp_block('padding-top: 481px'),
        tests=['test/end2end/6000_extreme_geometry/6010_edge_taller_than_page'])

sp_case('c3_padding_and_margin', 'C3. A padding and a margin of the first child',
        'A block with padding-top 300px whose first paragraph has margin-top 190px, after a block of 40px.',
        'Page 2 holds the padding only, the user is not told.',
        'a page break removes the margin, so the padding is not too tall and is not cut. The first line does not fit under the padding and the margin and starts page 3.',
        'open: a note to the user.',
        pusher(40) + '    <div class="sp" style="padding-top: 300px">\n      <p style="margin-top: 190px">Paragraph 1.</p>\n'
        + ''.join(f'      <p>Paragraph {i}.</p>\n' for i in range(2, 41)) + '    </div>\n')

sp_case('c4_exactly_a_page', 'C4. A padding of exactly a page',
        'A block with padding-top 500px and 40 paragraphs, after a block of 40px.',
        'The padding is a separate piece on page 1, the text starts page 2.',
        'the padding is cut off into a separate piece and reduced into the space left on page 1. The status panel has a note.',
        'the same.',
        pusher(40) + sp_block('padding-top: 500px'),
        tests=['test/end2end/6000_extreme_geometry/6010_edge_taller_than_page'])

sp_case('c4_stacked_edges', 'C4. The paddings of two wrappers add up to a page',
        'A block with padding-top 250px around a block with padding-top 250px and 40 paragraphs, after a block of 40px.',
        'The two paddings are one separate piece on page 1.',
        'the paddings are counted together, cut off into one separate piece and reduced into the space left on page 1. The status panel has a note.',
        'the same.',
        pusher(40) + '    <div class="sp" style="padding-top: 250px">\n    <div class="sp-in" style="padding-top: 250px">\n'
        + sp_paras(40) + '    </div>\n    </div>\n',
        tests=['test/end2end/6000_extreme_geometry/6010_edge_taller_than_page'])

sp_case('c4_padding_taller', 'C4. A padding taller than a page',
        'A block with padding-top 501px and 40 paragraphs, after a block of 40px.',
        'The padding is a separate piece reduced into page 1, the text keeps its size.',
        'the padding is cut off into a separate piece and reduced into the space left on page 1. The paragraphs are split as usual.',
        'the same.',
        pusher(40) + sp_block('padding-top: 501px'),
        tests=['test/end2end/6000_extreme_geometry/6010_edge_taller_than_page'])

sp_case('c4_padding_taller_chain', 'C4. A padding taller than a page after a chain of headings',
        'Ten headings of 40px, then a block with padding-top 501px and 40 paragraphs, after a block of 40px.',
        'The headings stay on page 1, the padding is a separate piece on page 2.',
        'the padding is cut off into a separate piece. The headings would take most of its page, so they stay: geometry first.',
        'the same.',
        pusher(40) + sp_headings(10) + sp_block('padding-top: 501px'),
        tests=['test/end2end/6000_extreme_geometry/6010_edge_taller_than_page'])

sp_case('c5_bottom_fits', 'C5. The last line and a bottom padding fit a page',
        'A block with 40 paragraphs and padding-bottom 472px, after a block of 40px.',
        'The last paragraph and the padding end the block on a page.',
        'the last line, its margin and the padding take 500px.',
        'the same.',
        pusher(40) + sp_block('padding-bottom: 472px'))

sp_case('c5_bottom_overflow', 'C5. The last line and a bottom padding go past the page',
        'A block with 40 paragraphs and padding-bottom 473px, after a block of 40px.',
        'The padding is a separate piece on page 4.',
        'the last line, its margin and the padding take 501px, so the padding is cut off into a separate piece. The status panel has a note.',
        'the same.',
        pusher(40) + sp_block('padding-bottom: 473px'),
        tests=['test/end2end/6000_extreme_geometry/6010_edge_taller_than_page'])

sp_case('c5_bottom_padding_page', 'C5. A bottom padding on a page of its own',
        'A block with 40 paragraphs and padding-bottom 492px, after a block of 40px.',
        'The padding is a separate piece on page 4.',
        'the padding is cut off into a separate piece. The status panel has a note.',
        'the same.',
        pusher(40) + sp_block('padding-bottom: 492px'),
        tests=['test/end2end/6000_extreme_geometry/6010_edge_taller_than_page'])

sp_case('c6_fraction', 'C6. Lines of exactly a page, with a fraction',
        'A paragraph of three lines with line-height 166.667px (500px in all), after a block of 150px.',
        'The paragraph moves to page 2 and is reduced by a fraction of a pixel. The status panel has a note.',
        'the paragraph is 500.016px tall, and the layout measures it exactly.',
        'the same.',
        pusher(150) + '    <p class="sp-line sp" style="line-height: 166.667px">Line 1<br>Line 2<br>Line 3</p>\n' + after())

sp_case('c7_reduced_last_child', 'C7. A reduced block at the end of a wrapper',
        'A block with no padding around a block with padding-top 501px, set with !important, and 40 paragraphs, after a block of 40px.',
        'The inner block is reduced to 492px, and the wrapper takes 500px.',
        'the margin of the last paragraph stays under the reduced block inside the wrapper, so it is counted in the room.',
        'the same.',
        pusher(40) + '    <div class="sp">\n    <div class="sp-in" style="padding-top: 501px !important">\n' + sp_paras(40)
        + '    </div>\n    </div>\n')

sp_case('image_first', 'An image as the first child: the edge is not to blame',
        'A block with padding-top 100px whose first child is an image 100px wide and 800px tall, then 10 paragraphs, after a block of 40px.',
        'The image is reduced to fit under the padding.',
        'the image is reduced: the content makes the first piece big, not the edge.',
        'the same.',
        pusher(40) + '    <div class="sp" style="padding-top: 100px">\n'
        f'      <img src="{STAR}" style="display: block; height: 800px; width: 100px" alt="star">\n'
        + sp_paras(10) + '    </div>\n')

# * ------------------------------------------------------------------
section('resources', 'Resources that are missing or fail', """Before the
layout, the library waits for the resources that change the size of the
content: images, backgrounds, fonts, OBJECT and EMBED. A resource that
cannot be loaded is reported in the group "Resources" of the status panel,
with its page, and the page is laid out without it. A lazy image is loaded
at once: a printed document needs all its images. A resource that comes
late is shown by the tests with a local server that holds it
(test/end2end/helpers/held_resources.py), not here: these pages are opened
from the disk. See docs/developer/RESOURCES.md.""")

OBJECTS = '../../test/end2end/0004_resources_preprocess'

case('image_missing', 'Image whose file is missing',
     'An IMG whose file does not exist.',
     'Laid out without it; the panel shows a resource error with the page.',
     ['The browser tells at once that the file is missing. The image is '
      'reported as an error in the group "Resources", and the page is laid '
      'out with the box the image has.'],
     '    <p>An image whose file is missing:</p>\n'
     '    <img src="missing-image.jpg" alt="Missing image">\n' + after(),
     tests=['test/end2end/0004_resources_preprocess'])

case('image_broken', 'Image with broken data',
     'An IMG whose data URI is broken: it loads with no picture.',
     'Reported as an error, as a missing file is.',
     ['The browser fires "load" for it, but the image has no size '
      '(naturalWidth is 0). The library takes this as an error.'],
     '    <p>An image with broken data:</p>\n'
     '    <img src="data:image/png;base64,broken" alt="Broken image">\n' + after(),
     tests=['test/end2end/0004_resources_preprocess'])

case('background_missing', 'Background image whose file is missing',
     'A block 120px tall whose background image does not exist.',
     'Reported as an error; the block keeps its size.',
     ['A background does not change the size of its block, but it is a '
      'part of what is printed, so a missing one is reported.'],
     '    <div style="height: 120px; border: 1px solid #999; background-image: url(missing-background.png)"></div>\n'
     + after(),
     tests=['test/end2end/0004_resources_preprocess'])

case('svg_image_missing', 'SVG image whose file is missing',
     'An SVG with an image element whose file does not exist.',
     'Reported as an error.',
     ['An image inside an SVG is waited for and reported as an IMG is.'],
     '    <svg width="200" height="120" viewBox="0 0 200 120" role="img" aria-label="Missing SVG image">\n'
     '      <rect width="200" height="120" fill="none" stroke="#999"/>\n'
     '      <image href="missing-svg-image.jpg" width="200" height="120"></image>\n'
     '    </svg>\n' + after(),
     tests=['test/end2end/0004_resources_preprocess'])

case('object_loaded', 'OBJECT and EMBED with a picture and no size',
     'An OBJECT and an EMBED that show an SVG picture of 200 by 100px and have no set size.',
     'Measured with the size of the picture, not the default 300 by 150px; not reported.',
     ['When the layout moves an OBJECT or an EMBED, it loads its content '
      'again and has the default size for a moment. The library waits for '
      'that second loading and measures them after it.'],
     f'    <object type="image/svg+xml" data="{OBJECTS}/object_picture.svg">Object fallback.</object>\n'
     f'    <embed type="image/svg+xml" src="{OBJECTS}/object_picture.svg">\n' + after(),
     tests=['test/end2end/0004_resources_preprocess'])

case('object_missing', 'OBJECT whose picture is missing, with a fallback',
     'An OBJECT whose SVG does not exist; it shows its fallback text.',
     'Reported as an error.',
     ['An OBJECT that shows its fallback content has failed to load its '
      'picture, so it is reported.'],
     '    <object type="image/svg+xml" data="missing-object.svg" width="200" height="120">Object fallback.</object>\n'
     + after(),
     tests=['test/end2end/0004_resources_preprocess'])

case('object_failed_empty', 'OBJECT whose picture is missing, without a fallback',
     'An OBJECT of 200 by 100px whose SVG does not exist and that has no fallback content.',
     'Found by its empty box and reported as an error at once, without waiting for the limit.',
     ['After the layout moves it, such an OBJECT fires no event, and its set '
      'width and height no longer apply. The library finds it by its empty '
      'box and does not wait for the limit of time.'],
     '    <object type="image/svg+xml" data="missing-object-empty.svg" width="200" height="100"></object>\n'
     + after(),
     tests=['test/end2end/0004_resources_preprocess'])

case('object_image', 'OBJECT with an image, loaded and missing',
     'Two OBJECTs with a PNG: one exists, the other does not.',
     'The loaded one is not reported, the missing one is an error.',
     ['An OBJECT with an image fires "load" or "error" again after the '
      'layout moves it, and the library waits for that event.'],
     f'    <object type="image/png" data="{OBJECTS}/object_picture.png"><span>Object fallback.</span></object>\n'
     '    <object type="image/png" data="missing-object-picture.png"><span>Object fallback.</span></object>\n'
     + after(),
     tests=['test/end2end/0004_resources_preprocess'])

case('embed_missing', 'EMBED whose picture is missing',
     'An EMBED whose SVG does not exist.',
     'Not reported: the browser fires "load" for it anyway.',
     ['The library cannot tell that a missing EMBED has failed: the browser '
      'gives it a load event. It does not wait for it until the limit '
      'either.'],
     '    <embed type="image/svg+xml" src="missing-embed.svg">\n' + after(),
     tests=['test/end2end/0004_resources_preprocess'])

case('lazy_image', 'Lazy image far below the screen',
     'An image with loading="lazy" after several pages of text.',
     'Loaded before the layout and printed on its page.',
     ['The browser does not request a lazy image until the page is scrolled '
      'to it. The library makes every lazy image load at once, also when its '
      'script starts in the head, before the rest of the HTML is read: it '
      'looks for the images when the HTML has been read.'],
     '    ' + text(24) + '\n'
     f'    {img(300, 300, extra=chr(32) + "loading=" + chr(34) + "lazy" + chr(34))}\n' + after(),
     tests=['test/end2end/0003_loading_forceLayout'])

# * ------------------------------------------------------------------
section('text', 'Text split between pages', """A paragraph is cut between
its lines. The library finds the lines by reading where the text is, and
keeps each line where it was: the parts of a paragraph look as the
paragraph looked before it was cut. The positions are measured in
fractions of a pixel, so a line height with a fraction does not add up to
an overflow over a page.""")

MIXED = ('Culpa aliquip <b>cupidatat</b> fugiat sit <span style="font-size: 24px">consequat</span> voluptate '
         'aliquip <sup>pariatur</sup> labore eiusmod <span style="line-height: 40px">sunt</span>. Esse dolor '
         '<i>tempor</i> minim <span style="padding: 2px 6px; border: 1px solid #c60; background: #fff3e0">exercitation</span> '
         'occaecat laboris aliqua mollit duis ea. Proident do <code>duis</code> minim sit officia duis occaecat. ')

case('lines_of_different_heights', 'Paragraphs with lines of different heights',
     'Long paragraphs with inline elements of other sizes, a framed word, a centered paragraph and text from right to left.',
     'Cut between lines; each line stays where it was.',
     ['Each paragraph is longer than a page, so it is cut between its lines. '
      'The lines have different heights because of the inline elements. '
      'Compare the parts with the source HTML (the switch at the top): no '
      'letter moves.'],
     f'    <p>{MIXED * 8}</p>\n'
     f'    <p style="text-align: center">{MIXED * 6}</p>\n'
     '    <p dir="rtl">' + 'שלום עולם זהו טקסט לבדיקה של שורות בפסקה ארוכה מאוד. ' * 30 + '</p>\n' + after(),
     tests=['test/end2end/2000_splitters/2035_paragraph_lines'])

case('fractional_line_height', 'Line height with a fraction of a pixel',
     'Five long paragraphs of short lines with a line height of 19.6px.',
     'No page overflows: every page ends within its body.',
     ['With positions rounded to whole pixels, the rounding adds up over a '
      'page: the last line of a page seems to fit and ends about a pixel '
      'below it. The positions are measured exactly, so it does not happen.'],
     ''.join('    <p style="line-height: 19.6px; font-size: 14px">'
             + '<br>'.join(f'Paragraph {n + 1}, line {i + 1}.' for i in range(30 + (n * 7) % 11)) + '</p>\n'
             for n in range(5)),
     tests=['test/end2end/2000_splitters/2036_fractional_line_height'])

# * ------------------------------------------------------------------
section('page_breaks', 'Page breaks asked by the user', """A user can ask for
a new page before or after the elements that match a selector, or put the
element html2pdf4doc-print-forced-page-break by hand. The breaks are
planned first and inserted after, in one pass. See docs/PAGE_BREAKS.md.""")

case('before_chapter', 'Break before each chapter',
     'Three chapters; the config asks for a page break before each heading of a chapter.',
     'Each chapter starts a page; no empty page before the first one.',
     ['The first chapter starts the document anyway, so the break before it '
      'is dropped: it would give an empty page.'],
     ''.join(f'    <h2 class="chapter">Chapter {i}</h2>\n    {text(2, i)}\n' for i in range(1, 4)),
     config="\n    data-page-break-before-selectors='.chapter'",
     tests=['test/end2end/3000_page_break_rules/3030_forced_break'])

case('before_first_child', 'Break before a heading that starts its section',
     'A section whose first element is the heading the config asks a break before.',
     'The break goes before the section, not between the section and its heading.',
     ['A break asked before an element that starts its parent is put before '
      'the parent: the top of both is at the same place, and the section '
      'keeps its frame on the new page.'],
     f'    {text(1)}\n'
     '    <section style="border: 2px solid #789; padding: 8px">\n'
     f'      <h2 class="chapter">A section</h2>\n      {text(2, 2)}\n    </section>\n' + after(),
     config="\n    data-page-break-before-selectors='.chapter'",
     tests=['test/end2end/3000_page_break_rules/3040_one_break_per_place'])

case('one_break_for_two_rules', 'Two rules at one place',
     'A break asked after a paragraph and another one before the heading after it.',
     'One break, no empty page.',
     ['Both rules point to the same place between the two elements. Only one '
      'break is made there.'],
     f'    <p class="end-of-part">{TEXT[0]}</p>\n'
     f'    <h2 class="chapter">The next chapter</h2>\n    {text(2, 1)}\n',
     config="\n    data-page-break-before-selectors='.chapter'"
            "\n    data-page-break-after-selectors='.end-of-part'",)

case('marker_by_hand', 'A break element put by hand',
     'The element html2pdf4doc-print-forced-page-break at the very start of the document.',
     'An empty first page: the user asked for it.',
     ['A selector says where chapters start, so a break before the first one '
      'is dropped. A marker put by hand is a request for a break at its '
      'place, also at the start of the document.'],
     '    <html2pdf4doc-print-forced-page-break></html2pdf4doc-print-forced-page-break>\n'
     f'    {text(2)}\n',
     tests=['test/end2end/3000_page_break_rules/3030_forced_break'])

case('margins_at_break', 'Margins at a page break',
     'A chapter heading with a margin-top of 80px and a padding-top of 40px, after a break.',
     'The margin is removed at the top of the page, the padding stays.',
     ['The elements on both sides of a page break lose their outer margins, '
      'so a page starts with its content. To keep space above a heading at '
      'the top of a page, use a padding.'],
     f'    {text(1)}\n'
     '    <h2 class="chapter" style="margin-top: 80px; padding-top: 40px; border-top: 1px solid #999">A chapter</h2>\n'
     f'    {text(1, 2)}\n',
     config="\n    data-page-break-before-selectors='.chapter'",)

# * ------------------------------------------------------------------
section('page_state', 'The page while the library works', """While the
library measures the document, the page is scrolled to its top and held
there; at the end the scroll is given back as it was.""")

case('scrolled_before_layout', 'Page scrolled down before the layout',
     'A long document that scrolls itself down as soon as it is read.',
     'At the end the page is at the same place as before the layout.',
     ['Reload the page. The page scrolls down while it is read; the library '
      'holds it at the top while it measures, so that the measures do not '
      'depend on the scroll, and gives the scroll back at the end.'],
     '    ' + text(40) + '\n'
     '    <script>scrollTo(0, 1500);</script>\n',
     original=False)


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w') as f:
        f.write(text)


def paragraphs(items, indent='    '):
    return '\n'.join(f'{indent}<p>{html.escape(t)}</p>' for t in items)


def main():
    index_sections = []
    for sec in SECTIONS:
        items = []
        for c in sec['cases']:
            href = f'{sec["folder"]}/{c["slug"]}.html'
            tests = ''
            if c['tests']:
                tests = ('    <p class="demo-tests">Tests: '
                         + ', '.join(f'<code>{t}</code>' for t in c['tests']) + '</p>\n')
            write(os.path.join(OUT, href), PAGE.format(
                title=html.escape(c['title']),
                section=html.escape(sec['title']),
                essence=html.escape(c['essence']),
                expected=paragraphs(c['expected']),
                tests=tests,
                body=c['body'].rstrip('\n'),
                original_switch=ORIGINAL_SWITCH if c['original'] else '',
                original=ORIGINAL.format(body=c['body'].rstrip('\n')) if c['original'] else '',
                style=c['style'],
                config=c['config'],
            ))
            items.append(
                f'      <li><a href="{href}">{html.escape(c["title"])}</a>\n'
                f'        <span class="demo-essence">{html.escape(c["essence"])}</span>\n'
                f'        <span class="demo-short">Expected: {html.escape(c["short"])}</span></li>')
        index_sections.append(
            f'  <section>\n    <h2>{html.escape(sec["title"])}</h2>\n'
            f'    <p class="demo-intro">{" ".join(sec["intro"].split())}</p>\n'
            f'    <ol>\n' + '\n'.join(items) + '\n    </ol>\n  </section>')
    write(os.path.join(OUT, 'index.html'), INDEX.format(sections='\n'.join(index_sections)))
    print('cases:', sum(len(s['cases']) for s in SECTIONS))


main()
