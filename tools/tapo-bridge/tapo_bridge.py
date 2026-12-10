"""PersonaLens Tapo bridge (runs on the HOME laptop, same Wi-Fi as the Tapo P100 plug).

Polls the glasses server every 2 s for a plug command ("플러그 켜/꺼") and switches the plug
on the local network, then reports the new state back so "플러그 상태" works.

Setup: see README.md. Settings live in config.json next to this file (never commit it).
"""
import asyncio, json, os, sys, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
CFG = json.load(open(os.path.join(HERE, 'config.json'), encoding='utf-8'))
SERVER = CFG.get('server', 'https://personalens-claude.bsmkorea1216.workers.dev').rstrip('/')
TOKEN = CFG['g2_token']
INTERVAL = float(CFG.get('interval_sec', 2))
LOG = os.path.join(HERE, 'tapo.log')

def log(m):
    line = time.strftime('%m-%d %H:%M:%S ') + m
    print(line, flush=True)
    with open(LOG, 'a', encoding='utf-8') as f: f.write(line + '\n')

def call(path, body=None):
    req = urllib.request.Request(f'{SERVER}{path}?token={TOKEN}', method='POST' if body is not None else 'GET',
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={'content-type': 'application/json'})
    with urllib.request.urlopen(req, timeout=10) as r: return json.loads(r.read() or b'{}')

async def plug():
    from tapo import ApiClient  # pip install tapo
    return await ApiClient(CFG['tapo_email'], CFG['tapo_password']).p100(CFG['plug_ip'])

async def main():
    log(f'start: {SERVER}, plug {CFG["plug_ip"]}')
    dev, last_report = None, 0
    while True:
        try:
            cmd = call('/plug/next').get('cmd')
            if cmd or time.time() - last_report > 300:
                if dev is None: dev = await plug()
                if cmd:
                    log(f'command: {cmd.get("action")}')
                    if cmd.get('action') == 'on': await dev.on()
                    elif cmd.get('action') == 'off': await dev.off()
                info = (await dev.get_device_info()).to_dict()
                call('/plug/done', {'on': bool(info.get('device_on')), 'id': (cmd or {}).get('id')})
                last_report = time.time()
        except Exception as e:
            log(f'error: {e}')
            dev = None
            try: call('/plug/done', {'error': str(e)[:120]})
            except Exception: pass
            await asyncio.sleep(10)
        await asyncio.sleep(INTERVAL)

if __name__ == '__main__':
    asyncio.run(main())
