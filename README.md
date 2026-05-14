# Wotten

Kleiner Multiplayer-Prototyp fuer Online-Watten.

## Lokal starten

```powershell
npm.cmd run start
```

Danach im Browser oeffnen:

```text
http://127.0.0.1:4182/
```

Wenn ein Freund im selben Netzwerk spielt oder du den Port freigibst, gib ihm die Adresse deines Rechners mit Port
`4182`, zum Beispiel:

```text
http://DEINE-IP:4182/
```

Der Server bindet an `0.0.0.0`, damit andere Geraete ihn erreichen koennen. Firewall und Router-Portfreigabe muessen
dafuer passend eingestellt sein.

## Auf Render Free testen

1. Projekt in ein GitHub-Repository pushen.
2. In Render `New` -> `Blueprint` waehlen.
3. Das Repository verbinden.
4. Render liest `render.yaml` und erstellt den kostenlosen Web Service.
5. Nach dem Deploy die Render-URL oeffnen und mit einem zweiten Browser/Geraet testen.

Alternativ als normaler Web Service:

- Runtime: `Node`
- Build Command: `npm install`
- Start Command: `npm start`
- Plan: `Free`

Render setzt automatisch `PORT`; der Server nutzt diesen Port und bindet an `0.0.0.0`.

## Enthalten

- Gastzugang oder Account-Modus im Lobbyformular
- Lobby mit 2 oder 4 Spielern
- Normales Watten und Blindwatten
- Zielpunkte 11, 15 oder 18
- Weli Trumpf oder Schell 6
- Guter ja/nein, Guter-Karte Schell 7 oder Weli
- Spieltisch mit Spielern, Teams, Stichen, Punkten und Gebot
- Chat pro Lobby
- Voice-Chat-Steuerung mit Mikrofonfreigabe im Browser

Die Spiel-Lobbys, Karten und Zuege laufen ueber den Node-Server. Voice ist weiterhin nur Mikrofon-Steuerung im UI;
echtes Sprechen zwischen Browsern braucht als naechsten Schritt WebRTC-Signaling und HTTPS.
