# For Judges — the five-minute route

**QoreMeter**: the on-chain settlement layer for an AI agent that pays for
API calls one at a time. Every meter ticket is signed post-quantum by the
provider (here, a signing account issuing tickets for batches of metered
calls) and verified on chain; the agent's spending mandate is enforced by
the chain, not by the agent.

## 1. See it run (2 minutes)

- Demo video (≤ 3 min): _link to be added_
- Live on testnet: MeterDesk at `0x60d5000b75a1d791fa0f5ae92cb4d1155e15847f` ·
  https://explore.qore.network/address/0x60d5000b75a1d791fa0f5ae92cb4d1155e15847f (Testnet)

## 2. The three checks that matter (2 minutes)

| Claim | Where to verify |
|---|---|
| Provider tickets are real ML-DSA-87 signatures, checked on chain | `contracts/MeterDesk.sol` → `pay()` calls `pqcKeyStatus` + `pqcVerify` (precompiles `0x…0a02` / `0x…0a01`); three genuine payment txs are linked in `docs/EVIDENCE.md`, each with its `Paid` event |
| The mandate lives on chain, not in the agent's code | `scripts/demo.ts` (the payer) contains **no** cap checks — the caps are the contract's immutable `perPaymentCap` (1 QOR) and `dailyCap` (3 QOR); read them back on the explorer or with `scripts/verify.ts` |
| Attacks fail on chain, not in a simulation | `docs/EVIDENCE.md`: forged ticket → `BadProviderSignature`; replayed ticket → `TicketAlreadyUsed`; 2 QOR ticket → `OverPerPaymentCap`; day-breaking ticket → `OverDailyCap`. Each is a real, reverted transaction |

## 3. What it does not protect against (1 minute)

See `docs/THREAT_MODEL.md` — including the honest limits: a compromised
*provider* key can sign false tickets up to the caps; the caps bound the loss,
they do not make it zero. Also stated there: this build does **not** use the
chain-level authenticator link or an LLM decider — the payer acts for the
owner account inside a hybrid-opened EVM window and the contract's caps.

## Run it yourself

README → Quick start. The full run (3 payments + 4 attacks) takes about a
minute against the live testnet deployment and reproduces `demo/onchain-run.json`.
