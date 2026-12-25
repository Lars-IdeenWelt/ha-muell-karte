# Müll-Karte für Home Assistant

Zeigt die Mülltonnen nebeneinander mit Typ und Datum. Heute steht ganz links, morgen daneben. Termine kommen aus der Suche nach deinem Entsorger oder aus einer ICS-Datei.

<img src="https://raw.githubusercontent.com/Lars-IdeenWelt/ha-muell-karte/main/images/karte.png" alt="Karte mit fünf Tonnen, links die Gelbe Tonne für heute, daneben Bio für morgen" width="500">

Im dunklen Design auf dem Handy:

<img src="https://raw.githubusercontent.com/Lars-IdeenWelt/ha-muell-karte/main/images/handy-dunkel.png" alt="Dieselbe Karte im dunklen Design auf dem Handy" width="350">

## Installieren mit HACS

[![In HACS öffnen](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Lars-IdeenWelt&repository=ha-muell-karte&category=plugin)

Oder von Hand:

1. HACS öffnen → ⋮ → „Benutzerdefinierte Repositories“.
2. `https://github.com/Lars-IdeenWelt/ha-muell-karte` eintragen, Typ „Dashboard“, hinzufügen.
3. „Müll-Karte“ öffnen, herunterladen und den Browser neu laden.

Die Ressource trägt HACS selbst ein. Wer die Karte vorher von Hand installiert hat, löscht unter Einstellungen → Dashboards → ⋮ → Ressourcen den alten Eintrag `/local/muell-karte.js` und die Datei in `/config/www/`. Die Einstellungen der Karte bleiben erhalten.

## Installieren ohne HACS

1. **Datei kopieren:** `muell-karte.js` nach `/config/www/` legen (z. B. mit dem Add-on „File editor“ oder „Samba“). Den Ordner `www` bei Bedarf anlegen und Home Assistant danach einmal neu starten.
2. **Ressource eintragen:** Einstellungen → Dashboards → ⋮ → Ressourcen → Hinzufügen
   URL `/local/muell-karte.js`, Typ „JavaScript-Modul“. Fehlt der Menüpunkt, im Benutzerprofil den „Erweiterten Modus“ einschalten.

Nach einem Update der Datei die URL auf `/local/muell-karte.js?v=2` ändern (dann `v=3` usw.), sonst zeigt der Browser die alte Version.

## Einrichten

1. **Karte hinzufügen:** Browser neu laden, Dashboard bearbeiten → Karte hinzufügen → „Müllabfuhr“.
2. **Termine holen:** In den Karteneinstellungen unter „Termine suchen“ den Ort, Landkreis oder Entsorger eingeben, den passenden Eintrag wählen und die Adresse ausfüllen. Die Termine aktualisieren sich danach von selbst.

<img src="https://raw.githubusercontent.com/Lars-IdeenWelt/ha-muell-karte/main/images/terminsuche.png" alt="Terminsuche in den Karteneinstellungen mit Ort und Straße" width="700">

### Voraussetzung für die Suche

Die Suche nutzt die kostenlose Integration „Waste Collection Schedule“. Sie wird einmalig über HACS installiert: HACS öffnen → „Waste Collection Schedule“ suchen → Herunterladen → Home Assistant neu starten. Fehlt sie, zeigt die Karte beim Suchen einen Link dorthin.

### Nichts gefunden?

Auf „ICS-Datei hochladen“ klicken und die Datei des Entsorgers wählen. Den Kalender legt die Karte selbst an. Im neuen Jahr die neue Datei über den Pfeil oben rechts in der Karte hochladen, doppelte Termine werden übersprungen.

## Einstellen

Alles geht über „Karte bearbeiten“: Tonnen hinzufügen, entfernen und sortieren, dazu Name, Farbe, Deckelfarbe und das Zeichen auf der Tonne.

„Begriffe im Kalender“ legt fest, welche Termine zu einer Tonne gehören. Es reicht ein Teil des Terminnamens, z. B. `papier` für „Altpapier“. Termine ohne passende Tonne stehen unten in den Einstellungen und lassen sich mit einem Klick hinzufügen.

Soll ein Typ nicht erscheinen, bei der Tonne den Haken „Auf der Karte anzeigen“ entfernen. Ihre Einstellungen und Termine bleiben erhalten.

Mit dem Regler „Größe“ (50 bis 200 %) werden Tonnen und Schrift kleiner oder größer. Passen große Tonnen nicht mehr in eine Reihe, rutschen sie in die nächste.

<img src="https://raw.githubusercontent.com/Lars-IdeenWelt/ha-muell-karte/main/images/einstellungen.png" alt="Einstellungen der Tonnen mit Farbe, Deckel und Zeichen, daneben die Vorschau" width="700">
