#!/usr/bin/env python3
"""Local editor and bake API."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import re
import shutil
from urllib.parse import unquote, parse_qsl
import webbrowser

from server import houses, mcp
from server.jobs import ID, Queue, health
from server.package import LIMIT, ROOT, parse
from server.core import ACTIONS, catalogue, query
from server.export import gallery, viewer

TYPES = {'.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm',
         '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.json': 'application/json'}
ROUTE = re.compile(r'/api/bake/(' + ID.pattern + ')')
VIEW = re.compile(ROUTE.pattern + '/view')


def lookup(web, url):
    # Only descend through real entries inside web. Never follow symlinks.
    path = web
    for key in unquote(url[1:] or 'index.html').split('/'):
        if not key or key.startswith('.') or not path.is_dir():
            return
        path = next((f for f in path.iterdir() if f.name == key and not f.is_symlink()), None)
        if path is None:
            return
    if path.is_file():
        return path


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def headers_for(self, code, mime, length):
        self.send_response(code)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(length))
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
        self.end_headers()

    def reply(self, code, value):
        data = json.dumps(value, allow_nan=False).encode()
        self.headers_for(code, 'application/json', len(data))
        if self.command != 'HEAD':
            self.wfile.write(data)

    def page(self, markup, mime='text/html'):
        data = markup.encode()
        self.headers_for(200,mime+'; charset=utf-8',len(data))
        if self.command!='HEAD':
            self.wfile.write(data)

    def dispatch(self):
        port = self.server.server_port
        host = self.headers.get('Host')
        if self.headers.get_all('Host') != [host] or host not in (f'127.0.0.1:{port}', f'localhost:{port}'):
            return self.reply(403, {'error':'Invalid Host'})
        route,_,params = self.path.partition('?')
        if self.command in ('POST', 'DELETE') or route.startswith('/api/'):
            try:
                houses.origin(self)
            except houses.Error as exc:
                return self.reply(exc.status, exc.data)
        if route == '/mcp':
            return mcp.http(self)
        if houses.route(self, self.command, route):
            return
        q = self.server.queue
        match = ROUTE.fullmatch(route)
        if self.command == 'POST' and route in {'/api/bake','/api/render',*('/api/'+k for k in ACTIONS)}:
            if len(self.headers.get_all('Content-Type', [])) != 1 or self.headers.get_content_type() != 'application/json':
                return self.reply(415, {'error':'Expected application/json'})
            lengths = self.headers.get_all('Content-Length', [])
            if ('Transfer-Encoding' in self.headers or len(lengths) != 1 or
                    not re.fullmatch('[0-9]+', lengths[0])):
                return self.reply(400, {'error':'Invalid Content-Length'})
            limit = LIMIT if route in ('/api/render','/api/bake') else 4*1024**2
            if len(lengths[0]) > 10 or int(lengths[0]) > limit:
                return self.reply(413, {'error':f'Request exceeds {limit//1024**2} MB'})
            length = int(lengths[0])
            self.connection.settimeout(60)
            data = self.rfile.read(length)
            if len(data) != length:
                raise ValueError('Incomplete request')
            body = parse(data)
            if route[5:] in ACTIONS:
                return self.reply(200,query(route[5:],body))
            return self.reply(202, {'id':q.enqueue(body, render=route=='/api/render')})
        if self.command == 'DELETE' and match and q.delete(match[1]):
            return self.reply(200, {'ok':True})
        if self.command in ('GET', 'HEAD'):
            if route in ('/.well-known/mcp.json', '/.well-known/mcp/server-card.json'):
                return self.reply(200, dict(name='dollhouse-builder', transport='streamable-http',
                                            url='http://'+host+'/mcp', instructions='/connect.txt'))
            if route == '/.well-known/llms.txt':
                route = '/llms.txt'
            if route in ('/api','/api/'):
                return self.page((ROOT/'web/api.txt').read_text(encoding='utf-8'),'text/plain')
            if route=='/api/gallery':
                return self.page(gallery(q.list()))
            if (v:=VIEW.fullmatch(route)) and (j:=q.get(v[1])) and j['state']=='done' and j.get('kind')!='render':
                return self.page(viewer(v[1]))
            if route=='/api/catalogue':
                return self.reply(200,catalogue(dict(parse_qsl(params,max_num_fields=10)),q.public))
            if route == '/api/health':
                return self.reply(200, health())
            if route == '/api/bakes':
                kind = dict(parse_qsl(params,max_num_fields=5)).get('kind','bake')
                if kind not in ('bake','render','all'):
                    return self.reply(400,{'error':'Invalid job kind'})
                return self.reply(200,[j for j in q.list() if kind=='all' or j.get('kind','bake')==kind])
            if match and (j := q.get(match[1])):
                return self.reply(200, j)
            if route.startswith('/') and not route.startswith('/api/'):
                path = lookup(self.server.web, route)
                if path:
                    if path == ROOT/'web/index.html':
                        markup = path.read_text(encoding='utf-8')
                        if '/live.js' not in markup:
                            script = '<script type="module" src="/live.js"></script>'
                            markup = markup.replace('</body>',script+'</body>') if '</body>' in markup else markup+script
                        return self.page(markup)
                    mime = TYPES.get(path.suffix.lower()) or mimetypes.guess_type(path.name)[0]
                    with path.open('rb') as f:
                        self.headers_for(200, mime or 'application/octet-stream', path.stat().st_size)
                        if self.command != 'HEAD':
                            shutil.copyfileobj(f, self.wfile)
                    return
        self.reply(404, {'error':'Not found'})

    def do_GET(self):
        try:
            self.dispatch()
        except (ConnectionError, TimeoutError):
            pass
        except (TypeError, KeyError, RecursionError, OverflowError, UnicodeError):
            self.reply(400, {'error':'Invalid request data'})
        except ValueError as exc:
            self.reply(400, {'error':str(exc)[:240]})
        except OSError:
            self.reply(503, {'error':'Check catalogue, assets and working directory'})

    do_HEAD = do_POST = do_DELETE = do_GET


def make_server(port=5190, queue=None, web=ROOT/'web'):
    server = ThreadingHTTPServer(('127.0.0.1', port), Handler)
    server.queue = queue or Queue()
    server.web = web
    return server


def main(argv=None, json_output=False):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=5190)
    parser.add_argument('--open', action='store_true')
    args = parser.parse_args(argv)
    with make_server(args.port) as server:
        server.queue.start()
        url = f'http://127.0.0.1:{server.server_port}/'
        print(json.dumps({'url':url}) if json_output else url, flush=True)
        if args.open:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            server.queue.stop.set()


if __name__ == '__main__':
    main()
