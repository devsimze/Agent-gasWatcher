const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");
const { connectLedger, getAddress, signTransaction } = require("./ledger");
const { getMainnetGasPriceGwei } = require("./gasOracle");

const QUEUE_PATH = path.join(__dirname, "..", "config", "queue.json");
const SEPOLIA_RPC = "https://ethereum-sepolia-rpc.publicnode.com";
const POLL_INTERVAL_MS = Number(process.env.POLL_INTERVAL_MS || 15000);

function loadQueue() {
  return JSON.parse(fs.readFileSync(QUEUE_PATH, "utf8"));
}

function saveQueue(queue) {
  fs.writeFileSync(QUEUE_PATH, JSON.stringify(queue, null, 2) + "\n");
}

async function executeJob(job, { provider, signerEth, fromAddress }) {
  console.log(`\n[${job.id}] >>> Threshold met. Preparing queued transaction...`);

  const network = await provider.getNetwork();
  const nonce = await provider.getTransactionCount(fromAddress, "pending");
  const feeData = await provider.getFeeData();

  const tx = ethers.Transaction.from({
    to: job.to,
    value: ethers.parseEther(job.amountEth),
    chainId: network.chainId,
    nonce,
    gasLimit: 21000n,
    maxFeePerGas: feeData.maxFeePerGas,
    maxPriorityFeePerGas: feeData.maxPriorityFeePerGas,
    type: 2,
  });

  console.log(
    `[${job.id}] Sending to Ledger for review — please approve on device...`,
  );
  const unsignedBytes = ethers.getBytes(tx.unsignedSerialized);
  const signature = await signTransaction(signerEth, unsignedBytes, (state) => {
    if (state.status === "pending" && state.intermediateValue?.requiredUserInteraction) {
      console.log(
        `[${job.id}]   device: ${state.intermediateValue.requiredUserInteraction}`,
      );
    }
  });

  tx.signature = { r: signature.r, s: signature.s, v: signature.v };
  console.log(`[${job.id}] Signed by ${tx.from}`);

  if (process.env.DRY_RUN === "1") {
    console.log(`[${job.id}] DRY_RUN=1 — skipping broadcast.`);
    console.log(`[${job.id}] Signed tx hex: ${tx.serialized}`);
    job.status = "signed_dry_run";
    job.signedTxHex = tx.serialized;
  } else {
    const sentTx = await provider.broadcastTransaction(tx.serialized);
    console.log(`[${job.id}] Broadcast! tx hash: ${sentTx.hash}`);
    job.status = "executed";
    job.txHash = sentTx.hash;
  }

  job.executedAt = new Date().toISOString();
}

async function main() {
  console.log("=== Gas Price Watcher Agent ===");
  console.log(`Polling mainnet gas price every ${POLL_INTERVAL_MS / 1000}s`);
  console.log("Connecting to Ledger device (Speculos)...");

  const { signerEth } = await connectLedger();
  const fromAddress = await getAddress(signerEth);
  console.log(`Ledger address: ${fromAddress}\n`);

  const provider = new ethers.JsonRpcProvider(SEPOLIA_RPC);

  for (;;) {
    const queue = loadQueue();
    const pending = queue.filter((job) => job.status === "pending");

    if (pending.length === 0) {
      console.log("No pending jobs in queue. Exiting.");
      break;
    }

    const gwei = await getMainnetGasPriceGwei();
    console.log(
      `[${new Date().toISOString()}] Mainnet gas price: ${gwei.toFixed(4)} gwei`,
    );

    for (const job of pending) {
      if (gwei <= job.maxGasPriceGwei) {
        job.gasPriceAtExecutionGwei = gwei;
        try {
          await executeJob(job, { provider, signerEth, fromAddress });
        } catch (err) {
          console.error(`[${job.id}] FAILED:`, err.message || err);
          job.status = "failed";
          job.error = err.message || String(err);
        }
        saveQueue(queue);
      } else {
        console.log(
          `  [${job.id}] waiting — needs <= ${job.maxGasPriceGwei} gwei (currently ${gwei.toFixed(4)})`,
        );
      }
    }

    if (loadQueue().every((job) => job.status !== "pending")) {
      console.log("\nAll jobs settled. Exiting.");
      break;
    }

    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
  }

  process.exit(0);
}

main().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
