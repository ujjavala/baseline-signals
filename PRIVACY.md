# Baseline privacy notice

Baseline handles sensitive wellbeing information. This notice describes the current local try-out implementation. It is not a production privacy guarantee or legal advice.

## Camera and SmartSpectra

- Opening Baseline or the check-in page does not access the camera. Capture starts only after the user reviews and accepts the current consent notice and presses **Start real check-in**.
- The Node.js SmartSpectra SDK opens the default camera on the machine running the local API. The browser does not receive the Presage API key and does not send camera frames to Baseline over its HTTP API. Presage's SDK privacy policy says camera images/video and face-derived signals are processed on-device and are not sent to Presage.
- By default, Baseline requests breathing metrics, pulse rate and HRV. HRV stores RMSSD as its primary value and retains mean NN, SDNN and Baevsky's index when returned. EDA Proxy, facial-expression estimates and a relative arterial waveform each require a separate opt-in. EDA has no documented unit and may take over 35 seconds to produce its first sample. The arterial waveform is relative and unitless, not a blood-pressure measurement. Presage's current SDK privacy policy says the SDK automatically sends requested derived measurements, session identifiers and request metadata to Presage to generate AI Insights; opted-in EDA and arterial waveform data are within that processing scope. Presage says Anthropic is used to generate those Insights. Automatic Insights cannot currently be disabled by developers or end users. Baseline does not display or use the generated Insight responses.
- Breathing and relative arterial waveforms are displayed live and discarded when the session ends. Face-expression categories (angry, contempt, disgust, fear, happy, neutral, sad and surprise) are also opt-in, session-only and not saved or sent to Presage. They classify visible expressions; they do not establish felt emotion, mood or psychological state. “Frown” is not a documented SDK category.
- Baseline does not send cycle, symptom, mood, sleep or activity history or user-written prompts to Presage. The SDK's automatic Insight processing still sends derived SmartSpectra measurements; do not treat telemetry opt-out as disabling that processing.
- SDK telemetry summaries are explicitly disabled with `enableTelemetry: false`. This disables telemetry reporting, not account authentication, model delivery or automatic Insights. Baseline does not run device-readiness diagnostics.
- Presage states that SmartSpectra SDK Insights requests/responses are retained while the developer account is active and deleted within 60 days after account closure; U.S. processing and other vendor terms may apply. Contact Presage for access/deletion requests relating to data held by Presage; Baseline does not provide remote deletion controls.
- Presage's SDK terms restrict use to people aged 18 or older. The check-in requires an age confirmation before a session can start.
- Stable SDK-returned pulse, HRV, breathing-rate and optionally EDA samples are saved when the user stops and saves a session; HRV details are stored with the HRV sample. Unstable samples are displayed during capture but are not persisted. Cancelling or leaving the check-in page discards captured readings. Capture stops after two minutes at most; stable readings from a timed-out session are held only in server memory until the user saves or discards them, another session starts or the API process stops.
- Measurements record the metric, value, documented or explicitly unspecified unit, SDK timestamp, confidence/stability, a consent timestamp and notice version. The app does not accept measurements posted directly by the browser. SDK stability and confidence are not probabilities that an individual result is correct.

Before using SmartSpectra, review Presage's [SmartSpectra SDK privacy policy](https://presagetech.com/legal/privacy-policy), [SDK telemetry documentation](https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy) and [Terms of Service](https://physiology.presagetech.com/tos). Vendor policies can change; the SDK consent notice links to these sources.

## Data stored by Baseline

Baseline is built around SmartSpectra readings, with user-entered period dates, symptoms, daily energy/mood/sleep/stress, activities and optional weight as personal context. Stable readings are stored only after the user consents and completes a session. These records are stored in SQLite format using sql.js/WASM at `data/baseline.sqlite` by default (or `BASELINE_DB_PATH`). The data directory is git-ignored.

The local API binds to `127.0.0.1`. This app has no account, login, cloud sync, remote database, encryption-at-rest or multi-user isolation. Anyone with access to the machine or database file can access its contents. Do not expose the API to a network or use this try-out to store other people's sensitive data.

Baseline's deterministic patterns are computed locally from records visible in the app. Correlations use same-day aggregates and require at least ten paired days, an absolute Pearson coefficient of at least 0.5, and a nominal 95% interval that excludes zero. The interval is not adjusted for cycle phase, time trends, repeated-day dependence or multiple comparisons. Demo rows are fictional, explicitly marked `isDemo`, hidden from ordinary app reads by default, excluded from insights, and shown only after the user chooses **Settings → Try the demo**. Demo data does not contain SmartSpectra readings.

Insights includes an optional, user-triggered explanation through Chrome's built-in Gemini Nano Prompt API when the browser and device support it. Only aggregate correlation statistics (signal/context labels, coefficient, interval and paired-day count) are passed to that local model; raw records, dates and notes are not. Google documents that inference with the built-in model does not send data to Google or another third party; Chrome may need an initial model download, and availability/hardware requirements vary. This optional explanation is separate from the SmartSpectra SDK's automatic Presage/Anthropic processing described above, which still occurs during real measurement sessions.

## Sharing and telemetry

- Baseline sends user-entered records from the browser to the local API process through the Vite development proxy.
- During a consented session, the Node SDK authenticates to Presage and uses its service for SmartSpectra model processing. The app does not include personal cycle or symptom context in those requests.
- SDK telemetry summaries are disabled. The vendor documentation says telemetry reports can include SDK/runtime/session/performance/quality metadata when enabled, and that authenticated requests may be correlated to an account. Telemetry opt-out does not disable other SDK service traffic.
- No Baseline analytics service is configured. Fonts are bundled locally.
- `npm install` contacts package registries during development setup, but does not transmit the local app database.

## Retention, deletion and export

Records remain in the local database until deleted individually on their own pages, deleted using Settings, by removing the database file while the API is stopped, or by removing the workspace. Deleting demo entries removes only rows marked as fictional demo data. Delete-all removes all Baseline rows but keeps the empty database schema. The OS may retain backups or snapshots outside the app's control.

JSON and CSV exports are generated in the browser and downloaded locally. Protect or delete exported copies separately; they may contain sensitive records. Exports include only records currently visible in the app, so demo rows are included only while demo mode is enabled.

## Limitations

This is a local single-user try-out, not a production health-data service. It has no user authentication, encrypted storage, remote hosting, backup/restore, production monitoring or account-level retention management. Cycle phase and next-period dates are estimates; SmartSpectra outputs are for general wellbeing information and are not cleared for medical diagnosis or treatment. Baseline is not a medical device and does not replace professional advice.
