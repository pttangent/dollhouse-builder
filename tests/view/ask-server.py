"""Run the ask checks in an isolated house store."""
from io import BytesIO
from pathlib import Path
import re
import sys
import tempfile
import threading
from types import SimpleNamespace
from unittest.mock import Mock

sys.path.insert(0, str(Path.cwd()))
import server


def check(db):
    import serve
    from server import houses, mcp

    def tool(name, error=False, **args):
        message = dict(jsonrpc='2.0', id=1, method='tools/call', params=dict(name=name, arguments=args))
        result = mcp.rpc(message, db)['result']
        assert bool(result.get('isError')) == error, result
        return result.get('structuredContent')

    def post(status, **data):
        handler = serve.Handler.__new__(serve.Handler)
        handler.connection = Mock()
        handler.server = SimpleNamespace(server_port=5190, houses=db, queue=None)
        raw = houses.encode(data)
        handler.rfile = BytesIO((f'POST /api/houses/{key}/ask HTTP/1.1\r\nHost: 127.0.0.1:5190\r\n'
                                 f'Content-Type: application/json\r\nContent-Length: {len(raw)}\r\n\r\n').encode()+raw)
        handler.wfile = BytesIO()
        handler.handle_one_request()
        assert int(handler.wfile.getvalue().split()[1]) == status, handler.wfile.getvalue()

    key = tool('start_house')['id']
    token = 'a'*36
    req = dict(token=token, revision=1, text='  下午\n reading  ', selected=dict(room=None, item=None))
    post(503, **req)
    assert tool('next_request', id=key)['request'] is None
    post(200, **req)
    post(409, **req)
    assert tool('next_request', id=key)['request'] == dict(req, id=key)
    post(200, token=token, cancel=True)
    answer = dict(id=key, token=token, revision=1, text='Welcome', commands=[dict(cmd='light', hour=9)])
    tool('reply_request', error=True, **answer)
    req['token'] = answer['token'] = 'b'*36
    post(200, **req)
    tool('reply_request', **answer)
    tool('reply_request', error=True, **answer)
    assert tool('next_request', id=key)['request'] is None
    stream = Mock(wfile=BytesIO())
    stream.wfile.flush = Mock(side_effect=OSError)
    db.events(stream, key)
    raw = stream.wfile.getvalue()
    event = houses.decode(re.search(rb'event: reply\ndata: (.+)', raw)[1])
    assert event['answer'] == dict(text=answer['text'], commands=answer['commands'])
    assert db.get(key)['revision'] == 1 and req['text'] not in str(db.get(key))
    post(200, token=req['token'], cancel=True)
    post(200, **req)
    tool('edit_house', id=key, revision=1, commands=answer['commands'])
    tool('reply_request', error=True, **answer)
    assert tool('next_request', id=key)['request'] is None
    print('MCP, HTTP, SSE, stop, stale and duplicate answers passed')


with tempfile.TemporaryDirectory() as temp:
    root = Path(temp)
    import serve
    db = serve.houses.Store(root/'houses')
    if '--serve' in sys.argv:
        with serve.make_server(0) as http:
            http.houses = db
            threading.Thread(target=http.serve_forever, daemon=True).start()
            print(http.server_port, flush=True)
            sys.stdin.readline()
            http.shutdown()
    else:
        check(db)
