# QoreMeter — agent

The agent side of QoreMeter is the payer: it takes meter tickets from the
provider and settles them through `MeterDesk`. Its defining property is
what it does **not** contain: **there is no limit check in this code.**
The mandate — ≤ 1 QOR per payment, ≤ 3 QOR per day — is enforced by the
contract on chain, so a buggy or manipulated payer cannot exceed it; the
chain refuses, as the attack run demonstrates (`docs/EVIDENCE.md`).

## Roles in this build

| Role | Account | Notes |
|---|---|---|
| Owner / agent | `0x8Dd87Ce627f859F118Ff7A369744213Da496650f` | Funds the desk, opens the EVM window (hybrid-signed), sends the settlement and attack transactions |
| Provider | `0x93eC8696D4531b9548f8Bf9A82F80D15aBC273B5` | Signs tickets with its registered ML-DSA-87 key; receives the payments |

## Where the code lives

- `scripts/demo.ts` — the settlement run: three genuine tickets paid,
  four attacks broadcast and refused on chain; results in
  `demo/onchain-run.json`.
- `scripts/verify.ts` — read-backs: provider key status from the
  precompile, decoded revert reasons, `Paid` events.
- `scripts/window.ts` — the owner account's PQC key + EVM window tooling.

## Roadmap note (not in this build)

The stronger arrangement from the fest's Workshop 2 — a *separate* agent
key bound by chain-level authenticator rules (send-only, its own caps,
one-tx revoke) plus an LLM decider choosing what to buy — is the designed
next step. It is not part of this submission and is not claimed here;
the contract mandate already bounds what this payer can spend.
