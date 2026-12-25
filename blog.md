# Baseline: your signals across your cycle

*This is a submission for the [Presage SmartSpectra SDK Challenge: Round Two](https://dev.to/challenges/presage-2026-12-09)*

## What I Built

Cycle apps are good at dates; daily journals capture how a day felt. I built **Baseline** to bring those views together with camera-based pulse, HRV and breathing readings, alongside personal history and estimated cycle phase.

People can also log symptoms, sleep, energy, mood, stress and activity. A check-in includes HRV details and live chest/abdomen breathing traces, with separate opt-ins for EDA Proxy, facial-expression categories and a relative arterial waveform.

With Baseline, people can:

- Track periods, symptoms and everyday wellbeing.
- Compare saved signals with their own history and estimated cycle phases.
- See a personal signal pattern when at least two core signals move beyond their recent range together.
- Explore relationships between signals and the context they choose to log.
- Ask Gemini Nano for an on-device explanation of eligible aggregate correlations.
- Export or delete local records, or explore with clearly marked demo data.

Baseline gives personal measurements context, so people can explore their own patterns over time.

## Demo

### Screens from the app

Screenshots from the main app and optional demo mode.

![Baseline home screen with empty pulse, HRV and breathing rate cards above a four-phase cycle view](https://raw.githubusercontent.com/ujjavala/baseline-signals/main/docs/screenshots/overview.png)

*An empty account: signal cards wait for a real reading.*

![SmartSpectra check-in consent screen with a data notice, required consent checkboxes and a disabled Start real check-in button](https://raw.githubusercontent.com/ujjavala/baseline-signals/main/docs/screenshots/consent.png)

*Consent: users review the data notice before capture.*

![My cycle page in demo mode with day 4, an estimated menstrual phase and a December calendar with five logged period days](https://raw.githubusercontent.com/ujjavala/baseline-signals/main/docs/screenshots/my-cycle.png)

*My cycle, demo data: logged days are solid; phases are estimates.*

![Wellbeing page in demo mode with daily check-in and movement forms above the trend charts](https://raw.githubusercontent.com/ujjavala/baseline-signals/main/docs/screenshots/wellbeing.png)

*Wellbeing, demo data: the context that sits alongside signals.*

![Settings page in demo mode with JSON and CSV export buttons and a button to exit the demo and remove its data](https://raw.githubusercontent.com/ujjavala/baseline-signals/main/docs/screenshots/settings.png)

*Settings: export records or remove demo data.*

## Code

**GitHub repository:** [github.com/ujjavala/baseline-signals](https://github.com/ujjavala/baseline-signals)

The repository includes the app, setup instructions and privacy notes.

### Run Baseline locally

1. Install Node.js 22.12 or newer, clone the repository and run `npm install`.
2. Copy `.env.example` to `.env` and add your Presage key as `PRESAGE_API_KEY`. Keep it server-side; never use a `VITE_` prefix.
3. Run `npm run dev`. Open the Vite URL; the local API listens on `127.0.0.1:4174`.
4. For a SmartSpectra check-in, run the API on a supported computer with a camera, network access and a key authorized for the requested metrics. Users must be 18+ and consent before capture.
5. To explore the demo, choose **Settings → Try the demo**. It includes clearly marked fictional cycle and wellbeing records.

Run the checks with `npm run typecheck`, `npm test`, `npm run lint` and `npm run build`.

See the [privacy notice](https://github.com/ujjavala/baseline-signals/blob/main/PRIVACY.md) for details about data handling.

## How It Responds to Human Signals

Baseline compares stable pulse, HRV and breathing readings with each person's recent history. Once there are 10 earlier days for a signal, the app looks for two or more core signals moving beyond that person's recent range in the same direction. Two aligned signals create a tentative pattern; three make it more consistent. EDA, facial-expression categories and waveforms add extra context to a check-in.

![Signal history page with the SDK version, pulse, HRV and breathing metrics, and an empty observations panel](https://raw.githubusercontent.com/ujjavala/baseline-signals/main/docs/screenshots/signals.png)

*Signal history before a first check-in, with a plain-language guide to each signal.*

### Integrating SmartSpectra

Baseline uses Presage's Node SDK. A standard check-in measures pulse, HRV and breathing; HRV includes RMSSD, mean NN, SDNN and Baevsky's autonomic-balance index when available. Chest and abdomen breathing traces appear live. Separate opt-ins add EDA Proxy, a relative arterial waveform, and live facial-expression categories.

Stable pulse, HRV, breathing-rate and opted-in EDA readings are saved to the user's local records. The SDK sends requested measurements and session metadata to Presage for automatic Insights involving Anthropic. Cycle and wellbeing logs remain in Baseline.

The integration follows Presage's [Node API reference](https://presagetech.com/docs/smartspectra-sdk/nodejs/api-reference), [metrics guide](https://presagetech.com/docs/smartspectra-sdk/nodejs/metrics), [data types](https://presagetech.com/docs/smartspectra-sdk/data-types) and [measurement-quality guide](https://presagetech.com/docs/smartspectra-sdk/measurement-quality). A consented SDK session runs through the local API.

### From signals to context

Baseline compares stable readings with the context people choose to log. It highlights associations after at least 10 matched days, when the absolute correlation is 0.5 or greater and the nominal 95% interval excludes zero. Phase summaries need three readings; cycle-and-weight comparisons use at least three paired dates per phase across two cycles. These views help people explore patterns in their own records.

![Insights page with no readings yet, a note that correlations need at least ten paired days, and a disabled Explain correlations button](https://raw.githubusercontent.com/ujjavala/baseline-signals/main/docs/screenshots/insights.png)

*Insights with no readings: no pattern is shown, and the AI explanation stays disabled.*

With a supported Chrome browser, **Explain correlations** uses Gemini Nano to paraphrase eligible aggregate results on-device. It receives signal/context labels and summary statistics, not raw records or notes. This is separate from the SDK's automatic Presage/Anthropic processing.

## Prize Categories

**Best Accessibility or Wellbeing Use**

I built Baseline for adults who menstruate and want to explore their own signals across a cycle. People choose what to track, and the app pairs personal readings with everyday context using clear, approachable language.

## Consent and Data Handling

Camera capture starts after an adult confirms they are 18+, reviews the notice and consents. The SDK runs through the local API, and Presage's policy describes on-device handling for camera images and face-derived signals.

- Stable measurements are saved in the local SQLite database. Users can export records as JSON/CSV or delete them.
- The SDK sends requested measurements and session metadata to Presage for automatic Insights involving Anthropic. Cycle and wellbeing logs are not sent by Baseline; SDK telemetry summaries are disabled.
- Optional Gemini Nano explanations run on-device using aggregate correlations.
- Demo records are fictional, marked as demo, and kept separate from SmartSpectra measurements.

See the [full privacy notice](https://github.com/ujjavala/baseline-signals/blob/main/PRIVACY.md) and Presage's policies for details. Baseline is designed for general wellbeing reflection.

