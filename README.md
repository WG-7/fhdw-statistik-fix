# FHDW Prüfungsstatistik

Browser-Erweiterung für die Notenübersicht auf `my.fhdw.de`.

- zeigt Prüfungsstatistiken direkt neben dem Durchschnitt
- markiert die Kategorie der eigenen Note rot
- lässt sich über das Erweiterungssymbol ein- und ausblenden

## Firefox

1. `about:debugging` in Firefox öffnen.
2. `Dieser Firefox` auswählen.
3. `Temporäres Add-on laden` anklicken und die `manifest.json` auswählen.
4. Die FHDW-Notenübersicht neu laden.

Die temporäre Installation gilt bis zum nächsten Firefox-Neustart.

## Chrome

1. `chrome://extensions` öffnen.
2. Den `Entwicklermodus` aktivieren.
3. `Entpackte Erweiterung laden` anklicken und diesen Projektordner auswählen.

## Safari

Safari benötigt macOS und Xcode.

1. Im Terminal `xcrun safari-web-extension-converter <Projektordner>` ausführen.
2. Das erzeugte Xcode-Projekt öffnen und starten.
3. Die Erweiterung unter `Safari > Einstellungen > Erweiterungen` aktivieren.

## Optionen

Über das Erweiterungssymbol lassen sich die Statistik und die rote Markierung ein- oder ausschalten. Die Einstellungen werden lokal gespeichert.
