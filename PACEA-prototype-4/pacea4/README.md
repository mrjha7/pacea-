# PACEA – Prototype 4

A calm, evidence-informed mental-wellbeing platform: guided calming tools, a source-cited self-check, early-career doctors with booking and a demo QR payment, a safety-first moderated community, and a learn library built from WHO / NICE / NIMH / APA material.

**Zero dependencies.** Node.js ≥ 22.5 only (uses built-in `node:sqlite`, `node:http`, `node:crypto`).

## Run
```bash
npm start            # http://localhost:3000
npm test             # 77 end-to-end API checks on a temporary database
```
First start creates `data/pacea.db` and seeds demo content.

| Env var | Default | Purpose |
|---|---|---|
| `PORT` / `HOST` | 3000 / 0.0.0.0 | listen address |
| `PACEA_DEMO` | on | demo mode (demo accounts, simulated community members, demo payments) |
| `PACEA_ADMIN_EMAIL` / `PACEA_ADMIN_PASSWORD` | demo moderator | set both for a real moderator |
| `PACEA_SECURE_COOKIES` | off | set `1` behind HTTPS |
| `PACEA_DATA_DIR` | `./data` | database location |

## Demo accounts
| Role | Email | Password |
|---|---|---|
| Patient | demo.patient@pacea.demo | Demo#Patient1 |
| Doctor (owns PD-2003) | demo.doctor@pacea.demo | Demo#Doctor1 |
| Moderator | moderator@pacea.demo | Moderator#2026 |

## What is in it
- **Calm (7 techniques):** slow breathing, 5-4-3-2-1 grounding, progressive muscle relaxation, body scan, thought reframe, tiny wins (behavioural activation), self-compassion break; generated ambient sound (rain/ocean/wind); private mood journal.
- **Self-check (8 questions):** Always / Sometimes / Rarely / Never / Maybe / Prefer not to say. Adapted from PHQ-2, GAD-2, PHQ-9 item 9, plus stress and sleep items. Returns the likely pattern, confidence, non-medicine treatments with evidence notes, a safety flag, source list and disclaimer. **No medicines are suggested.**
- **Doctors (8):** 2 male + 2 female interns (PD-1001…1004), 2 male + 2 female doctors with 2 years' experience (PD-2001…2004). Booking: slot hold, emergency contact (guardian check under 18), **demo UPI QR shown with the doctor ID**, receipt, calendar file, reviews.
- **Community:** hobby communities with channels, reactions, events; simulated "demo member" personas reply conversationally (typing indicator); crisis language drops the persona and shows helplines.
- **Learn:** 11 conditions, therapies, myths vs facts, red flags, with WHO/NICE/NIMH/APA sources.
- **Portals:** doctor application with document upload → moderator review; doctor schedule/bookings; audit-logged emergency-contact access visible to the patient.
- **Privacy/safety:** quick-exit, "Need help now" helplines modal, data export and account deletion, English + Nepali UI.

## Architecture
`server/` – http server, SQLite, scrypt passwords, httpOnly session cookies, CSRF header + Origin check, rate limits, CSP and security headers. `public/` – vanilla ES-module SPA (hash router). `server/content/` – all clinical content with a source registry (`sources.js`); every claim cites a source key.

## Design rationale ("Still Waters")
Low-saturation sage/teal, mist blue, lavender and sand; deep-slate text (never pure black); generous spacing; slow motion. Colour affect research (Valdez & Mehrabian 1994) links lower saturation and cool hues with calmer responses. Lora (headings) + Nunito (body), with a Devanagari fallback. Light and dark themes.

## Content verification (December 2026)
Statistics were re-checked against WHO fact sheets (≈1.2 billion people living with a mental disorder; anxiety 470 M; depression 322 M; >740,000 suicides a year; loneliness ≈ 871,000 deaths a year), NIMH, NICE, APA. The behavioural-activation figure (64% vs 39% remission) is from the Healthy Activity Programme trial, Goa (Lancet 2017). Nepal NMHS 2020: 10% lifetime prevalence.

## Honest limitations (please state in the presentation)
- Payments are a **demo QR only**; no real money, no payment provider.
- Community "members" are **simulated rule-based personas**, labelled "demo member".
- Live video/audio sessions are **not connected**.
- The self-check is a **screening aid, not a diagnosis**; stress and sleep use screening heuristics, not validated cut-offs.
- Fonts load from Google Fonts (needs internet; falls back to system fonts).
- Nepali covers the interface only; clinical articles are English.
- Helpline numbers were checked in December 2026 and must be re-verified before launch.
- `node:sqlite` prints an "experimental" warning; harmless.
- Before a real launch: clinical review of all content, legal review (privacy, telemedicine regulation), HTTPS, a real payment provider, doctor credential verification, backups.

## Deploying
PACEA needs a Node server, so **Netlify drag-and-drop will not work** (static hosting only). Use a Node host, e.g. Render: push this folder to GitHub, then *New → Blueprint* (it reads `render.yaml`). Free instances sleep when idle and the SQLite file resets on redeploy, which is fine for a demo; open the site a minute before presenting.
