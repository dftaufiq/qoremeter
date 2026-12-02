/**
 * demo.ts - the QoreMeter on-chain run: happy path + attack reel.
 *
 * The provider signs meter tickets with its ML-DSA-87 key (off chain);
 * the agent (build/owner account) settles them through MeterDesk on Diana.
 * Attack transactions are broadcast even though they revert — the revert
 * IS the evidence — by sending raw calldata with a manual gas limit so
 * client-side simulation cannot stop them.
 *
 * Results are written to demo/onchain-run.json and printed as they happen.
 */
import { writeFileSync } from "node:fs";
import { generatePqcKeypair, pqcSign, unifiedAccountFromSeed } from "@qorechain/sdk";
import {
  createPublicClient,
  createWalletClient,
  decodeErrorResult,
  defineChain,
  encodeFunctionData,
  formatEther,
  http,
  parseAbi,
  toHex,
  type Address,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";

const RELAY = process.env.QORE_EVM_RPC_URL ?? "http://127.0.0.1:8545";
const DESK = (process.env.DESK_ADDRESS ?? "") as Address;
if (!DESK) throw new Error("Set DESK_ADDRESS (the deployed MeterDesk)");

const diana = defineChain({
  id: 9800,
  name: "QoreChain Diana",
  nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
  rpcUrls: { default: { http: [RELAY] } },
});

const ABI = parseAbi([
  "struct Ticket { address provider; address buyer; uint64 calls; uint256 totalPrice; uint64 nonce; uint64 expiry; }",
  "function pay(Ticket t, bytes mldsaSignature) external",
  "function ticketMessage(Ticket t) view returns (bytes)",
  "function perPaymentCap() view returns (uint256)",
  "function dailyCap() view returns (uint256)",
  "function ticketNonce(address provider) view returns (uint64)",
  "function spentOnDay(address buyer, uint64 day) view returns (uint256)",
  "event Paid(address indexed provider, address indexed buyer, uint64 calls, uint256 totalPrice, uint64 nonce)",
  "error BadProviderSignature()",
  "error ProviderKeyNotRegistered()",
  "error ProviderKeyNotProven()",
  "error TicketAlreadyUsed()",
  "error TicketExpired()",
  "error OverPerPaymentCap()",
  "error OverDailyCap()",
  "error TransferFailed()",
]);

const QOR = 10n ** 18n;

function providerKeys() {
  const key = process.env.PROVIDER_PRIVATE_KEY?.trim();
  const recoveryCode = process.env.PROVIDER_PQC_RECOVERY_CODE?.trim();
  if (!key || !recoveryCode) throw new Error("provider.env is not loaded");
  return unifiedAccountFromSeed(Uint8Array.from(Buffer.from(key.replace(/^0x/, ""), "hex")), { recoveryCode });
}

type Ticket = { provider: Address; buyer: Address; calls: bigint; totalPrice: bigint; nonce: bigint; expiry: bigint };

const results: Record<string, unknown>[] = [];
function log(entry: Record<string, unknown>) {
  results.push(entry);
  console.log(JSON.stringify(entry));
}

async function main(): Promise<void> {
  const ownerKey = process.env.PRIVATE_KEY?.trim() as Hex;
  if (!ownerKey) throw new Error("PRIVATE_KEY is not loaded");
  const agent = privateKeyToAccount(ownerKey);
  const provider = providerKeys();
  const providerAddr = provider.evm as Address;
  const buyer = agent.address;

  const pub = createPublicClient({ chain: diana, transport: http(RELAY) });
  const wallet = createWalletClient({ account: agent, chain: diana, transport: http(RELAY) });

  const expiry = BigInt(Math.floor(Date.now() / 1000) + 7200);
  const mkTicket = (calls: bigint, price: bigint, nonce: bigint): Ticket => ({
    provider: providerAddr,
    buyer,
    calls,
    totalPrice: price,
    nonce,
    expiry,
  });

  async function sign(ticket: Ticket, secretKey: Uint8Array): Promise<Hex> {
    const message = await pub.readContract({ address: DESK, abi: ABI, functionName: "ticketMessage", args: [ticket] });
    return toHex(pqcSign(secretKey, Uint8Array.from(Buffer.from(message.slice(2), "hex"))));
  }

  async function payExpectSuccess(label: string, ticket: Ticket, sig: Hex): Promise<void> {
    const hash = await wallet.writeContract({ address: DESK, abi: ABI, functionName: "pay", args: [ticket, sig] });
    const receipt = await pub.waitForTransactionReceipt({ hash });
    log({ step: label, kind: "pay", tx: hash, status: receipt.status, block: receipt.blockNumber.toString(), priceQor: formatEther(ticket.totalPrice), nonce: ticket.nonce.toString() });
    if (receipt.status !== "success") throw new Error(`${label} unexpectedly reverted: ${hash}`);
  }

  async function payExpectRevert(label: string, ticket: Ticket, sig: Hex): Promise<void> {
    const data = encodeFunctionData({ abi: ABI, functionName: "pay", args: [ticket, sig] });
    let reason = "unknown";
    try {
      await pub.call({ account: agent.address, to: DESK, data });
    } catch (e) {
      const err = e as { data?: Hex; cause?: { data?: Hex } };
      const raw = err.data ?? err.cause?.data;
      if (raw) {
        try {
          reason = decodeErrorResult({ abi: ABI, data: raw }).errorName;
        } catch {
          reason = `undecoded:${raw.slice(0, 10)}`;
        }
      }
    }
    const hash = await wallet.sendTransaction({ to: DESK, data, gas: 900_000n });
    const receipt = await pub.waitForTransactionReceipt({ hash });
    log({ step: label, kind: "attack", tx: hash, status: receipt.status, block: receipt.blockNumber.toString(), revertReason: reason, priceQor: formatEther(ticket.totalPrice), nonce: ticket.nonce.toString() });
    if (receipt.status !== "reverted") throw new Error(`${label} unexpectedly SUCCEEDED: ${hash}`);
  }

  const deskBalanceBefore = await pub.getBalance({ address: DESK });
  const providerBalanceBefore = await pub.getBalance({ address: providerAddr });
  log({
    step: "setup",
    desk: DESK,
    provider: providerAddr,
    buyer,
    perPaymentCapQor: formatEther(await pub.readContract({ address: DESK, abi: ABI, functionName: "perPaymentCap" })),
    dailyCapQor: formatEther(await pub.readContract({ address: DESK, abi: ABI, functionName: "dailyCap" })),
    deskBalanceQor: formatEther(deskBalanceBefore),
    providerBalanceQor: formatEther(providerBalanceBefore),
  });

  // Happy path 1: 25 calls x 0.01 QOR = 0.25 QOR, nonce 1.
  const t1 = mkTicket(25n, QOR / 4n, 1n);
  const s1 = await sign(t1, provider.pqc.secretKey);
  await payExpectSuccess("pay-1-genuine-ticket", t1, s1);

  // Attack 1: same-shaped ticket (nonce 2) signed by an UNREGISTERED key.
  const forgedKey = generatePqcKeypair();
  const tForged = mkTicket(25n, QOR / 4n, 2n);
  const sForged = await sign(tForged, forgedKey.secretKey);
  await payExpectRevert("attack-forged-signature", tForged, sForged);

  // Attack 2: replay ticket 1 with its genuine signature.
  await payExpectRevert("attack-replay", t1, s1);

  // Happy path 2: 100 calls = 1 QOR, nonce 2 (== per-payment cap, allowed).
  const t2 = mkTicket(100n, QOR, 2n);
  await payExpectSuccess("pay-2-genuine-ticket", t2, await sign(t2, provider.pqc.secretKey));

  // Attack 3: genuine signature, but 2 QOR > 1 QOR per-payment cap, nonce 3.
  const tOver = mkTicket(200n, 2n * QOR, 3n);
  await payExpectRevert("attack-over-per-payment-cap", tOver, await sign(tOver, provider.pqc.secretKey));

  // Happy path 3: 100 calls = 1 QOR, nonce 3 (daily total now 2.25 QOR).
  const t3 = mkTicket(100n, QOR, 3n);
  await payExpectSuccess("pay-3-genuine-ticket", t3, await sign(t3, provider.pqc.secretKey));

  // Attack 4: genuine 1 QOR ticket, nonce 4 — would take the day to 3.25 QOR.
  const tDaily = mkTicket(100n, QOR, 4n);
  await payExpectRevert("attack-over-daily-cap", tDaily, await sign(tDaily, provider.pqc.secretKey));

  const today = BigInt(Math.floor(Date.now() / 1000 / 86400));
  log({
    step: "readback",
    ticketNonce: (await pub.readContract({ address: DESK, abi: ABI, functionName: "ticketNonce", args: [providerAddr] })).toString(),
    spentTodayQor: formatEther(await pub.readContract({ address: DESK, abi: ABI, functionName: "spentOnDay", args: [buyer, today] })),
    deskBalanceQor: formatEther(await pub.getBalance({ address: DESK })),
    providerBalanceQor: formatEther(await pub.getBalance({ address: providerAddr })),
  });

  writeFileSync(new URL("../demo/onchain-run.json", import.meta.url).pathname, JSON.stringify(results, null, 2));
  console.log("wrote demo/onchain-run.json");
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  writeFileSync(new URL("../demo/onchain-run.json", import.meta.url).pathname, JSON.stringify(results, null, 2));
  process.exitCode = 1;
});
