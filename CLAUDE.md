# HTML Jinja2 Template Card (morph)

Fork von PiotrMachowski/Home-Assistant-Lovelace-HTML-Jinja2-Template-card (MIT). Ziel: Die Karte soll große, animierte Live-Schemata (z. B. Heizung oder Lüftung) flüssig darstellen, auch wenn sich viele Entities im Sekundentakt ändern.

Die fachliche Spezifikation steht in `docs/SPEC.md`. Lies sie vor jeder Änderung.

## Wie wir zusammenarbeiten
- Erklär Entscheidungen kurz und verständlich, ohne JavaScript-Fachjargon und ohne Roman.
- Antworte auf Deutsch. Code, Kommentare im Code, README und Commit-Nachrichten auf Englisch (damit ein Pull Request ans Original möglich bleibt).
- Erst die Lösung, dann kurz das Warum. Bei mehreren sinnvollen Wegen: kurze Trade-offs, dann eine Empfehlung.
- Erfinde keine HA-APIs, Events oder WebSocket-Felder. Wenn du dir unsicher bist, schlag im Home-Assistant-Frontend-Quellcode (home-assistant/frontend) oder in home-assistant-js-websocket nach und sag, was du geprüft hast.

## Harte Regeln für den Code
- Die Karte bleibt **eine einzige Datei**: `dist/html-template-card.js`. Kein Build-Schritt, kein Bundler, kein TypeScript, keine Laufzeit-Abhängigkeiten, nichts von CDNs (HA läuft auch offline).
- Der Elementname bleibt `html-template-card`, damit bestehende Dashboards ohne Änderung weiterlaufen.
- Alle Konfigurationsoptionen des Originals bleiben gültig und werfen keinen Fehler: `content`, `title`, `ignore_line_breaks`, `do_not_parse`, `always_update`, `picture_elements_mode`, `entities`. Wenn eine Option durch die neue Logik überflüssig wird, wird sie still akzeptiert und im README erklärt.
- Pro Karte höchstens **ein** offenes `render_template`-Abo. Es wird beim Verlassen der Seite geschlossen und beim Zurückkommen neu geöffnet. Das ist der Kern des Forks und darf nie wieder kaputtgehen.
- Das DOM wird abgeglichen (morph), nie per `innerHTML` am Stück ersetzt. Bestehende Knoten bleiben erhalten, damit CSS-Animationen und Transitions weiterlaufen.
- `<script>` im Template wird nicht ausgeführt (wie im Original). Keine `eval`, kein `new Function`.
- Code soll lesbar bleiben: kleine Methoden, sprechende Namen, kurze Kommentare nur da, wo das Warum nicht offensichtlich ist.

## Tests
- Tests liegen in `test/`, laufen mit `npm test` (Node 20+, `node:test`, jsdom als Dev-Abhängigkeit).
- Vor jedem Commit `npm test` ausführen. Rote Tests werden nicht committet.
- Jede Fehlerbehebung bekommt einen Test, der ohne die Behebung fehlschlägt.
- Zum Vergleich mit dem Original: `dist/html-template-card.js` im Tag `v1.0.2` des Original-Repos. Mit `CARD_FILE=<pfad> npm test` laufen die Tests gegen eine andere Fassung der Karte.

## Git und GitHub
- Arbeite auf einem Feature-Branch, nie direkt auf `master`.
- Commit-Nachrichten im Stil `fix: …`, `feat: …`, `docs: …`, `test: …`.
- Niemals ins Original-Repo (PiotrMachowski) pushen und keinen Pull Request dorthin öffnen, außer ich sage es ausdrücklich.
- Merge nach `master`, Tags und GitHub-Releases nur nach meinem ausdrücklichen OK. HACS bzw. der Marketplace liest die Releases.
- Version: Semver. Die Versionsnummer steht in `HTC_VERSION` in der JS-Datei und muss zum Git-Tag passen (Tag `v1.1.0` ↔ `HTC_VERSION = "1.1.0"`).

## Umgebung, in der die Karte läuft
- Home Assistant 2026.12, Dashboards im Storage-Modus, Installation über den Marketplace (ehemals HACS) als benutzerdefiniertes Repository.
- Die Karte muss auch auf schwachen Geräten (z. B. Wandtablets im Kiosk-Modus) flüssig laufen: Performance zählt.
