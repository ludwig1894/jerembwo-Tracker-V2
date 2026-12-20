#!/bin/bash
# Sert prod/ localement : l'aperçu YouTube exige une origine http(s), pas file://.
cd "$(dirname "$0")" || exit 1

# Serveur local qui s'éteint quand l'onglet de l'app est fermé.
# La page envoie POST /__bye à sa fermeture ; /__hi (au chargement) annule
# une extinction en attente, pour qu'un rechargement ne tue pas le serveur.
python3 - <<'PY' &
import http.server, os, threading

GRACE = 5  # secondes entre la fermeture de la page et l'extinction
pending = None


def disarm(*_):
    global pending
    if pending:
        pending.cancel()
        pending = None


class Handler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path == '/__hi':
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
