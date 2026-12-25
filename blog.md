# Baseline: your signals across your cycle

*This is a submission for the [Presage SmartSpectra SDK Challenge: Round Two](https://dev.to/challenges/presage-2026-12-09)*

## What I Built

Cycle apps help you follow dates. A pulse reading gives you a different kind of information, but on its own it's just a number. I built **Baseline** to put those views side by side: camera-based pulse, HRV and breathing, read against your own history and estimated cycle phase.

You can also log symptoms, sleep, energy, mood, stress and activity. EDA Proxy, face-expression estimates and a relative arterial waveform are optional; they are not needed for the core check-in. Readings come from the consented Presage SmartSpectra SDK—Baseline doesn't invent them.

Today, Baseline lets you:

- Track periods and symptoms, and add everyday wellbeing or activity notes.
- Compare saved signals with your own history and estimated cycle phases.
- See a tentative pattern when at least two core signals move outside your recent range; EDA and face scores don't drive it.
- Explore signal/context associations after enough real readings and notes have accumulated.
- Ask Gemini Nano for an optional, on-device explanation of eligible aggregate correlations.
- Export or delete your local records, and try the app with clearly marked demo data.

The idea is simple: give real measurements some personal context, without telling anyone what they should feel or treating an early pattern as a diagnosis.

## Demo

**[Add demo video here]**

### Screens from the app

These are screenshots of an empty account or the optional demo mode (marked with a yellow banner). None shows a live SmartSpectra reading.

![Baseline home screen with empty pulse, HRV and breathing rate cards above a four-phase cycle view](https://raw.githubusercontent.com/ujjavala/baseline-signals/main/docs/screenshots/overview.png)

*An empty account: signal cards wait for a real reading.*

![Earlier SmartSpectra check-in consent screenshot with a data notice, required consent checkboxes and a disabled Start real check-in button](https://raw.githubusercontent.com/ujjavala/baseline-signals/main/docs/screenshots/consent.png)

*Consent: the required checks gate capture. The current screen also has separate optional signal controls.*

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
4. For a real check-in, use a supported computer with a camera, network access and a key authorized for the requested metrics. The API machine—not a remote browser—captures video. Users must be 18+ and consent before capture.
5. To explore without a camera session, choose **Settings → Try the demo**. Demo records are fictional and contain no SmartSpectra readings.

Run the checks with `npm run typecheck`, `npm test`, `npm run lint` and `npm run build`.

I checked the app routes and local API. Tests use a mocked SDK; I haven't run a live camera session.

This is a local, single-user prototype—not a hosted service. Review the [privacy notice](https://github.com/ujjavala/baseline-signals/blob/main/PRIVACY.md) before trying a real session. Presage's SDK is proprietary; check its current terms before distributing the app.

## How It Responds to Human Signals

Baseline starts with measurements, then lets cycle and everyday context add meaning. It doesn't fill empty states with sample readings or tell users what a signal means for everyone.

The pattern card is deliberately modest: it needs 10 earlier days of stable data for a signal, and at least two of pulse, HRV and breathing must move beyond the user's recent range in the same direction. Two agreeing signals make a tentative pattern; three make it more consistent. EDA, expressions and waveforms are excluded. This is not a mood, mental-health or medical assessment, and SDK confidence is not a probability that a result is correct.

![Signal history page with the SDK version, pulse, HRV and breathing metrics, and an empty observations panel](https://raw.githubusercontent.com/ujjavala/baseline-signals/main/docs/screenshots/signals.png)

*Signal history before a first check-in, with a plain-language guide to each signal.*

### Integrating SmartSpectra

By default, the SDK requests pulse, HRV and breathing. HRV stores RMSSD, plus mean NN, SDNN and Baevsky's autonomic-balance index when available. Chest and abdomen breathing traces are shown live by default. These extra measurements each have their own opt-in:

- **EDA Proxy:** may take over 35 seconds to appear; Presage doesn't document its unit. It reflects autonomic activity, not a specific emotion or cause.
- **Arterial waveform:** relative and unitless—not a blood-pressure reading. Shown live and not saved.
- **Facial expressions:** only the documented categories are requested: angry, contempt, disgust, fear, happy, neutral, sad and surprise. “Frown” isn't a category. Scores stay on-device for the session; they aren't saved or treated as feelings.

Only stable pulse, HRV, breathing-rate and opted-in EDA readings are saved in a regular check-in; waveforms and face scores are discarded when the session ends. Paced-breathing sessions save nothing. The SDK also sends requested derived measurements and session metadata to Presage for automatic Insights involving Anthropic; this can't be disabled. Baseline doesn't show those Insights or send cycle and wellbeing logs.

The integration follows Presage's [Node API reference](https://presagetech.com/docs/smartspectra-sdk/nodejs/api-reference), [metrics guide](https://presagetech.com/docs/smartspectra-sdk/nodejs/metrics), [data types](https://presagetech.com/docs/smartspectra-sdk/data-types) and [measurement-quality guide](https://presagetech.com/docs/smartspectra-sdk/measurement-quality). The SDK runs in the local API process, requires consent, and stops at two minutes. It captures from the API machine, not the browser user's computer.

### From signals to context

Baseline compares stable, non-demo readings with the context people choose to log. It waits for at least 10 matched days, an absolute correlation of at least 0.5, and a nominal 95% interval that excludes zero before showing an association. That's a description of these records—not evidence of cause or a forecast. The calculation doesn't adjust for cycle phase, time trends, repeated observations or multiple comparisons. Phase summaries need three readings; cycle-and-weight comparisons need three paired dates per phase across at least two cycles.

![Insights page with no readings yet, a note that correlations need at least ten paired days, and a disabled Explain correlations button](https://raw.githubusercontent.com/ujjavala/baseline-signals/main/docs/screenshots/insights.png)

*Insights with no readings: no pattern is shown, and the AI explanation stays disabled.*

If Chrome supports Gemini Nano, **Explain correlations** can paraphrase eligible aggregate results on-device. It doesn't receive raw records or notes. This is separate from the SDK's automatic Presage/Anthropic processing.

## Prize Categories

**Best Accessibility or Wellbeing Use**

I built Baseline for adults who menstruate and want to explore their own signals across a cycle—without being told what is “normal.” People choose what to track, and the app keeps its explanations plain and cautious. The layout supports keyboard use and smaller screens; a full assistive-technology audit is still needed.

## Consent and Data Handling

Camera capture starts only after an adult confirms they are 18+, reviews the notice and consents. The SDK runs on the API machine; Baseline doesn't store video.

- The local app database is `data/baseline.sqlite` by default. There are no accounts, cloud sync or analytics, and the database is not encrypted.
- Presage says the SDK automatically sends requested derived measurements and session metadata for Insights involving Anthropic. This cannot be disabled; opted-in EDA and arterial data may be included. Baseline doesn't send cycle or wellbeing logs and doesn't show the vendor's Insights. SDK telemetry summaries are disabled, which is separate from Insights processing.
- Presage says face-derived signals stay on-device. Expression scores are optional, session-only, and not saved by Baseline.
- JSON/CSV export and deletion happen locally. Demo records are fictional and never include SmartSpectra readings.
- Gemini Nano is a separate, optional on-device explanation of aggregate correlations; it doesn't receive raw records or notes.

See the [full privacy notice](https://github.com/ujjavala/baseline-signals/blob/main/PRIVACY.md) and Presage's current policies before trying a session. Baseline is for general wellbeing, not diagnosis or treatment.

