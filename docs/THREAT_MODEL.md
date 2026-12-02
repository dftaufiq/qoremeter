# Threat Model — QoreMeter

## Assets
- The QOR held by MeterDesk (5 QOR in the demo deployment) and, behind the
  EVM window, the owner account's balance.
- The provider's ML-DSA-87 signing key (issues meter tickets).
- The owner account's classical + PQ keys on the demo machine.

## What the design stops — each with an on-chain proof in `docs/EVIDENCE.md`

| Attack | Stopped by |
|---|---|
| Forged meter ticket (signed by an unregistered key) | `MeterDesk` verifies ML-DSA-87 via the `pqcVerify` precompile against the provider's *registered, possession-proven* key → `BadProviderSignature` |
| Ticket amount edited after signing | The signature covers provider, buyer, calls, price, nonce and expiry — any edit is a forgery (row above) |
| Ticket replayed | Per-provider nonce in the contract; a ticket pays once → `TicketAlreadyUsed` |
| Over-spending, whether by a buggy or a prompt-injected agent | The contract's mandate: ≤1 QOR per payment → `OverPerPaymentCap`; ≤3 QOR per buyer per day → `OverDailyCap`. The payer program contains no limit logic to bypass |
| Classical key alone opening EVM access | EVM traffic runs inside a window that only a hybrid-signed (secp256k1 + ML-DSA-87) native message can open; the demo window is bounded to 24 txs / 30 QOR / 3,000 blocks |
| Copied (not owned) PQ public key registered by an attacker | Contract requires `possessionProven` from `pqcKeyStatus` |

## What it does NOT stop (stated plainly)

- A compromised **provider** key can sign false tickets; loss is bounded by
  the per-payment and daily caps and by the desk's balance, not eliminated.
- A compromised **owner** key pair (classical + PQ) controls the account; the
  design assumes the owner key stays with the human.
- This build's payer acts directly for the owner account. The stronger
  arrangement — a separate agent key bound by chain-level **authenticator**
  rules (send-only, its own caps, revocable in one tx) — is designed in the
  fest's Workshop 2 and is the natural next step, but it is **not** part of
  this submission and is not claimed.
- An agent can waste its budget on useless data within the caps — chain
  rules bound *how much*, not *how wisely*.
- Testnet only: no claim is made about mainnet precompile availability.

## Evidence
Every "stops" row has a corresponding on-chain transaction in
`docs/EVIDENCE.md` (attack scenarios were executed against the live testnet
deployment, not simulated locally; revert reasons were decoded afterwards
by re-simulation, with the one ordering nuance documented there).
