"""Only catalogue entries can supply authors and licences."""
from html import escape


def credits(entries):
    groups = {}
    for a in entries:
        licence = a.get('licence') or '?'
        if a['id'].startswith(('dc-', 'dh-', 'fs-')) and 'NC' not in licence:
            licence = 'CC BY-NC 4.0'
        info = a.get('source') or '', a.get('credit') or '', licence, a.get('url') or ''
        groups.setdefault(info, []).append(a['id'])
    return [dict(source=s, credit=c, licence=l, url=u, ids=ids) for (s,c,l,u),ids in groups.items()]


def manifest(entries):
    groups = credits(entries)
    return dict(credits=groups, commercial=all(g['licence']=='CC0' for g in groups))


def text(info):
    lines = [] if info['commercial'] else ['非商用 / Non-commercial use only']
    for a in info['credits']:
        lines.append(' · '.join(filter(None, [', '.join(a['ids']),a['source'],a['credit'],a['licence'],a['url']])))
    if any('NC' in a['licence'] for a in info['credits']):
        lines.append('https://creativecommons.org/licenses/by-nc/4.0/')
    if any('CC BY 4.0' in a['credit'] for a in info['credits']):
        lines.append('https://creativecommons.org/licenses/by/4.0/')
    return '\n'.join(lines)+'\n'


def xmp(info):
    return ('<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">'
            '<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">'
            '<dc:rights><rdf:Alt><rdf:li xml:lang="x-default">'+escape(text(info))+
            '</rdf:li></rdf:Alt></dc:rights></rdf:Description></rdf:RDF></x:xmpmeta>').encode()
