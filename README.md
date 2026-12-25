# Müll-Karte für Home Assistant

Zeigt die Mülltonnen nebeneinander mit Typ und Datum. Heute steht ganz links, morgen daneben. Termine kommen aus der Suche nach deinem Entsorger, aus einem ICS-Link oder aus einer ICS-Datei.

<img src="https://raw.githubusercontent.com/Lars-IdeenWelt/ha-muell-karte/main/images/karte.png" alt="Karte mit fünf Tonnen, links die Gelbe Tonne für heute, daneben Bio für morgen" width="500">

Im dunklen Design auf dem Handy:

<img src="https://raw.githubusercontent.com/Lars-IdeenWelt/ha-muell-karte/main/images/handy-dunkel.png" alt="Karte mit vier Tonnen im dunklen Design auf dem Handy" width="350">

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
2. **Termine holen:** In den Karteneinstellungen einen der drei Wege wählen:

| Weg | Zusatzintegration nötig? | Neue Termine |
|---|---|---|
| ICS-Link | nein | automatisch, Abruf einmal am Tag |
| ICS-Datei | nein | einmal im Jahr neu hochladen |
| Suche mit Adresse | ja, „Waste Collection Schedule“ | automatisch oder einmal im Jahr |

### ICS-Link

Den Link auf der Website des Entsorgers kopieren (oft „Kalender abonnieren“ oder „iCal“), unter „ICS-Link oder Datei“ einfügen und auf „Verbinden“ klicken. Die Karte richtet dafür „Remote Calendar“ ein, das in Home Assistant enthalten ist. Manche Links gelten nur für ein Jahr, dann den neuen einfügen.

### ICS-Datei

Auf „ICS-Datei hochladen“ klicken und die Datei des Entsorgers wählen. Den Kalender legt die Karte selbst an. Im neuen Jahr die neue Datei über den Pfeil oben rechts in der Karte hochladen, doppelte Termine werden übersprungen.

### Suche mit Adresse

Unter „Termine suchen“ den Ort, Landkreis oder Entsorger eingeben, den passenden Eintrag wählen und die Adresse ausfüllen.

<img src="https://raw.githubusercontent.com/Lars-IdeenWelt/ha-muell-karte/main/images/terminsuche.png" alt="Terminsuche in den Karteneinstellungen mit Ort und Straße" width="700">

Die Suche nutzt die kostenlose Integration „Waste Collection Schedule“. Sie wird einmalig über HACS installiert: HACS öffnen → „Waste Collection Schedule“ suchen → Herunterladen → Home Assistant neu starten. Die Integration fragt den Entsorger oder dessen Dienstleister direkt ab.

### Termine fest speichern

Kommen die Termine aus der Suche oder einem Link, kopiert „Termine fest speichern“ alle kommenden Termine in einen eigenen Kalender. Sie bleiben dann erhalten, auch wenn der Entsorger nicht erreichbar ist oder die Integration entfernt wird. Neue Termine kommen in diesem Fall nicht mehr von selbst: einmal im Jahr neu suchen und wieder speichern. Die Karte nutzt dafür denselben Kalender und überspringt doppelte Termine.

## Einstellen

Alles geht über „Karte bearbeiten“: Tonnen hinzufügen, entfernen und sortieren, dazu Name, Farbe, Deckelfarbe und das Zeichen auf der Tonne.

„Begriffe im Kalender“ legt fest, welche Termine zu einer Tonne gehören. Es reicht ein Teil des Terminnamens, z. B. `papier` für „Altpapier“. Termine ohne passende Tonne stehen unten in den Einstellungen und lassen sich mit einem Klick hinzufügen.

Soll ein Typ nicht erscheinen, bei der Tonne den Haken „Auf der Karte anzeigen“ entfernen. Ihre Einstellungen und Termine bleiben erhalten.

Mit dem Regler „Größe“ (50 bis 200 %) werden Tonnen und Schrift kleiner oder größer. Passen die Tonnen nicht mehr in eine Reihe, rutschen sie in die nächste. Auf dem Handy ist das bei 100 % ab fünf Tonnen der Fall.

<img src="https://raw.githubusercontent.com/Lars-IdeenWelt/ha-muell-karte/main/images/einstellungen.png" alt="Einstellungen der Tonnen mit Farbe, Deckel und Zeichen, daneben die Vorschau" width="700">
