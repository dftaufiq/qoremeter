# QoreMeter — provider

The provider is a metered API account whose every bill is a
**post-quantum-signed meter ticket**.

## What the provider does

- Counts calls per buyer (demo price: **0.01 QOR per call**, amounts settled
  in wei on the EVM lane, 1 QOR = 10^18 wei).
- On settlement, issues a ticket `{ provider, buyer, calls, totalPrice,
  nonce, expiry }` and signs the canonical ticket bytes
  (`contracts/MeterDesk.sol → ticketMessage`) with its **ML-DSA-87** key,
  derived from its `QRC1` recovery code via `@qorechain/sdk`.
- Its key is registered on chain with proof of possession before the first
  ticket is issued — `MeterDesk` reads it back through the `pqcKeyStatus`
  precompile on every payment.

The provider never touches the buyer's keys; it only signs statements of
usage. `MeterDesk` decides whether a statement gets paid.

## Where the code lives

- `scripts/provider.ts` — account lifecycle: `init` (create the throwaway
  account + recovery code) · `fund` (3 QOR from the owner) · `register`
  (register the ML-DSA-87 key with proof of possession) · `status`.
- Ticket signing happens in `scripts/demo.ts` (the settlement run), using
  `pqcSign` from `@qorechain/sdk` over the bytes returned by the contract's
  own `ticketMessage()` — byte-for-byte what the contract verifies.

This build's provider is an account + signer, not an HTTP service; the
metering counters in the demo run are the ticket fields themselves
(25 / 100 / 100 calls). Wrapping the signer in an HTTP API is a drop-in
next step and changes nothing on chain.
