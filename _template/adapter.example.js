// OPTIONAL: Custom logic instead of the No-Code "api" block.
//
// To activate:
//   1. Rename this file to "adapter.js"
//   2. REMOVE the entire "api" block from plugin.json
//      (a plugin always has exactly ONE data source: api OR adapter.js)
//
// The sandbox provides: fetch (guarded, with timeout), console,
// JSON, Math, Date, URL, URLSearchParams.
// NOT available: require, process, fs, Buffer, WebCrypto, timers.

exports.fetchStats = async function (config) {
  const res = await fetch(`${config.apiUrl}/api/status`, {
    headers: { Authorization: `Bearer ${config.apiKey}` },
  });
  if (!res.ok) throw new Error(`Service responded with HTTP ${res.status}`);
  const data = await res.json();

  return {
    stats: [
      { key: "stat1", label: "First value", value: data.value1, icon: "activity" },
      { key: "stat2", label: "Second value", value: data.value2, icon: "gauge" },
    ],
    // Optional: values for the declarative widgets (widgetData.* bindings)
    widgetData: { value1: data.value1 },
  };
};

// Optional but recommended: custom connection test for the config modal
exports.testConnection = async function (config) {
  await exports.fetchStats(config);
  return { ok: true, message: "Connection successful" };
};
