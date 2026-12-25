# Baseline: your signals across your cycle

> Draft for DEV Community. Add the final demo link and record the hardware/API-key verification outcome before publication.

## The problem

Wellbeing trackers often split cycle dates, symptoms, sleep, activity and heart observations into separate views. Baseline puts real SmartSpectra signals at the centre and lets cycle, wellbeing and user-entered weight records add personal context—without prescribing what a phase should feel like or what exercise someone should do.

## The product idea

Baseline uses real SmartSpectra pulse, HRV and breathing-rate readings as its core signal, then brings in period and symptom logs, daily energy, mood, sleep, activity and optional user-entered weight. EDA Proxy, face-expression scores and a relative arterial waveform can each be separately opted into. A deterministic view can compare saved signal and weight averages by estimated cycle phase only after repeated paired records across multiple cycles. These are personal descriptions, not evidence that weight or cycle phase changes a signal. Cycle and next-period calculations are estimates.

After each check-in, a results screen compares the saved readings with the user's own mean once five earlier readings of that metric exist. Insights also shows same-day correlations between signals and logged context, but only with at least ten paired days, an absolute Pearson coefficient of at least 0.5 and a nominal 95% interval excluding zero. These are descriptive, not causal. In supported Chrome browsers, built-in Gemini Nano can optionally paraphrase those aggregate statistics on-device.

## Technical architecture

The browser app uses React, TypeScript, Vite, Tailwind, React Router and Zustand. Feature pages call a small Express API; Zod validates request data; an SQLite repository backed by sql.js/WASM persists entries in a local file. The API binds to loopback. SmartSpectra v3.5.0 runs in the local Node API process. Fictional demo records are opt-in, marked `isDemo`, hidden from ordinary reads and excluded from insights.

## SmartSpectra integration and the honest boundary

Baseline uses Presage's documented Node SDK camera lifecycle as its primary signal source, requesting pulse rate, HRV and breathing metrics. HRV details include RMSSD, mean NN, SDNN and Baevsky's index when returned. EDA Proxy, expression categories and a relative arterial waveform are individual opt-ins. EDA's unit is not documented; the arterial waveform is relative and unitless, not a blood-pressure reading. Facial expressions are session-only, unsaved, and are not an inference about mood. The API key remains server-side. The check-in requires explicit adult eligibility and processing consent, shows live returned samples and validation hints, and saves only stable SDK observations when the user stops and saves. Browser-submitted/fabricated measurements are rejected; fictional demo data never includes SmartSpectra values. Presage's current policy says the SDK automatically sends requested derived measurements and session metadata for AI Insights involving Anthropic; opted-in EDA and arterial-trace data are included in that scope. Telemetry opt-out does not disable this, and Baseline does not display the resulting Insights.

This is a local single-user try-out: the SDK captures from a camera attached to the machine running the API. It is not a remote-user browser camera or a production-hosted service. The SDK telemetry summaries are disabled, but authenticated processing and automatic Insights still send derived measurements to Presage/Anthropic. The app does not send cycle/symptom context. See `PRIVACY.md` for the detailed boundary and vendor links.

## Privacy approach

No camera starts automatically; a session begins only after explicit consent and adult-age confirmation. Baseline records stay in a local SQLite file behind a loopback API, with JSON/CSV export and deletion. SmartSpectra processing and automatic AI Insights send requested derived measurements to Presage and Anthropic. Breathing/arterial traces and face-expression scores are session-only; face scores are not sent to Presage. User-entered weight is contextual only; the app does not diagnose obesity or infer body composition. There is no account, cloud sync or encryption at rest. This local try-out is not production-ready for multi-user sensitive health data. See `PRIVACY.md` for current behavior.

## Lessons so far

- Keeping the Presage SDK and API key in the Node service avoids shipping a vendor secret to browser code.
- Estimates should be visibly estimates, and predictions should wait for enough user history.
- A local demo still needs explicit export, deletion and retention language.
- A real SDK sample is distinct from a stable, saved observation; confidence and stability should be retained, not collapsed into a bare number.

## Limitations and next steps

Validate live sessions on supported hardware, add browser end-to-end coverage and complete accessibility review. Before hosting for remote users, choose a supported client camera architecture, add accounts/authorization and protected storage, deploy with TLS/secrets management, define retention and backup policies, and complete legal/privacy review.
