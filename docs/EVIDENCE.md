# Evidence — on-chain proof for every claim

_All entries are QoreChain testnet (Diana, EVM chain ID 9800). Explorer: https://explore.qore.network (switch to Testnet). Every hash below is a real transaction from the build run on 2 Dec 2026; the raw machine log of the run is `demo/onchain-run.json`._

## Accounts

- Owner / agent (buyer): EVM `0x8Dd87Ce627f859F118Ff7A369744213Da496650f` · Cosmos `qor13hv8ee38lpvlzx8l0gmfw3pp8kjfveg03j6k2v` — its ML-DSA-87 key was registered during the QorePass build (26 Nov 2026).
- Provider: EVM `0x93eC8696D4531b9548f8Bf9A82F80D15aBC273B5` · Cosmos `qor1j0kgd9k52vde2j8ch7dg97qdzk4uyua4tarhns` — a separate throwaway account whose only job is signing meter tickets.
- MeterDesk contract: `0x60d5000b75a1d791fa0f5ae92cb4d1155e15847f`
  - Explorer: https://explore.qore.network/address/0x60d5000b75a1d791fa0f5ae92cb4d1155e15847f
  - Mandate: per-payment cap **1 QOR**, daily cap **3 QOR** per buyer; funded with **5 QOR** at deployment.

## Setup transactions

| Step | Tx | Result |
|---|---|---|
| EVM authorisation window opened by a hybrid-signed (secp256k1 + ML-DSA-87) native message — 3,000 blocks / 24 txs / 30 QOR ceiling | `AE137C434FE9221F64DF5F97DA32070D15AA3EF7F0433D4FCC299EAA6FE537DC` | included |
| Provider funded with 3 QOR (EVM transfer inside the window) | `0x5e5c582b16cbd340645bc004a8122d21d340b676dfb53aa914da3cf690b70794` | success, block 11141887 |
| Provider ML-DSA-87 key registered with proof of possession | `741C859BC8C5FCA4703A161B525F27ACBE9B08CD79E346320030DBB53AC65083` | code 0 |
| MeterDesk deployed (caps 1 / 3 QOR, funded 5 QOR) | `0x6a640a11889bd1ba6a1e72554482eec559e6da6034b37f10e2febe22f8257390` | success, block 11142043 |

Provider key status, read back from the `pqcKeyStatus` precompile (`0x…0a02`):
`registered = true · algorithmId = 1 (ML-DSA-87) · public key 2,592 bytes · possessionProven = true`.

## Happy path — genuine tickets, paid

| # | Ticket | Tx | Result |
|---|---|---|---|
| 1 | 25 calls × 0.01 QOR = 0.25 QOR, nonce 1 | `0x7444e994d59769c01caff192e49e7e025cb47a0b24e7f407319013724457f094` | success, block 11142052, `Paid` event |
| 2 | 100 calls = 1 QOR, nonce 2 | `0xf796cd8dd37bb81495a939e4b277dbf4a56867bd544e3da44761a8f92f0d6165` | success, block 11142062, `Paid` event |
| 3 | 100 calls = 1 QOR, nonce 3 | `0x15cc38a4470276f0710af0a13f9ae9e5b93cf0f3391476d53739bc63b9bd4356` | success, block 11142068, `Paid` event |

Each payment was authorised by the provider's ML-DSA-87 signature over the
exact ticket bytes (`MeterDesk.ticketMessage`), verified on chain by the
`pqcVerify` precompile (`0x…0a01`) against the key the chain itself has
registered for the provider.

## Attacks — all refused on chain (real transactions, all reverted)

| Attack | Tx | Chain's refusal |
|---|---|---|
| Ticket signed by an **unregistered** ML-DSA-87 key (forgery) | `0x8201bcaf6cc9b5487f1fe5b371dab5b609a8033658293a5b501a916eb6b651d2` | reverted, block 11142056 — `BadProviderSignature` |
| **Replay** of payment #1 with its genuine signature | `0x26d7f6dacfb6af2a9570c9af80117e6e24bdb273e5afb414eac6cb17a62a267e` | reverted, block 11142059 — `TicketAlreadyUsed` |
| Genuinely signed ticket for **2 QOR** (above the 1 QOR per-payment cap) | `0xef25a9e2ee8614a2d490a4efb96d3296c20a241f85ddfb7e18d119b258f04e8a` | reverted, block 11142065 — `OverPerPaymentCap` |
| Genuinely signed 1 QOR ticket that would take the day to **3.25 QOR** (above the 3 QOR daily cap) | `0x00208b77acdada7e0816c9323b3cc011b5dad1c877d84531c0eb942448bc4227` | reverted, block 11142071 — `OverDailyCap` |

Revert-reason methodology: the attack transactions were broadcast raw so the
chain itself would refuse them (client-side simulation was bypassed on
purpose). The error names were then decoded by re-simulating the identical
calls (`scripts/verify.ts`). One nuance, stated plainly: for the
over-per-payment ticket, the desk's nonce has since advanced past the
ticket's nonce, so a literal re-simulation today stops at the nonce check;
the decode therefore used the identical 2 QOR ticket with a fresh nonce —
at broadcast time the desk nonce was 2, the ticket (nonce 3) passed the
nonce check, and the per-payment cap is the only guard that can refuse a
genuinely signed, unexpired 2 QOR ticket. All other reasons decode directly.

## Read-back (state after the run)

- `ticketNonce(provider)` = **3** (three tickets consumed, in order)
- `spentOnDay(buyer, today)` = **2.25 QOR** (0.25 + 1 + 1)
- MeterDesk balance: 5 QOR → **2.75 QOR**
- Provider balance: 2.9 QOR → **5.15 QOR** (received exactly the 2.25 QOR of genuine tickets; the attacks moved nothing)

## Reproduce

```bash
npm run window -- status        # owner account, PQC key, window
npm run provider -- status      # provider account + key status
npm run deploy                  # deploy MeterDesk (needs a live window)
DESK_ADDRESS=0x60d5000b75a1d791fa0f5ae92cb4d1155e15847f npm run demo
DESK_ADDRESS=0x60d5000b75a1d791fa0f5ae92cb4d1155e15847f npm run verify
```
