"""Stateless MCP. The house id and revision travel with each tool call."""
import sys

from . import houses, tools

VERSIONS = ('2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05')
BASE = 'http://127.0.0.1:5190'


def validate(value, schema, path='arguments'):
    for union in ('anyOf', 'oneOf'):
        if union not in schema:
            continue
        successes, errors = 0, []
        for option in schema[union]:
            try:
                validate(value, option, path)
                successes += 1
            except ValueError as exc:
                errors.append(str(exc))
        if not successes or union == 'oneOf' and successes != 1:
            if isinstance(value,dict) and 'cmd' in value:
                for opt in schema[union]:
                    if value['cmd'] in opt.get('properties',{}).get('cmd',{}).get('enum',[]):
                        validate(value,opt,path)
            raise ValueError(f'{path}: choose one allowed form. ' + ' or '.join(errors[:2]))
    kind = schema.get('type')
    if kind and not {'object':isinstance(value,dict), 'array':isinstance(value,list),
                     'string':isinstance(value,str), 'number':type(value) in (int,float),
                     'integer':type(value) is int, 'boolean':type(value) is bool, 'null':value is None}[kind]:
        raise ValueError(f'{path}: expected {kind}')
    if 'enum' in schema and value not in schema['enum'] or 'const' in schema and value != schema['const']:
        raise ValueError(f"{path}: use {schema.get('enum',schema.get('const'))}")
    if isinstance(value,dict):
        for key in schema.get('required',()):
            if key not in value:
                raise ValueError(f'{path}: provide {key}')
        for key,item in value.items():
            sub = schema.get('properties',{}).get(key,schema.get('additionalProperties',True))
            if sub is False:
                raise ValueError(f'{path}: remove unknown field {key}')
            if isinstance(sub,dict):
                validate(item,sub,path+'.'+key)
    if isinstance(value,list):
        for i,item in enumerate(value):
            validate(item,schema.get('items',{}),f'{path}[{i}]')
    if 'pattern' in schema and not tools.re.fullmatch(schema['pattern'],value):
        raise ValueError(f'{path}: use a valid id or colour from the house')
    for lo,hi,n in [('minimum','maximum',value), ('minLength','maxLength',len(value) if isinstance(value,str) else 0),
                    ('minItems','maxItems',len(value) if isinstance(value,list) else 0)]:
        if lo in schema and n<schema[lo] or hi in schema and n>schema[hi]:
            raise ValueError(f"{path}: stay within {schema.get(lo,0)} to {schema.get(hi,'unlimited')}")


def failure(code, message, request_id=None):
    return dict(jsonrpc='2.0', id=request_id, error=dict(code=code, message=message))


def rpc(req, db=None, url=BASE):
    if not isinstance(req,dict) or req.get('jsonrpc') != '2.0':
        return failure(-32600, 'Send a JSON-RPC 2.0 object.')
    key, method, params = req.get('id'), req.get('method'), req.get('params',{})
    if 'id' in req and type(key) not in (str,int):
        return failure(-32600, 'Use a string or integer id.')
    if not isinstance(method,str):
        if 'id' in req and ('result' in req or 'error' in req):
            return None
        return failure(-32600, 'Provide method.')
    if 'id' not in req:
        return None
    if not isinstance(params,dict):
        return failure(-32602,'Send params as an object.',key)
    if method == 'initialize':
        ver = params.get('protocolVersion')
        result = dict(protocolVersion=ver if ver in VERSIONS else VERSIONS[0],
                      capabilities=dict(tools=dict(listChanged=False)),
                      serverInfo=dict(name='dollhouse-builder',version='1.0'),
                      instructions='Show people their options. Wait for their choice. Read check_house after conflicts.')
    elif method == 'ping':
        result = {}
    elif method == 'tools/list':
        result = dict(tools=list(tools.SCHEMAS.values()))
    elif method == 'tools/call':
        name, args = params.get('name'), params.get('arguments',{})
        if not isinstance(name,str) or name not in tools.SCHEMAS:
            return failure(-32602,'Unknown tool. Call tools/list.',key)
        try:
            validate(args,tools.SCHEMAS[name]['inputSchema'])
            data, pictures = tools.call(name,args,db,url)
            data.setdefault('credits',[])
            data.setdefault('commercial',None)
            result = dict(structuredContent=data, content=[dict(type='text', text=houses.encode(data).decode()), *pictures])
        except (ValueError,OSError,RecursionError,TypeError,KeyError,OverflowError) as exc:
            if isinstance(exc,houses.Error):
                detail = exc.data
            elif isinstance(exc,ValueError):
                detail = dict(error=str(exc)[:480])
            else:
                detail = dict(error='Check the plan, catalogue and tool arguments, then retry.')
            result = dict(isError=True,content=[dict(type='text',text=houses.encode(detail).decode())])
    else:
        return failure(-32601,'Method not found. Try tools/list.',key)
    return dict(jsonrpc='2.0',id=key,result=result)


def stdio(src=None, dst=None):
    src, dst = src or sys.stdin.buffer, dst or sys.stdout.buffer
    while raw := src.readline(houses.MAX_BODY+1):
        if len(raw)>houses.MAX_BODY:
            while raw and not raw.endswith(b'\n'):
                raw = src.readline(houses.MAX_BODY+1)
            result = failure(-32600,'Request exceeds 2 MiB.')
        else:
            try:
                result = rpc(houses.decode(raw))
            except houses.Error:
                result = failure(-32700,'Invalid JSON.')
        if result is not None:
            dst.write(houses.encode(result)+b'\n')
            dst.flush()


def http(h):
    try:
        url = houses.origin(h)
        if h.command!='POST':
            return houses.send(h,405,Allow='POST')
        if h.headers.get('MCP-Protocol-Version',VERSIONS[0]) not in VERSIONS:
            raise houses.Error(400,'Unsupported MCP-Protocol-Version. Initialize again.')
        if not any(t.split(';')[0].strip() in ('application/json','application/*','*/*')
                   for t in h.headers.get('Accept','*/*').split(',')):
            raise houses.Error(406,'Accept application/json and text/event-stream.')
        req = houses.read_json(h)
        result = rpc(req,getattr(h.server,'houses',None),url)
        return houses.send(h,202 if result is None else 200,result)
    except houses.Error as exc:
        return houses.send(h,exc.status,failure(-32700 if str(exc)=='Invalid JSON' else -32600,str(exc)))


if __name__ == '__main__':
    stdio()
