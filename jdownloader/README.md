# JDownloader — Dominion Enhanced App

Zeigt live auf deinem Dominion-Dashboard, was in deinem JDownloader (z.B. auf dem
NAS) läuft — **und steuert ihn direkt aus der Kachel**. Die Datenverbindung läuft
über die **MyJDownloader-Cloud**, kein direkter LAN-Zugriff nötig.

## Voraussetzungen

- Ein (kostenloses) [MyJDownloader-Konto](https://my.jdownloader.org), mit dem
  dein JDownloader verbunden ist
- Dominion Dashboard **v2.1 oder neuer** (Actions-API für die Steuer-Buttons)

## Einrichtung

Einstellungen > Community Apps > Upload → `jdownloader.zip`. Beim Hinzufügen der
Kachel fragt das Config-Modal:

- **JDownloader-Adresse**: deine eigene Oberfläche, z.B. `http://192.168.1.50:5800`.
  Wird beim Klick auf die Kachel geöffnet. Ein Standardwert ist hier nicht
  sinnvoll, weil die Adresse bei jedem anders ist.
- **E-Mail / Passwort**: dieselben Zugangsdaten wie auf my.jdownloader.org.
  Das Passwort wird verschlüsselt gespeichert und nie an den Browser gesendet.
- **Geräte-Name** (optional): z.B. dein NAS. Leer = erstes Gerät im Konto

`api.jdownloader.org` musst du **nirgends** eintragen — die Cloud-Adresse ist im
Adapter fest verdrahtet.

## Tiles

- **1x1**: Linkgrabber-Zähler, Download-Speed, aktive Downloads
- **2x1**: Werte plus Steuer-Buttons
- **2x2**: Fortschritts-Gauge, Werte, Download-Liste, volle Steuerung, Status

## Steuerung

Alle Aktionen laufen **serverseitig** — der Browser sendet nur den Action-Key.

| Button | Aktion |
|---|---|
| **Start** | Downloads starten (nur wenn gestoppt) |
| **Pause** | Downloads pausieren (nur wenn laufend) |
| **Weiter** | Pause aufheben (nur wenn pausiert) |
| **Stop** | Downloads stoppen (mit Rückfrage) |
| **Grab** | Linkgrabber-Pakete in die Downloadliste verschieben und starten |
| **Leeren** | Linkgrabber verwerfen (mit Rückfrage) |

## Benachrichtigungen

Pro Kachel aktivierbar: **Download fertig** (an), **Neue Links im Linkgrabber**
(an), **Downloads beendet** (aus). Erkennung per State-Diff ab dem zweiten Poll.

## Technisch

`adapter.js` implementiert den MyJDownloader-Handshake (SHA-256-Secrets,
HMAC-signierte GETs, AES-128-CBC Geräte-Calls) komplett in reinem JS, weil die
Plugin-Sandbox weder WebCrypto noch Buffer/btoa/TextEncoder bereitstellt. Die
Krypto ist gegen Node's `crypto` verifiziert; Handshake, Stats, alle Actions und
die Notification-Diffs sind in einer Sandbox-Nachbildung end-to-end getestet.

Genutzte Geräte-Endpunkte: `/linkgrabberv2/queryPackages|moveToDownloadlist|clearList`,
`/downloadcontroller/getSpeedInBps|getCurrentState|start|pause|stop`,
`/downloadsV2/queryPackages`.

**Zustandslos:** die Sandbox hat keinen Speicher, der Adapter loggt sich bei jedem
Poll neu ein. Poll-Intervall moderat halten (sonst drosselt MyJDownloader mit 429 —
der Adapter meldet das klar zurück).

Inoffiziell, basiert auf der öffentlich dokumentierten MyJDownloader-API.
Kein AppWork/JDownloader-Produkt.
