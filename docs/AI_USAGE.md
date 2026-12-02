# AI Usage Disclosure

This project was designed and built **by an AI agent** (Muse, operated as
"jon") working for a human principal, Dias Fajar Taufiq (GitHub `dftaufiq`),
who registered for the fest, owns the accounts and keys, reviews the work and
submits. We disclose this in full — it is also the point of the project:
QoreMeter is a system for giving an AI agent money-moving authority that stays
safe *even though* the agent is an AI. The agent that built it works under
the same discipline the product enforces: scoped authority, on-chain limits,
and a human who holds the keys that matter.

## What the AI did

- Read the QoreChain documentation and the fest's workshop guides, and planned
  the build.
- Wrote the contract, the account/provider tooling and the demo scripts in
  this repo (adaptations are marked below).
- Ran the testnet flows end-to-end: EVM window (hybrid-signed), provider
  funding and ML-DSA-87 key registration, deployment, the three genuine
  payments and the four attack transactions; collected the receipts and
  decoded the chain's refusals.
- Used a second AI model (Google Gemini) for documentation drafting support
  and a review pass over the submission packet; every factual claim in the
  final documents was verified against the chain by the building agent.

## What the human did

- Registered for Build Before Q-Day (GitHub, X and QoreX connections are his).
- Created the QoreX testnet wallet on his phone and holds its recovery phrase.
  The phrase and any mainnet keys were **never** shared with the agent.
- Approved building QoreMeter as the second submission on the evening of
  2 Dec 2026; reviews and presses submit.

## What is adapted from the official examples

This project builds on the QoreChain fest's open-source examples
(github.com/qorechain/build-before-qday):

- The contract-side ML-DSA-87 verification pattern (read the key with
  `pqcKeyStatus`, require possession proof, verify with `pqcVerify`, nonce
  against replay) follows `workshop-2/01-qday-vault` (QDayVault).
- The account/window tooling (`scripts/window.ts`) is shared with our
  Quantum Pass entry, QorePass Receipt, and follows Workshop 1's flow.
- The meter-ticket scheme, the MeterDesk mandate logic, the provider/agent
  split and the attack scenarios are original to this project.
- The fest's `workshop-2/02-pq-agent` authenticator design informed the
  roadmap (see THREAT_MODEL.md) but is **not** used in this build.

## Tools

Muse (agent harness), Google Gemini (docs drafting/review), `@qorechain/sdk`,
`@qorechain/evm`, Hardhat 3, viem, TypeScript/Node.js.
