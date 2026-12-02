/**
 * deploy.ts - deploy MeterDesk to Diana with explicit fees and gas.
 *
 * (Hardhat Ignition's network probing stalled through this sandbox's relay;
 * this direct viem deploy is the same transaction with everything explicit:
 * deployer = build/owner account, mandate caps 1 QOR / 3 QOR, funded 5 QOR.)
 */
import { readFileSync } from "node:fs";
import { createPublicClient, createWalletClient, defineChain, http, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const RELAY = process.env.QORE_EVM_RPC_URL ?? "http://127.0.0.1:8545";
const diana = defineChain({
  id: 9800,
  name: "QoreChain Diana",
  nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
  rpcUrls: { default: { http: [RELAY] } },
});

async function main(): Promise<void> {
  const key = process.env.PRIVATE_KEY?.trim() as Hex;
  if (!key) throw new Error("PRIVATE_KEY is not loaded");
  const account = privateKeyToAccount(key);
  const artifact = JSON.parse(
    readFileSync(new URL("../artifacts/contracts/MeterDesk.sol/MeterDesk.json", import.meta.url).pathname, "utf8"),
  ) as { abi: never; bytecode: Hex };

  const pub = createPublicClient({ chain: diana, transport: http(RELAY) });
  const wallet = createWalletClient({ account, chain: diana, transport: http(RELAY) });

  const QOR = 10n ** 18n;
  const hash = await wallet.deployContract({
    abi: artifact.abi,
    bytecode: artifact.bytecode,
    args: [QOR, 3n * QOR],
    value: 5n * QOR,
    gas: 3_000_000n,
    maxFeePerGas: 250_000_000_000n,
    maxPriorityFeePerGas: 1_000_000_000n,
  });
  console.log(`deploy tx: ${hash}`);
  const receipt = await pub.waitForTransactionReceipt({ hash, timeout: 120_000 });
  console.log(`status: ${receipt.status}, block ${receipt.blockNumber}, contract: ${receipt.contractAddress}`);
  if (receipt.status !== "success" || !receipt.contractAddress) throw new Error("deploy did not succeed");
  const balance = await pub.getBalance({ address: receipt.contractAddress });
  console.log(`desk balance: ${balance} wei`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
