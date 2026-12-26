"""A local HTTP server for the end-to-end tests that holds chosen requests
until the test lets them go.

A test of what the library does with a resource that comes late must not
depend on the speed of the machine. A resource that only loads slowly may
still come before the limit of the library on a fast machine, and after it
on a busy one. A held resource cannot come before the test lets it go: the
library reaches its limit on every run, and the test decides when the
resource arrives, for example after the layout has ended.

The server serves the files of the repository, so a case is opened by its
path from the root of the repository, and the paths in it work as they do
from the disk. Every request whose path has the folder `__held__` in it is
held. When it is let go, the file is served from the same path without
that folder: `case_dir/__held__/picture.png` serves `case_dir/picture.png`.

A page with a held resource is opened with `open()` of SeleniumBase, not
with the helpers that check the page for missing files: that check
requests every address of the page itself, and it would wait for the held
one too.

The browser holds the load event of the window for an image of the HTML,
so a held image of the HTML would hold the whole page, and the library
would not start. A held resource must be requested after that event, for
example a lazy image, which the library makes load at once without the
browser waiting for it (see docs/developer/RESOURCES.md). An OBJECT is
requested with the HTML, and again after the layout moves it: with
pass_first=1, the first request of each held path goes through at once,
and only the later ones are held.
"""
import functools
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

REPOSITORY_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
HELD_FOLDER = "/__held__/"


class HeldResourceServer:
    """Use it as a context manager. On exit it lets the held requests go,
    so that no request of the browser is left waiting, and stops."""

    def __init__(self, root: str = REPOSITORY_ROOT, pass_first: int = 0):
        self._root = root
        self._pass_first = pass_first
        self._counts = {}
        self._released = threading.Event()
        self._lock = threading.Lock()
        self._held_paths = []
        self._server = None

    def __enter__(self):
        server = self

        class Handler(SimpleHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def end_headers(self):
                # Every loading must come to the server: a resource taken
                # from the cache of the browser could not be held.
                self.send_header("Cache-Control", "no-store")
                super().end_headers()

            def do_GET(self):
                if HELD_FOLDER in self.path:
                    with server._lock:
                        count = server._counts.get(self.path, 0) + 1
                        server._counts[self.path] = count
                        held = count > server._pass_first
                        if held:
                            server._held_paths.append(self.path)
                    if held:
                        server._released.wait()
                    self.path = self.path.replace(HELD_FOLDER, "/", 1)
                return super().do_GET()

        self._server = ThreadingHTTPServer(
            ("127.0.0.1", 0), functools.partial(Handler, directory=self._root)
        )
        threading.Thread(target=self._server.serve_forever, daemon=True).start()
        return self

    def __exit__(self, *exc):
        self.release()
        self._server.shutdown()
        self._server.server_close()

    def url(self, path_from_root: str) -> str:
        """The address of a file of the repository on this server."""
        relative = os.path.relpath(os.path.abspath(path_from_root), self._root)
        return f"http://127.0.0.1:{self._server.server_port}/{relative}"

    def held_paths(self) -> list:
        """The paths of the held requests the browser has made so far."""
        with self._lock:
            return list(self._held_paths)

    def release(self) -> None:
        """Lets every held request go, the ones made later too."""
        self._released.set()

    def hold_again(self) -> None:
        """Holds the requests made from now on, until the next release."""
        self._released.clear()
