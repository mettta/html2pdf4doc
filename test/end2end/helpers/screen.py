"""What is drawn on the screen, read from a screenshot.

The preview can hide what is in the DOM: the mask of the content flow shows
only the bodies of the pages. So a test looks at the pixels.
"""
import struct
import zlib

from typing import Tuple


def pixel(png: bytes, x: int, y: int) -> Tuple[int, int, int]:
    """The color (r, g, b) of a pixel of an 8 bit RGB or RGBA PNG."""
    position, data = 8, b''
    while position < len(png):
        length, kind = struct.unpack('>I4s', png[position:position + 8])
        body = png[position + 8:position + 8 + length]
        position += 12 + length
        if kind == b'IHDR':
            width, color_type = struct.unpack('>I', body[:4])[0], body[9]
        if kind == b'IDAT':
            data += body
    step = 4 if color_type == 6 else 3
    stride = width * step
    raw = zlib.decompress(data)
    row = bytearray(stride)
    # * Each row is stored as the difference from its neighbors.
    for line in range(y + 1):
        start = line * (stride + 1)
        kind, stored = raw[start], raw[start + 1:start + 1 + stride]
        above, row = row, bytearray(stored)
        for i in range(stride):
            left = row[i - step] if i >= step else 0
            up = above[i]
            corner = above[i - step] if i >= step else 0
            if kind == 1:
                row[i] = (row[i] + left) & 255
            elif kind == 2:
                row[i] = (row[i] + up) & 255
            elif kind == 3:
                row[i] = (row[i] + (left + up) // 2) & 255
            elif kind == 4:
                guess = left + up - corner
                nearest = min((left, up, corner), key=lambda value: abs(guess - value))
                row[i] = (row[i] + nearest) & 255
    return tuple(row[x * step:x * step + 3])
