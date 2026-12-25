# Baseline: your signals across your cycle

*This is a submission for the [Presage SmartSpectra SDK Challenge: Round Two](https://dev.to/challenges/presage-2026-12-09)*

## What I Built

A period calendar can show when someone logged a period; a journal can capture how the day felt. **Baseline** adds consented SmartSpectra pulse, HRV and breathing readings, so women can view those signals alongside estimated cycle phase and the symptoms, sleep, energy, mood, stress or activity they choose to log.

Instead of scoring women against a generic norm, Baseline compares their stable readings with their own history. Over time, this may make recurring changes across their cycles—or alongside everyday context—easier to notice and organize. It does not show what caused a change. A personal playbook can resurface an action they have marked helpful on three different days with a similar signal pattern. When enough context is available, they can also ask an optional AI feature to select from a short, fixed list of gentle wellbeing ideas—or abstain if none fits. It cannot write new advice.

## Demo

[Open the live Baseline app](https://baseline-signals.vercel.app/). The static deployment keeps records in the current browser tab and does not support live SmartSpectra capture.

**Live-signal video:** not recorded yet. The submission still needs a consented local SmartSpectra check-in showing the live signals; screenshots below show the app UI, not a sensor recording.

### Screens from the app

My cycle, Wellbeing and Settings show clearly marked fictional demo data. The overview, Signals history and Patterns views show an empty profile.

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

The repository includes setup instructions and the [privacy notice](https://github.com/ujjavala/baseline-signals/blob/main/PRIVACY.md). To run the UI and local API, use `docker compose up --build` and open <http://localhost:5173>. For real capture, follow the [host-native setup](https://github.com/ujjavala/baseline-signals/blob/main/README.md#run-the-local-try-out); the API must run on a supported camera host. Docker Desktop on macOS cannot pass the host camera into the container.

## How It Responds to Human Signals

During a consented local check-in, Presage's Node SDK measures pulse, HRV and breathing from the camera attached to the API host. The page shows live chest and abdomen breathing traces. HRV includes RMSSD, mean NN, SDNN and Baevsky's index when available. EDA Proxy, facial-expression categories and a relative arterial waveform are separate opt-ins.

After a standard check-in, stable pulse, HRV, breathing and opted-in EDA readings can be saved. Baseline compares a reading with a personal mean after five earlier readings. With at least ten matched days, it can show a signal/context association when the absolute correlation is at least 0.5 and the nominal 95% interval excludes zero. Two or more core signals moving beyond their recent ranges together can form a tentative pattern. When that pattern returns, the playbook can offer an action the person previously marked helpful on three different days.

These personal comparisons can help women notice whether a signal tends to shift around an estimated phase or alongside something they logged, such as sleep or symptoms. The app calculates the patterns from saved data; an optional AI explanation can restate eligible aggregate correlations in plain language. Separately, when an aligned pattern and enough history are present, an optional AI idea may use aggregate signal/context summaries, estimated phase comparisons, mood/energy/stress averages from earlier days with the same broad signal-state category, and prior action-feedback counts to select one preapproved, low-risk action—or abstain. Weight values, raw readings, dates and notes are excluded, and the model cannot write advice. Neither feature analyzes camera images or raw diary entries, proves a cause or diagnoses a condition. If no model is available, the deterministic patterns and feedback-based playbook still work.

![Signals history view with pulse, HRV, breathing and EDA cards, an empty observations panel, paced-breathing history and personal trends](https://raw.githubusercontent.com/ujjavala/baseline-signals/main/docs/screenshots/signals.png)

*Signal history before a first check-in, with a plain-language guide to each signal.*

![Signals Patterns view showing the minimum-history requirements, no eligible correlations, and an optional AI explanation](https://raw.githubusercontent.com/ujjavala/baseline-signals/main/docs/screenshots/patterns.png)

*Patterns with an empty profile: no association is shown, and an explanation is unavailable until results qualify.*

## Prize Categories

**Best Accessibility or Wellbeing Use**

Baseline is for women who want to understand their own experiences across cycles, not just keep a calendar. They can choose what to track and compare their readings with their own history, using estimated phases and non-diagnostic language rather than assuming every cycle or body is the same.

## Consent and Data Handling

Before a local capture, users confirm they are 18+, review the notice and explicitly consent; optional metrics require separate opt-ins. A downscaled preview helps with camera positioning in the same-device browser and is not saved by Baseline. Expression scores describe visible expressions, not mood; they are session-only and are not sent to Presage. The relative arterial waveform is also session-only.

- Local storage defaults to SQLite; Settings can switch to tab-scoped `sessionStorage`. Switching does not move data. Vercel always uses session storage, which clears when the tab closes. Records can be exported or deleted.
- The SDK sends requested derived measurements and session metadata to Presage for automatic Insights involving Anthropic. This is separate from the optional Baseline explanation. SDK telemetry summaries are disabled, but this does not disable automatic Insights. Cycle and wellbeing logs are not sent to Presage.
- The optional explanation receives aggregate correlation statistics; an AI idea receives only aggregate signal/context and prior-feedback counts, not raw readings, dates, notes or weight values. Local runs try the configured OpenAI-compatible endpoint, then Chrome's on-device model, then no inference. Vercel uses the browser model or no inference. Provider keys stay in the local API; remote endpoints must use HTTPS and may have their own data policies.
- Demo records are fictional and kept separate from SmartSpectra measurements. The app is for general wellbeing reflection, not diagnosis or treatment.

See the [full privacy notice](https://github.com/ujjavala/baseline-signals/blob/main/PRIVACY.md) and Presage's policies for details.

## Technical Architecture

The UI uses React, TypeScript, Vite, Tailwind CSS, React Router and Zustand. Local runs use an Express API with Zod validation and sql.js/WASM-backed SQLite; Vite proxies API requests to `127.0.0.1:4174`. The Presage Node SDK runs only on that API host, which owns the camera session.

Vercel serves a static SPA with session storage and no application API or SQLite database. Docker Compose runs the UI and API together with SQLite in a named volume, but Docker Desktop on macOS cannot pass through the host camera.

## Lessons and Limitations

- Keeping stable standard readings separate from paced-breathing snapshots prevents a different kind of sample from silently changing a personal baseline.
- The Node SDK's camera access determines where capture can run: it needs a supported machine with a camera, so the Vercel app is a UI demo, not a live-measurement deployment.
- Correlation thresholds are guardrails, not proof of cause. Missing logs, confounders and repeated comparisons can still produce misleading patterns; cycle phases are estimates from self-entered dates.
- Local SQLite is not encrypted at rest, and the app has no accounts, backups or multi-user isolation. Browser session storage is deliberately temporary. Neither is a production health-record service.

## What's Next

Record a consented live SmartSpectra check-in for the challenge demo. Before a hosted multi-user release, the project also needs a camera architecture that works for remote users, protected storage, identity and authorization, backup and retention controls, accessibility and end-to-end testing, and privacy/legal review.

