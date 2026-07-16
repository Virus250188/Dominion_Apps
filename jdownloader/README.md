# JDownloader — Dominion Enhanced App

Shows live on your Dominion dashboard what your JDownloader (e.g. on your NAS)
is doing — **and controls it straight from the tile**. The data connection runs
through the **MyJDownloader cloud**, no direct LAN access required.

## Requirements

- A free [MyJDownloader account](https://my.jdownloader.org) with your
  JDownloader connected to it
- Dominion Dashboard **v2.1 or newer** (Actions API for the control buttons)

## Setup

Settings > Community Apps > Upload → `jdownloader.zip`. When adding the tile,
the config modal asks for:

- **JDownloader URL**: your own web UI, e.g. `http://192.168.1.50:5800`.
  Opened when you click the tile. A default value makes no sense here because
  the address is different for everyone.
- **E-mail / Password**: the same credentials as on my.jdownloader.org.
  The password is stored encrypted and never sent to the browser.
- **Device name** (optional): e.g. your NAS. Empty = first device in the account

You never need to enter `api.jdownloader.org` anywhere — the cloud endpoint
is fixed in the adapter.

## Tiles

- **1x1**: linkgrabber count, download speed, active downloads
- **2x1**: values plus control buttons
- **2x2**: progress gauge, values, download list, full controls, status

## Controls

All actions run **server-side** — the browser only sends the action key.

| Button | Action |
|---|---|
| **Start** | Start downloads (only when stopped) |
| **Pause** | Pause downloads (only when running) |
| **Resume** | Resume from pause (only when paused) |
| **Stop** | Stop downloads (with confirmation) |
| **Grab** | Move linkgrabber packages to the download list and start |
| **Clear** | Discard the linkgrabber (with confirmation) |

## Notifications

Enable per tile: **Download finished** (on), **New links in linkgrabber** (on),
**Downloads idle** (off). Detection via state diff from the second poll onward.

## Technical

`adapter.js` implements the MyJDownloader handshake (SHA-256 secrets,
HMAC-signed GETs, AES-128-CBC device calls) entirely in pure JS, because the
sandbox provides neither WebCrypto nor Buffer/btoa/TextEncoder. The crypto is
verified against Node's `crypto`; handshake, stats, all actions, and the
notification diffs are tested end-to-end in a sandbox replica.

Device endpoints used: `/linkgrabberv2/queryPackages|moveToDownloadlist|clearList`,
`/downloadcontroller/getSpeedInBps|getCurrentState|start|pause|stop`,
`/downloadsV2/queryPackages`.

**Stateless:** the sandbox has no persistent memory, the adapter logs in on
every poll. Keep the poll interval moderate (otherwise MyJDownloader throttles
with 429 — the adapter reports this clearly).

Unofficial, based on the publicly documented MyJDownloader API.
Not an AppWork/JDownloader product.
