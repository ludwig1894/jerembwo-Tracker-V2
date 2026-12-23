#!/bin/bash
# Sert prod/ localement : l'aperçu YouTube exige une origine http(s), pas file://.
cd "$(dirname "$0")" || exit 1

# Vérifie si le Google Sheet publié a changé et met prod/ à jour si besoin.
python3 sync_sheet.py || echo "Synchronisation impossible : catalogue local conservé."

# Serveur local qui s'éteint quand l'onglet de l'app est fermé.
# La page envoie POST /__bye à sa fermeture ; /__hi (au chargement) annule
# une extinction en attente, pour qu'un rechargement ne tue pas le serveur.
python3 - <<'PY' &
import http.server, os, subprocess, sys, threading, time

GRACE = 5  # secondes entre la fermeture de la page et l'extinction
SYNC_INTERVAL = 5  # secondes entre deux vérifications du sheet au rechargement
pending = None
sync_lock = threading.Lock()
last_sync = time.monotonic()


def sync_if_stale():
    global last_sync
    now = time.monotonic()
    if now - last_sync < SYNC_INTERVAL or not sync_lock.acquire(blocking=False):
        return
    try:
        last_sync = now
        subprocess.run([sys.executable, 'sync_sheet.py'], timeout=90, check=False)
    except Exception as exc:
        print(f'sync ignorée : {exc}', flush=True)
    finally:
        sync_lock.release()


def disarm(*_):
    global pending
    if pending:
        pending.cancel()
        pending = None


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

    def do_GET(self):
        path = self.path.split('?', 1)[0]
        if path in ('/', '/index.html'):
            sync_if_stale()
        if path == '/__hi':
            disarm()
            self.send_response(204)
            self.end_headers()
            return
        super().do_GET()

    def do_POST(self):
        global pending
        if self.path != '/__bye':
            self.send_error(404)
            return
        self.rfile.read(int(self.headers.get('Content-Length') or 0))
        disarm()
        pending = threading.Timer(GRACE, lambda: os._exit(0))
        pending.start()
        self.send_response(204)
        self.end_headers()


http.server.HTTPServer(('127.0.0.1', 8000), Handler).serve_forever()
PY
SERVER_PID=$!
sleep 1

URL="http://127.0.0.1:8000/index.html"
if [[ "$OSTYPE" == "darwin"* ]]; then
  open "$URL"
else
  xdg-open "$URL" 2>/dev/null \
    || echo "Ouvrez $URL dans votre navigateur"
fi

wait $SERVER_PID
