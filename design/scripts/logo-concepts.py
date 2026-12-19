#!/usr/bin/env python3
"""Five logo proposals for Ghost Frame, each drawn from scratch as vector SVG.

1. Viseur      the ghost is the subject in a camera viewfinder (main brand, beige)
2. Chambre noire  a print drying on a line, the ghost half developed under the red light
3. Négatif     a film strip, the ghost appears only in the inverted middle frame
4. Polaroïd voilé an instant photo still milky, the name handwritten in the margin
5. Ectoplasme  a glowing ghost escaping from an SD card

Usage, from the repository root: python3 design/scripts/logo-concepts.py
Writes design/concepts/<id>.svg. Text is outlined, no font is loaded.
"""
import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
_spec = importlib.util.spec_from_file_location('build_logos', ROOT / 'design' / 'scripts' / 'build-logos.py')
_logos = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_logos)
text_path = _logos.text_path

OUT = ROOT / 'design' / 'concepts'


def text(font, s, size, x, y, fill, **kw):
    d, w = text_path(font, s, size, x, y, skew=kw.pop('skew', 0.0), tracking=kw.pop('tracking', 0.0))
    attrs = ' '.join(f'{k.replace("_", "-")}="{v}"' for k, v in kw.items())
    return f'<path d="{d}" fill="{fill}" {attrs}/>', w


def svg(view_box, body, title, defs=''):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view_box}" role="img" aria-label="{title}">'
            f'<title>{title}</title>{f"<defs>{defs}</defs>" if defs else ""}{body}</svg>\n')


# A plain ghost silhouette, centred on (0, 0), about 200 wide and 230 tall.
GHOST = ('M -86 -8 C -86 -70 -46 -112 0 -112 C 46 -112 86 -70 86 -8 L 86 92 '
         'C 86 112 66 118 54 102 C 44 90 32 90 24 104 C 14 120 -6 120 -14 104 '
         'C -22 90 -34 90 -44 102 C -56 118 -86 112 -86 92 Z')


def ghost_face(ink, eye_y=-28, scale=1.0, look=0):
    s = scale
    return (f'<ellipse cx="{-30 * s + look}" cy="{eye_y * s}" rx="{12 * s}" ry="{17 * s}" fill="{ink}"/>'
            f'<ellipse cx="{30 * s + look}" cy="{eye_y * s}" rx="{12 * s}" ry="{17 * s}" fill="{ink}"/>')


# ------------------------------------------------------------------ 1. Viseur

def viseur():
    ink, paper, accent, bracket = '#2b2119', '#fffaf1', '#c8553d', '#8a6a43'
    corner = 'M {x} {y} l {dx} 0 M {x} {y} l 0 {dy}'
    b = []
    for x, y, dx, dy in ((40, 40, 70, 70), (360, 40, -70, 70), (40, 400, 70, -70), (360, 400, -70, -70)):
        b.append(corner.format(x=x, y=y, dx=dx, dy=dy))
    brackets = f'<path d="{" ".join(b)}" fill="none" stroke="{bracket}" stroke-width="18" stroke-linecap="round"/>'
    focus = (f'<g stroke="{bracket}" stroke-width="6" stroke-linecap="round" opacity=".55">'
             '<path d="M 200 22 v 26 M 200 392 v 26 M 22 220 h 26 M 352 220 h 26"/></g>')
    ghost = (f'<g transform="translate(200 238) rotate(-6)">'
             f'<path d="{GHOST}" fill="{paper}" stroke="{ink}" stroke-width="14" stroke-linejoin="round"/>'
             f'{ghost_face(ink, look=6)}'
             f'<path d="M -12 12 Q 6 26 24 12" fill="none" stroke="{ink}" stroke-width="8" stroke-linecap="round"/>'
             '</g>')
    rec = (f'<circle cx="312" cy="86" r="12" fill="{accent}"/>')
    rec_t, _ = text('Baloo2-ExtraBold.ttf', 'REC', 30, 236, 97, accent)
    g1, gw = text('Baloo2-ExtraBold.ttf', 'GHOST', 132, 430, 208, ink, tracking=6)
    g2, _ = text('Baloo2-ExtraBold.ttf', 'FRAME', 132, 430, 338, accent, tracking=6)
    line = f'<rect x="434" y="232" width="{gw - 8:.0f}" height="10" rx="5" fill="{bracket}" opacity=".35"/>'
    shadow = f'<ellipse cx="206" cy="372" rx="70" ry="10" fill="{ink}" opacity=".12"/>'
    return svg('0 0 880 440', brackets + focus + rec + rec_t + shadow + ghost + g1 + line + g2, 'Ghost Frame')


# ------------------------------------------------------------------ 2. Chambre noire

def chambre_noire():
    bg, paper, red, amber, ink = '#17120f', '#f4e9dc', '#e0452c', '#f2a33a', '#0d0a08'
    defs = (f'<radialGradient id="cn-glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="{red}" stop-opacity=".55"/>'
            f'<stop offset="1" stop-color="{red}" stop-opacity="0"/></radialGradient>'
            '<linearGradient id="cn-dev" x1="0" y1="0" x2="0" y2="1">'
            f'<stop offset="0" stop-color="{paper}" stop-opacity="0"/><stop offset=".55" stop-color="{paper}" stop-opacity=".35"/>'
            f'<stop offset="1" stop-color="{paper}" stop-opacity=".95"/></linearGradient>'
            '<clipPath id="cn-print"><rect x="-120" y="-150" width="240" height="290"/></clipPath>')
    glow = '<circle cx="200" cy="210" r="240" fill="url(#cn-glow)"/>'
    wire = f'<path d="M -10 58 Q 200 92 410 58" fill="none" stroke="{amber}" stroke-width="4" opacity=".7"/>'
    pin = lambda x: (f'<g transform="translate({x} 74) rotate(4)"><rect x="-9" y="-26" width="18" height="52" rx="5" '
                     f'fill="#b98a55" stroke="{ink}" stroke-width="4"/><circle cx="0" cy="-2" r="4" fill="{ink}"/></g>')
    print_ = (f'<g transform="translate(200 236) rotate(3)">'
              f'<rect x="-134" y="-164" width="268" height="318" rx="4" fill="#2a1a14" stroke="{paper}" stroke-width="10"/>'
              f'<rect x="-120" y="-150" width="240" height="290" fill="#3b1d16"/>'
              f'<g clip-path="url(#cn-print)"><g transform="translate(0 20) scale(1.05)">'
              f'<path d="{GHOST}" fill="url(#cn-dev)"/>{ghost_face("#3b1d16", look=4)}</g></g></g>')
    drops = f'<g fill="{red}" opacity=".8"><ellipse cx="120" cy="404" rx="5" ry="8"/><ellipse cx="248" cy="420" rx="4" ry="6"/></g>'
    g1, _ = text('BebasNeue-Regular.ttf', 'GHOST', 190, 430, 230, paper, tracking=10)
    g2, _ = text('BebasNeue-Regular.ttf', 'FRAME', 190, 430, 390, red, tracking=10)
    tag, _ = text('BebasNeue-Regular.ttf', 'EN COURS DE RÉVÉLATION', 30, 434, 426, amber, tracking=8)
    body = f'<rect width="880" height="460" fill="{bg}"/>' + glow + wire + print_ + pin(112) + pin(288) + drops + g1 + g2 + tag
    return svg('0 0 880 460', body, 'Ghost Frame', defs)


# ------------------------------------------------------------------ 3. Négatif

def negatif():
    bg, base, base2, cream, cyan, ink = '#0e2a31', '#d9641f', '#b84d12', '#ffe6d1', '#7fd8cf', '#071a1f'
    w, h, x0, y0 = 800, 220, 40, 30
    strip = [f'<rect x="{x0}" y="{y0}" width="{w}" height="{h}" rx="10" fill="{base2}"/>']
    for i in range(20):
        for yy in (y0 + 14, y0 + h - 34):
            strip.append(f'<rect x="{x0 + 18 + i * 39.5:.1f}" y="{yy}" width="22" height="20" rx="4" fill="{bg}"/>')
    frames = []
    for i in range(3):
        fx = x0 + 28 + i * 252
        frames.append(f'<rect x="{fx}" y="{y0 + 48}" width="236" height="{h - 96}" rx="6" fill="{base}"/>')
    # inverted ghost: a dark ghost on the orange base, eyes light
    mid = x0 + 28 + 252
    frames.append(f'<rect x="{mid}" y="{y0 + 48}" width="236" height="{h - 96}" rx="6" fill="none" stroke="{cyan}" stroke-width="5"/>')
    ghost = (f'<g transform="translate({mid + 118} {y0 + h / 2 + 18}) rotate(-12) scale(.62)">'
             f'<path d="{GHOST}" fill="{bg}" stroke="{cyan}" stroke-width="8" stroke-linejoin="round"/>'
             f'{ghost_face(base, eye_y=-34, look=8)}'
             f'<path d="M -8 6 Q 10 22 30 6" fill="none" stroke="{base}" stroke-width="9" stroke-linecap="round"/></g>')
    marks = ''.join(f'<path d="M {x0 + 28 + i * 252 + 10} {y0 + 52} l 0 {h - 104}" stroke="{base2}" stroke-width="0"/>' for i in range(3))
    nums = ''
    for i, n in enumerate(('23', '24', '25')):
        t, _ = text('BebasNeue-Regular.ttf', n, 22, x0 + 40 + i * 252, y0 + h - 40, cream, opacity='.0')
        nums += t
    g1, gw = text('BebasNeue-Regular.ttf', 'GHOST', 150, 120, 410, cream, tracking=12)
    g2, _ = text('BebasNeue-Regular.ttf', 'FRAME', 150, 120 + gw + 30, 410, 'none', tracking=12,
                 stroke=cyan, stroke_width='5', stroke_linejoin='round')
    body = f'<rect width="880" height="440" fill="{bg}"/>' + ''.join(strip) + ''.join(frames) + ghost + marks + nums + g1 + g2
    return svg('0 0 880 440', body, 'Ghost Frame')


# ------------------------------------------------------------------ 4. Polaroïd voilé

def polaroid():
    bg, frame, ink, milk1, milk2, lilac, peach = '#efeee8', '#ffffff', '#2c2a33', '#9fb2bb', '#d8d0e2', '#b59fc8', '#e39a6a'
    defs = ('<linearGradient id="pv-milk" x1="0" y1="0" x2="1" y2="1">'
            f'<stop offset="0" stop-color="{milk1}"/><stop offset=".6" stop-color="{milk2}"/><stop offset="1" stop-color="#f2d9c8"/></linearGradient>'
            '<filter id="pv-blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>'
            '<filter id="pv-shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#2c2a33" flood-opacity=".22"/></filter>')
    caption, cw = text('PermanentMarker-Regular.ttf', 'ghost frame', 64, 0, 0, ink)
    photo = (f'<g transform="translate(300 250) rotate(-5)" filter="url(#pv-shadow)">'
             f'<rect x="-210" y="-230" width="420" height="480" rx="10" fill="{frame}"/>'
             f'<rect x="-180" y="-200" width="360" height="330" rx="3" fill="url(#pv-milk)"/>'
             f'<g transform="translate(10 -20) scale(.95)" filter="url(#pv-blur)" opacity=".85">'
             f'<path d="{GHOST}" fill="#ffffff"/></g>'
             f'<g transform="translate(10 -20) scale(.95)" opacity=".5">{ghost_face("#7a8a93", look=4)}</g>'
             f'<g transform="translate({-cw / 2:.1f} 206)">{caption}</g>'
             f'<rect x="-60" y="-248" width="120" height="40" rx="3" fill="{peach}" opacity=".75" transform="rotate(-3)"/>'
             '</g>')
    tag1, _ = text('Baloo2-ExtraBold.ttf', 'QUI A LA', 46, 560, 230, lilac, tracking=3)
    tag2, _ = text('Baloo2-ExtraBold.ttf', 'BONNE PHOTO ?', 46, 560, 284, lilac, tracking=3)
    tag = tag1 + tag2
    spark = f'<g fill="{peach}"><circle cx="566" cy="326" r="7"/><circle cx="592" cy="326" r="7" opacity=".6"/><circle cx="618" cy="326" r="7" opacity=".3"/></g>'
    return svg('40 0 900 520', f'<rect width="980" height="520" fill="{bg}"/>' + photo + tag + spark, 'Ghost Frame', defs)


# ------------------------------------------------------------------ 5. Ectoplasme

def ectoplasme():
    bg, card, edge, mint, violet, ink = '#1a1430', '#2e2458', '#4a3c86', '#6ff2bd', '#9b7cf7', '#0c0920'
    defs = ('<linearGradient id="ec-wisp" x1="0" y1="1" x2="0" y2="0">'
            f'<stop offset="0" stop-color="{mint}" stop-opacity="0"/><stop offset=".45" stop-color="{mint}" stop-opacity=".75"/>'
            '<stop offset="1" stop-color="#eafff5"/></linearGradient>'
            '<filter id="ec-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14" result="b"/>'
            '<feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>')
    sd = (f'<g transform="translate(150 270) rotate(8)">'
          f'<path d="M -70 -120 L 70 -120 Q 90 -120 90 -100 L 90 120 Q 90 140 70 140 L -70 140 Q -90 140 -90 120 L -90 -80 Z" '
          f'fill="{card}" stroke="{edge}" stroke-width="6"/>'
          + ''.join(f'<rect x="{-58 + i * 24}" y="-108" width="14" height="34" rx="3" fill="{mint}" opacity=".9"/>' for i in range(6))
          + f'<rect x="-60" y="-50" width="120" height="150" rx="10" fill="{ink}" opacity=".45"/></g>')
    # the ghost rises from the contacts in one flowing shape
    wisp = ('M 96 140 C 80 100 118 84 126 60 C 132 40 116 26 128 6 '
            'C 140 -16 170 -26 196 -16 C 236 -2 244 42 226 72 C 212 96 214 116 228 132 '
            'C 210 132 196 124 188 112 C 182 130 166 140 150 136 C 148 120 140 112 130 116 C 116 122 110 134 96 140 Z')
    ghost = (f'<g transform="translate(70 86) scale(1.2)" filter="url(#ec-glow)">'
             f'<path d="{wisp}" fill="url(#ec-wisp)"/>'
             f'<ellipse cx="172" cy="34" rx="9" ry="13" fill="{ink}"/><ellipse cx="206" cy="38" rx="9" ry="13" fill="{ink}"/>'
             f'<path d="M 178 64 Q 186 74 196 66" fill="none" stroke="{ink}" stroke-width="5" stroke-linecap="round"/></g>')
    stars = ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{violet}" opacity=".8"/>'
                    for x, y, r in ((380, 70, 4), (420, 120, 3), (840, 80, 5), (800, 400, 3), (360, 400, 4)))
    g1, _ = text('Righteous-Regular.ttf', 'GHOST', 120, 420, 236, '#eafff5', tracking=8, filter='url(#ec-glow)')
    g2, _ = text('Righteous-Regular.ttf', 'FRAME', 120, 420, 356, mint, tracking=8)
    return svg('0 0 900 460', f'<rect width="900" height="460" fill="{bg}"/>' + stars + sd + ghost + g1 + g2, 'Ghost Frame', defs)


CONCEPTS = {
    '1-viseur': viseur,
    '2-chambre-noire': chambre_noire,
    '3-negatif': negatif,
    '4-polaroid-voile': polaroid,
    '5-ectoplasme': ectoplasme,
}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, build in CONCEPTS.items():
        content = build()
        (OUT / f'{name}.svg').write_text(content, encoding='utf-8')
        print(f'design/concepts/{name}.svg  {len(content.encode()) / 1024:.1f} KB')


if __name__ == '__main__':
    main()
