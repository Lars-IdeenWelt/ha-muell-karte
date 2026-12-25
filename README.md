# Müll-Karte für Home Assistant

## Einrichten

1. **Datei kopieren:** `muell-karte.js` nach `/config/www/` legen (z. B. mit dem Add-on „File editor“ oder „Samba“). Den Ordner `www` bei Bedarf anlegen und Home Assistant danach einmal neu starten.
2. **Ressource eintragen:** Einstellungen → Dashboards → ⋮ → Ressourcen → Hinzufügen
   URL `/local/muell-karte.js`, Typ „JavaScript-Modul“. Fehlt der Menüpunkt, im Benutzerprofil den „Erweiterten Modus“ einschalten.
3. **Karte hinzufügen:** Browser neu laden, Dashboard bearbeiten → Karte hinzufügen → „Müllabfuhr“.
4. **Termine holen:** In den Karteneinstellungen unter „Termine suchen“ den Ort, Landkreis oder Entsorger eingeben, den passenden Eintrag wählen und die Adresse ausfüllen. Die Termine aktualisieren sich danach von selbst.

### Voraussetzung für die Suche

Die Suche nutzt die kostenlose Integration „Waste Collection Schedule“. Sie wird einmalig über HACS installiert: HACS öffnen → „Waste Collection Schedule“ suchen → Herunterladen → Home Assistant neu starten. Fehlt sie, zeigt die Karte beim Suchen einen Link dorthin.

### Nichts gefunden?

Auf „ICS-Datei hochladen“ klicken und die Datei des Entsorgers wählen. Den Kalender legt die Karte selbst an. Im neuen Jahr die neue Datei über den Pfeil oben rechts in der Karte hochladen, doppelte Termine werden übersprungen.

## Einstellen

Alles geht über „Karte bearbeiten“: Tonnen hinzufügen, entfernen und sortieren, dazu Name, Farbe, Deckelfarbe und das Zeichen auf der Tonne.

„Begriffe im Kalender“ legt fest, welche Termine zu einer Tonne gehören. Es reicht ein Teil des Terminnamens, z. B. `papier` für „Altpapier“. Termine ohne passende Tonne stehen unten in den Einstellungen und lassen sich mit einem Klick hinzufügen.

Soll ein Typ nicht erscheinen, bei der Tonne den Haken „Auf der Karte anzeigen“ entfernen. Ihre Einstellungen und Termine bleiben erhalten.

Mit dem Regler „Größe“ (50 bis 200 %) werden Tonnen und Schrift kleiner oder größer. Passen große Tonnen nicht mehr in eine Reihe, rutschen sie in die nächste.

## Nach einem Update der Datei

In den Ressourcen die URL auf `/local/muell-karte.js?v=2` ändern, sonst zeigt der Browser die alte Version.
