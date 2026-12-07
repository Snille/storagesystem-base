# Current status

Reviewed 2026-12-07 against source and live production. Version **0.39.0** is
published and deployed to Portainer, with ordinary semantic search enabled.
VERSION owns the source version; TODO contains outstanding work. History preserves
release evidence and Deployment describes update/backup/rollback procedures.

## Latest verification (0.39.0)

Layout and verifier warm-up release. LAN and public health 0.39.0; live audit pass (166
boxes, 275 sessions, 361 photos, 166 places). The served page has AI assistance in the
Settings menu and the totals row under the overview. "Små skruvar" answers with Miniskruvar
(G, Hylla 4, 3A) in 1.3 s; qwen3-vl and bge-m3 are both loaded on Ollama01. Before the fix
the same search waited 15.5 s and answered no supported match, because the unloaded model
needs about 42 s to load and each timeout aborted the load. The background warm-up after a
timeout has not yet run in production. Management refuses an unknown host (403); public
search without a key answers 401. `verify-container.ps1` and an audit of a private
pre-update copy pass. Image built from `git archive 5fda5d9` for linux/amd64, tags
`0.39.0` and `latest`, digest
`sha256:87232b0dbfbe28512628f6341a27cecf5736b6769a77d93625837c7a589eadcb`. Only
`STORAGE_IMAGE` changed in stack 13 (Portainer 2.45.4). Pre-update backup kept privately
under `release-0.39.0-20261207`.

## Previous verification (0.38.0)

Read-aloud and Settings release. LAN and public health 0.38.0; live audit pass (166 boxes,
275 sessions, 361 photos, 166 places). The served page has the Settings menu, the
**Search now** button and the Read aloud page. `GET /api/manage/speech` lists 16 voices and
`speed` 1; `PUT /api/manage/speech/settings` refuses speed 3 (400); a browser speech request
returned a WAV. Management refuses an unknown host (403); public search without a key
answers 401. `verify-container.ps1` and an audit of a private pre-update copy pass. Image
built from `git archive ee69a2f` for linux/amd64, tags `0.38.0` and `latest`, digest
`sha256:4a43ec20933749ee2d47ce93e7611436858952e5da1bec5951452bb842940356`. Only
`STORAGE_IMAGE` changed in stack 13 (Portainer 2.45.4). Pre-update backup kept privately
under `release-0.38.0-20261207`. Search on Enter and a changed speed have not yet been
heard in the workshop.

## Previous verification (0.37.0)

Remove-from-album release. LAN and public health 0.37.0; live audit pass (166 boxes,
273 sessions, 357 photos, 166 places). `POST /api/manage/album/remove` answers 400 to an
empty body; management refuses an unknown host (403). The production Immich key
(SECRET_REF `lagersystem/secrets.env :: IMMICH_API_KEY`, MATCH against the runtime key)
now has `albumAsset.delete`: a removal probe with a random photo id answered 200 with
`not_found`, so nothing changed in Immich. `verify-container.ps1` and an audit of a private
pre-update copy pass. Image built from `git archive a0f1037` for linux/amd64, tags
`0.37.0` and `latest`, digest
`sha256:29650c2acc5d8d11d7f5ceeda80642654b6cb1893614ca6a2329350bac9c4de6`. Only
`STORAGE_IMAGE` changed in stack 13 (Portainer 2.45.4). Pre-update backup kept privately
under `release-0.37.0-20261206`. Erik pressed the button on a real unused photo in production on
2026-12-06, and it left the album.

## Previous verification (0.36.0)

WebUI Kit release (look only; no API or data change). LAN and public health 0.36.0; live
audit pass (166 boxes, 263 sessions, 337 photos, 166 places). The live page loads
`/kit/snille.css`, `/kit/snille-theme.js` and `/kit/icons.js`; the kit stylesheet, icon
sprite, Inter font and `favicon.svg` are served with their types. Public search works with
the HA key and refuses a wrong key (401); management refuses an unknown host (403); MCP lists
its 5 tools. `verify-container.ps1` and an audit of a private pre-update copy pass. Image built
from `git archive 92b69ad` for linux/amd64, tags `0.36.0` and `latest`, digest
`sha256:24759f689daa6bb2c6f813e3bdc95160d087e08686b6cab36b892fbebf07f5dc`. Only
`STORAGE_IMAGE` changed in stack 13 (Portainer 2.45.4). Pre-update backup kept privately
under `release-0.36.0-20261201`. The live page has not been looked at in a browser after
the update; the local fixture was checked in dark and light themes.

## Previous verification (0.35.0)

Pointer tour and web choices release. LAN health 0.35.0; live audit pass (166 boxes,
263 sessions, 337 photos, 166 places); pointer link available (166 taught places). Live web
search "propellrar" keeps `decision: clarify` and lists the 3 kinds with their places
(`choicesListed: true`). Pointer Service stack 15 updated to 0.4.0 (`GET /api/info` shows the
tour 3 s / 2 rounds; only the two tour variables and its Compose file changed). Node-RED tab
"Pointer Service": the function now sends `location_ids` as `targets`, falling back to
`location_id`; other flows unchanged. `verify-container.ps1` and an audit of a private
pre-update copy pass. Image built from `35b3a6b`, id
`sha256:db26a4da9359ddf3af98939b3c37a0dd73f2e87c30cee3ab4fb2b6900452c5db`. Only
`STORAGE_IMAGE` changed in stack 13. Pre-update backup kept privately under
`release-0.35.0-20261130`. storagesystem-ha 1.0.9 installed by the owner and HA restarted;
`update.storage_system_update` reports v1.0.9 and the loaded `result.py` builds `location_ids`;
no integration errors in the HA log. A voice answer with two places (laser tour on the wall)
is left for the owner to watch.

## Previous verification (0.34.1)

Layout-only release (point button in front of the place text). LAN/public health 0.34.1;
live audit pass (166 boxes, 263 sessions, 337 photos, 166 places); the served stylesheet has
the new button position; pointer link available; default voice `katarina-ewerlof` kept.
`verify-container.ps1` and an audit of a private pre-update copy pass. Image built from
`16ce41a`, digest `sha256:18765b310a19e3b78d6e6d2481c7aa6f68e6b4c5dd003aaab069ad865f4e4a40`.
Only `STORAGE_IMAGE` and the Compose file changed in stack 13. Pre-update backup kept
privately under `release-0.34.1-20261129`.

## Previous verification (0.34.0)

Voice picker release. LAN/public health 0.34.0; live audit pass (166 boxes, 262 sessions,
335 photos, 166 places). `GET /api/manage/speech` lists the 11 voices of wyoming-tts-serve;
a WAV with `stefan-sauk` came back in about 1.1 s and an unlisted voice is refused (400).
The "propellrar" / "fem tum" follow-up still answers the 5-inch box; MCP lists its tools.
`verify-container.ps1` and an audit of a private pre-update copy pass. Image
`mrsnille/storagesystem-base:0.34.0` / `:latest`, built from `5077b61`, digest
`sha256:c6775f8953043fab542e8d216349b46e32d6a78dbf55dc5860483b7f1f20e4cd`. Only
`STORAGE_IMAGE` and the Compose file changed in stack 13. Pre-update backup kept privately
under `release-0.34.0-20261129`.

## Previous verification (0.33.1)

| Check | Result |
| --- | --- |
| LAN/public health | 0.33.1 on LAN, verkstad.snille.net and hylla.snille.net |
| Audit | Pass on a private pre-update copy and live: 166 boxes, 262 sessions, 335 photos, 166 places |
| Container check | `verify-container.ps1` passes for 0.33.0 and 0.33.1 |
| Follow-up (public `/ask`, test conversation id) | "propellrar" lists 7, 3 and 5 tum; "Samtidigt" repeats the question; "fem tum" answers the 5-inch box; "skruvar" then "trä" answers Träskruvar |
| Read-aloud | `TTS_WYOMING_URL=tcp://10.0.0.48:10200` in stack 13; browser WAV in about 1 s. HA players are off (no `HA_URL`/`HA_TOKEN`/`HA_TTS_ENTITY`) |
| Guards, MCP, pointer | Wrong public key 401; MCP lists its five tools; pointer link available |
| Satellite | `workshop-voice-agent` 1.9.0 flashed over the air; HA reports 1.9.0 and the satellite is idle |

Image `mrsnille/storagesystem-base:0.33.1` / `:latest`, built from `f5c649a`, digest
`sha256:9f11dd64d3769bbc5ae5f052ea094523330d41fd7df0ae819e7041105323515f`. 0.33.0
(`7715bfb`, `sha256:608224fa950a00394784d0440b3e5033cf8356bcfb4143fe1d1502f9f3934f91`) ran
briefly; its live check found the "fem tum" fault fixed in 0.33.1. Stack 13 got the new
Compose file, `STORAGE_IMAGE` and `TTS_WYOMING_URL`; other values kept. Pre-update backups
kept privately under `release-0.33.0-20261129` and `release-0.33.1-20261129`. Not yet
checked by the owner: a spoken follow-up, cancel by button, and read-aloud heard in a browser.

## Previous verification (0.32.1)

CSS-only release (point button moved left). LAN/public health 0.32.1, audit pass (166 boxes),
pointer link 58 taught places. Image built from `cc1064f`, digest
`sha256:cc0d0a1a63657fc30bab0d60249c0ef7213835b0a3120ff3e8fca0d164af1144`. Only `STORAGE_IMAGE`
changed in stack 13. Pre-update backup kept privately under `release-0.32.1-20261129`.

## Previous verification (0.32.0)

| Check | Result |
| --- | --- |
| LAN/public health | 0.32.0 on LAN, verkstad.snille.net and hylla.snille.net |
| Main audit | Pass before and after: schema 4; 166 boxes, 262 sessions, 335 photo references, 166 positions |
| Private data copy | New image audits a pre-update production copy without errors |
| Pointer link | `GET /api/manage/pointer`: enabled, available, 58 taught places |
| Automated checks | All 130 tests pass; isolated container check passes |

Image `mrsnille/storagesystem-base:0.32.0` / `:latest`, built from `dceff86`, digest
`sha256:c02b91ced7f4cfdb7eaf2caca9603c6013390967ba82fd5cc27d38d6952c2d15`. Stack 13 got
the 0.32.0 Compose file, `STORAGE_IMAGE` and `POINTER_SERVICE_URL`; other values kept.
Pre-update backup kept privately under `release-0.32.0-20261129`. A real laser move from
the web page is not yet confirmed by the owner.

## Previous verification (0.31.0)

| Check | Result |
| --- | --- |
| LAN/public health | 0.31.0 on LAN, verkstad.snille.net and hylla.snille.net |
| Main audit | Pass before and after: schema 4; 166 boxes, 256 sessions, 320 photo references, 166 positions |
| Private data copy | New image audits a pre-update production copy without errors |
| No-match answer | Live: `Jag hittar ingen säker träff för "zyxwvutsqr" i inventeringen.` |
| Public guards | Wrong key 401; `conversationId` over 200 characters 400 |
| Automated checks | All 127 tests pass; isolated container check passes |
| Satellite | `workshop-voice-agent` 1.8.0 flashed; storagesystem-ha 1.0.8 released (HACS update pending) |

Image `mrsnille/storagesystem-base:0.31.0` / `:latest`, linux/amd64, built from
`8fdd49c`, digest `sha256:4e8526cec2a9c8a76cef3bc331ab63384cbcd22de9419079a0ab2ca0a3439a60`.
Only `STORAGE_IMAGE` changed in stack 13. Pre/post backups are kept privately under
`release-0.31.0-20261030`. The spoken follow-up reply is not yet accepted on the real
satellite.

## Previous verification (0.30.0)

| Check | Result |
| --- | --- |
| LAN/public health | 0.30.0 on LAN, verkstad.snille.net and hylla.snille.net |
| Main audit | Pass, schema 4; 166 boxes, 256 sessions, 320 historical photo references, 166 registered positions |
| Shared semantic index | 166/166 current vectors, cache audit passes |
| Owner cases | 14/14 on web, REST, ask and MCP: 56 live checks |
| Absence/clarification | Both absent objects refused; exact saved cable question and three intended candidate locations |
| Model-only smoke | English knee-pad query verified at the right place (1327 ms); thermal-camera substitution refused (1756 ms) |
| Automated checks | npm run check and all 126 tests pass; same 126 pass in pinned Node 24.14 image build |
| Actual HA client | HTTP search/ask/box, auth classification and result mapping pass against isolated server |
| Image/container | Non-root persistence, restart, audit, backup/fresh restore and MCP pass |
| Data preservation | Six inventory/media/old-journal tables and every non-search settings row have unchanged hashes |
| Public guards/media | Missing read key 401; unlisted Host 403; signed WebP thumbnail 200; box-label preview printable |

The release image is `mrsnille/storagesystem-base:0.30.0` / `:latest`, linux/amd64,
built from `08dc1645894057f5cba5a3595c140d4e0345fa04`, digest
`sha256:6f781b1b039a733daa6fa0bae5ad8eff9faf10fe034d4d308ca2aba85270a494`.
Portainer stack 13, endpoint 2 retained Compose and the other seven environment
values. Only searchWorkspace settings changed: five old rules preserved, one
network trigger updated and four new rules (ten total). No inventory writes.
Pre/post backups and reports remain private in the canonical backup directory.
These are scoped owner/configuration checks, not general unseen accuracy claims.

## Search behavior

Browser, REST/HA and MCP use the same supported selections and short deterministic
location answers. Single words work; owner rules may select one preferred box,
return two places, accept alternatives or ask a short saved clarification.
BGE-M3 (`bge-m3:cpu4`, native digest pinned) retrieves candidates on Ollama01;
Qwen `qwen3-vl:8b-instruct-16k` verifies semantic-only identity within 15 s.
Direct current evidence bypasses identity inference. Scores alone never authorize
an answer; missing/stale/busy/unavailable embeddings use current text/rules.
Reanalysis updates the separate current-content/session-bound cache automatically.
Old descriptions cannot keep authorizing answers. Exact filename lookup still
locates the current box, including references retained from older sessions.

Semantic mode is separately switchable under Search & answers → Embedding model.
Turning it off restores lexical selection and the legacy AI-phrasing path. Image
analysis continues to use the saved Luna/OmniRoute connection with Ollama fallback.
The shared SQLite search log records final answers and historical match snapshots.

## Available application and operations

Inventory/manual and AI-assisted sessions, album workflow, current/history photos,
occupancy guards, storage map/unit photos, panorama points, English/Swedish UI,
appearance/security, validated import/export and SQLite backup/restore remain
available. Printing is handled by the separate label-service. Immich is live-tested;
PhotoPrism is fixture-tested only. IDs and existing HA/public credentials are preserved.

The app runs at 10.0.0.25:3210 with volume storagesystem_app-data; public names route
through the existing proxy. Management is open on the trusted LAN with external
Authelia; public API/MCP authentication stays independent. The old installation
(CT 103, `hyllsystem-live`) was removed by the owner on 2026-11-15 after a final
Proxmox backup; it had no inventory edits after cutover. There is no old-app rollback.

## Next

- Test real button/Whisper/Piper/speaker behavior using the new supported answers.
- Accept the clarification reply on the real satellite after the HACS update to
  storagesystem-ha 1.0.8: the app keeps the question per device for 120 s and
  satellite firmware 1.8.0 listens again after a spoken question.
- Continue fresh acceptance after reanalysis; the frozen cases are regression data.
- Verify external authentication, automatic backup schedule/retention and physical
  location/unit printing separately. See TODO for compatibility/optional work.

## Next-session handover (2026-10-30)

Erik plans hands-on workshop testing before continuing. Start with his results,
then inspect Search & answers → Search log, filtering API / Home Assistant and
the relevant search text/time. The journal contains received STT text, not audio
or intended speech. Separate a mishearing from retrieval, selection and spoken
output problems. Preserve the raw query; automatic STT repair remains deferred.

The saved cable clarification is deliberately different from the two-place
network-cable answer. A later yes/no reply has no retained question context yet.
If implementing that next, inspect the actual HA conversation/API reference first;
bound lifetime and device/conversation isolation, and retain button activation for
each reply. Do not turn a bare yes/no into an inventory lookup or a global alias.

Reanalysis should use ordinary reviewed session saves. The index follows current
sessions/content automatically; do not change identifiers, manually rewrite vectors
or reuse retired descriptions. The ten owner rules remain editable settings, not
hardcoded destinations. Keep the original frozen cases as regression evidence;
record a new snapshot/expected result when legitimate inventory changes invalidate
an old expectation. Read/write private JSON explicitly as UTF-8.

Private inputs/reports are in the canonical secret store under
`storagesystem-base/database-backups/owner-search-20261029T225316Z`:
`questions-v2.json` (14 cases), `release-config.json` (redacted ten-rule input),
`release-acceptance/report.json` and supplementary reports. Deployment snapshots,
stack records, check/build/push logs and live/data-preservation reports are under
`release-0.30.0-20261030`. Backups contain credentials; keep these outside Git.

The local UI test process and one-off Docker containers are stopped. Automatic
approval review refused recursive removal of the owned local build/test folders;
the ignored `data/ha-client-check/.venv` and temporary build tree were preserved.
`data/release-0.30.0-build.json` records the build path. The test Python can be reused
for the real HA client check if still present. Active unrelated Docker containers,
named volumes, rollback images and private evidence were preserved. Cleanup is
optional and must not block workshop testing or trigger production changes.

Behavioral rollback is the ordinary-semantic switch. An image-only downgrade is
not an audited rollback because older validators do not understand the new saved
configuration and semantic journal source. Preserve/reconcile data before restoring
an older compatible backup/image pair.
