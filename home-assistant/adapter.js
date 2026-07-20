// Home Assistant Adapter — v2-Port des urspruenglichen eingebauten Plugins.
// Zeigt konfigurierte Entities (Sensoren, Lichter, Schalter, Klima, ...) an.
// Entity-Auswahl laeuft ueber den generischen Crawler-Picker in der Tile-
// Konfiguration (exports.crawlEntities) — keine eigene UI noetig.
//
// Sandbox: fetch (abgesichert, 10s Timeout), console, JSON, Math, Date, URL,
// URLSearchParams. KEIN require/process/fs/Buffer/Timer.

var DOMAIN_LABELS = {
  sensor: "Sensoren",
  binary_sensor: "Binäre Sensoren",
  light: "Lichter",
  switch: "Schalter",
  climate: "Klima",
  media_player: "Mediaplayer",
  weather: "Wetter",
  camera: "Kameras",
  device_tracker: "Geräte-Tracker",
  automation: "Automatisierungen",
  person: "Personen",
  input_boolean: "Eingabe-Schalter",
  input_number: "Eingabe-Zahl",
  cover: "Rollläden",
  fan: "Ventilatoren",
  lock: "Schlösser",
  alarm_control_panel: "Alarm",
  sun: "Sonne",
  zone: "Zonen",
  script: "Skripte",
  scene: "Szenen",
  group: "Gruppen",
  vacuum: "Saugroboter",
  water_heater: "Warmwasser",
  humidifier: "Luftbefeuchter",
};

var DOMAIN_ICONS = {
  sensor: "activity",
  binary_sensor: "toggle-left",
  light: "lightbulb",
  switch: "power",
  climate: "thermometer",
  media_player: "play",
  weather: "cloud",
  camera: "camera",
  device_tracker: "map-pin",
  automation: "zap",
  person: "user",
  input_boolean: "toggle-right",
  input_number: "hash",
  cover: "arrow-up-down",
  fan: "fan",
  lock: "lock",
  alarm_control_panel: "shield-alert",
  sun: "sun",
  zone: "map",
  script: "file-code",
  scene: "palette",
  group: "users",
  vacuum: "bot",
  water_heater: "droplets",
  humidifier: "cloud-drizzle",
};

var BINARY_LABELS = {
  door: { on: "Offen", off: "Geschlossen" },
  window: { on: "Offen", off: "Geschlossen" },
  garage_door: { on: "Offen", off: "Geschlossen" },
  opening: { on: "Offen", off: "Geschlossen" },
  lock: { on: "Offen", off: "Verriegelt" },
  motion: { on: "Erkannt", off: "Frei" },
  occupancy: { on: "Belegt", off: "Frei" },
  presence: { on: "Anwesend", off: "Abwesend" },
  vibration: { on: "Erkannt", off: "Frei" },
  smoke: { on: "Erkannt", off: "Frei" },
  gas: { on: "Erkannt", off: "Frei" },
  moisture: { on: "Nass", off: "Trocken" },
  connectivity: { on: "Verbunden", off: "Getrennt" },
  battery: { on: "Niedrig", off: "Normal" },
  plug: { on: "Eingesteckt", off: "Ausgesteckt" },
  power: { on: "An", off: "Aus" },
  running: { on: "Läuft", off: "Gestoppt" },
  problem: { on: "Problem", off: "OK" },
  safety: { on: "Unsicher", off: "Sicher" },
  update: { on: "Verfügbar", off: "Aktuell" },
};

var ON_OFF_DOMAINS = { light: 1, switch: 1, input_boolean: 1, fan: 1 };
var POSITIVE_ON = { connectivity: 1, plug: 1, power: 1, running: 1 };

function baseUrl(config) {
  return String(config.apiUrl || "").replace(/\/+$/, "");
}

function authHeaders(config) {
  return { Authorization: "Bearer " + String(config.apiKey || "") };
}

/** Parst Entity-Konfiguration aus dem Crawler-Picker (Array von {id,label}) oder Text ("entity_id:Label, ..."). */
function parseEntityConfig(input) {
  if (Array.isArray(input)) {
    return input
      .map(function (e) {
        if (e && typeof e === "object" && "id" in e) {
          return { id: String(e.id), customLabel: e.label ? String(e.label) : undefined };
        }
        return { id: String(e) };
      })
      .filter(function (e) {
        return e.id;
      });
  }
  if (typeof input === "string") {
    try {
      var parsed = JSON.parse(input);
      if (Array.isArray(parsed)) return parseEntityConfig(parsed);
    } catch (e) {
      // kein JSON — Komma-getrennte Liste
    }
    return input
      .split(",")
      .map(function (s) {
        return s.trim();
      })
      .filter(Boolean)
      .map(function (entry) {
        var idx = entry.indexOf(":");
        if (idx > 0) {
          return { id: entry.slice(0, idx).trim(), customLabel: entry.slice(idx + 1).trim() };
        }
        return { id: entry };
      });
  }
  return [];
}

function formatEntityState(entity) {
  var state = entity.state;
  var attributes = entity.attributes || {};
  var domain = entity.entity_id.split(".")[0];

  if (state === "unavailable") return "Nicht verfügbar";
  if (state === "unknown") return "Unbekannt";

  if (domain === "binary_sensor") {
    var dc = String(attributes.device_class || "");
    var labels = BINARY_LABELS[dc] || { on: "An", off: "Aus" };
    return state === "on" ? labels.on : labels.off;
  }

  if (ON_OFF_DOMAINS[domain]) {
    return state === "on" ? "An" : "Aus";
  }

  var unit = attributes.unit_of_measurement;
  if (unit) return state + " " + unit;

  return state;
}

/** Bildet eine HA-Entity auf ein StatItem { label, value, unit, color } ab. */
function mapEntityToStat(entity) {
  var state = entity.state;
  var attributes = entity.attributes || {};
  var entity_id = entity.entity_id;
  var domain = entity_id.split(".")[0];
  var label = attributes.friendly_name || entity_id;

  if (state === "unavailable" || state === "unknown") {
    return { label: label, value: "N/A", color: "red" };
  }

  if (domain === "binary_sensor") {
    var dc = String(attributes.device_class || "");
    var labels = BINARY_LABELS[dc] || { on: "An", off: "Aus" };
    var displayValue = state === "on" ? labels.on : labels.off;
    var color;
    if (state === "on") {
      color = POSITIVE_ON[dc] ? "green" : "red";
    } else {
      color = POSITIVE_ON[dc] ? undefined : "green";
    }
    return { label: label, value: displayValue, color: color };
  }

  if (ON_OFF_DOMAINS[domain]) {
    return {
      label: label,
      value: state === "on" ? "An" : "Aus",
      color: state === "on" ? "green" : undefined,
    };
  }

  var unit = attributes.unit_of_measurement;
  var numValue = parseFloat(state);

  if (!isNaN(numValue) && unit) {
    var c;
    if (unit === "%") {
      if (numValue > 85) c = "red";
      else if (numValue > 70) c = "yellow";
      else c = "green";
    } else if (unit === "°C" || unit === "°F") {
      c = "blue";
    }
    return { label: label, value: numValue, unit: unit, color: c };
  }

  if (!isNaN(numValue)) {
    var dcNum = String(attributes.device_class || "");
    var cNum;
    if (dcNum === "duration" || entity_id.indexOf("tage") >= 0 || entity_id.indexOf("days") >= 0) {
      if (numValue <= 0) cNum = "red";
      else if (numValue <= 3) cNum = "yellow";
      else cNum = "green";
    }
    return { label: label, value: numValue, color: cNum };
  }

  return { label: label, value: state };
}

exports.fetchStats = async function (config) {
  var entityConfig = parseEntityConfig(config.selectedEntities);
  if (entityConfig.length === 0) entityConfig = parseEntityConfig(config.entityIds);
  if (entityConfig.length === 0) {
    return {
      status: "ok",
      items: [{ label: "Hinweis", value: "Keine Entities konfiguriert", color: "yellow" }],
    };
  }

  var customLabels = {};
  for (var i = 0; i < entityConfig.length; i++) {
    if (entityConfig[i].customLabel) customLabels[entityConfig[i].id] = entityConfig[i].customLabel;
  }
  var entityIds = entityConfig.map(function (e) {
    return e.id;
  });

  var res = await fetch(baseUrl(config) + "/api/states", { headers: authHeaders(config) });
  if (!res.ok) {
    return {
      status: "error",
      items: [{ label: "Fehler", value: "HTTP " + res.status, color: "red" }],
      error: "HTTP " + res.status,
    };
  }

  var allStates = await res.json();
  var stateMap = {};
  for (var j = 0; j < allStates.length; j++) stateMap[allStates[j].entity_id] = allStates[j];

  var items = [];
  for (var k = 0; k < entityIds.length; k++) {
    var entity = stateMap[entityIds[k]];
    if (!entity) continue;
    var displayName = customLabels[entityIds[k]] || (entity.attributes && entity.attributes.friendly_name) || entityIds[k];
    var stat = mapEntityToStat(entity);
    items.push({ label: displayName, value: stat.value, unit: stat.unit, color: stat.color });
  }

  return { status: "ok", items: items };
};

exports.testConnection = async function (config) {
  try {
    var res = await fetch(baseUrl(config) + "/api/config", { headers: authHeaders(config) });
    if (res.ok) {
      var data = await res.json();
      return { ok: true, message: "Verbunden mit " + (data.location_name || "Home Assistant") };
    }
    if (res.status === 401) {
      return { ok: false, message: "Zugriff verweigert — Access Token prüfen" };
    }
    return { ok: false, message: "HTTP " + res.status + ": " + res.statusText };
  } catch (err) {
    return { ok: false, message: err.message };
  }
};

exports.crawlEntities = async function (config) {
  var res = await fetch(baseUrl(config) + "/api/states", { headers: authHeaders(config) });
  if (!res.ok) {
    throw new Error("HTTP " + res.status + ": " + res.statusText);
  }
  var states = await res.json();

  var domainMap = {};
  var domainOrder = [];
  for (var i = 0; i < states.length; i++) {
    var entity = states[i];
    var domain = entity.entity_id.split(".")[0];
    if (!domainMap[domain]) {
      domainMap[domain] = {
        domain: domain,
        label: DOMAIN_LABELS[domain] || domain,
        icon: DOMAIN_ICONS[domain] || "circle-dot",
        entities: [],
      };
      domainOrder.push(domain);
    }
    domainMap[domain].entities.push({
      id: entity.entity_id,
      name: (entity.attributes && entity.attributes.friendly_name) || entity.entity_id,
      state: formatEntityState(entity),
    });
  }

  var groups = domainOrder.map(function (d) {
    return domainMap[d];
  });
  groups.sort(function (a, b) {
    return a.label.localeCompare(b.label);
  });
  for (var g = 0; g < groups.length; g++) {
    groups[g].entities.sort(function (a, b) {
      return a.name.localeCompare(b.name);
    });
  }

  return { groups: groups };
};
