# Plugin Template (format v2)

Starter for a new Dominion Enhanced App. A plugin is just a folder:

```
my-service/
  plugin.json    # REQUIRED — manifest: metadata, configFields, statOptions, api/widgets
  adapter.js     # OPTIONAL — custom logic, only when the No-Code api block isn't enough
  README.md      # OPTIONAL — docs for users
```

## Getting started

1. Copy and rename the folder (the `id` in `plugin.json` must match the purpose)
2. Adjust `plugin.json`: metadata, `configFields`, `statOptions`
3. Pick a data source — **exactly one**:
   - **No-Code**: `api` block (endpoint + JSON path mappings) — enough for most services
   - **adapter.js**: rename `adapter.example.js` and remove the `api` block (for login flows, multiple requests, calculations)
4. Pack the folder as a ZIP (the plugin folder must be the top level inside the ZIP)
5. Upload: **Settings > Community Apps**

## Validate without a dashboard

With the [Dominion MCP Server](https://github.com/Virus250188/Dominion_MCP) an AI
agent can validate the manifest against the original dashboard rules, preview
widgets, and build the upload ZIP.

Formal specification: [plugin.schema.json](https://github.com/Virus250188/Dominion_Public/blob/main/docs/schemas/plugin.schema.json) ·
Full guide: [Plugin Development Guide (v2)](https://github.com/Virus250188/Dominion_Public/blob/main/docs/plugin-development-v2.md)
