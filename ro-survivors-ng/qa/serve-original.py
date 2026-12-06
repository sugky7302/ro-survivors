#!/usr/bin/env python3
"""RO Survivors 原作靜態伺服器（提供 ../ro-survivors-frontend-2026-12-02/ 整個資料夾，僅綁定 127.0.0.1）。"""

from __future__ import annotations

import argparse
import errno
from functools import partial
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import mimetypes
from pathlib import Path
import socket
import sys
from urllib.parse import unquote, urlsplit


HOST = "127.0.0.1"
DEFAULT_PORT = 4174

EXTRA_MIME_TYPES = {
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".wav": "audio/wav",
    ".bin": "application/octet-stream",
    ".wasm": "application/wasm",
}


class OriginalHttpServer(ThreadingHTTPServer):
    """僅監聽 127.0.0.1 的原作靜態伺服器。"""

    allow_reuse_address = True
    daemon_threads = True
    request_queue_size = 128

    def handle_error(self, request, client_address) -> None:
        if isinstance(sys.exc_info()[1], (BrokenPipeError, ConnectionResetError)):
            return
        super().handle_error(request, client_address)


class OriginalRequestHandler(SimpleHTTPRequestHandler):
    """提供原作目錄內所有靜態檔案（防目錄穿越）。"""

    protocol_version = "HTTP/1.1"
    QA_HOOK_TARGET = b"const i=ce=new mU("
    QA_HOOK_REPLACEMENT = b"const i=ce=globalThis.__qaLobby=new mU("

    def __init__(self, *args, root_dir: Path, qa_hook: bool = False, **kwargs):
        self.root_dir = root_dir
        self.qa_hook = qa_hook
        super().__init__(*args, directory=str(root_dir), **kwargs)

    def setup(self) -> None:
        self.request.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        super().setup()

    def end_headers(self) -> None:
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self) -> None:
        self._serve(head_only=False)

    def do_HEAD(self) -> None:
        self._serve(head_only=True)

    def _serve(self, head_only: bool) -> None:
        raw_path = urlsplit(self.path).path
        clean_path = unquote(raw_path)
        target = self._resolve_target(clean_path)
        if target is None or not target.is_file():
            self.send_error(HTTPStatus.NOT_FOUND, "File not found")
            return

        data = target.read_bytes()
        if self.qa_hook and clean_path == "/build/main-B5fPZH1M.js":
            data = data.replace(self.QA_HOOK_TARGET, self.QA_HOOK_REPLACEMENT, 1)
        content_type = self._guess_mime(target)
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        if not head_only:
            self.wfile.write(data)

    def _resolve_target(self, clean_path: str) -> Path | None:
        if clean_path in ("", "/"):
            return self.root_dir / "index.html"
        rel = clean_path.lstrip("/")
        if not rel or "\x00" in rel:
            return None
        try:
            resolved = (self.root_dir / rel).resolve()
        except OSError:
            return None
        if not resolved.is_relative_to(self.root_dir):
            return None
        if resolved.is_dir():
            index = resolved / "index.html"
            return index if index.is_file() else None
        return resolved

    @staticmethod
    def _guess_mime(path: Path) -> str:
        suffix = path.suffix.lower()
        if suffix in EXTRA_MIME_TYPES:
            return EXTRA_MIME_TYPES[suffix]
        guessed, _ = mimetypes.guess_type(str(path))
        return guessed or "application/octet-stream"

    def log_message(self, format: str, *args) -> None:
        if len(args) >= 2 and str(args[1]).startswith(("2", "3")):
            return
        super().log_message(format, *args)


def default_original_dir() -> Path:
    ng_root = Path(__file__).resolve().parent.parent
    return (ng_root.parent / "ro-survivors-frontend-2026-12-02").resolve()


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="提供 RO Survivors 原作目錄（ro-survivors-frontend-2026-12-02）的本機靜態伺服器。",
    )
    parser.add_argument(
        "root_dir",
        nargs="?",
        default=str(default_original_dir()),
        help="原作資料夾路徑（預設：../ro-survivors-frontend-2026-12-02）",
    )
    parser.add_argument(
        "port",
        nargs="?",
        type=int,
        default=DEFAULT_PORT,
        help=f"監聽埠號，0 表示自動分配（預設：{DEFAULT_PORT}）",
    )
    parser.add_argument(
        "--qa-hook",
        action="store_true",
        help="在回應記憶體內掛載 globalThis.__qaLobby，供 QA 腳本開啟原作 NPC 視窗（不修改磁碟檔案）",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    if not 0 <= args.port <= 65535:
        print("錯誤：埠號必須介於 0 與 65535 之間。", file=sys.stderr)
        return 2

    root_dir = Path(args.root_dir).resolve()
    if not (root_dir / "index.html").is_file():
        print(f"錯誤：在原作目錄找不到 index.html：{root_dir}", file=sys.stderr)
        return 1

    handler = partial(OriginalRequestHandler, root_dir=root_dir, qa_hook=args.qa_hook)
    try:
        server = OriginalHttpServer((HOST, args.port), handler)
    except OSError as error:
        if error.errno == errno.EADDRINUSE:
            print(f"錯誤：127.0.0.1:{args.port} 已被占用，請更換埠號。", file=sys.stderr)
        else:
            print(f"錯誤：無法啟動伺服器（{error}）。", file=sys.stderr)
        return 1

    actual_port = server.server_port
    print(f"READY http://{HOST}:{actual_port}/", flush=True)
    print(f"原作目錄：{root_dir}", flush=True)

    with server:
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
