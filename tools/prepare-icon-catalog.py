#!/usr/bin/env python3
"""Update the local Lucide metadata and Twemoji sprite files from pinned source archives."""
import argparse
import json
import re
import tarfile
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SVG = 'http://www.w3.org/2000/svg'
TWEMOJI = '17.0.3'
ET.register_namespace('', SVG)


def import_lucide(path):
    manifest = json.loads((ROOT / 'public/icons.json').read_text())
    prefix = f"lucide-{manifest['version']}/icons/"
    catalog_path = ROOT / 'frontend/src/web-icon-data.json'
    catalog = json.loads(catalog_path.read_text())
    with tarfile.open(path) as upstream:
        assets = set(upstream.getnames())
        for entry in catalog:
            resource = f"{prefix}{entry['slug']}.json"
            if resource in assets:
                with upstream.extractfile(resource) as source:
                    entry['tags'] = json.load(source).get('tags', [])
            else:
                entry['tags'] = []
    catalog_path.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n')


def import_twemoji(path):
    groups = defaultdict(list)
    supported = set()
    target = ROOT / 'public/emoji'
    target.mkdir(exist_ok=True)
    prefix = f'twemoji-{TWEMOJI}/'
    with tarfile.open(path) as upstream:
        for name in sorted(upstream.getnames()):
            if not name.startswith(prefix + 'assets/svg/'):
                continue
            code = Path(name).stem
            if not re.fullmatch(r'[0-9a-f]+(?:-[0-9a-f]+)*', code):
                continue
            with upstream.extractfile(name) as source:
                drawing = ET.parse(source).getroot()
            # Sprites are shipped as active SVG documents. Keep only drawing elements.
            allowed = {'svg','g','path','rect','circle','ellipse','polygon','polyline','line','defs',
                       'linearGradient','radialGradient','stop','clipPath','mask','use','pattern'}
            if any(node.tag.partition('}')[2] not in allowed for node in drawing.iter()):
                raise ValueError(f'Unexpected element in {code}')
            ids = {node.get('id'): f'e{code}-{node.get("id")}' for node in drawing.iter() if node.get('id')}
            for node in drawing.iter():
                for prop, value in list(node.attrib.items()):
                    local = prop.split('}')[-1]
                    if local.startswith('on') or local in {'style','src'}:
                        raise ValueError(f'Unexpected attribute in {code}')
                    if local == 'id':
                        node.set(prop, ids[value])
                    if local == 'href':
                        if not value.startswith('#') or value[1:] not in ids:
                            raise ValueError(f'Unexpected reference in {code}')
                        node.set(prop, '#' + ids[value[1:]])
                    if 'url(' in value:
                        if not re.fullmatch(r'url\(#[\w.-]+\)',value) or value[5:-1] not in ids:
                            raise ValueError(f'Unexpected URL in {code}')
                        node.set(prop, f'url(#{ids[value[5:-1]]})')
            symbol = ET.Element(f'{{{SVG}}}symbol', id='e' + code, viewBox=drawing.get('viewBox', '0 0 36 36'))
            symbol.extend(drawing)
            partition = format(int(code.split('-')[0],16) >> 4, 'x')
            groups[partition].append(symbol)
            supported.add(code)
        with upstream.extractfile(prefix + 'LICENSE-GRAPHICS') as license_text:
            text = license_text.read().decode('utf-8')
            (target / 'LICENSE-GRAPHICS.txt').write_text('\n'.join(line.rstrip() for line in text.splitlines()) + '\n')
    for partition, entries in sorted(groups.items()):
        sprite = ET.Element(f'{{{SVG}}}svg')
        attribution = ET.SubElement(sprite, f'{{{SVG}}}desc')
        attribution.text = 'Twemoji by Twitter, Inc. and other contributors. CC BY 4.0. Combined into symbols by Feuillet. https://github.com/jdecked/twemoji'
        sprite.extend(entries)
        (target / (partition + '.svg')).write_text(ET.tostring(sprite, encoding='unicode') + '\n')
    (target / 'catalog.json').write_text(json.dumps({'version': TWEMOJI, 'codes': sorted(supported)},separators=(',',':')) + '\n')
    print(f'{len(supported)} dessin(s), {len(groups)} fichiers SVG')


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('lucide_archive')
parser.add_argument('twemoji_archive')
args = parser.parse_args()
import_lucide(args.lucide_archive)
import_twemoji(args.twemoji_archive)
