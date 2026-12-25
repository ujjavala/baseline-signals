# Baseline

**Your signals across your cycle.** Baseline is a SmartSpectra-centered women's wellbeing app. Real SDK readings are the core signal; user-entered menstrual, symptom, wellbeing, activity and weight records add personal context. It is an exploratory wellbeing tool, not a medical device.

## What works

- Period, symptom, daily wellbeing, activity and optional weight logging through a validated local API.
- Cycle history, cautious phase estimates, deterministic insights, personal charts, JSON/CSV export and deletion.
- Presage SmartSpectra Node SDK v3.5.0 at the centre of the product. With explicit consent, it captures from a camera attached to the machine running the local API, requests pulse, HRV (RMSSD, mean NN, SDNN and Baevsky index) and breathing metrics, and saves stable readings. EDA Proxy, facial-expression estimates and a relative arterial waveform each require separate opt-in; waveforms and expression scores are session-only.
- Personal signal context compares real SmartSpectra readings with estimated menstrual-cycle phases and same-day wellbeing/activity/symptom/weight logs. Correlations require at least 10 paired days, an absolute Pearson coefficient of at least 0.5, and a nominal 95% interval that excludes zero; phase-and-weight averages require at least three paired dates per phase across two recorded cycles.
- An optional, user-triggered Chrome built-in AI explanation (Gemini Nano) can paraphrase eligible aggregate correlation statistics on-device. It is not available in every browser/device and does not send records to a Baseline AI service.
- Weight is context, not a diagnosis: Baseline does not infer obesity, body composition, or health risk from weight and SmartSpectra readings.
- Client-submitted/fabricated measurement records are rejected. Measurements are saved only from the server-owned SDK session.
- Fictional showcase records are optional, clearly marked as DEMO, excluded from normal app reads and insights, and never include fictional SmartSpectra values.

## Run the local try-out

Requires Node.js 22.12 or a newer LTS release. The Presage Node SDK's published platform packages support macOS Apple Silicon, Linux x64/ARM64, and Windows x64; Linux requires glibc 2.35 or newer.

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env` and set `PRESAGE_API_KEY` from your Presage account. `.env` is ignored by Git. Never prefix this secret with `VITE_` or put it in browser code.
3. Run `npm run dev` and open the URL printed by Vite. The API listens on loopback at `127.0.0.1:4174`; it must run on the same machine as the camera.
4. Open **SmartSpectra check-in**, review the privacy notice, explicitly consent, and start a session. Optional EDA Proxy, face-expression scores and relative arterial waveform each require a separate opt-in. The native SDK may request OS camera access and needs network connectivity and an API key authorized for the requested metrics.
5. Stop and save to persist stable samples, then compare them with your personal mean once you have five earlier readings of that metric. Cancelling or leaving the page discards them. The camera stops after two minutes; stable readings then wait in server memory until you save or discard them, start another session or stop the API.
6. To showcase the UI with fictional cycle/wellbeing history, choose **Settings → Try the demo**. Demo records are opt-in and are removed via **Exit demo and remove its data**.

The API key is loaded server-side only. Baseline disables SDK telemetry summaries (`enableTelemetry: false`); this does not disable authentication, model processing, or the SDK's automatic AI Insights. Presage says those Insights send requested derived measurements and session metadata to Presage and involve Anthropic; this cannot be disabled. EDA has no documented unit; the arterial waveform is relative, unitless, and not blood pressure; expression scores classify visible expressions, not mood. SmartSpectra is for adults 18+. See [PRIVACY.md](PRIVACY.md) before starting a measurement.

Baseline's optional Chrome built-in AI explanation is a separate, local feature: it only receives aggregate correlation statistics after the user asks for an explanation. Chrome may need to download Gemini Nano first; browser/device requirements apply. The SmartSpectra SDK's separate automatic Presage/Anthropic processing still occurs for real measurement sessions.

## Architecture

React, TypeScript, Vite, Tailwind CSS, React Router and Zustand power the browser app. Express and Zod provide the local API. A sql.js/WASM SQLite file persists data at `data/baseline.sqlite` by default (or `BASELINE_DB_PATH`). SmartSpectra runs in the Node API process using the official `@smartspectra/node-sdk` package; raw measurement input is never accepted from the browser.

## Checks

- `npm test`
- `npm run typecheck`
- `npm run lint`
- `npm run build`

## Try-out scope and production gaps

This is a local single-user try-out, not a production deployment. The local database is not encrypted at rest; there are no user accounts, authentication, multi-tenant isolation, hosted API, TLS deployment, backup/restore, account-level retention controls, or production monitoring. Do not expose the loopback API to a network or use it for other people's sensitive health data. A hosted multi-user product needs a different camera architecture (the current Node SDK captures on the API host), identity and authorization, protected storage, deployment/secret-management controls, privacy/legal review, and operational testing.

The Presage npm package is proprietary and subject to Presage's Terms of Service; verify redistribution and commercial-use rights before shipping. SDK data processing and model service behavior are governed by Presage's current documentation and policies.

See [PRIVACY.md](PRIVACY.md) for storage, external communication and limitations. The [development article](docs/DEV-ARTICLE.md) and [blog draft](blog.md) should be treated as product-story drafts rather than evidence of production validation.
