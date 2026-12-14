"""Velda server: serves the game files and keeps ONE shared save so a game can move between
a PC and a phone.  Python 3 standard library only.

    python server.py                 # this PC only:   http://localhost:8000
    python server.py --lan           # also reachable from your phone on the same Wi-Fi
    python server.py --port 8001

Four save slots are kept in ./saves/velda_slot1.json .. velda_slot4.json.  There is no login: anyone who can reach the
server can read and replace the save, so use --lan only on a network you trust (or reach the
server over a private tunnel such as Tailscale instead).
"""
import argparse
import json
import os
import socket
import threading
import tempfile
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
SAVE_DIR = os.path.join(ROOT, "saves")
LEGACY_FILE = os.path.join(SAVE_DIR, "velda_save.json")     # the single save of the first version: becomes slot 1
SLOTS = (1, 2, 3, 4)


def slot_file(n):
    return os.path.join(SAVE_DIR, f"velda_slot{n}.json")


def migrate_legacy():
    if os.path.exists(LEGACY_FILE) and not os.path.exists(slot_file(1)):
        os.replace(LEGACY_FILE, slot_file(1))


def summary(n):
    """Small description of a slot, so the title screen does not have to download whole saves."""
    try:
        with open(slot_file(n), "r", encoding="utf-8") as f:
            d = json.load(f)
        return {"slot": n, "empty": False, "level": d.get("level"), "updated": d.get("updated", 0), "device": d.get("device"),
                "won": bool(d.get("won")), "party": [{"name": h.get("name"), "cls": h.get("cls"), "level": h.get("level"),
                                                       "portrait": (h.get("look") or {}).get("portrait")} for h in d.get("party", [])]}
    except (OSError, ValueError):
        return {"slot": n, "empty": True}
MAX_BODY = 1_000_000          # a save is a few tens of KB; refuse anything big
SERVED_SUFFIXES = (".html", ".css", ".js", ".png", ".jpg", ".jpeg", ".webp", ".svg", ".ico", ".json", ".txt", ".md", ".mp3")


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    # --- save api ---
    def _json(self, code, payload=None):
        body = b"" if payload is None else json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if body:
            self.wfile.write(body)

    def _slot(self):
        """Slot number from ?slot=N (1-4). No parameter means slot 1, so older pages keep working."""
        query = self.path.split("?", 1)[1] if "?" in self.path else ""
        for part in query.split("&"):
            if part.startswith("slot="):
                try:
                    n = int(part[5:])
                except ValueError:
                    return None
                return n if n in SLOTS else None
        return 1

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/api/slots":
            return self._json(200, [summary(n) for n in SLOTS])
        if path == "/api/save":
            n = self._slot()
            if n is None:
                return self._json(400, {"error": "bad slot"})
            if not os.path.exists(slot_file(n)):
                return self._json(204)
            with open(slot_file(n), "rb") as f:
                data = f.read()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(data)
            return
        # only game files, never the saves folder or this script
        clean = path.lower()
        if clean.startswith("/saves") or clean.endswith(".py") or clean.startswith("/."):
            return self._json(404, {"error": "not found"})
        if clean != "/" and not clean.endswith("/") and not clean.endswith(SERVED_SUFFIXES):
            return self._json(404, {"error": "not found"})
        return super().do_GET()

    def do_DELETE(self):
        if self.path.split("?", 1)[0] != "/api/save":
            return self._json(404, {"error": "not found"})
        n = self._slot()
        if n is None:
            return self._json(400, {"error": "bad slot"})
        try:
            os.remove(slot_file(n))
        except FileNotFoundError:
            pass
        return self._json(204)

    def do_PUT(self):
        if self.path.split("?", 1)[0] != "/api/save":
            return self._json(404, {"error": "not found"})
        n = self._slot()
        if n is None:
            return self._json(400, {"error": "bad slot"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length <= 0 or length > MAX_BODY:
            return self._json(413, {"error": "bad size"})
        raw = self.rfile.read(length)
        try:
            save = json.loads(raw)
            if not isinstance(save, dict) or "party" not in save or "level" not in save:
                raise ValueError("not a Velda save")
        except ValueError as e:
            return self._json(400, {"error": str(e)})
        # keep the newer save if two devices race
        if os.path.exists(slot_file(n)):
            try:
                with open(slot_file(n), "r", encoding="utf-8") as f:
                    old = json.load(f)
                if old.get("updated", 0) > save.get("updated", 0):
                    return self._json(409, {"error": "server has a newer save"})
            except (OSError, ValueError):
                pass
        os.makedirs(SAVE_DIR, exist_ok=True)
        fd, tmp = tempfile.mkstemp(dir=SAVE_DIR, suffix=".tmp")
        with os.fdopen(fd, "wb") as f:
            f.write(raw)
        os.replace(tmp, slot_file(n))       # atomic: a crash never leaves half a save
        return self._json(204)

    def end_headers(self):
        if not self.path.startswith("/api/"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


# the default listen backlog is 5: the game asks for ~200 pictures at once, and a full backlog resets connections
ThreadingHTTPServer.request_queue_size = 128


class DualStackServer(ThreadingHTTPServer):
    """IPv4 and IPv6 on one socket. Browsers resolve 'localhost' to ::1 first, and on Windows a closed IPv6
    port makes every connection wait about two seconds before falling back to IPv4."""
    address_family = socket.AF_INET6

    def server_bind(self):
        self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        super().server_bind()


class LocalV6Server(ThreadingHTTPServer):
    address_family = socket.AF_INET6


def lan_address():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))     # no packet is sent; this only picks the right interface
        ip = s.getsockname()[0]
        s.close()
        return ip
    except OSError:
        return None


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Velda game server with a shared save")
    ap.add_argument("--port", type=int, default=8000)
    ap.add_argument("--lan", action="store_true", help="listen on all network interfaces so a phone can connect")
    args = ap.parse_args()
    os.makedirs(SAVE_DIR, exist_ok=True)
    migrate_legacy()
    if args.lan:
        try:
            srv = DualStackServer(("::", args.port), Handler)
        except OSError:                              # no IPv6 on this machine
            srv = ThreadingHTTPServer(("0.0.0.0", args.port), Handler)
    else:
        srv = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
        try:                                         # also answer on ::1 so 'localhost' is fast
            v6 = LocalV6Server(("::1", args.port), Handler)
            threading.Thread(target=v6.serve_forever, daemon=True).start()
        except OSError:
            pass
    print(f"Velda is running:  http://localhost:{args.port}")
    if args.lan:
        ip = lan_address()
        if ip:
            print(f"On your phone (same Wi-Fi):  http://{ip}:{args.port}")
        print("Anyone on this network can open the game and replace the save. Use a network you trust.")
    else:
        print("This PC only. Add --lan to let a phone on your Wi-Fi connect.")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nbye")
