from __future__ import annotations

import contextlib
import os
import socket
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import webview


APP_TITLE = "Rotation Helper Desktop"
APP_DIR_NAME = "RotationHelperDesktop"


class QuietStaticHandler(SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args: object) -> None:
        return


def get_resource_root() -> Path:
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return Path(sys._MEIPASS)
    return Path(__file__).resolve().parent


def get_storage_path() -> Path:
    appdata = os.getenv("APPDATA")
    root = Path(appdata) if appdata else Path.home() / "AppData" / "Roaming"
    storage_path = root / APP_DIR_NAME / "webview-storage"
    storage_path.mkdir(parents=True, exist_ok=True)
    return storage_path


def find_free_port() -> int:
    with contextlib.closing(socket.socket(socket.AF_INET, socket.SOCK_STREAM)) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def start_static_server(root: Path) -> tuple[ThreadingHTTPServer, str]:
    port = find_free_port()
    handler = partial(QuietStaticHandler, directory=str(root))
    server = ThreadingHTTPServer(("127.0.0.1", port), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, f"http://127.0.0.1:{port}/index.html"


def assert_required_files(root: Path) -> None:
    required = [
        root / "index.html",
        root / "app.js",
        root / "styles.css",
        root / "assets" / "vendor" / "xlsx.full.min.js",
    ]
    missing = [str(path) for path in required if not path.exists()]
    if missing:
        raise FileNotFoundError("缺少桌面应用资源文件: " + ", ".join(missing))


def show_error_message(message: str) -> None:
    try:
        import ctypes

        ctypes.windll.user32.MessageBoxW(0, message, APP_TITLE, 0x10)
    except Exception:
        pass


def main() -> int:
    server: ThreadingHTTPServer | None = None

    try:
        resource_root = get_resource_root()
        assert_required_files(resource_root)
        storage_path = get_storage_path()
        server, url = start_static_server(resource_root)

        webview.create_window(
            APP_TITLE,
            url=url,
            width=1480,
            height=980,
            min_size=(1180, 760),
            text_select=True,
        )

        webview.start(
            gui="edgechromium",
            debug=False,
            private_mode=False,
            storage_path=str(storage_path),
            icon=None,
        )

        return 0
    except Exception as exc:
        message = f"桌面应用启动失败：{exc}"
        show_error_message(message)
        return 1
    finally:
        if server is not None:
            with contextlib.suppress(Exception):
                server.shutdown()
            with contextlib.suppress(Exception):
                server.server_close()


if __name__ == "__main__":
    raise SystemExit(main())
