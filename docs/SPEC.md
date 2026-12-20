# Spezifikation: Fork der HTML Jinja2 Template Card (v1.1.0)

Stand: 20.12.2026

## Ausgangslage
Ziel sind große, animierte Live-Schemata in Home Assistant (z. B. Heizung oder Lüftung), in denen sich viele Werte im Sekundentakt ändern. Für solche Schemata wird die HTML Jinja2 Template Card gern verwendet, es gibt aber Berichte über Performance-Probleme.

## Analyse der Original-Fassung 1.0.2
Die Original-Karte (`dist/html-template-card.js` im Tag `v1.0.2` des Original-Repos, 96 Zeilen) hat drei Schwächen:

1. **Abo-Leck (Hauptfehler).** `processAndRender()` ruft bei jeder relevanten Zustandsänderung `connection.subscribeMessage({type: "render_template"})` neu auf und schließt die alten Abos nie. Ein lokaler Test mit 50 Zustandsänderungen ergab 50 offene Abos. Jedes Abo rendert bei der nächsten Änderung die ganze Karte neu, und die Last wächst immer weiter. Das erklärt Berichte über Dashboards, die nach einiger Zeit hängen (Original-Issues #5 und #22).
2. **Komplettes Ersetzen des DOM.** `render()` setzt `innerHTML` neu. Alle Elemente werden weggeworfen und neu erzeugt, CSS-Animationen starten jedes Mal von vorn und ruckeln.
3. **Doppelte Änderungserkennung.** Die Karte prüft clientseitig, ob sich Entities geändert haben (`shouldUpdate`), obwohl das `render_template`-Abo das serverseitig schon selbst erledigt (es verfolgt alle im Template benutzten Entities).

## Andere Forks (geprüft am 20.12.2026)
Keiner gleicht das DOM ab, keiner öffnet den Verlaufsdialog per Klick. Als Ideenquelle sind diese nützlich:
- **trooperthorn/ha_card_HTML-Jinja2-Template:** Neubau auf Lit 3 + TypeScript. Abo-Leck behoben, DOMPurify-Filter, `getGridOptions()`, Registrierung im Kartenauswahl-Dialog (`window.customCards`), Template-Variablen `user`/`config`, Optionen `strict`/`report_errors`. Rendert per `unsafeHTML`, also ohne Abgleich.
- **pacso/…-Template-card (Branch master, v1.2.0):** Abo-Leck behoben, Fehleranzeige im Template, Variablen `user`/`config`, Registrierung im Kartenauswahl-Dialog. Rendert weiter per `innerHTML`.
- **markfrancisonly/…-Template-card:** nur das Abo-Leck behoben.

Diese Ideen gezielt übernehmen, wo sie passen. Code nur übernehmen, wenn die Lizenz (MIT) gewahrt und die Quelle im Commit genannt ist.

## Anforderungen

### Muss (v1.1.0)
- **A1 Ein Abo pro Karte.** Das Abo wird geöffnet, sobald Konfiguration und `hass` vorhanden sind und die Karte im DOM hängt. Es wird in `disconnectedCallback` geschlossen und in `connectedCallback` neu geöffnet. Bei Änderung von `content`, `ignore_line_breaks`, `do_not_parse`, `title` oder `picture_elements_mode` wird das alte Abo geschlossen und ein neues geöffnet. Weitere `hass`-Updates öffnen kein neues Abo. Seit B5 gilt das für jede Konfigurationsänderung, weil das Template die ganze Konfiguration als `config` sieht.
- **A2 Morph statt Ersetzen.** Neues HTML wird in einem `<template>` geparst und mit dem bestehenden DOM abgeglichen: gleiche Knoten bleiben, nur geänderte Texte und Attribute werden geschrieben, fehlende Knoten eingefügt, überzählige entfernt. Elemente mit `id` werden auch bei verschobener Position wiedererkannt. SVG muss im richtigen Namespace landen. Identisches HTML wird gar nicht angefasst.
- **A3 Verlaufsdialog.** Ein Klick auf ein Element mit `data-entity="<entity_id>"` (oder auf ein Kind davon) löst das Event `hass-more-info` mit `detail.entityId` aus (bubbles, composed), so wie es HA-Standardkarten tun.
- **A4 Fehleranzeige.** Schlägt das Abo fehl (z. B. Syntaxfehler im Template), zeigt die Karte eine kurze Fehlermeldung in `var(--error-color)` statt leer zu bleiben. Text wird dabei HTML-escaped.
- **A5 Rückwärtskompatibilität.** Siehe CLAUDE.md. `always_update` und `entities` werden akzeptiert, haben aber keine Wirkung mehr, weil das serverseitige Abo die Entities selbst verfolgt. `do_not_parse` rendert den Inhalt einmal ohne Abo.
- **A6 Versionsbanner.** Beim Laden eine Zeile in der Browser-Konsole mit Name und Version (wie bei anderen HACS-Karten üblich).
- **A7 Doku.** README: neuer Abschnitt „Fork changes“ oben, mit Hinweis auf das Original und einem Beispiel mit `data-entity` und CSS-Animation. `info.md` und `hacs.json` passend anpassen (Name z. B. „HTML Jinja2 Template card (morph)“).

### Soll (prüfen, nach Rücksprache)
- **B1** Die offenen Issues des Original-Repos durchsehen (`gh issue list -R PiotrMachowski/Home-Assistant-Lovelace-HTML-Jinja2-Template-card`) und mir eine kurze Liste geben, welche der Fork nebenbei löst oder leicht lösen könnte.
- **B2** `getGridOptions()` für die Abschnitts-Ansicht (sections view), damit die Karte standardmäßig die volle Breite nimmt, und Registrierung in `window.customCards`, damit die Karte im Dialog „Karte hinzufügen“ erscheint.
- **B5** Template-Variablen `user` (Name des angemeldeten Benutzers) und `config` (die Kartenkonfiguration), wie bei pacso und trooperthorn.
- **B3** Optional `data-navigate="/pfad"` für Klicks, die zu einer anderen Dashboard-Ansicht springen.
- **B4** Messung: einfache Seite mit 40 sich schnell ändernden Werten, prüfen, dass die Animationen nicht neu starten und der Speicher über einige Minuten nicht wächst. (Einmal in Chrome gemessen; ersetzt durch die Prüfung im echten Dashboard, siehe Abnahmekriterien.)

### Nicht-Ziele
- Kein visueller Karten-Editor.
- Kein Shadow DOM (würde bestehende Templates mit globalen Styles brechen).
- Keine eigene Template-Sprache: Jinja bleibt Sache des HA-Servers.

## Abnahmekriterien
- `npm test` ist grün und deckt mindestens ab: ein Abo nach vielen `hass`-Updates, Abmelden beim Entfernen, genau ein neues Abo beim Wiedereinhängen, neues Abo bei Konfigurationsänderung, Knoten bleiben bei Text- und Attributänderung erhalten, SVG-Namespace, `hass-more-info` bei Klick auf ein Kind von `data-entity`, Fehleranzeige bei abgelehntem Abo.
- In HA: Karte lädt ohne Konsolenfehler, Werte aktualisieren sich, Animationen laufen durch, und in den Entwicklerwerkzeugen des Browsers (Netzwerk → WS) gibt es pro Karte genau ein `render_template`-Abo.
