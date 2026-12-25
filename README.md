# Baseline

**Your signals across your cycle.** Baseline is a SmartSpectra-centered women's wellbeing app. Real SDK readings are the core signal; user-entered menstrual, symptom, wellbeing, activity and weight records add personal context. It is an exploratory wellbeing tool, not a medical device.

**Live app:** [baseline-signals.vercel.app](https://baseline-signals.vercel.app/). This static demo keeps records in the current browser tab and does not support live SmartSpectra capture.

## What works

- Period, symptom, daily wellbeing, activity and optional weight logging through a validated local API.
- Cycle history, cautious phase estimates, deterministic insights, personal charts, JSON/CSV export and deletion.
- Presage SmartSpectra Node SDK v3.5.0 at the centre of the product. With explicit consent, it captures from a camera attached to the machine running the local API, requests pulse, HRV (RMSSD, mean NN, SDNN and Baevsky index) and breathing metrics, and saves stable readings. Finishing paced-breathing mode saves a separate latest-signal session snapshot that is excluded from personal baselines. EDA Proxy, facial-expression estimates and a relative arterial waveform each require separate opt-in; waveforms and expression scores are session-only.
- Personal signal context compares real SmartSpectra readings with estimated menstrual-cycle phases and same-day wellbeing/activity/symptom/weight logs. Correlations require at least 10 paired days, an absolute Pearson coefficient of at least 0.5, and a nominal 95% interval that excludes zero; phase-and-weight averages require at least three paired dates per phase across two recorded cycles.
- The deterministic personal playbook resurfaces an action only after the user marks it helpful on three different earlier days with the same aligned pattern of stable pulse, HRV and breathing. Separately, an optional AI idea can select only from Baseline's fixed gentle-action list, or abstain; it cannot write advice. It uses aggregate core-signal/cycle/context summaries and prior-action feedback counts, never weight values, raw readings, dates or notes. EDA, expressions and waveforms do not drive suggestions. Feedback is not sent to Presage and is shared with an inference model only when the user explicitly requests an AI idea.
- Optional AI explanations and ideas prefer a configured OpenAI-compatible endpoint, then Chrome on-device AI, then no inference. On local runs, if the configured endpoint is absent, unreachable or returns unusable output, Baseline tries Chrome's built-in Gemini Nano when available. Vercel is a static SPA with no server inference API, so it uses Chrome on-device AI or no inference. Explanations send aggregate correlations; ideas send the limited aggregate context described above. A configured endpoint may be remote, so review its privacy policy.
- Weight is context, not a diagnosis: Baseline does not infer obesity, body composition, or health risk from weight and SmartSpectra readings.
- Client-submitted/fabricated measurement records are rejected. Measurements are saved only from the server-owned SDK session.
- Fictional showcase records are optional, clearly marked as DEMO, excluded from normal app reads and insights, and never include fictional SmartSpectra values.

## Run the local try-out

Requires Node.js 22.12 or a newer LTS release. The Presage Node SDK's published platform packages support macOS Apple Silicon, Linux x64/ARM64, and Windows x64; Linux requires glibc 2.35 or newer.

### Start with Docker Compose

With Docker Desktop (or Docker Engine with Compose), run `docker compose up --build` from the repository root and open <http://localhost:5173>. Compose starts the Vite UI and local Express API in one non-root container; SQLite persists in the `baseline-data` Docker volume. No `.env` file is needed to explore the app. Copy `.env.example` to `.env` and set `PRESAGE_API_KEY` only if you intend to use SmartSpectra. The default stack is bound to loopback and is not exposed to the LAN. Docker Desktop on macOS does not pass the host camera into this container; for real SDK capture use the host-native steps below on a supported camera host. `docker compose down` stops the app without removing its data volume.

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env` and set `PRESAGE_API_KEY` from your Presage account. `.env` is ignored by Git. Never prefix this secret with `VITE_` or put it in browser code.
3. Run `npm run dev` and open the URL printed by Vite. The API listens on loopback at `127.0.0.1:4174`; it must run on the same machine as the camera.
4. Open **SmartSpectra check-in**, review the privacy notice, explicitly consent, and start a session. The page shows a temporary, downscaled preview from the local SDK to help with framing; Baseline does not save it. Keep one face and the upper chest in view, use even front lighting, and place the camera on a stable surface. Typical warm-up windows are about 12 seconds for pulse, 30 seconds for breathing and 60 seconds for HRV. Optional EDA Proxy, face-expression scores and relative arterial waveform each require a separate opt-in. The native SDK may request OS camera access and needs network connectivity and an API key authorized for the requested metrics.
5. In a standard check-in, stop and save to persist stable samples, then compare them with your personal mean once you have five earlier readings of that metric. In paced-breathing mode, **Finish and save to history** keeps the latest available sample for each requested signal in a separate session record; these snapshots do not change personal baselines. Cancelling/leaving discards the session. The camera stops after two minutes; session data then waits in server memory until saved or discarded, another session starts or the API stops.
6. Browse saved measurements and paced-breathing sessions under **Signals → History**; open **Patterns** there to review correlations and other context-only observations. The old `/insights` URL redirects to that Patterns view.
7. To showcase the UI with fictional cycle/wellbeing history, choose **Settings → Try the demo**. Demo records are opt-in and are removed via **Exit demo and remove its data**.

In **Settings → Where your records are stored**, local runs can choose either SQLite on this machine or browser `sessionStorage` for this tab. Changing the mode does not copy records between stores. Session-only records normally disappear when the tab closes. Vercel builds automatically use browser session storage and do not connect to SQLite or the local Express API.

The API key is loaded server-side only. Baseline disables SDK telemetry summaries (`enableTelemetry: false`); this does not disable authentication, model processing, or the SDK's automatic AI Insights. Presage says those Insights send requested derived measurements and session metadata to Presage and involve Anthropic; this cannot be disabled. EDA has no documented unit; the arterial waveform is relative, unitless, and not blood pressure; expression scores classify visible expressions, not mood. SmartSpectra is for adults 18+. See [PRIVACY.md](PRIVACY.md) before starting a measurement.

Baseline's optional explanation and AI wellbeing idea are user-triggered. Explanations receive aggregate correlation statistics; ideas receive allowlisted core-signal and phase summaries, eligible correlations, mood/energy/stress averages from at least three earlier days in the same broad signal-state category, and prior-action feedback counts. Ideas exclude weight values and the model can only select a preapproved action or abstain. Local runs try a configured OpenAI-compatible endpoint first; if it is absent or fails, supported Chrome can use Gemini Nano on-device; otherwise there is no inference. Chrome may need to download Gemini Nano first; browser/device requirements apply. A configured endpoint may be remote, so review its privacy policy. Vercel is static and has no inference API route, so it uses the browser model or no inference. The SmartSpectra SDK's separate automatic Presage/Anthropic processing still occurs for real local measurement sessions.

## Architecture

React, TypeScript, Vite, Tailwind CSS, React Router and Zustand power the browser app. On a local run, Express and Zod provide the loopback API, with sql.js/WASM SQLite at `data/baseline.sqlite` by default (or `BASELINE_DB_PATH`). The user can instead choose tab-scoped `sessionStorage`; that mode returns SDK results to the browser without persisting them in SQLite. SmartSpectra runs only in the local Node API process using `@smartspectra/node-sdk`; the browser cannot forge SDK measurements.

Vercel hosts a static SPA: build-time detection fixes storage to browser session storage, and no database or application API is deployed. Live SmartSpectra capture is therefore unavailable on Vercel because the current SDK opens a camera from the Node host. For explanations and AI ideas, local runs prefer the configured OpenAI-compatible endpoint, then Chrome's built-in on-device model; Vercel permits only Chrome's on-device model, and unsupported browsers get deterministic insights with no inference. The provider adapter can target OpenAI-compatible hosted services or local servers such as Ollama/LM Studio; endpoint credentials remain in the local API environment and are never exposed to Vite.

## Checks

- `npm test`
- `npm run typecheck`
- `npm run lint`
- `npm run build`

## Try-out scope and production gaps

The Vercel URL hosts a static single-user demo; the local API and database remain a development try-out, not a production health-data service. The local database is not encrypted at rest; there are no user accounts, authentication, multi-tenant isolation, hosted API, TLS deployment, backup/restore, account-level retention controls, or production monitoring. Do not expose the loopback API to a network or use it for other people's sensitive health data. A hosted multi-user product needs a different camera architecture (the current Node SDK captures on the API host), identity and authorization, protected storage, deployment/secret-management controls, privacy/legal review, and operational testing.

The Presage npm package is proprietary and subject to Presage's Terms of Service; verify redistribution and commercial-use rights before shipping. SDK data processing and model service behavior are governed by Presage's current documentation and policies.

See [PRIVACY.md](PRIVACY.md) for storage, external communication and limitations. The [blog draft](blog.md) is a product-story draft, not evidence of production validation.
