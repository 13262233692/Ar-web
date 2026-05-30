#!/usr/bin/env python3
import http.server
import socketserver
import ssl
import os
import sys
from pathlib import Path

PORT = 8080

class MyHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Cross-Origin-Embedder-Policy', 'require-corp')
        self.send_header('Cross-Origin-Opener-Policy', 'same-origin')
        super().end_headers()

def main():
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    
    Handler = MyHTTPRequestHandler
    
    use_https = False
    cert_file = Path('cert.pem')
    key_file = Path('key.pem')
    
    if use_https and cert_file.exists() and key_file.exists():
        httpd = socketserver.TCPServer(('0.0.0.0', PORT), Handler)
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(certfile=str(cert_file), keyfile=str(key_file))
        httpd.socket = context.wrap_socket(httpd.socket, server_side=True)
        protocol = 'https'
    else:
        httpd = socketserver.TCPServer(('0.0.0.0', PORT), Handler)
        protocol = 'http'
    
    print(f"AR Indoor Navigation Server running at {protocol}://localhost:{PORT}")
    print(f"Local access: {protocol}://localhost:{PORT}")
    print(f"Press Ctrl+C to stop the server")
    print("")
    print("Note: For camera access on mobile devices, use HTTPS or ngrok.")
    print("For testing on localhost, HTTP is allowed for camera access.")
    
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
        httpd.shutdown()
        sys.exit(0)

if __name__ == '__main__':
    main()
