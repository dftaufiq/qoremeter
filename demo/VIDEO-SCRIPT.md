# Video script — QoreMeter (≤ 3:00) — as produced 2 Dec 2026

The shipped video (`demo-video.mp4`, ~1:45) is a narrated slide film: scene
cards rendered from the real run data, because the public explorer's
testnet toggle cannot be driven by our screenshot tooling. Every number
and hash shown comes from `demo/onchain-run.json` / `docs/EVIDENCE.md`.

| Scene | Visual | Narration |
|---|---|---|
| 1 | Featured image (title) | "An AI agent with a payment key is one prompt injection away from an empty wallet. QoreMeter puts the limits on the chain: every API bill is a ticket signed post-quantum by the provider, and the chain itself enforces the agent's mandate." |
| 2 | Card: three roles | "Three roles. The provider signs each meter ticket with its ML-DSA-87 key, registered on chain with proof of possession. The agent holds no limit logic at all. And MeterDesk, the contract, checks every ticket against the chain's own key registry before a single wei moves." |
| 3 | Card: the live run | "Here is the live run on the Diana testnet. Three genuine tickets — a quarter QOR, one QOR, one QOR — each verified by the pqcVerify precompile and paid. The provider's balance rises by exactly two point two five QOR." |
| 4 | Card: attack reel | "Now the attacks, broadcast as real transactions. A ticket signed by an unregistered key: Bad Provider Signature. A replayed ticket: Ticket Already Used. Two QOR against a one QOR cap: Over Per Payment Cap. And a ticket that would break the daily cap: Over Daily Cap. Every refusal is the chain's, not the app's." |
| 5 | Closing card | "QoreMeter. One call, one ticket, verified on chain — an agent whose budget survives its own bugs. Built before Q-Day." |

Production notes: narration is TTS (the fest form accepts it; the human
principal re-voices entries when time allows). 1080p, all figures legible,
full tx hashes live in `docs/EVIDENCE.md`.
