# Dominion Apps

Source code for **Community Apps** (Enhanced App plugins) for the
[Dominion Dashboard](https://github.com/Virus250188/Dominion_Public) — plugin **format v2**:
a plugin is just a `plugin.json` manifest plus an optional sandboxed `adapter.js`.
No TypeScript, no build step. Upload the ZIP and it's live immediately.

## Apps

| App | Description | Source | Download |
|-----|-------------|--------|----------|
| **Home Assistant** | Entity display with domain-grouped picker, custom labels, color-coded values | [`home-assistant/`](home-assistant/) | [App Catalog](https://github.com/Virus250188/Dominion_Public/tree/main/docs/apps/home-assistant) |
| **JDownloader** | MyJDownloader cloud — linkgrabber, speed, download list, full tile controls, notifications | [`jdownloader/`](jdownloader/) | [App Catalog](https://github.com/Virus250188/Dominion_Public/tree/main/docs/apps/jdownloader) |

More apps are in the works. Ready-to-install ZIPs live in the
[Dashboard App Catalog](https://github.com/Virus250188/Dominion_Public/tree/main/docs/apps).

## Structure

```
├── home-assistant/ App source (plugin.json + adapter.js + README)
├── jdownloader/    App source (plugin.json + adapter.js + README)
└── _template/      Starter template for new apps (format v2)
```

## Build Your Own

1. Start from [`_template/`](_template/) — a validated, minimal v2 manifest
2. For most services the No-Code `api` block is enough: endpoint + JSON-path mappings, zero code
3. Need login flows or calculations? Rename `adapter.example.js` to `adapter.js` (sandboxed, server-side)
4. ZIP the folder and upload via **Settings > Community Apps**

**Tooling:** the [Dominion MCP Server](https://github.com/Virus250188/Dominion_MCP) teaches
AI agents the full plugin contract — scaffold, validate against the dashboard's own rules,
preview widgets, and package the ZIP automatically.

**Docs:** [Plugin Development Guide (v2)](https://github.com/Virus250188/Dominion_Public/blob/main/docs/plugin-development-v2.md) ·
[Manifest JSON Schema](https://github.com/Virus250188/Dominion_Public/blob/main/docs/schemas/plugin.schema.json)

## Contributing

Built a plugin for a service you use? Open a **pull request** with your app folder
(same layout as `jdownloader/`) — or [request an app](https://github.com/Virus250188/Dominion_Public/issues/new?template=plugin_request.md)
in the dashboard repo.

## License

[MIT](LICENSE)
