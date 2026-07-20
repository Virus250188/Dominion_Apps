# Home Assistant — Dominion Enhanced App

Displays any Home Assistant entity on your Dominion dashboard — sensors, lights,
switches, climate, binary sensors and more — with an entity picker that reads
your instance and groups everything by domain, so you never type an entity ID
by hand.

## Requirements

- A Home Assistant instance with the REST API enabled (default)
- A **Long-Lived Access Token** — create one under *Profile > Security >
  Long-Lived Access Tokens*

## Setup

Settings > Community Apps > Upload → `home-assistant.zip`. When adding the
tile, the config modal asks for:

- **Home Assistant URL** — e.g. `http://192.168.1.100:8123`
- **Access Token** — the long-lived token, stored encrypted

After connecting, use the **Entity Picker** to select which entities show on
the tile — it calls `crawlEntities` under the hood, which groups every entity
in your instance by domain (Sensors, Lights, Switches, Climate, ...).

## Tiles

- **1x1**: up to 3 selected entities with color-coded values
- **2x1**: up to 6 selected entities with color-coded values

No custom widget — the sandbox plugin format only supports the declarative
widget toolkit, so both sizes render through the standard stats display.

## Behavior notes

- State labels and colors are computed per entity: on/off domains (light,
  switch, input_boolean, fan) map to An/Aus; binary sensors use their
  `device_class` for both the label pair (Offen/Geschlossen, Erkannt/Frei, ...)
  and the on-is-good-or-bad color call; numeric values color by unit
  (percent thresholds, °C/°F).
- `fetchStats` reads `config.selectedEntities` (written by the picker) or
  falls back to a plain comma-separated `entityIds` string
  (`sensor.foo:Custom Label, light.bar`).
- Everything runs through a single `GET /api/states` call per poll —
  no per-entity requests.

## Technical

Pure JS, no dependencies — plain `fetch` against the HA REST API
(`/api/states`, `/api/config`), same sandbox constraints as every v2 adapter
(no `require`/`process`/`fs`/`Buffer`).

Ported from the dashboard's original built-in Home Assistant plugin (pre-v2.3)
to the runtime plugin format — same logic, same feature set.
