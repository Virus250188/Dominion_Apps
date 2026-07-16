// OPTIONAL: Eigene Logik statt des No-Code "api"-Blocks.
//
// Aktivieren:
//   1. Diese Datei in "adapter.js" umbenennen
//   2. Den kompletten "api"-Block aus plugin.json ENTFERNEN
//      (ein Plugin hat immer genau EINE Datenquelle: api ODER adapter.js)
//
// Die Sandbox stellt bereit: fetch (abgesichert, mit Timeout), console,
// JSON, Math, Date, URL, URLSearchParams.
// NICHT verfügbar: require, process, fs, Buffer, WebCrypto, Timer.

exports.fetchStats = async function (config) {
  const res = await fetch(`${config.apiUrl}/api/status`, {
    headers: { Authorization: `Bearer ${config.apiKey}` },
  });
  if (!res.ok) throw new Error(`Dienst antwortet mit HTTP ${res.status}`);
  const data = await res.json();

  return {
    stats: [
      { key: "stat1", label: "Erster Wert", value: data.value1, icon: "activity" },
      { key: "stat2", label: "Zweiter Wert", value: data.value2, icon: "gauge" },
    ],
    // Optional: Werte für die deklarativen Widgets (widgetData.*-Bindings)
    widgetData: { value1: data.value1 },
  };
};

// Optional, aber empfohlen: eigener Verbindungstest fürs Config-Modal
exports.testConnection = async function (config) {
  await exports.fetchStats(config);
  return { ok: true, message: "Verbindung erfolgreich" };
};
