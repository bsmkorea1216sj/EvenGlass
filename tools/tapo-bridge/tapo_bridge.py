"""PersonaLens Tapo bridge (runs on the HOME laptop, same Wi-Fi as the Tapo plugs).

Finds the Tapo plugs on the home network by the names set in the Tapo app (TV, 부엌, 선풍기 ...),
polls the glasses server every 2 s for a command ("TV 켜 줘", "다 꺼") and switches the plug,
then reports every plug's on/off state so "플러그 상태" works on the glasses.
Settings: config.json next to this file (never commit it).
"""
import asyncio, json, os, time, urllib.request, urllib.error

HERE = os.path.dirname(os.path.abspath(__file__))
CFG = json.load(open(os.path.join(HERE, 'config.json'), encoding='utf-8-sig'))
SERVER = CFG.get('server', 'https://personalens-claude.bsmkorea1216.workers.dev').rstrip('/')
TOKEN = CFG['g2_token']
INTERVAL = max(3.0, float(CFG.get('interval_sec', 3)))
BROADCAST = CFG.get('broadcast', '255.255.255.255')
LOG = os.path.join(HERE, 'tapo.log')
ALIAS = {'fan': '선풍기', 'kitchen': '부엌', 'table': '식탁', 'desk': '책상', 'vacuum': '청소기', 'tv': 'tv', '티비': 'tv', '텔레비전': 'tv'}

def log(m):
    line = time.strftime('%m-%d %H:%M:%S ') + m
    print(line, flush=True)
    with open(LOG, 'a', encoding='utf-8') as f: f.write(line + '\n')

def call(path, body=None):
    req = urllib.request.Request(f'{SERVER}{path}?token={TOKEN}', method='POST' if body is not None else 'GET',
                                 data=json.dumps(body, ensure_ascii=False).encode() if body is not None else None,
                                 headers={'content-type': 'application/json', 'user-agent': 'Mozilla/5.0 PersonaLensTapo/1.0'})
    with urllib.request.urlopen(req, timeout=10) as r: return json.loads(r.read() or b'{}')

def norm(s): return ''.join(str(s).lower().split())

def local_broadcasts():
    import socket
    out = []
    try:
        sk = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); sk.connect(('8.8.8.8', 80))
        ip = sk.getsockname()[0]; sk.close()
        out.append(ip.rsplit('.', 1)[0] + '.255')
        log(f'laptop ip: {ip}')
    except Exception as e:
        log(f'ip check failed: {e}')
    return out

async def discover(client):
    plugs = {}
    targets = [BROADCAST] + [b for b in local_broadcasts() if b != BROADCAST]
    for bc in targets:
        try:
            async for d in await client.discover_devices(bc, 6):
                try:
                    r = d.get(); h = getattr(r, 'handler', None); info = getattr(r, 'device_info', None)
                    if h is not None and hasattr(h, 'on') and info is not None:
                        plugs[info.nickname] = h
                except Exception as e:
                    log(f'discovery skip ({bc}): {e}')
        except Exception as e:
            log(f'discovery error ({bc}): {e}')
        if plugs: break
    for ip in CFG.get('plug_ips', []):  # optional fixed IPs from the Tapo app
        try:
            h = await client.p100(ip); info = await h.get_device_info(); plugs[info.nickname] = h
        except Exception as e:
            log(f'ip {ip} failed: {e}')
    log('found: ' + ', '.join(plugs) if plugs else 'found: none (same Wi-Fi? Tapo email/password?)')
    return plugs

def pick(plugs, target):
    if target == 'all': return list(plugs)
    t = norm(ALIAS.get(norm(target), target))
    exact = [n for n in plugs if norm(n) == t]
    return exact or [n for n in plugs if t in norm(n) or norm(n) in t]

async def report(plugs, note=None):
    st = []
    for n, h in plugs.items():
        try: st.append({'name': n, 'on': bool((await h.get_device_info()).device_on)})
        except Exception as e: st.append({'name': n, 'on': False, 'error': str(e)[:60]})
    call('/plug/done', {'plugs': st, 'note': note})

# ---- Push mode (default): the server calls this laptop only when the glasses give a command. ----
# Tailscale Funnel exposes http://127.0.0.1:PORT as https://<laptop>.ts.net/ ; no polling, no server storage writes.
PORT = int(CFG.get('port', 8765))

def funnel_url():
    import subprocess
    exe = 'tailscale'
    for c in (r'C:\Program Files\Tailscale\tailscale.exe', r'C:\Program Files (x86)\Tailscale\tailscale.exe'):
        if os.path.exists(c): exe = c
    try:
        out = subprocess.run([exe, 'status', '--json'], capture_output=True, text=True, timeout=10).stdout
        dns = json.loads(out)['Self']['DNSName'].rstrip('.')
        return f'https://{dns}' if dns else ''
    except Exception as e:
        log(f'tailscale not ready: {e}'); return ''

async def states(plugs):
    st = []
    for n, h in plugs.items():
        try: st.append({'name': n, 'on': bool((await h.get_device_info()).device_on)})
        except Exception as e: st.append({'name': n, 'on': False, 'error': str(e)[:60]})
    return st

async def serve(client):
    box = {'plugs': {}, 'why': ''}
    async def ensure():
        if not box['plugs']:
            try:
                box['plugs'] = await discover(client)
                box['why'] = '' if box['plugs'] else '플러그를 못 찾음 (같은 와이파이인지 확인)'
            except Exception as e:
                box['why'] = f'Tapo 로그인/검색 실패: {str(e)[:80]}'; log(box['why'])
    async def handle(reader, writer):
        code, out = 200, {}
        try:
            head = (await asyncio.wait_for(reader.readuntil(b'\r\n\r\n'), 10)).decode('latin-1')
            line = head.split('\r\n')[0]; path = line.split(' ')[1]
            hdr = {k.strip().lower(): v.strip() for k, v in (h.split(':', 1) for h in head.split('\r\n')[1:] if ':' in h)}
            n = int(hdr.get('content-length', 0) or 0)
            body = json.loads((await reader.readexactly(n)).decode() or '{}') if n else {}
            if hdr.get('x-token') != TOKEN:
                code, out = 401, {'error': 'token'}
            else:
                await ensure()
                plugs, note = box['plugs'], box['why'] or None
                if path.startswith('/plug') and body.get('action') in ('on', 'off'):
                    names = pick(plugs, body.get('target', 'all'))
                    log(f'command: {body} -> {names}')
                    if plugs and not names: note = f"'{body.get('target')}' 플러그를 찾지 못함"
                    for nm in names:
                        try: await (plugs[nm].on() if body['action'] == 'on' else plugs[nm].off())
                        except Exception as e: note = f'{nm}: {str(e)[:60]}'; box['plugs'] = {}
                out = {'plugs': await states(box['plugs']), 'note': note}
        except Exception as e:
            code, out = 500, {'error': str(e)[:120]}
        data = json.dumps(out, ensure_ascii=False).encode()
        writer.write(f'HTTP/1.1 {code} OK\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {len(data)}\r\nConnection: close\r\n\r\n'.encode() + data)
        try: await writer.drain()
        finally: writer.close()
    await ensure()
    srv = await asyncio.start_server(handle, '127.0.0.1', PORT)
    log(f'listening on 127.0.0.1:{PORT}')
    # Tell the server this laptop's address ONCE (one storage write), then retry every 30 min.
    while True:
        url = funnel_url()
        if url:
            try: call('/plug/hello', {'url': url}); log(f'server knows this laptop: {url}')
            except Exception as e: log(f'hello failed: {e}')
        await asyncio.sleep(1800 if url else 60)

async def main_poll():  # old polling mode (only if config "mode": "poll")
    from tapo import ApiClient  # pip install tapo
    client = ApiClient(CFG['tapo_email'], CFG['tapo_password'])
    log(f'start: {SERVER}')
    plugs, last, tried, why, seen_id = {}, 0, 0, '', None
    while True:
        try:
            # Poll the server FIRST so the glasses always see the laptop as connected,
            # even while the plugs are not found yet.
            cmd = call('/plug/next').get('cmd')
            if cmd and cmd.get('id') == seen_id: cmd = None  # same command seen again (KV delay)
            if cmd: seen_id = cmd.get('id')
            if not plugs and (cmd or time.time() - tried > 60):
                tried = time.time()
                try:
                    plugs = await discover(client); why = '' if plugs else '플러그를 못 찾음 (같은 와이파이인지, Tapo 이메일/비밀번호 확인)'
                except Exception as e:
                    why = f'Tapo 로그인/검색 실패: {str(e)[:80]}'; log(why)
                last = 0
            note = why or None
            if cmd and plugs:
                names = pick(plugs, cmd.get('target', 'all'))
                log(f'command: {cmd} -> {names}')
                if not names: note = f"'{cmd.get('target')}' 플러그를 찾지 못함"
                for n in names:
                    await (plugs[n].on() if cmd.get('action') == 'on' else plugs[n].off())
            if cmd or time.time() - last > 1800:
                await report(plugs, note); last = time.time()
        except Exception as e:
            log(f'error: {e}')
            plugs = {}
            await asyncio.sleep(5)
        await asyncio.sleep(INTERVAL)

async def main():
    from tapo import ApiClient  # pip install tapo
    client = ApiClient(CFG['tapo_email'], CFG['tapo_password'])
    log(f'start (push mode): {SERVER}')
    await serve(client)

if __name__ == '__main__':
    import sys
    if '--check' in sys.argv:
        try:
            call('/plug/next'); print('서버 연결: OK (토큰 맞음)')
        except urllib.error.HTTPError as e:
            print('서버 연결 실패: 토큰이 틀림 (안경 Even AI에 넣은 토큰과 같은지 확인)' if e.code == 401 else f'서버 연결 실패: HTTP {e.code}')
        except Exception as e:
            print(f'서버 연결 실패: 인터넷/방화벽 ({e})')
        sys.exit()
    asyncio.run(main_poll() if CFG.get('mode') == 'poll' else main())
