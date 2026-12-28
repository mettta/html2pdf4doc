"""Reading what Chrome draws on each page of a printed PDF.

The end2end tests check the layout in the DOM. Printing can still differ
from it: Chrome may cut a reduced block across two pages, or print a page
empty. These functions tell on which pages of the PDF a solid color or an
image is drawn, so that a test can check that a block is printed whole, on
one page.

A block with a solid background is drawn by Chrome as a filled rectangle:
the fill color is set with the operator `rg`, the rectangle with `re`, and
it is filled with `f`. An image is drawn with the operator `Do`, which names
an image object of the PDF. The same picture used several times is one
object, so images are counted by how many times they are drawn: an image
that Chrome cuts across two pages is drawn twice, once on each page.
Content inside form objects (also drawn with `Do`) is read too.

Only what can be seen counts. Chrome also writes content that falls
outside the area a page shows: for example, an image right below the end
of a page is written on that page too, and hidden by the clip of the page.
So each rectangle and image is placed on the page with the current
transformation matrix (`cm`), and it counts only if it overlaps the current
clip (a rectangle `re` followed by `W` and `n`).
"""
import base64
import io
from typing import Dict, List, Optional, Tuple

from pypdf import PdfReader
from pypdf.generic import ContentStream

Box = Tuple[float, float, float, float]  # * x0, y0, x1, y1 on the page

FILL_OPERATORS = {b'f', b'F', b'f*', b'B', b'B*', b'b', b'b*'}
CLIP_OPERATORS = {b'W', b'W*'}
# * An overlap smaller than this, in points, is an edge, not a drawing.
MIN_VISIBLE = 0.5

IDENTITY = (1.0, 0.0, 0.0, 1.0, 0.0, 0.0)


def print_to_pdf(driver) -> PdfReader:
    """Prints the open page with Chrome, with the page size set by the
    document (the library sets it), and returns the PDF."""
    result = driver.execute_cdp_cmd('Page.printToPDF', {
        'printBackground': True,
        'preferCSSPageSize': True,
    })
    return PdfReader(io.BytesIO(base64.b64decode(result['data'])))


def _multiply(m, n):
    """The matrix that applies m first, then n (PDF matrices [a b c d e f])."""
    a, b, c, d, e, f = m
    a2, b2, c2, d2, e2, f2 = n
    return (
        a * a2 + b * c2, a * b2 + b * d2,
        c * a2 + d * c2, c * b2 + d * d2,
        e * a2 + f * c2 + e2, e * b2 + f * d2 + f2,
    )


def _box(matrix, x, y, width, height) -> Box:
    """A rectangle of the user space placed on the page by the matrix."""
    a, b, c, d, e, f = matrix
    points = [(px * a + py * c + e, px * b + py * d + f)
              for px, py in ((x, y), (x + width, y), (x, y + height), (x + width, y + height))]
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    return min(xs), min(ys), max(xs), max(ys)


def _overlap(box: Box, clip: Optional[Box]) -> Optional[Box]:
    if clip is None:
        return box
    x0, y0 = max(box[0], clip[0]), max(box[1], clip[1])
    x1, y1 = min(box[2], clip[2]), min(box[3], clip[3])
    if x1 - x0 < MIN_VISIBLE or y1 - y0 < MIN_VISIBLE:
        return None
    return x0, y0, x1, y1


def _read_drawing(reader: PdfReader, content, resources, drawing: Dict, matrix, clip) -> None:
    """Collects the fill colors and the images that a content stream draws
    inside the clip."""
    stack = []
    color = None
    rectangles = []
    pending_clip = False
    xobjects = resources.get('/XObject') if resources else None
    for operands, operator in ContentStream(content, reader).operations:
        if operator == b'q':
            stack.append((matrix, clip, color))
        elif operator == b'Q':
            if stack:
                matrix, clip, color = stack.pop()
        elif operator == b'cm':
            matrix = _multiply(tuple(float(value) for value in operands), matrix)
        elif operator == b'rg':
            color = tuple(round(float(value) * 255) for value in operands)
        elif operator == b're':
            rectangles.append(_box(matrix, *(float(value) for value in operands)))
        elif operator in CLIP_OPERATORS:
            pending_clip = True
        elif operator in FILL_OPERATORS or operator == b'n':
            if pending_clip:
                # * The clip is the overlap of the current clip and the path.
                for rectangle in rectangles:
                    clip = _overlap(rectangle, clip) or (0, 0, 0, 0)
                pending_clip = False
            if operator in FILL_OPERATORS and color is not None:
                visible = [box for box in (_overlap(rectangle, clip) for rectangle in rectangles) if box]
                if visible:
                    drawing['colors'].add(color)
                    drawing.setdefault('boxes', {}).setdefault(color, []).extend(visible)
            rectangles = []
        elif operator == b'Do' and xobjects is not None:
            xobject = xobjects.raw_get(operands[0]).get_object()
            if xobject.get('/Subtype') == '/Image':
                # * An image fills the unit square of its matrix.
                if _overlap(_box(matrix, 0, 0, 1, 1), clip):
                    drawing['images'] += 1
            elif xobject.get('/Subtype') == '/Form':
                form_matrix = tuple(float(value) for value in xobject.get('/Matrix', IDENTITY))
                inner = _multiply(form_matrix, matrix)
                bbox = [float(value) for value in xobject['/BBox']]
                form_clip = _overlap(_box(inner, bbox[0], bbox[1], bbox[2] - bbox[0], bbox[3] - bbox[1]), clip)
                if form_clip:
                    _read_drawing(reader, xobject, xobject.get('/Resources'), drawing, inner, form_clip)


def read_pages(reader: PdfReader) -> List[Dict]:
    """For each page: the set of solid fill colors (r, g, b) that can be seen
    on it, the seen rectangles of each color, in points from the bottom left
    corner of the page, and the number of times an image can be seen on it."""
    pages = []
    for page in reader.pages:
        drawing = {'colors': set(), 'images': 0}
        box = [float(value) for value in page.mediabox]
        _read_drawing(reader, page.get_contents(), page.get('/Resources'), drawing, IDENTITY, tuple(box))
        pages.append(drawing)
    return pages
