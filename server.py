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
from urllib.parse import urlparse

# Configuration
PORT = 3000
BACKEND_URL = "http://localhost:5001"
FRONTEND_DIR = Path(__file__).parent / "frontend"
PUBLIC_DIR = FRONTEND_DIR / "public"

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
        """Handle OPTIONS requests for CORS"""
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
        self.end_headers()
    
    def _proxy_request(self, method):
        """Proxy request to backend"""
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
            
            # Get response from backend
            with urllib.request.urlopen(req) as response:
                self.send_response(response.status)
                for header, value in response.headers.items():
                    if header.lower() not in ['content-encoding']:
                        self.send_header(header, value)
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                self.wfile.write(response.read())
        
        except urllib.error.URLError as e:
            self.send_response(502)
            self.send_header('Content-type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            print(f"Backend connection failed: {e}")
            error_response = json.dumps({'error': 'Backend connection failed'})
            self.wfile.write(error_response.encode())
    
    def _serve_static(self):
        """Serve static files with SPA fallback"""
        parsed_path = urlparse(self.path)
        file_path = PUBLIC_DIR / parsed_path.path.lstrip('/')
        
        # SPA routing: if file doesn't exist, serve index.html
        if not file_path.exists() or file_path.is_dir():
            file_path = PUBLIC_DIR / 'index.html'
        
        if file_path.exists() and file_path.is_file():
            try:
                with open(file_path, 'rb') as f:
                    content = f.read()
                
                self.send_response(200)
                content_type = self._get_content_type(str(file_path))
                self.send_header('Content-type', content_type)
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                self.wfile.write(content)
            except Exception as e:
                print(f"Error serving file: {e}")
                self._send_error(500, "Error serving file")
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
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        error_response = json.dumps({'error': message})
        self.wfile.write(error_response.encode())
    
    def end_headers(self):
        """Add CORS headers to all responses"""
        self.send_header('Access-Control-Allow-Origin', '*')
        super().end_headers()
    
    def log_message(self, format, *args):
        """Log request"""
        if args[0].startswith('GET'):
            print(f"[{self.client_address[0]}] {format % args}")


def run_server():
    """Start the development server"""
    os.chdir(PUBLIC_DIR)
    
    print(f"""
╔════════════════════════════════════════════════════════════╗
║       Neural Tree Frontend Server (No npm/webpack)         ║
╠════════════════════════════════════════════════════════════╣
║  🚀 Server: http://localhost:{PORT}                        
║  📡 Backend: {BACKEND_URL}                 
║  📁 Serving: {PUBLIC_DIR}                  
║  ⏹️  Press Ctrl+C to stop                                  
╚════════════════════════════════════════════════════════════╝
    """)
    
    host = os.environ.get("HOST", "").strip() or os.environ.get("FLASK_HOST", "").strip() or "127.0.0.1"
    if host == "localhost":
        host = "127.0.0.1"
    if host not in ("127.0.0.1", "0.0.0.0"):
        raise SystemExit("HOST debe ser 127.0.0.1 o 0.0.0.0.")
    with socketserver.TCPServer((host, PORT), ProxyHandler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n\n✅ Server stopped gracefully")
            sys.exit(0)


if __name__ == '__main__':
    run_server()
