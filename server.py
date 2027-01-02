#!/usr/bin/env python3
"""
Neural Tree Frontend Server
Serves the React frontend without npm/webpack
Routes API requests to the Flask backend
"""

import os
import sys
import json
import http.server
import socketserver
import urllib.request
import urllib.error
from pathlib import Path
from urllib.parse import urlparse, unquote

# Configuration
HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "3000"))
BACKEND_URL = os.environ.get("BACKEND_URL", "http://localhost:5001")
FRONTEND_DIR = Path(__file__).parent / "frontend"
PUBLIC_DIR = FRONTEND_DIR / "public"


def resolve_static_path(raw_path: str, public_dir: Path = PUBLIC_DIR) -> Path | None:
    """Resolve a requested URL path safely within public_dir.

    Returns the resolved Path if it stays strictly within public_dir, or None if
    path traversal or null-byte injection is detected.
    """
    decoded = unquote(raw_path or "/")
    if "\x00" in decoded:
        return None
    # Normalize slashes and reject explicit parent-directory traversal segments
    parts = [p for p in decoded.replace("\\", "/").split("/") if p]
    if any(p == ".." for p in parts):
        return None

    public_root = public_dir.resolve()
    rel = "/".join(parts)
    candidate = (public_root / rel).resolve() if rel else public_root
    if not candidate.is_relative_to(public_root):
        return None
    return candidate


class ProxyHandler(http.server.SimpleHTTPRequestHandler):
    """HTTP handler that serves static files and proxies API requests"""

    def do_GET(self):
        """Handle GET requests"""
        parsed_path = urlparse(self.path)

        # API Proxy
        if parsed_path.path.startswith('/api/') or parsed_path.path.startswith('/socket.io/'):
            self._proxy_request('GET')
        # Static files and SPA routing
        else:
            self._serve_static()

    def do_POST(self):
        """Handle POST requests"""
        self._proxy_request('POST')

    def do_OPTIONS(self):
        """Forward CORS preflight to backend so ALLOWED_ORIGINS policy is enforced"""
        parsed_path = urlparse(self.path)
        if parsed_path.path.startswith('/api/') or parsed_path.path.startswith('/socket.io/'):
            self._proxy_request('OPTIONS')
        else:
            self.send_response(204)
            self.end_headers()

    def _proxy_request(self, method):
        """Proxy request to backend without overriding its CORS headers"""
        try:
            backend_url = f"{BACKEND_URL}{self.path}"
            req = urllib.request.Request(backend_url, method=method)

            # Copy headers
            for header, value in self.headers.items():
                if header.lower() not in ['host', 'connection']:
                    req.add_header(header, value)

            # Forward body if present
            if method in ['POST', 'PUT', 'PATCH']:
                content_length = self.headers.get('Content-Length')
                if content_length:
                    body = self.rfile.read(int(content_length))
                    req.data = body

            # Get response from backend (preserving backend CORS policy)
            with urllib.request.urlopen(req) as response:
                self.send_response(response.status)
                for header, value in response.headers.items():
                    if header.lower() not in ['content-encoding', 'transfer-encoding']:
                        self.send_header(header, value)
                self.end_headers()
                self.wfile.write(response.read())

        except urllib.error.HTTPError as e:
            self.send_response(e.code)
            for header, value in e.headers.items():
                if header.lower() not in ['content-encoding', 'transfer-encoding']:
                    self.send_header(header, value)
            self.end_headers()
            self.wfile.write(e.read())

        except urllib.error.URLError as e:
            self.send_response(502)
            self.send_header('Content-type', 'application/json')
            self.end_headers()
            error_response = json.dumps({'error': f'Backend connection failed: {str(e)}'})
            self.wfile.write(error_response.encode())

    def _serve_static(self):
        """Serve static files with strict path-traversal protection and SPA fallback"""
        parsed_path = urlparse(self.path)
        file_path = resolve_static_path(parsed_path.path, PUBLIC_DIR)
        if file_path is None:
            self._send_error(403, "Forbidden")
            return

        public_root = PUBLIC_DIR.resolve()
        # SPA routing: if file doesn't exist or is a directory, serve index.html
        if not file_path.exists() or file_path.is_dir():
            file_path = (public_root / 'index.html').resolve()
            if not file_path.is_relative_to(public_root):
                self._send_error(403, "Forbidden")
                return

        if file_path.exists() and file_path.is_file():
            try:
                with open(file_path, 'rb') as f:
                    content = f.read()

                self.send_response(200)
                content_type = self._get_content_type(str(file_path))
                self.send_header('Content-type', content_type)
                self.end_headers()
                self.wfile.write(content)
            except Exception as e:
                self._send_error(500, f"Error serving file: {str(e)}")
        else:
            self._send_error(404, "File not found")

    def _get_content_type(self, file_path):
        """Determine content type from file extension"""
        ext = Path(file_path).suffix.lower()
        types = {
            '.html': 'text/html; charset=utf-8',
            '.js': 'application/javascript',
            '.jsx': 'application/javascript',
            '.css': 'text/css',
            '.json': 'application/json',
            '.png': 'image/png',
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.gif': 'image/gif',
            '.svg': 'image/svg+xml',
            '.ico': 'image/x-icon',
            '.woff': 'font/woff',
            '.woff2': 'font/woff2',
            '.ttf': 'font/ttf',
            '.eot': 'application/vnd.ms-fontobject',
        }
        return types.get(ext, 'application/octet-stream')

    def _send_error(self, code, message):
        """Send error response"""
        self.send_response(code)
        self.send_header('Content-type', 'application/json')
        self.end_headers()
        error_response = json.dumps({'error': message})
        self.wfile.write(error_response.encode())

    def log_message(self, format, *args):
        """Log request"""
        if args and str(args[0]).startswith('GET'):
            print(f"[{self.client_address[0]}] {format % args}")


def run_server():
    """Start the development server"""
    os.chdir(PUBLIC_DIR)

    print(f"""
╔════════════════════════════════════════════════════════════╗
║       Neural Tree Frontend Server (No npm/webpack)         ║
╠════════════════════════════════════════════════════════════╣
║  🚀 Server: http://{HOST}:{PORT}
║  📡 Backend: {BACKEND_URL}
║  📁 Serving: {PUBLIC_DIR}
║  ⏹️  Press Ctrl+C to stop
╚════════════════════════════════════════════════════════════╝
    """)

    with socketserver.TCPServer((HOST, PORT), ProxyHandler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n\n✅ Server stopped gracefully")
            sys.exit(0)


if __name__ == '__main__':
    run_server()
