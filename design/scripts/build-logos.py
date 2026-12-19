#!/usr/bin/env python3
"""Build the Ghost Frame logos as clean vector SVG files.

Everything is drawn from geometric shapes, and the words "Ghost" and "FRAME"
are converted to outlines, so the files need no font and have no raster edge
(no leftover white pixels from a background removal).

Usage, from the repository root:
    pip install fonttools
    python3 design/scripts/build-logos.py

Writes:
    public/logo/ghost-frame.svg   ghost on an SD card + "Ghost FRAME" (home and headers)
    public/logo/ghost-sd.svg      ghost on an SD card, no text
    public/Fantome.svg            ghost holding a camera (the Fantôme role)
    public/favicon.svg            app icon (ghost with camera on a beige tile)
    design/source/app-icon.svg    full-bleed app icon, rendered to PNG by render-icons.cjs

Fonts (SIL Open Font License, see design/fonts): Pacifico for "Ghost",
Baloo 2 ExtraBold for "FRAME".
"""
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
FONTS = ROOT / 'design' / 'fonts'

INK = '#1c1d22'        # outlines and text border
GHOST = '#fbf7ee'      # ghost body
GHOST_SHADE = '#e6dccb'
CARD = '#2a2d34'
CARD_EDGE = '#454a55'
GOLD = '#f2b941'
GOLD_DARK = '#a3741b'
CAM = '#3a3e46'
CAM_DARK = '#25282e'
LENS_GLASS = '#1f3b57'
BEIGE_TILE = '#efe3cb'
BEIGE_TILE_2 = '#dcc7a0'


# ---------------------------------------------------------------- text outlines

def text_path(font_file: str, text: str, size: float, x: float, y: float,
              skew: float = 0.0, tracking: float = 0.0) -> tuple[str, float]:
    """Return an SVG path for `text` (baseline at y) and its advance width."""
    font = TTFont(FONTS / font_file)
    glyph_set = font.getGlyphSet()
    cmap = font.getBestCmap()
    scale = size / font['head'].unitsPerEm
    pen = SVGPathPen(glyph_set)
    cursor = 0.0
    previous = None
    kern = _kerning(font)
    for char in text:
        name = cmap[ord(char)]
        if previous is not None:
            cursor += kern.get((previous, name), 0)
        # font units, y up -> SVG, y down; skew leans the letters to the right
        transform = (scale, 0, skew * scale, -scale, x + cursor * scale, y)
        glyph_set[name].draw(TransformPen(pen, transform))
        cursor += glyph_set[name].width + tracking / scale
        previous = name
    return pen.getCommands(), cursor * scale


def _kerning(font: TTFont) -> dict:
    pairs = {}
    if 'kern' in font:
        for table in font['kern'].kernTables:
            pairs.update(table.kernTable)
    return pairs


# ---------------------------------------------------------------- shapes

def ghost(fill=GHOST, ink=INK, stroke=9, shade=True, face=True, arm=True, wisps=True) -> str:
    """A drifting ghost in a 300 x 290 box: head top right, a wavy body and a
    tail that sweeps down to the left and curls, one arm waving."""
    body = (
        'M 120 98 C 118 46 160 16 204 18 C 250 20 276 62 266 108 '
        'C 260 140 250 162 254 190 C 258 216 246 240 224 240 '
        'C 208 240 200 228 197 216 C 192 238 172 252 152 246 '
        'C 136 240 132 226 131 214 C 120 238 96 262 64 264 '
        'C 36 266 18 248 24 228 C 30 210 52 208 58 224 '
        'C 64 238 80 234 90 218 C 104 196 112 172 116 146 C 118 130 120 114 120 98 Z'
    )
    parts = []
    if wisps:
        for d in ('M 10 200 C 20 180 44 170 70 178', 'M 40 160 C 54 146 74 142 94 150'):
            parts.append(f'<path d="{d}" fill="none" stroke="#9a9fa8" stroke-width="6" stroke-linecap="round"/>')
    if arm:
        parts.append(
            f'<path d="M 128 150 C 102 146 76 134 66 112 C 60 98 74 88 86 96 C 100 106 114 122 136 128" '
            f'fill="{fill}" stroke="{ink}" stroke-width="{stroke}" stroke-linejoin="round" stroke-linecap="round"/>'
        )
    parts.append(f'<path d="{body}" fill="{fill}" stroke="{ink}" stroke-width="{stroke}" stroke-linejoin="round"/>')
    if shade:
        parts.append(
            f'<path d="M 236 40 C 258 60 266 86 260 112 C 254 140 246 164 248 190 C 250 212 242 228 226 232 '
            f'C 238 212 236 190 238 164 C 242 120 250 76 236 40 Z" fill="{GHOST_SHADE}"/>'
        )
    if face:
        parts.append(f'<ellipse cx="178" cy="92" rx="11" ry="15" fill="{ink}"/>')
        parts.append(f'<ellipse cx="224" cy="92" rx="11" ry="15" fill="{ink}"/>')
        parts.append('<circle cx="182" cy="86" r="3.6" fill="#fff"/><circle cx="228" cy="86" r="3.6" fill="#fff"/>')
        parts.append(f'<path d="M 190 122 Q 203 134 216 122" fill="none" stroke="{ink}" stroke-width="6" stroke-linecap="round"/>')
    return ''.join(parts)


def sd_card(width=300, height=360, ink=INK) -> str:
    """An SD card with its cut corner on the top left and gold contacts."""
    cut, r = 62, 26
    w, h = width, height
    outline = (
        f'M {cut} 0 L {w - r} 0 Q {w} 0 {w} {r} L {w} {h - r} Q {w} {h} {w - r} {h} '
        f'L {r} {h} Q 0 {h} 0 {h - r} L 0 {cut} Z'
    )
    inner = 14
    inner_path = (
        f'M {cut + 4} {inner} L {w - r} {inner} Q {w - inner} {inner} {w - inner} {r + 6} '
        f'L {w - inner} {h - r - 6} Q {w - inner} {h - inner} {w - r} {h - inner} '
        f'L {r + 6} {h - inner} Q {inner} {h - inner} {inner} {h - r - 6} L {inner} {cut + 4} Z'
    )
    parts = [
        f'<path d="{outline}" fill="{CARD}" stroke="{ink}" stroke-width="10" stroke-linejoin="round"/>',
        f'<path d="{inner_path}" fill="none" stroke="{CARD_EDGE}" stroke-width="4" stroke-linejoin="round"/>',
    ]
    pad_w, pad_h, gap, x0, y0 = 22, 46, 10, 74, 30
    count = int((w - x0 - 30 + gap) // (pad_w + gap))
    for i in range(count):
        x = x0 + i * (pad_w + gap)
        parts.append(
            f'<rect x="{x}" y="{y0}" width="{pad_w}" height="{pad_h}" rx="5" fill="{GOLD}" '
            f'stroke="{GOLD_DARK}" stroke-width="3"/>'
        )
    # label window where the ghost sits, and the slot line at the bottom
    parts.append(f'<rect x="40" y="100" width="{w - 80}" height="{h - 150}" rx="20" fill="#1f2228"/>')
    parts.append(f'<rect x="{w * 0.3:.0f}" y="{h - 34}" width="{w * 0.4:.0f}" height="6" rx="3" fill="{CARD_EDGE}"/>')
    return ''.join(parts)


def camera(ink=INK) -> str:
    """A camera seen from the front, in a 220 x 150 box."""
    return ''.join([
        f'<path d="M 66 22 L 80 4 L 132 4 L 146 22 Z" fill="{CAM_DARK}" stroke="{ink}" stroke-width="7" stroke-linejoin="round"/>',
        f'<rect x="4" y="22" width="212" height="124" rx="20" fill="{CAM}" stroke="{ink}" stroke-width="8"/>',
        f'<rect x="4" y="52" width="212" height="18" fill="{CAM_DARK}"/>',
        f'<rect x="4" y="22" width="212" height="124" rx="20" fill="none" stroke="{ink}" stroke-width="8"/>',
        f'<rect x="22" y="32" width="30" height="14" rx="4" fill="#d9dde3" stroke="{ink}" stroke-width="4"/>',
        f'<circle cx="168" cy="40" r="8" fill="#e2463a" stroke="{ink}" stroke-width="4"/>',
        f'<circle cx="110" cy="86" r="52" fill="{CAM_DARK}" stroke="{ink}" stroke-width="8"/>',
        f'<circle cx="110" cy="86" r="38" fill="#4b505a" stroke="{ink}" stroke-width="5"/>',
        f'<circle cx="110" cy="86" r="26" fill="{LENS_GLASS}" stroke="{ink}" stroke-width="4"/>',
        f'<circle cx="99" cy="75" r="8" fill="#ffffff" opacity=".85"/>',
        f'<circle cx="120" cy="96" r="4" fill="#ffffff" opacity=".45"/>',
    ])


def ghost_with_camera() -> str:
    """Ghost holding a camera at chest height, drawn in a 512 x 512 box."""
    return ''.join([
        '<g transform="translate(14 36) scale(1.55)">', ghost(arm=False), '</g>',
        # camera over the body, hands gripping its sides
        '<g transform="translate(196 236) rotate(-8 110 75)">', camera(), '</g>',
        f'<path d="M 196 286 C 178 296 174 336 192 350 C 208 362 228 350 230 326 C 232 302 214 276 196 286 Z" '
        f'fill="{GHOST}" stroke="{INK}" stroke-width="8" stroke-linejoin="round"/>',
        f'<path d="M 420 254 C 438 264 442 304 424 318 C 408 330 388 318 386 294 C 384 270 402 244 420 254 Z" '
        f'fill="{GHOST}" stroke="{INK}" stroke-width="8" stroke-linejoin="round"/>',
    ])


def ghost_on_card() -> str:
    """The ghost drifting across an SD card and spilling over its edges, in a 400 x 440 box."""
    return ''.join([
        '<g transform="translate(70 30) rotate(-7 150 180)">', sd_card(), '</g>',
        '<g transform="translate(40 92) rotate(10 150 145) scale(1.28)">', ghost(), '</g>',
    ])


# ---------------------------------------------------------------- files

def svg(view_box: str, body: str, title: str) -> str:
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view_box}" role="img" aria-label="{title}">'
        f'<title>{title}</title>{body}</svg>\n'
    )


def wordmark(x: float, y: float) -> str:
    ghost_d, ghost_w = text_path('Pacifico-Regular.ttf', 'Ghost', 168, x, y)
    frame_d, frame_w = text_path('Baloo2-ExtraBold.ttf', 'FRAME', 132, x + 44, y + 128, skew=0.18, tracking=4)
    layers = []
    for d in (ghost_d, frame_d):
        # dark offset shadow, thick dark border, white letters on top
        layers.append(f'<path d="{d}" transform="translate(7 9)" fill="{INK}" stroke="{INK}" stroke-width="22" stroke-linejoin="round"/>')
        layers.append(f'<path d="{d}" fill="{INK}" stroke="{INK}" stroke-width="22" stroke-linejoin="round"/>')
        layers.append(f'<path d="{d}" fill="#ffffff"/>')
    return ''.join(layers)


def main() -> None:
    out = {
        ROOT / 'public' / 'logo' / 'ghost-frame.svg': svg(
            '18 4 912 488', '<g transform="translate(0 10)">' + ghost_on_card() + '</g>' + wordmark(418, 200), 'Ghost Frame'),
        ROOT / 'public' / 'logo' / 'ghost-sd.svg': svg('18 -4 404 484', ghost_on_card(), 'Ghost Frame'),
        ROOT / 'public' / 'Fantome.svg': svg('-24 -2 512 512', ghost_with_camera(), 'Fantôme'),
    }
    tile = (
        '<defs><linearGradient id="tile" x1="0" y1="0" x2="0" y2="1">'
        f'<stop offset="0" stop-color="{BEIGE_TILE}"/><stop offset="1" stop-color="{BEIGE_TILE_2}"/>'
        '</linearGradient></defs>'
    )
    icon_body = '<g transform="translate(57 32) scale(.86)">' + ghost_with_camera() + '</g>'
    out[ROOT / 'design' / 'source' / 'app-icon.svg'] = svg(
        '0 0 512 512', tile + '<rect width="512" height="512" fill="url(#tile)"/>' + icon_body, 'Ghost Frame')
    out[ROOT / 'public' / 'favicon.svg'] = svg(
        '0 0 512 512', tile + '<rect width="512" height="512" rx="112" fill="url(#tile)"/>' + icon_body, 'Ghost Frame')
    for path, content in out.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding='utf-8')
        print(f'{path.relative_to(ROOT)}  {len(content.encode()) / 1024:.1f} KB')


if __name__ == '__main__':
    main()
