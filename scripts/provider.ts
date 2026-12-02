/**
 * provider.ts - the metered-API provider account for QoreMeter.
 *
 * The provider is a separate throwaway testnet account. Its ML-DSA-87 key
 * (derived from its own QRC1 recovery code) signs meter tickets; the key is
 * registered on chain with proof of possession so MeterDesk can verify
 * tickets against the chain's registry via the pqcKeyStatus precompile.
 *
 * Secrets live in provider.env (mode 600, gitignored). Commands:
 *   init      generate the provider key + recovery code (once)
 *   status    addresses, PQC key status, EVM balance
 *   fund      send 3 QOR from the build/owner account (EVM transfer)
 *   register  register the provider's ML-DSA-87 key on chain
 *
 * Native-lane broadcasts use the same REST-via-curl transport as window.ts:
 * this sandbox's egress proxy resets Node POSTs to the chain endpoints.
 */
import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import {
  EthNativeSigner,
  buildRegisterPqcKeyMsg,
  fetchPqcStatus,
  generatePqcRecoveryCode,
  isRegisteredPqcKey,
  signProofOfPossession,
  unifiedAccountFromSeed,
  type UnifiedAccount,
} from "@qorechain/sdk";
import { createPublicClient, createWalletClient, defineChain, http, parseEther } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const REST = "https://api-testnet.qore.host";
const CHAIN_ID = "qorechain-diana";
const RELAY = process.env.QORE_EVM_RPC_URL ?? "http://127.0.0.1:8545";

const diana = defineChain({
  id: 9800,
  name: "QoreChain Diana",
  nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
  rpcUrls: { default: { http: [RELAY] } },
});

function providerAccount(): UnifiedAccount {
  const key = process.env.PROVIDER_PRIVATE_KEY?.trim();
  const recoveryCode = process.env.PROVIDER_PQC_RECOVERY_CODE?.trim();
  if (!key || !recoveryCode) throw new Error("provider.env is not loaded (run: npm run provider -- init first)");
  return unifiedAccountFromSeed(Uint8Array.from(Buffer.from(key.replace(/^0x/, ""), "hex")), { recoveryCode });
}

function ownerKey(): `0x${string}` {
  const key = process.env.PRIVATE_KEY?.trim();
  if (!key) throw new Error("PRIVATE_KEY (build/owner account) is not loaded");
  return key as `0x${string}`;
}

async function init(): Promise<void> {
  const path = new URL("../provider.env", import.meta.url).pathname;
  if (existsSync(path)) throw new Error("provider.env already exists; refusing to overwrite the provider key");
  const key = `0x${randomBytes(32).toString("hex")}`;
  const recoveryCode = generatePqcRecoveryCode();
  writeFileSync(path, `# Throwaway TESTNET provider account for QoreMeter. NEVER commit. Mode 600.\nPROVIDER_PRIVATE_KEY=${key}\nPROVIDER_PQC_RECOVERY_CODE=${recoveryCode}\n`, {
    mode: 0o600,
  });
  const acc = unifiedAccountFromSeed(Uint8Array.from(Buffer.from(key.slice(2), "hex")), { recoveryCode });
  console.log(`provider: ${acc.evm}  (${acc.cosmos})`);
  console.log("provider.env written (mode 600). Next: fund, then register.");
}

async function status(): Promise<void> {
  const acc = providerAccount();
  console.log(`provider: ${acc.evm}  (${acc.cosmos})`);
  const pqc = await fetchPqcStatus({ rest: REST, address: acc.cosmos });
  const mine = pqc.registered ? isRegisteredPqcKey(pqc, acc.pqc.publicKey) : false;
  console.log(`PQC key:  ${pqc.registered ? (mine === false ? "registered, but NOT this key" : "registered") : "not registered"}`);
  const pub = createPublicClient({ chain: diana, transport: http(RELAY) });
  const bal = await pub.getBalance({ address: acc.evm as `0x${string}` });
  console.log(`balance:  ${bal} wei`);
}

async function fund(): Promise<void> {
  const acc = providerAccount();
  const wallet = createWalletClient({ account: privateKeyToAccount(ownerKey()), chain: diana, transport: http(RELAY) });
  const hash = await wallet.sendTransaction({ to: acc.evm as `0x${string}`, value: parseEther("3") });
  console.log(`funded: ${hash}`);
  const pub = createPublicClient({ chain: diana, transport: http(RELAY) });
  const receipt = await pub.waitForTransactionReceipt({ hash });
  console.log(`status: ${receipt.status}, block ${receipt.blockNumber}`);
}

class RestTransport {
  constructor(private rest: string) {}

  async broadcastTx(
    tx: Uint8Array,
    timeoutMs = 180_000,
    pollIntervalMs = 2_000,
  ): Promise<{ code: number; transactionHash: string; height?: number; gasUsed?: bigint; gasWanted?: bigint; rawLog?: string }> {
    const transactionHash = createHash("sha256").update(tx).digest("hex").toUpperCase();
    const payload = JSON.stringify({ tx_bytes: Buffer.from(tx).toString("base64"), mode: "BROADCAST_MODE_SYNC" });
    const stdout = await new Promise<string>((resolve, reject) => {
      execFile(
        "curl",
        ["-s", "-X", "POST", `${this.rest}/cosmos/tx/v1beta1/txs`, "-H", "content-type: application/json", "--data", payload],
        { maxBuffer: 4 * 1024 * 1024 },
        (err, out) => (err ? reject(err) : resolve(out)),
      );
    });
    const body = JSON.parse(stdout) as { tx_response?: Record<string, unknown> };
    const check = body.tx_response;
    if (!check) throw new Error("broadcast failed: empty response");
    const checkCode = Number(check.code ?? 0);
    if (checkCode !== 0) return { code: checkCode, transactionHash, rawLog: String(check.raw_log ?? "") };
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const q = await fetch(`${this.rest}/cosmos/tx/v1beta1/txs/${transactionHash}`);
      if (q.ok) {
        const qb = (await q.json()) as { tx_response?: Record<string, unknown> };
        const tr = qb.tx_response;
        if (tr) {
          return {
            code: Number(tr.code ?? 0),
            transactionHash,
            height: Number(tr.height ?? 0),
            gasUsed: BigInt(String(tr.gas_used ?? "0")),
            gasWanted: BigInt(String(tr.gas_wanted ?? "0")),
            rawLog: String(tr.raw_log ?? ""),
          };
        }
      }
      if (Date.now() > deadline) throw new Error(`tx ${transactionHash} not included within ${timeoutMs}ms`);
      await new Promise((r) => setTimeout(r, pollIntervalMs));
    }
  }
}

async function accountSequence(address: string): Promise<{ accountNumber: bigint; sequence: bigint }> {
  const res = await fetch(`${REST}/cosmos/auth/v1beta1/accounts/${address}`);
  if (res.status === 404) throw new Error(`${address} does not exist on chain yet: fund it first`);
  if (!res.ok) throw new Error(`account query failed: HTTP ${res.status}`);
  const body = (await res.json()) as { account?: Record<string, unknown> };
  const acc = (body.account?.base_account ?? body.account ?? {}) as Record<string, string>;
  return { accountNumber: BigInt(acc.account_number ?? "0"), sequence: BigInt(acc.sequence ?? "0") };
}

const FEE = { amount: [{ denom: "uqor", amount: "100000" }], gas: "800000" };

async function register(): Promise<void> {
  const acc = providerAccount();
  const pqc = await fetchPqcStatus({ rest: REST, address: acc.cosmos });
  if (pqc.registered) {
    console.log("The provider already has a PQC key registered; nothing to do.");
    return;
  }
  const { accountNumber, sequence } = await accountSequence(acc.cosmos);
  const proofOfPossession = signProofOfPossession({ chainId: CHAIN_ID, account: acc.cosmos, keypair: acc.pqc });
  const msg = buildRegisterPqcKeyMsg(acc.cosmos, { pqcKeypair: acc.pqc, proofOfPossession });
  const signer = new EthNativeSigner(acc, { signMode: "classical", rest: REST });
  const res = await signer.signAndBroadcast(new RestTransport(REST), {
    chainId: CHAIN_ID,
    accountNumber,
    sequence,
    fee: FEE,
    messages: [msg],
  });
  console.log(`registered: ${res.transactionHash} (code ${res.code})`);
}

const commands: Record<string, () => Promise<void>> = { init, status, fund, register };
const cmd = process.argv[2] ?? "status";
const run = commands[cmd];
if (!run) {
  console.error(`Unknown command "${cmd}". Use: init | status | fund | register`);
  process.exit(1);
}
run().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
