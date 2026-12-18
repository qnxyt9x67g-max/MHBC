# MHBC App

Private community app for members of **Maxwell Hill Baptist Church**, Beckley, WV.
Installed as a Progressive Web App (PWA) on iOS, Android, Mac, and PC.

## What It Does

Members join one or more **C.A.R.E. Groups** (small groups). Tapping a group opens a
simple screen with a link to that group's private Facebook Group and a link to that group's Praises & Prayer Requests sheet. The app also
has a live-service badge, Bible reader, giving links, general church info, and an AI sermon archive search tool called the 'Killen'ator.

**Rooms:** C101 · Narthex · Fellowship Hall 1st Floor · Fellowship Hall 2nd Floor · Music Room

## Architecture

C.A.R.E. Group chat is handled by Facebook Groups.

The one exception is **Ask “Ken”** (Pastor Ken ‘Killen’ator), the AI sermon-search chat. It talks to a small
separate Cloudflare Worker (not stored in this repo; see `ASK_KEN_URL` near the bottom of `app.js`). The Worker
searches the sermon transcripts, asks Google Gemini, and fetches Bible text from the Free Use Bible API.
If the Worker is ever down, only that one page is affected.

`app.js` handles page navigation, the Ask “Ken” chat page, the Bible reader, the install QR code, the
live-service badge (a plain day/time check, no server involved), and opening the right
external link (Facebook group, prayer sheet, YouTube, giving portal, etc.) for whatever
was tapped.

### Canceling a service (snow day, etc.)

Near the top of `app.js` there's a manual override flag:

```js
var LIVE_SERVICE_ENABLED = true;
```

If a service is canceled, edit this file in GitHub and change it to `false`. That
stops the "live now" badge/pulse from showing during the normal service window, no
matter what the day/time schedule says. Change it back to `true` once services
resume as normal.

### Going live for an unscheduled service (special event, funeral, etc.)

Right below that is a second manual override flag:

```js
var UNSCHEDULED_LIVE_SERVICE = false;
```

For a live service that isn't on the normal Sun/Wed schedule, edit this file in
GitHub and change it to `true`. That turns on the "live now" badge/pulse
immediately, no matter what the day/time schedule says (and regardless of
`LIVE_SERVICE_ENABLED`). It does not turn itself off — change it back to `false`
as soon as that service ends.

### Watch & Listen page (podcast links)

YouTube Music and Apple Podcasts are single buttons that open one combined link.
Spotify, Amazon Music, TuneIn, and iHeartRadio each have separate Sunday/Wednesday links, so
tapping them opens a small picker sheet. All 10 URLs live in the `PODCAST_LINKS` table
near the top of `app.js` — edit them there if a show link ever changes.

`sw.js` is a minimal service worker that caches the app shell (HTML/CSS/JS/manifest)
for offline/fast reloads. It no longer does anything database- or push-notification-related.

## Files

| File            | Purpose                                 |
| --------------- | --------------------------------------- |
| `index.html`    | Main app shell                          |
| `app.js`        | All client logic                        |
| `styles.css`    | All styling                             |
| `sw.js`         | Service worker (app-shell caching only) |
| `manifest.json` | PWA configuration                       |
