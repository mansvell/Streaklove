# Streaklove

Eine Web-App für Paare, die sich über Live Touch auch aus der Ferne nah sein und sich mit Fotos und Videos zu einem selbst gewählten Zeitpunkt überraschen können.

[Streaklove öffnen](https://streaklove.vercel.app/)

## Funktionen

- Mit einem einmaligen Code zwei Konten verbinden
- Berührungen in Echtzeit auf beiden Bildschirmen sehen
- Fotos und Videos verschlüsselt teilen und im Kalender freischalten
- Im verschlüsselten Chat auf Nachrichten antworten und elf Animationen teilen
- Mit der Walkie-Talkie-Funktion auf Knopfdruck sprechen
- Gemeinsame Termine, Geburtstage und Meilensteine festhalten
- Überraschungen mit bis zu zehn Münzen bewerten

## Speicherung

Die App speichert synchronisierte Nachrichten verschlüsselt in IndexedDB. Der Server hält die Inhalte der letzten 150 Nachrichten und die Referenzen älterer Nachrichten für die Moderation und das Löschen vor. Für den Zugriff auf ältere Nachrichten wird dasselbe Browserprofil benötigt. Reguläre Fotos und Videos ohne Ablaufdatum lassen sich nach dem Öffnen auf dem Gerät speichern.

## Entwicklung

Streaklove verwendet React, Vite, Web Crypto und Vercel Functions. Die Benutzeroberfläche ist auf Französisch.

Mit Node.js 24 im Projektordner ausführen

```sh
npm ci
npm test
npm run build
```

Die [Migration zu Supabase](supabase/README.md) überträgt die Konten und Paar-Daten nach PostgreSQL und die verschlüsselten Medien in einen privaten Bucket. Vercel Functions und Vercel Queues bleiben im Einsatz. Der lokale Vite-Server allein stellt die API nicht bereit.

[Einrichtung und Datenschutz auf Französisch](ANLEITUNG-FR.md)
