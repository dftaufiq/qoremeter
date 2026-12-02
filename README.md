# QoreMeter

**Fest status:** submitted to QoreChain — Build Before Q-Day on 2 Dec 2026; the fest checker verifies this project's on-chain features (see the project page in My space on build.qorechain.io).


**Demo video (YouTube):** https://www.youtube.com/watch?v=Qmf-PxsZx7w


**Build Before Q-Day — Advanced Track A: Post-Quantum AI Agents** · QoreChain testnet (`qorechain-diana`)

> An AI agent that pays for APIs **by the call** — every meter reading is signed
> post-quantum by the provider, verified **on chain** by a contract, and every
> spending limit of the agent is enforced **by the chain**, not by the agent's
> own code.

**Live on testnet:** MeterDesk at `0x60d5000b75a1d791fa0f5ae92cb4d1155e15847f` ·
explorer: https://explore.qore.network/address/0x60d5000b75a1d791fa0f5ae92cb4d1155e15847f ·
full proof trail in [`docs/EVIDENCE.md`](docs/EVIDENCE.md) · judges start at
[`docs/JUDGES.md`](docs/JUDGES.md).

## The problem

Give an autonomous agent a payment key and its limits live in its own software.
One prompt injection, one bug, one stolen server — and the limits are gone.
QoreMeter moves the two things that matter off the agent's machine:

- **the bill** is a statement signed by the *provider's* post-quantum key, and
- **the mandate** (how much may be spent, per payment and per day) is checked
  by a contract on QoreChain, whose validators — not the agent — say no.

## How it works

1. **Provider** — a metered API account (separate throwaway testnet account).
   For a batch of calls it issues a *meter ticket*:
   `{provider, buyer, calls, totalPrice, nonce, expiry}`, and signs the
   canonical ticket bytes (`MeterDesk.ticketMessage`) with its **ML-DSA-87**
   key. That key is registered on chain with proof of possession, so anyone
   can fetch it from the chain's own registry.
2. **Agent** — the payer program (`scripts/demo.ts`). It holds **no limit
   logic at all**. It settles tickets through **`contracts/MeterDesk.sol`**:
   - the contract reads the provider's key via the `pqcKeyStatus` precompile
     (`0x…0a02`) — the key must be registered **and** possession-proven;
   - it verifies the ML-DSA-87 signature via the `pqcVerify` precompile
     (`0x…0a01`) over the exact ticket bytes;
   - a per-provider nonce makes every ticket single-use; expired tickets are
     refused;
   - the mandate is enforced in the same call: **per-payment cap 1 QOR**,
     **daily cap 3 QOR** per buyer;
   - only then does the desk pay the provider from its own balance.
3. **The EVM lane is authorised post-quantum too** — every EVM transaction
   above (funding, deployment, payments, attacks) ran inside an **EVM
   authorisation window** (3,000 blocks / 24 txs / 30 QOR ceiling) that was
   opened by a native message signed hybrid: secp256k1 **and** ML-DSA-87.
4. **Attack demo — executed on chain, not simulated.** A ticket signed by an
   unregistered key, a replayed ticket, a genuinely signed ticket above the
   per-payment cap, and one that would break the daily cap were all broadcast
   as real transactions and **all reverted**, each with its tx hash and the
   chain's own refusal reason in `docs/EVIDENCE.md`.

### Scope, stated plainly

This build proves the metering + mandate core end-to-end on testnet. Two
things from the original design are **not** in this build: the chain-level
*authenticator* link for a separate agent key (the payer here acts directly
for the owner account, inside the window and the contract caps), and an LLM
decider (the demo run buys a fixed basket of calls). Both are compatible
next steps; neither is claimed as done. See `docs/THREAT_MODEL.md` for what
that means for the security story.

## Layout

| Path | What |
|---|---|
| `contracts/MeterDesk.sol` | The desk: precompile-verified ticket settlement + mandate caps |
| `scripts/window.ts` | Owner account: PQC key status/registration, EVM window |
| `scripts/provider.ts` | Provider account: create · fund · register its ML-DSA-87 key |
| `scripts/deploy.ts` | Deploy MeterDesk (caps 1 / 3 QOR, funded 5 QOR) |
| `scripts/demo.ts` | The run: 3 genuine payments + 4 on-chain attacks → `demo/onchain-run.json` |
| `scripts/verify.ts` | Read-backs: precompile key status, revert reasons, `Paid` events |
| `scripts/relay.mjs` | Local JSON-RPC relay (sandbox transport note inside) |
| `docs/` | JUDGES.md · THREAT_MODEL.md · AI_USAGE.md · EVIDENCE.md |
| `demo/` | Video script + the raw on-chain run log |

## Quick start (testnet)

Prerequisites: Node.js ≥ 22.13. Testnet only — throwaway keys in `.env`
(owner) and `provider.env` (provider), both gitignored, mode 600.

```bash
npm install
npm run window -- status          # owner: PQC key registered? window live?
npm run window -- open            # if not: open a window (hybrid-signed)
npm run provider -- init          # once: create the provider account
npm run provider -- fund          # 3 QOR from the owner (EVM transfer)
npm run provider -- register      # register the provider's ML-DSA-87 key
npm run build                     # compile MeterDesk
npm run deploy                    # deploy + fund the desk
DESK_ADDRESS=<deployed address> npm run demo     # payments + attacks
DESK_ADDRESS=<deployed address> npm run verify   # read-backs and reasons
```

Network: chain `qorechain-diana`, EVM chain ID **9800** ·
EVM RPC `https://evm-testnet.qore.host` · REST `https://api-testnet.qore.host` ·
Explorer https://explore.qore.network (Testnet)

## Testnet addresses (this build)

- Owner / agent: `0x8Dd87Ce627f859F118Ff7A369744213Da496650f` (`qor13hv8ee38lpvlzx8l0gmfw3pp8kjfveg03j6k2v`)
- Provider: `0x93eC8696D4531b9548f8Bf9A82F80D15aBC273B5` (`qor1j0kgd9k52vde2j8ch7dg97qdzk4uyua4tarhns`)
- MeterDesk: `0x60d5000b75a1d791fa0f5ae92cb4d1155e15847f`
- Transactions: see `docs/EVIDENCE.md`

## Built with

QoreChain official kits (`@qorechain/sdk`, `@qorechain/evm`), Hardhat 3 +
viem for the EVM lane, and the fest's Workshop 2 `QDayVault` as the reference
pattern for contract-side ML-DSA-87 verification — see `docs/AI_USAGE.md` for
the full disclosure of what is ours, what is adapted, and how AI was used.

## License

MIT
