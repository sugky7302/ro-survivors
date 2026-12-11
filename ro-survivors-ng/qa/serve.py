#!/usr/bin/env python3
"""RO Survivors QA 靜態伺服器（僅綁定 127.0.0.1，無外部套件相依）。"""

from __future__ import annotations

import argparse
import errno
from functools import partial
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
from pathlib import Path
import re
import socket
import sys
from urllib.parse import unquote, urlsplit


HOST = "127.0.0.1"
DEFAULT_PORT = 4173
SPA_ROUTES = frozenset({"town", "training-ground", "battle", "characters", "talents", "credits", "legal"})
HASHED_BUNDLE = re.compile(r"(?:main|styles|chunk|polyfills)-[A-Za-z0-9_-]{8}\.(?:js|css)")

# 補齊常見前端與遊戲素材的 MIME 型別，避免跨平台環境遺漏。
EXTRA_MIME_TYPES = {
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".wav": "audio/wav",
    ".bin": "application/octet-stream",
    ".wasm": "application/wasm",
}


class QaHttpServer(ThreadingHTTPServer):
    """僅監聽 127.0.0.1 的多執行緒靜態伺服器。"""

    allow_reuse_address = True
    daemon_threads = True
    request_queue_size = 128

    def handle_error(self, request, client_address) -> None:
        # 瀏覽器切換頁面或關閉時可能中斷未完成的素材請求，不視為伺服器錯誤。
        if isinstance(sys.exc_info()[1], (BrokenPipeError, ConnectionResetError)):
            return
        super().handle_error(request, client_address)


class QaRequestHandler(SimpleHTTPRequestHandler):
    """處理建置產物、/assets/* 對應與 Angular SPA 路由回退。"""

    protocol_version = "HTTP/1.1"

    def __init__(self, *args, build_dir: Path, assets_dir: Path,
                 personal_dir: Path | None = None, personal_manifest: bytes | None = None, **kwargs):
        """建立只供應此伺服器所掛載素材的請求處理器。"""
        self.build_dir = build_dir
        self.assets_dir = assets_dir
        self.personal_dir = personal_dir
        self.personal_manifest = personal_manifest
        super().__init__(*args, directory=str(build_dir), **kwargs)

    def setup(self) -> None:
        self.request.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        super().setup()

    def end_headers(self, cache_control: str = "no-store") -> None:
        """套用共用安全標頭，預設要求每次向伺服器取得資源。"""
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", cache_control)
        super().end_headers()

    def do_GET(self) -> None:
        self._serve(head_only=False)

    def do_HEAD(self) -> None:
        self._serve(head_only=True)

    def _serve(self, head_only: bool) -> None:
        """提供檔案內容。只有名稱含內容雜湊的建置程式與樣式使用長快取。"""
        raw_path = urlsplit(self.path).path
        clean_path = unquote(raw_path)

        target = self._resolve_target(clean_path)
        if target is None or not target.is_file():
            self.send_error(HTTPStatus.NOT_FOUND, "File not found")
            return

        data = (
            self.personal_manifest
            if self.personal_manifest is not None and clean_path == "/assets/manifest.json"
            else target.read_bytes()
        )
        content_type = self._guess_mime(target)
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        is_hashed_bundle = target.parent == self.build_dir and HASHED_BUNDLE.fullmatch(target.name)
        cache_control = "public, max-age=31536000, immutable" if is_hashed_bundle else "no-store"
        self.end_headers(cache_control)
        if not head_only:
            self.wfile.write(data)

    def _resolve_target(self, clean_path: str) -> Path | None:
        personal_prefix = "/assets/personal-cosmetics/"
        if clean_path.startswith(personal_prefix):
            if self.personal_dir is None:
                return None
            return self._safe_join(self.personal_dir, clean_path[len(personal_prefix):])
        if clean_path == "/assets" or clean_path.startswith("/assets/"):
            rel = clean_path[len("/assets/"):] if clean_path.startswith("/assets/") else ""
            return self._safe_join(self.assets_dir, rel)
        if clean_path.startswith("/splash/"):
            # 原作的標題背景在 assets/ 以外的 splash/。
            return self._safe_join(self.assets_dir.parent / "splash", clean_path[len("/splash/"):])

        if clean_path in ("", "/"):
            return self.build_dir / "index.html"

        rel = clean_path.lstrip("/")
        candidate = self._safe_join(self.build_dir, rel)
        if candidate is not None and candidate.is_file():
            return candidate

        first_segment = rel.split("/", 1)[0]
        if first_segment in SPA_ROUTES:
            return self.build_dir / "index.html"

        return None

    @staticmethod
    def _safe_join(root: Path, relative: str) -> Path | None:
        if not relative or relative.startswith("/") or "\x00" in relative:
            return None
        try:
            resolved = (root / relative).resolve()
        except OSError:
            return None
        if not resolved.is_relative_to(root):
            return None
        return resolved

    @staticmethod
    def _guess_mime(path: Path) -> str:
        suffix = path.suffix.lower()
        if suffix in EXTRA_MIME_TYPES:
            return EXTRA_MIME_TYPES[suffix]
        guessed, _ = mimetypes.guess_type(str(path))
        return guessed or "application/octet-stream"

    def log_message(self, format: str, *args) -> None:
        # 僅記錄非 2xx/3xx 狀態，保持驗收輸出精簡。
        if len(args) >= 2 and str(args[1]).startswith(("2", "3")):
            return
        super().log_message(format, *args)


def default_assets_dir() -> Path:
    """預設對應到 ../ro-survivors-frontend-2026-12-02/assets/（相對於 ro-survivors-ng/）。"""
    ng_root = Path(__file__).resolve().parent.parent
    return (ng_root.parent / "ro-survivors-frontend-2026-12-02" / "assets").resolve()


def default_build_dir() -> Path:
    ng_root = Path(__file__).resolve().parent.parent
    return (ng_root / "dist" / "ro-survivors-ng" / "browser").resolve()


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="提供 ro-survivors-ng 建置產物與素材的本機 QA 靜態伺服器（僅綁定 127.0.0.1）。",
    )
    parser.add_argument(
        "build_dir",
        nargs="?",
        default=str(default_build_dir()),
        help="Angular 建置輸出目錄（預設：dist/ro-survivors-ng/browser）",
    )
    parser.add_argument(
        "port",
        nargs="?",
        type=int,
        default=DEFAULT_PORT,
        help=f"監聽埠號，0 表示自動分配（預設：{DEFAULT_PORT}）",
    )
    parser.add_argument(
        "--assets-dir",
        default=str(default_assets_dir()),
        help="素材目錄路徑（預設：../ro-survivors-frontend-2026-12-02/assets）",
    )
    parser.add_argument(
        "--personal-cosmetics-dir", type=Path,
        help="選用本機造型匯入目錄，僅在此本機伺服器供應。",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    if not 0 <= args.port <= 65535:
        print("錯誤：埠號必須介於 0 與 65535 之間。", file=sys.stderr)
        return 2

    build_dir = Path(args.build_dir).resolve()
    assets_dir = Path(args.assets_dir).resolve()

    if not (build_dir / "index.html").is_file():
        print(
            f"錯誤：在建置目錄找不到 index.html：{build_dir}\n"
            "請先執行 pnpm run build（或 ng build）。",
            file=sys.stderr,
        )
        return 1

    if not (assets_dir / "manifest.json").is_file():
        print(f"錯誤：在素材目錄找不到 manifest.json：{assets_dir}", file=sys.stderr)
        return 1

    personal_dir = args.personal_cosmetics_dir.resolve() if args.personal_cosmetics_dir else None
    personal_manifest = None
    if personal_dir is not None:
        try:
            catalog = json.loads((personal_dir / "catalog.json").read_text(encoding="utf-8"))
            if not isinstance(catalog, dict) or any(
                not isinstance(catalog.get(key), list) for key in ("outfit", "hair", "headwear", "robe")
            ):
                raise ValueError("造型索引缺少必要的類別。")
            manifest = json.loads((assets_dir / "manifest.json").read_text(encoding="utf-8"))
            manifest["characters"]["personalCosmetics"] = catalog
            personal_manifest = json.dumps(manifest, ensure_ascii=False, separators=(",", ":")).encode()
        except (OSError, KeyError, ValueError) as error:
            print(f"錯誤：無法掛載本機造型：{error}", file=sys.stderr)
            return 1

    handler = partial(QaRequestHandler, build_dir=build_dir, assets_dir=assets_dir,
                      personal_dir=personal_dir, personal_manifest=personal_manifest)
    try:
        server = QaHttpServer((HOST, args.port), handler)
    except OSError as error:
        if error.errno == errno.EADDRINUSE:
            print(f"錯誤：127.0.0.1:{args.port} 已被占用，請更換埠號。", file=sys.stderr)
        else:
            print(f"錯誤：無法啟動伺服器（{error}）。", file=sys.stderr)
        return 1

    actual_port = server.server_port
    print(f"READY http://{HOST}:{actual_port}/", flush=True)
    print(f"建置目錄：{build_dir}", flush=True)
    print(f"素材目錄：{assets_dir}", flush=True)

    with server:
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
