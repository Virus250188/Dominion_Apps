# Plugin-Template (Format v2)

Starter für eine neue Dominion Enhanced App. Ein Plugin ist nur ein Ordner:

```
my-service/
  plugin.json    # PFLICHT — Manifest: Metadaten, configFields, statOptions, api/widgets
  adapter.js     # OPTIONAL — eigene Logik, nur wenn der No-Code api-Block nicht reicht
  README.md      # OPTIONAL — Doku für Nutzer
```

## Loslegen

1. Ordner kopieren und umbenennen (`id` in `plugin.json` muss zum Zweck passen)
2. `plugin.json` anpassen: Metadaten, `configFields`, `statOptions`
3. Datenquelle wählen — **genau eine**:
   - **No-Code**: `api`-Block (Endpoint + JSON-Pfad-Mappings) — reicht für die meisten Dienste
   - **adapter.js**: `adapter.example.js` umbenennen und den `api`-Block entfernen (für Login-Flows, mehrere Requests, Berechnungen)
4. Ordner als ZIP packen (der Plugin-Ordner muss die oberste Ebene im ZIP sein)
5. Hochladen: **Einstellungen > Community Apps**

## Validieren ohne Dashboard

Mit dem [Dominion MCP Server](https://github.com/Virus250188/Dominion_MCP) kann ein
KI-Agent das Manifest gegen die Original-Dashboard-Regeln validieren, Widgets
previewen und das Upload-ZIP bauen.

Formale Spezifikation: [plugin.schema.json](https://github.com/Virus250188/Dominion_Public/blob/main/docs/schemas/plugin.schema.json) ·
Ausführlicher Guide: [Plugin Development Guide (v2)](https://github.com/Virus250188/Dominion_Public/blob/main/docs/plugin-development-v2.md)
