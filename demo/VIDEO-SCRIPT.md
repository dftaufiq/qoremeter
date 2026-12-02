# Video script — QoreMeter (≤ 3:00)

Target 2:30–2:50. Screen recording of terminal + explorer; no face cam needed.

| Time | Scene | Narration要点 |
|---|---|---|
| 0:00–0:20 | Title + one-line problem | "An AI agent with a payment key is one prompt injection away from an empty wallet. QoreMeter puts the limits on the chain." |
| 0:20–0:50 | Architecture in one diagram; the three keys | Owner / agent / gas; authenticator rules shown read back from chain (`agent.mjs rules`) |
| 0:50–1:30 | Happy path live | Agent does its research task, calls the metered API, pays a real ticket on Diana; cut to explorer: payment + `pq status` read-back |
| 1:30–2:20 | Attack reel (fast cuts, each with the chain's refusal) | Forged ticket → edited amount → replay → classical key alone → over daily cap. "Every refusal is the chain's, not the app's." |
| 2:20–2:45 | Revoke + closing | Owner revokes the agent in one tx; final payment attempt refused. Tagline + repo link |

Checklist: record at 1080p · explorer on Testnet toggle · all tx hashes
legible · subtitles for the refusal messages · upload unlisted/public per
fest form · link in README + submission form before 2 Dec 12:00 UTC.
