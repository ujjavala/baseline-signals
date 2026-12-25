# Beyond Period Tracking: Connecting Women's Health Signals with Presage SmartSpectra

*CycleWise — A SmartSpectra-led wellbeing prototype for exploring real physiological observations alongside cycle, activity and daily context.*

*This is a submission for the [Presage SmartSpectra SDK Challenge: Round Two](https://dev.to/challenges/presage-2026-12-09)*

## What I Built

Most wellbeing apps track separate things: periods, workouts, sleep or general health metrics. But those records don't exist in isolation—and a camera-based signal is more useful to explore alongside a person's own context than as a standalone number.

Our menstrual cycle can influence how we experience energy, sleep, mood and physical activity. Cardiovascular wellbeing is another important part of the picture, yet it's often tracked separately.

I wanted to make Presage SmartSpectra the centre of the experience, then bring cycle, symptom, activity and wellbeing records around it. The intended differentiator is **real physiological signals explored in personal context**, not another period calendar with a camera button added on.

That's the idea behind **CycleWise**.

CycleWise is a SmartSpectra-centered women's wellbeing web application. Real SmartSpectra readings are the core signal; menstrual cycle, symptoms, weight, activity and daily wellbeing provide personal context. A consented local session uses the official Presage Node SDK to capture real camera-based pulse, HRV and breathing-rate samples; CycleWise does not fabricate measurements.

The current prototype can:

- **Track a menstrual cycle:** Record periods, see estimated cycle phases and keep a history of previous cycles.
- **Log symptoms:** Track cramps, fatigue, bloating, headaches, mood changes and other symptoms.
- **Understand daily wellbeing:** Record energy, mood, sleep and stress.
- **Track physical activity:** Log workouts and explore how activity patterns vary across different cycle phases.
- **See the SmartSpectra-first experience:** The overview and navigation put real signal capture and signal-context insights at the centre. A local check-in requests SDK data after explicit consent and saves only stable readings.
- **Compare readings with a personal mean:** After a check-in, each saved reading is compared with the user's own earlier readings once there are at least five. The SmartSpectra page charts each signal once it has five readings.
- **Explore signal/context correlations:** A deterministic engine pairs non-demo stable SmartSpectra readings with same-day wellbeing, activity, symptom and optional weight logs. It requires at least 10 paired days, an absolute Pearson coefficient of at least 0.5 and a nominal 95% confidence interval that excludes zero before showing an association.
- **Explore cycle-aware signal and weight context:** With at least three paired dates in each of two estimated phases across at least two recorded cycles, it can summarize SmartSpectra and user-entered weight averages side by side. This is not an obesity assessment and does not claim that phase or weight affects a signal.
- **Notice repeated symptoms:** With at least four recorded period starts, Insights can point out a symptom logged late in at least two of the last three completed cycles.
- **Ask for a local AI explanation:** In supported Chrome browsers, the user can ask built-in Gemini Nano to paraphrase eligible aggregate correlation statistics on-device. Raw records and notes are not sent to this feature; browser and device requirements apply, and Chrome may download the model first.
- **Keep control of records:** Use a local API and SQLite storage, fictional demo records for non-SmartSpectra data, JSON/CSV export and deletion.

The interesting part isn't simply collecting more data. It's making real SmartSpectra observations the anchor, then giving them context.

For example, a stable pulse observation can be compared with the user's same-day sleep or activity log, or grouped by an estimated cycle phase. These comparisons are local and descriptive; CycleWise does not send the user's context records to Presage.

It's about exploring personal patterns, not applying generic rules to everyone—and being honest when there isn't enough real data to show one.

## Demo

**[Add demo video here]**

The try-out can showcase:

1. The SmartSpectra-led overview, signal hub and correlation empty state.
2. The check-in introduction, consent notice and live SmartSpectra session, when a valid server-side Presage API key and local camera are available.
3. Cycle, symptom, daily wellbeing and fitness logging.
4. An optional fictional showcase mode clearly marked as DEMO, with no fabricated SmartSpectra values. Demo records are hidden by default and excluded from insights.
5. Local JSON/CSV export and data deletion.

### Screens from the app

These screenshots come from the running app. They show either an empty account or the optional demo mode, which has a yellow banner. None of them shows a live SmartSpectra reading.

![CycleWise overview with a Start SmartSpectra button and pulse, HRV and breathing cards that each say No reading](https://raw.githubusercontent.com/ujjavala/cycle-wise/main/docs/screenshots/overview.png)

*Overview, empty account: the signal cards stay blank until there is a real reading.*

![SmartSpectra check-in consent step with a data notice, two unticked checkboxes and a disabled Start real check-in button](https://raw.githubusercontent.com/ujjavala/cycle-wise/main/docs/screenshots/consent.png)

*Consent: the start button stays disabled until the user confirms they are 18 or older and agrees to the notice.*

![My cycle page in demo mode with day 4, an estimated menstrual phase and a December calendar with five logged period days](https://raw.githubusercontent.com/ujjavala/cycle-wise/main/docs/screenshots/my-cycle.png)

*My cycle, fictional demo data: logged days are solid, and phases are labelled as estimates.*

![Wellbeing page in demo mode with daily check-in and movement forms above the trend charts](https://raw.githubusercontent.com/ujjavala/cycle-wise/main/docs/screenshots/wellbeing.png)

*Wellbeing, fictional demo data: the daily context that sits alongside the signals.*

![Settings page in demo mode with JSON and CSV export buttons and a button to exit the demo and remove its data](https://raw.githubusercontent.com/ujjavala/cycle-wise/main/docs/screenshots/settings.png)

*Settings: export records, or leave demo mode and remove its data.*

### Run CycleWise locally

1. Install Node.js 22.12 or a newer LTS release and clone the project.
2. From the project directory, install dependencies with `npm install`.
3. Copy `.env.example` to `.env` and set `PRESAGE_API_KEY` using a key from your Presage account. Keep it server-side; never add a `VITE_` prefix or paste the key into browser code.
4. Start both the local API and Vite frontend with `npm run dev`. Open the URL printed by Vite (normally `http://localhost:5173`; if that port is occupied, Vite selects another). The API listens on `127.0.0.1:4174`.
5. To collect a real reading, the machine running the API needs a supported OS/CPU, an available camera, OS camera permission, a valid key and network access. The user must be 18 or older and explicitly consent before starting a session. The Node SDK captures from the API host, not from a remote browser.
6. To demonstrate the interface without running a measurement, open **Settings → Try the demo**. Demo history is fictional, stays excluded until opted in and contains no SmartSpectra readings.
7. Run the project checks with `npm run typecheck`, `npm test`, `npm run lint` and `npm run build`.

I started the API and frontend locally, confirmed that all eight routed screens render in an empty-account smoke test, and checked that each route serves successfully. The local API health and SmartSpectra configuration/platform status also responded successfully. The automated session tests use a mocked SDK. I did not start a live camera session; that requires the user's explicit consent and camera permission on the capture machine.

**Important:** this is a local single-user try-out, not a hosted production service. The official Node SDK runs in the local API process and captures from a camera attached to that machine; it is not a browser-camera integration for remote users. The Presage API key stays server-side. Telemetry summaries are disabled, but Presage's current policy says the SDK automatically sends derived measurements and session metadata for AI Insights involving Anthropic; that cannot be disabled. CycleWise does not show the Insight responses or send cycle/symptom context. Read [PRIVACY.md](https://github.com/ujjavala/cycle-wise/blob/main/PRIVACY.md) before trying a real session.

## Code

**GitHub repository:** [github.com/ujjavala/cycle-wise](https://github.com/ujjavala/cycle-wise)

The repository includes the application source code, setup instructions, technical architecture, privacy notes and a local run guide.

## How It Responds to Human Signals

Presage SmartSpectra is the core of CycleWise, not an add-on to period tracking. The overview leads with real signal capture and a SmartSpectra signal hub; the dedicated SmartSpectra page owns measurement status and signal education; and Insights leads with **SmartSpectra × cycle × your context**.

The app now supports real pulse, HRV (RMSSD) and breathing-rate signals from the documented SmartSpectra SDK. Values appear only when returned by an actual consented SDK session; the app never fills empty states with invented readings.

![SmartSpectra page with the SDK version, pulse, HRV and breathing metrics, and an empty observations panel](https://raw.githubusercontent.com/ujjavala/cycle-wise/main/docs/screenshots/signals.png)

*The SmartSpectra page before a first check-in, with a plain-language guide to each signal.*

### Integrating SmartSpectra

CycleWise integrates Presage's official `@smartspectra/node-sdk` v3.5.0 in the local Express API process. The app uses the documented Node camera lifecycle and requests the SDK's breathing and cardio metric bundles. It maps the documented pulse-rate value to bpm, HRV `rmssd` to ms, and breathing rate to breaths/min, retaining SDK timestamps, stability and confidence. When the user stops and saves, CycleWise keeps the most recent stable reading for each signal, so one session adds at most three readings. The SDK also automatically sends derived measurements to Presage for AI Insights involving Anthropic; this processing cannot be disabled, and CycleWise does not display those responses.

The try-out flow is:

1. The user opens the SmartSpectra check-in deliberately; no camera is opened on page load.
2. CycleWise presents the capture, external-processing and storage notice, then requires explicit consent.
3. The local API loads `PRESAGE_API_KEY` from its server environment and keeps it out of browser code. The user must confirm they are 18 or older and consent to the SDK's automatic AI Insight processing.
4. The Node SDK captures from the machine running the local API, displays live returned samples and validation hints, and stops on save, cancel, leaving the page, process shutdown or a two-minute limit. At the limit the camera stops, and the user can still save or discard the stable readings.
5. A results screen shows the saved readings, compares each with the user's own mean once five earlier readings of that metric exist, and links to context logging and Insights.
6. The general record API rejects client-submitted measurements; only validated SDK session results can be persisted.

This is not a browser-camera or hosted service integration. A remote deployment would capture from the server's camera rather than the remote user's device, so production web use needs a separately designed supported capture architecture. The package is proprietary and subject to Presage's Terms of Service; verify redistribution and commercial-use rights before shipping.

### From signals to context

The core product idea is connecting **real SmartSpectra observations** with the information users choose to record. The signal engine pairs stable, non-demo measurements by local calendar day with logged energy, mood, sleep, stress, activity minutes, symptom intensity and weight. Where period history exists, it compares average readings between estimated cycle phases that each have at least three readings; with repeated records across multiple cycles, it can show signal and weight averages side by side for phases.

The engine requires at least ten paired days, an absolute Pearson correlation of at least 0.5 and a nominal 95% Fisher z interval excluding zero before showing a descriptive association. It reports the coefficient, interval, sample count and limitations, and excludes demo readings. The interval is not adjusted for cycle phase, time trends, repeated-day dependence or multiple comparisons; it is not a percentage probability that a relationship is true. The UI does not treat missing logs as zero. An association means only that values moved together in this person's recorded sample—not that one caused the other or that the pattern predicts future readings.

![Insights page with no readings yet, a note that correlations need at least ten paired days, and a disabled Explain correlations button](https://raw.githubusercontent.com/ujjavala/cycle-wise/main/docs/screenshots/insights.png)

*Insights with no readings: no pattern is shown, and the AI explanation stays disabled.*

An optional **Explain correlations** action uses Chrome's built-in Gemini Nano Prompt API when available. It receives only aggregate signal/context labels, correlation coefficients, intervals and paired-day counts, and returns a short plain-language explanation. CycleWise discards the response if it contains numbers or wording about diagnosis, causes, predictions or advice. That feature does not call a CycleWise cloud AI service; model availability depends on Chrome and device requirements, and Chrome may download the model. This is distinct from SmartSpectra's automatic vendor AI processing: real SDK sessions still send derived measurements and metadata to Presage for Insights involving Anthropic, as described in the consent and privacy sections.

SmartSpectra comparisons appear only after real stable readings and enough paired context have been recorded. A single pulse or HRV observation is not a diagnosis. CycleWise does not infer cardiovascular disease, blood pressure, glucose, PCOS, insulin resistance, obesity or body composition from these records. Weight is user-entered context, never a score or target.

## Prize Categories

**Best Accessibility or Wellbeing Use**

CycleWise is designed around SmartSpectra as its primary signal source, with menstrual-cycle and everyday wellbeing records adding personal context. The current supported architecture is a consented local Node SDK session attached to the machine running the API.

The problem I'm exploring is that menstrual health, exercise and cardiovascular wellbeing are often treated as separate areas, even though they can be relevant to the same person's experience.

I wanted to build something that brings these observations together without overwhelming users with medical terminology or generic health advice.

A few design decisions guide the experience:

- **User-controlled tracking:** Users choose what they want to record. Weight tracking is optional.
- **Personal patterns over generic advice:** Insights are based on individual history, not assumptions about how everyone experiences their cycle.
- **Accessible explanations:** The signal pages use plain-language education, and readings appear with the units, stability and confidence returned by the SDK.
- **Respectful design:** No judgemental weight labels, alarming interpretations or unnecessary health warnings.
- **Consent by design:** SmartSpectra is the core capability, while camera capture starts only after the user reviews the disclosure and explicitly consents.

The aim is to make verified wellbeing signals easier to explore in personal context, while keeping users in control of their data. Keyboard navigation, responsive layouts and the current automated tests are implemented; a full assistive-technology audit remains outstanding.

## Consent and Data Handling

SmartSpectra is CycleWise's core signal source. Camera capture is requested by the local SDK only after an adult confirms eligibility, accepts the notice and starts a check-in; no capture begins automatically. Consent is versioned on each saved SDK observation. SDK telemetry summaries are disabled, but Presage says derived measurements and session metadata are automatically sent for AI Insights involving Anthropic; developers cannot disable that processing. CycleWise does not show the resulting Insight responses or send cycle, symptom or wellbeing context to Presage. Presage's policy says camera images/video and face-derived signals stay on-device.

Current data handling:

- Application entries are stored in a local SQLite-format file at `data/cyclewise.sqlite` by default, using sql.js/WASM behind an Express API bound to `127.0.0.1` during development.
- The app has no user account, cloud sync, analytics service or remote application backend. Fonts are bundled locally.
- The local API owns the SDK and does not store raw video files. Derived measurements are sent through the SDK's authenticated Presage service for processing and automatic Insights involving Anthropic. SDK telemetry summaries are disabled; review Presage's privacy documentation for vendor-side data handling and retention.
- JSON and CSV exports are generated in the browser and downloaded locally. Users can delete any individual entry or SmartSpectra reading on its page, and remove demo records or all records in Settings.
- Local database contents and downloaded exports are not encrypted by this MVP. Anyone with access to the machine/workspace can access the file. Records remain until deleted or the local file/workspace is removed; OS backups are outside app control.
- CycleWise does not make on-demand requests to a CycleWise cloud AI service. The optional Chrome Gemini Nano explanation is user-triggered and runs on-device over aggregate correlation statistics only; Chrome may download the model. Separately, the SDK automatically generates vendor Insights from derived measurements and sends them to Presage and Anthropic; the app does not display those responses. Demo mode is optional and contains fictional cycle, symptom, wellbeing, activity and weight records, but no SmartSpectra measurements; demo records are hidden by default. User-entered weight is not used to diagnose obesity or body composition.

See [PRIVACY.md](https://github.com/ujjavala/cycle-wise/blob/main/PRIVACY.md) for the current full notice. Before distribution, verify the current Presage policies, required user notices/consent, SDK license, and local camera behavior on supported hardware.

CycleWise is a general wellbeing application, not a medical device. It does not diagnose conditions, recommend treatments, predict heart attacks or make medical decisions.

## Agent Session

I used GitHub Copilot to help build CycleWise.

I approached development with a specification-first workflow, breaking the application into smaller phases rather than asking an AI coding assistant to generate everything at once.

The process involved establishing the web architecture, implementing cycle and wellbeing records plus a SmartSpectra-centered signal hub/correlation engine, and integrating the documented Node SDK behind a consented local session API. No fake measurement path was created.

**[Add public GitHub Copilot agent session transcript here.]**

## What's Next?

The next step is validating this local integration on supported camera hardware and then designing a separate production architecture:

- Test real sessions for permission denial, unavailable cameras, network/auth errors, poor signal quality, cancellation and cleanup on each supported OS.
- Complete a full accessibility and assistive-technology review.
- For a hosted product, choose a supported client-side capture architecture, add accounts and authorization, encrypted protected storage, retention/deletion controls, secure deployment, backups, monitoring and operational tests.
- Review Presage's current Terms of Service, privacy policy and SDK redistribution rights before any public/commercial release.

The local try-out now supports real-time sensing and saves consented stable measurements. It is not production-ready or suitable for multi-user sensitive health data. A pulse reading on its own is just a number; a symptom or activity log is just an entry. The product explores personal records together without claiming causation or medical meaning.
