import app as backend_app


def test_parse_cors_origins_rejects_wildcard():
    assert backend_app._parse_cors_origins('*') == [
        'http://localhost:3000',
        'http://127.0.0.1:3000',
    ]
    assert backend_app._parse_cors_origins('https://app.example.com/, *') == [
        'https://app.example.com',
    ]


def test_cors_allows_configured_origin_without_credentials():
    client = backend_app.app.test_client()
    resp = client.get('/api/health', headers={'Origin': 'http://localhost:3000'})
    assert resp.status_code == 200
    assert resp.headers.get('Access-Control-Allow-Origin') == 'http://localhost:3000'
    assert resp.headers.get('Access-Control-Allow-Credentials') is None


def test_cors_blocks_unlisted_origin():
    client = backend_app.app.test_client()
    resp = client.get('/api/health', headers={'Origin': 'https://evil.example'})
    assert resp.status_code == 200
    assert resp.headers.get('Access-Control-Allow-Origin') is None


def _acao(resp):
    return resp.headers.getlist('Access-Control-Allow-Origin')


def test_fear_routes_allowed_origin_gets_single_cors_header():
    client = backend_app.app.test_client()
    for path in ('/api/fear/world', '/api/fear/topics'):
        resp = client.get(path, headers={'Origin': 'http://localhost:3000'})
        assert resp.status_code == 200
        assert _acao(resp) == ['http://localhost:3000']
        preflight = client.open(
            path,
            method='OPTIONS',
            headers={'Origin': 'http://localhost:3000', 'Access-Control-Request-Method': 'GET'},
        )
        assert _acao(preflight) == ['http://localhost:3000']


def test_fear_routes_block_unlisted_origin():
    client = backend_app.app.test_client()
    for path in ('/api/fear/world', '/api/fear/topics'):
        resp = client.get(path, headers={'Origin': 'https://evil.example'})
        assert _acao(resp) == []
        preflight = client.open(
            path,
            method='OPTIONS',
            headers={'Origin': 'https://evil.example', 'Access-Control-Request-Method': 'GET'},
        )
        assert _acao(preflight) == []


def test_fear_routes_follow_fear_allowlist_not_app_allowlist():
    """An origin allowed only by the app-level CORS_ALLOWED_ORIGINS must not be
    granted on /api/fear/*, which is governed by FEAR_CORS_ORIGINS."""
    import os
    import subprocess
    import sys

    script = r'''
import sys
sys.path.insert(0, 'backend')
import app as backend_app
client = backend_app.app.test_client()
app_only = 'https://app-only.example'
fear_only = 'https://fear-only.example'
def acao(resp):
    return resp.headers.getlist('Access-Control-Allow-Origin')
for path in ('/api/fear/world', '/api/fear/topics', '/api/fear/country/US'):
    assert acao(client.get(path, headers={'Origin': app_only})) == [], path
    assert acao(client.open(path, method='OPTIONS', headers={'Origin': app_only, 'Access-Control-Request-Method': 'GET'})) == [], path
    assert acao(client.get(path, headers={'Origin': fear_only})) == [fear_only], path
    assert acao(client.get(path, headers={'Origin': 'http://localhost:3000'})) == ['http://localhost:3000'], path
# Non-fear API routes keep the app-level allowlist.
assert acao(client.get('/api/health', headers={'Origin': app_only})) == [app_only]
assert acao(client.get('/api/health', headers={'Origin': fear_only})) == []
print('ok')
'''
    env = dict(os.environ)
    env['CORS_ALLOWED_ORIGINS'] = 'http://localhost:3000,https://app-only.example'
    env['FEAR_CORS_ORIGINS'] = 'http://localhost:3000,https://fear-only.example'
    proc = subprocess.run(
        [sys.executable, '-c', script],
        cwd=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
        env=env,
        capture_output=True,
        text=True,
        timeout=300,
    )
    assert proc.returncode == 0, proc.stderr[-2000:]
    assert proc.stdout.strip().endswith('ok')
