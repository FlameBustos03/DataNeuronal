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
