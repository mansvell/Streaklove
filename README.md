# Streaklove

Eine Web-App für Paare, die sich über Live Touch auch aus der Ferne nah sein und sich mit Fotos und Videos zu einem selbst gewählten Zeitpunkt überraschen können.

[Streaklove öffnen](https://streaklove.vercel.app/)

## Funktionen

- Mit einem einmaligen Code zwei Konten verbinden
- Berührungen in Echtzeit auf beiden Bildschirmen sehen
- Fotos und Videos verschlüsselt teilen und im Kalender freischalten
- Wünsche austauschen und Überraschungen mit bis zu zehn Münzen bewerten

## Entwicklung

Streaklove verwendet React, Vite, Web Crypto und Vercel Functions. Die Benutzeroberfläche ist auf Französisch.

Mit Node.js 24 im Projektordner ausführen

```sh
npm ci
npm test
npm run build
```

Für den vollständigen Betrieb sind ein privater Vercel Blob Store und Vercel Queues erforderlich. Der lokale Vite-Server allein stellt die API nicht bereit.

[Einrichtung und Datenschutz auf Französisch](ANLEITUNG-FR.md)
