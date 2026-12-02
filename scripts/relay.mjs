// Local JSON-RPC relay: Hardhat/viem (Node fetch) POSTs to the public EVM
// endpoint get reset by this VM's egress proxy (UND_ERR_SOCKET). This relay
// listens on localhost and forwards each JSON-RPC request via curl, which
// the proxy lets through. Signature bytes are never touched — it is a pure
// byte-for-byte HTTP forward with retries.
import { createServer } from "node:http";
import { execFile } from "node:child_process";

const UPSTREAM = process.env.RELAY_UPSTREAM ?? "https://evm-testnet.qore.host";
const PORT = Number(process.env.RELAY_PORT ?? "8545");

function forward(body, tries = 4) {
  return new Promise((resolve, reject) => {
    const attempt = (n) => {
      execFile(
        "curl",
        ["-s", "-X", "POST", UPSTREAM, "-H", "content-type: application/json", "--data", body, "--max-time", "30"],
        { maxBuffer: 16 * 1024 * 1024 },
        (err, out) => {
          if (err || !out) {
            if (n < tries) return setTimeout(() => attempt(n + 1), 800 * n);
            return reject(err ?? new Error("empty upstream response"));
          }
          resolve(out);
        },
      );
    };
    attempt(1);
  });
}

createServer((req, res) => {
  if (req.method !== "POST") {
    res.writeHead(405).end();
    return;
  }
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", async () => {
    const body = Buffer.concat(chunks).toString("utf8");
    try {
      const out = await forward(body);
      res.writeHead(200, { "content-type": "application/json" }).end(out);
    } catch (e) {
      res
        .writeHead(502, { "content-type": "application/json" })
        .end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32000, message: `relay: ${e.message}` } }));
    }
  });
}).listen(PORT, "127.0.0.1", () => console.log(`relay on 127.0.0.1:${PORT} -> ${UPSTREAM}`));
