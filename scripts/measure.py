#!/usr/bin/env python3
"""Builds the measure page and its two install variants.

iOS reads apple-mobile-web-app-status-bar-style from the page when it's added to the Home Screen, so each
style needs its own page and its own manifest (so all three can sit on the Home Screen at once).
Run from the repo root: python3 scripts/measure.py
"""
import json, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
tpl = (root / 'scripts' / 'measure.template.html').read_text()
variants = [
    ('measure', 'default', 'Measure', '#151D3E'),
    ('measure-black', 'black', 'Measure B', '#000000'),
    ('measure-translucent', 'black-translucent', 'Measure T', '#151D3E'),
]
for name, style, short, theme in variants:
    manifest = {
        'id': f'./{name}.html', 'name': f'Mado {short}', 'short_name': short,
        'start_url': f'./{name}.html', 'scope': f'./{name}.html', 'display': 'standalone',
        'background_color': '#0E1534', 'theme_color': theme,
        'icons': [{'src': 'icons/icon-full-180.png', 'sizes': '180x180', 'type': 'image/png'},
                  {'src': 'icons/icon-full-512.png', 'sizes': '512x512', 'type': 'image/png'}],
    }
    (root / f'{name}.webmanifest').write_text(json.dumps(manifest, indent=2) + '\n')
    html = (tpl.replace('{{STYLE}}', style).replace('{{THEME}}', theme)
               .replace('{{MANIFEST}}', f'{name}.webmanifest').replace('{{SHORT}}', short))
    (root / f'{name}.html').write_text(html)
print('built', ', '.join(v[0] for v in variants))
