# PSP Console

A single-page dashboard for Penang Smart Parking (PSP) — check compounds by number plate for both
councils (MBPP & MBSP), look up and edit an account by phone number, and jump straight into the
back-office portal. Static HTML/CSS/JS, no build step, phone-first.

## Quick start

Open `index.html` in a browser, or host it on GitHub Pages (see *Deploy* below). No server, no login —
the page talks to the PSP APIs directly from the browser.

## What it does

### 🔍 Plate — compounds by number plate
- Looks up **MBPP and MPSP** together.
- Each compound: ref, date, code, offence, amount due (RM), status (Belum Selesai / Selesai (Bayar) / Batal).
- **Totals card**: MBPP outstanding, MPSP outstanding, ALL outstanding — RM + count each.
- Checkboxes, *Select all outstanding*, live "N selected · RM x.xx".
- **Batal selected…** → reason box (empty = invisible blank `ㅤ`, type your own, or tap a quick chip
  with the usual clerk phrases) + staff id (`PSPADM5` default, `14299` = the normal clerk).
- **👁** on a row → compound detail: **photos**, offender name/IC/address, vehicle, offence, location,
  officer, charge and payment tiers. That call takes ~15–20 s, so it is fetched lazily with a spinner.

### 👤 Account — by phone number
- Profile card with **DOB, age and gender calculated from the IC** (IC masked, tap 👁 to show),
  email, address, security question, verified flag.
- Wallet: back-office value + live mobile API value side by side (warns if they differ).
- Actions: Vehicles (list / add / remove), History (top-ups + charges), PIN test / reset,
  Force balance (add / subtract / exact, RM 200 cap, plain or with ledger line), Transfer,
  Drain to…, Security question, Verified / deletion check, Monthly pass list, Session snippet.

### 🛠 Tools
- Raw SQL runner (max 7 columns, payload ≤195 chars, live counter).
- Portal session snippet (copy/paste for `pspadmin.penang.my`).
- Create portal admin.

### One-click portal buttons — MBPP ↗ / MBSP ↗
Header buttons open a new tab **already logged in** to the back-office as an MBPP or MBSP admin
(role 99). The site hosts a copy of the portal app in `portal/` and writes the session into
`localStorage` before opening `portal/index.html#/home`.

## Files

```
index.html      page shell (Plate / Account / Tools tabs)
app.js          all logic (API calls, rendering, modals)
style.css       dark default theme + light toggle
portal/         copy of the back-office SPA (runtime.js, polyfills.js, styles.js, scripts.js,
                vendor.js, main.js, assets/) used for the one-click portal login
.nojekyll       tells GitHub Pages to serve the files as-is
```

## Deploy to GitHub Pages

1. Create a repo and put **these files at the repo root** (`index.html` at top level, `portal/` next to it).
2. Repo → **Settings → Pages → Deploy from a branch** → `main` / `/ (root)`.
3. Wait a minute, open `https://<user>.github.io/<repo>/` (add to home screen on the phone).

Paths are relative, so it also works from a sub-folder. `.nojekyll` keeps Pages from processing the
~24 MB portal bundle.

## Notes / limits

- All API keys inside are public (they ship in the Android app / portal JS). **Writes are real**:
  cancels, balance edits, transfers and vehicle changes hit live data.
- Not included: creating a monthly pass (3-step write) and `buyMonthlyPass3`; reverse of a cancel.
- The wallet figure in the PSP Park app only refreshes after the app is restarted.
- The one-click portal uses the hosted copy in `portal/` — opening `pspadmin.penang.my` itself is a
  different origin and stays logged out.
- Responsive mobile layout (tested at 390 px); wide tables scroll horizontally.
