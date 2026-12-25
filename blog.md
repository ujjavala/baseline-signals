# Baseline: your signals across your cycle

*This is a submission for the [Presage SmartSpectra SDK Challenge: Round Two](https://dev.to/challenges/presage-2026-12-09)*

## What I Built

Cycle apps are good at dates; daily journals capture how a day felt. I built **Baseline** to bring those views together with camera-based pulse, HRV and breathing readings, alongside personal history and estimated cycle phase.

People can also log symptoms, sleep, energy, mood, stress and activity. A check-in includes HRV details and live chest/abdomen breathing traces, with separate opt-ins for EDA Proxy, facial-expression categories and a relative arterial waveform.

With Baseline, people can:

- Track periods, symptoms and everyday wellbeing.
- Compare saved signals with their own history and estimated cycle phases.
- See a personal signal pattern when at least two core signals move beyond their recent range together.
- Use a personal playbook: an action they mark helpful on three different days with the same stable signal pattern can be suggested again.
- Explore relationships between signals and the context they choose to log.
- Request an optional explanation of eligible aggregate correlations. Local runs try a configured OpenAI-compatible API, then Chrome's on-device model, then no inference; the static Vercel app uses Chrome on-device AI or no inference.
- Export or delete local records, or explore with clearly marked demo data.

Baseline gives personal measurements context, so people can explore their own patterns over time.

## Demo

[Open the live Baseline app](https://baseline-signals.vercel.app/). The static deployment keeps records in the current browser tab and does not support live SmartSpectra capture.

### Screens from the app

Current app screens. My cycle, Wellbeing and Settings show clearly marked fictional demo data; the overview, Signals history and Patterns views show an empty profile.

![Baseline home screen with empty pulse, HRV and breathing rate cards above a four-phase cycle view](https://raw.githubusercontent.com/ujjavala/baseline-signals/main/docs/screenshots/overview.png)

*An empty account: signal cards wait for a real reading.*

![SmartSpectra check-in consent screen with a data notice, required consent checkboxes and a disabled Start real check-in button](https://raw.githubusercontent.com/ujjavala/baseline-signals/main/docs/screenshots/consent.png)

*Consent: users review the data notice before capture.*

![My cycle page in demo mode with day 4, an estimated menstrual phase and a December calendar with five logged period days](https://raw.githubusercontent.com/ujjavala/baseline-signals/main/docs/screenshots/my-cycle.png)

*My cycle, demo data: logged days are solid; phases are estimates.*

![Wellbeing page in demo mode with daily check-in and movement forms above the trend charts](https://raw.githubusercontent.com/ujjavala/baseline-signals/main/docs/screenshots/wellbeing.png)

*Wellbeing, demo data: the context that sits alongside signals.*

![Settings page with browser-tab session storage selected, JSON and CSV export controls, and fictional demo records enabled](https://raw.githubusercontent.com/ujjavala/baseline-signals/main/docs/screenshots/settings.png)

*Settings: choose tab-only storage, export records or remove demo data.*

## Code

**GitHub repository:** [github.com/ujjavala/baseline-signals](https://github.com/ujjavala/baseline-signals)

The repository includes the app, setup instructions and privacy notes.

## Technical Architecture

The browser UI is built with React 19, TypeScript, Vite, Tailwind CSS, React Router and Zustand. On a local run, Vite proxies `/api` to a small Express API at `127.0.0.1:4174`; Zod validates record payloads. Storage defaults to sql.js/WASM-backed SQLite at `data/baseline.sqlite`, or the path selected with `BASELINE_DB_PATH`. Settings can switch to tab-scoped browser `sessionStorage`. Changing stores does not migrate or delete data in the other store. In session mode, SDK results are returned to the browser and are not written to SQLite. Vercel builds are static SPAs that force session storage; no Express API or SQLite database is deployed.

Presage SmartSpectra Node SDK v3.5.0 runs inside the local API process. Its API key remains server-side, and the SDK captures from a camera attached to the machine running the API—the app does not use a visitor's browser camera. Live SmartSpectra capture is unavailable on the static Vercel deployment because it has no Node API. Standard measurements are accepted only from the active server-owned SDK session; clients cannot submit fabricated signal records. Fictional demo rows are opt-in, marked `isDemo`, excluded from normal reads and insights, and never include fake SmartSpectra measurements.

Optional explanations use a deliberate fallback. Local runs try a configured OpenAI-compatible LLM API first; if it is absent, unreachable or returns unusable output, Baseline tries Chrome's built-in on-device model. If that model is unsupported or fails, inference stays off and deterministic insights remain available. Vercel has no inference API route, so the static app can use Chrome on-device AI or no inference. Only aggregate correlation statistics are sent to a model—never raw records or notes. Provider credentials stay in the local API environment, and remote endpoints must use HTTPS. This feature is separate from the SmartSpectra SDK's automatic Presage Insights processing.

### Run Baseline locally

For the UI and local API, the one-command Docker Compose start is `docker compose up --build`; then open <http://localhost:5173>. Compose runs the UI and API in a non-root container and keeps SQLite in a named volume. No `.env` file is needed just to explore the app. Docker Desktop on macOS does not pass the host camera into the container, so use the host-native setup below for a real SmartSpectra capture.

For a host-native setup:

1. Install Node.js 22.12 or newer, clone the repository and run `npm install`.
2. Copy `.env.example` to `.env` and add your Presage key as `PRESAGE_API_KEY`. Keep it server-side; never use a `VITE_` prefix.
3. Run `npm run dev`. Open the Vite URL; the local API listens on `127.0.0.1:4174`.
4. For a SmartSpectra check-in, run the API on a supported computer with a camera, network access and a key authorized for the requested metrics. Users must be 18+ and consent before capture.
5. In a standard check-in, stop and save to keep stable measurements. In paced-breathing mode, **Finish and save to history** keeps the latest available sample for each requested signal in a separate session record; it does not change personal baselines. Cancelling or leaving discards the session. Capture stops after two minutes; unsaved session data then remains in server memory only until saved/discarded, another session starts or the API stops.
6. Browse readings and paced-breathing sessions under **Signals → History**; choose **Patterns** on that same page to review context associations. The old `/insights` URL redirects to Patterns.
7. To explore the demo, choose **Settings → Try the demo**. It includes clearly marked fictional cycle and wellbeing records.

Local runs default to SQLite. In **Settings → Where your records are stored**, choose **This browser tab only** to use `sessionStorage`; it clears when that tab closes, and switching modes does not move records between stores. Vercel builds automatically use session storage and do not connect to SQLite or the local Express API.

Run the checks with `npm run typecheck`, `npm test`, `npm run lint` and `npm run build`.

See the [privacy notice](https://github.com/ujjavala/baseline-signals/blob/main/PRIVACY.md) for details about data handling.

## How It Responds to Human Signals

Baseline compares stable pulse, HRV and breathing readings with each person's recent history. Once there are 10 earlier days for a signal, the app looks for two or more core signals moving beyond that person's recent range in the same direction. Two aligned signals create a tentative pattern; three make it more consistent. When that same pattern returns, Baseline can surface an action the person chose and marked helpful on three different earlier days. EDA, facial-expression categories and waveforms add extra context to a check-in, not to the pattern or suggestion.

![Signals history view with pulse, HRV, breathing and EDA cards, an empty observations panel, paced-breathing history and personal trends](https://raw.githubusercontent.com/ujjavala/baseline-signals/main/docs/screenshots/signals.png)

*Signal history before a first check-in, with a plain-language guide to each signal.*

### Integrating SmartSpectra

Baseline uses Presage's Node SDK. A standard check-in measures pulse, HRV and breathing; HRV includes RMSSD, mean NN, SDNN and Baevsky's autonomic-balance index when available. Chest and abdomen breathing traces appear live. Separate opt-ins add EDA Proxy, a relative arterial waveform, and live facial-expression categories.

Stable pulse, HRV, breathing-rate and opted-in EDA readings from a standard check-in are saved to the selected local store. Finishing a paced-breathing session stores one latest reading per requested signal—including unstable samples—in a separate history record; it does not change the personal baseline. In session mode these records are kept in the browser tab instead of SQLite. The SDK sends requested measurements and session metadata to Presage for automatic Insights involving Anthropic. Cycle and wellbeing logs remain in Baseline.

The integration follows Presage's [Node API reference](https://presagetech.com/docs/smartspectra-sdk/nodejs/api-reference), [metrics guide](https://presagetech.com/docs/smartspectra-sdk/nodejs/metrics), [data types](https://presagetech.com/docs/smartspectra-sdk/data-types) and [measurement-quality guide](https://presagetech.com/docs/smartspectra-sdk/measurement-quality). A consented SDK session runs through the local API.

### From signals to context

Baseline compares stable readings with the context people choose to log. It highlights associations after at least 10 matched days, when the absolute correlation is 0.5 or greater and the nominal 95% interval excludes zero. Phase summaries need three readings; cycle-and-weight comparisons use at least three paired dates per phase across two cycles. These views help people explore patterns in their own records.

![Signals Patterns view showing the minimum-history requirements, no eligible correlations, and an optional AI explanation](https://raw.githubusercontent.com/ujjavala/baseline-signals/main/docs/screenshots/patterns.png)

*Patterns with an empty profile: no association is shown, and an explanation is unavailable until results qualify.*

The Patterns view offers an optional **Explain on this device** action for eligible aggregate results. Local runs try the configured OpenAI-compatible endpoint first, then Chrome's built-in on-device model, and then no inference. The static Vercel app has no inference API route, so it tries only the browser model before leaving explanations off. Models receive aggregate correlation statistics, never raw records or notes. This is separate from the SDK's automatic Presage/Anthropic processing.

## Prize Categories

**Best Accessibility or Wellbeing Use**

I built Baseline for adults who menstruate and want to explore their own signals across a cycle. People choose what to track, and the app pairs personal readings with everyday context using clear, approachable language.

## Consent and Data Handling

Camera capture starts after an adult confirms they are 18+, reviews the notice and consents. The SDK runs through the local API; a downscaled preview is served to the same-device browser during capture for positioning and is not saved by Baseline. Presage's policy describes on-device handling for camera images and face-derived signals. Optional face-expression scores are session-only, not sent to Presage, and are not an inference about mood or psychological state.

- Standard check-ins save stable measurements; paced-breathing sessions save a separate latest-signal snapshot at finish. Both use the selected local store and can be exported as JSON/CSV or deleted. In session mode they stay in the browser tab; Vercel always uses this mode.
- Playbook feedback records the action chosen, the user's helpfulness response and a direction-only key for the matching signal pattern. It stays in the selected local store and is excluded from external AI inputs.
- The SDK sends requested measurements and session metadata to Presage for automatic Insights involving Anthropic. Cycle and wellbeing logs are not sent by Baseline; SDK telemetry summaries are disabled.
- Optional explanations follow the LLM API → Chrome on-device AI → no inference order locally. Only aggregate correlation statistics are shared with the selected model; remote endpoints must use HTTPS. Vercel uses the browser model or no inference.
- Demo records are fictional, marked as demo, and kept separate from SmartSpectra measurements.
- The local try-out has no account, cloud sync, encryption at rest, backup/restore or multi-user isolation. Anyone with access to the machine or database can access its contents; do not expose the loopback API or use it for other people's sensitive data. The static Vercel app has no server API or live SmartSpectra capture and keeps records only in the current browser tab's session storage.
- Weight entries are user-provided context only. Baseline does not infer obesity or body composition and does not give weight targets or exercise prescriptions.

See the [full privacy notice](https://github.com/ujjavala/baseline-signals/blob/main/PRIVACY.md) and Presage's policies for details. Baseline is designed for general wellbeing reflection.

## Lessons and Limitations

### Lessons from building it

- **Measurement quality needs to shape the data model.** A stable standard check-in can contribute to a personal baseline; the latest sample from a paced-breathing session is kept as a separate snapshot, even when it is unstable. Keeping those records distinct avoids silently changing the baseline with a different kind of measurement.
- **The SDK's runtime location sets the deployment boundary.** Keeping the Presage key and SDK in the Node API protects the secret and makes the API host the camera owner. It also means the camera must be attached to that host: a static Vercel frontend can show the app but cannot run a real capture, and Docker Desktop on macOS cannot pass through the host camera.
- **There are two different AI data paths.** The optional Baseline explanation receives aggregate correlation statistics, not raw records or notes, and follows LLM API → Chrome on-device AI → no inference. Separately, the SmartSpectra SDK sends requested derived measurements and session metadata for automatic Presage Insights; disabling telemetry summaries does not disable that processing. The consent notice needs to explain both paths rather than treating “AI” as one feature.
- **Storage mode is a user-visible retention choice.** SQLite persists locally; `sessionStorage` is limited to one browser tab and disappears when it closes. Changing modes does not migrate records, so users need that warning before switching—not after data appears to be missing.

### Limitations and next steps

- **Correlations are exploratory, not causal evidence.** Ten matched days, an absolute correlation of at least 0.5 and a nominal 95% interval are minimum display criteria, not a guarantee of a reliable personal effect. Missing logs, confounders and repeated comparisons can still produce misleading associations; the patterns have not been independently or clinically validated.
- **Cycle phases are estimates from self-entered dates.** Missing or irregular period records can shift those estimates and any phase-based comparisons. They are context for reflection, not confirmed biological events.
- **The prototype is not a secure health-record service.** Local SQLite is not encrypted at rest and the app has no accounts, multi-user isolation, backup/restore or account-level retention controls. Tab storage is intentionally ephemeral, including on Vercel. Neither mode should be presented as long-term or clinical record keeping.
- **Capture and explanation availability depend on the environment.** Real SmartSpectra capture needs a supported camera host running the Node API. Optional explanations also depend on a configured OpenAI-compatible endpoint available to the local API or a supported Chrome on-device model; when neither is usable, the app leaves inference off. A remote LLM endpoint still receives aggregate statistics, so its data policy matters.

Before a hosted multi-user release, Baseline needs a supported client-camera architecture, accounts and authorization, protected storage, deployment and secret-management controls, backup and retention policies, accessibility and end-to-end testing, and legal/privacy review. This local single-user try-out is not a production health-data service.

