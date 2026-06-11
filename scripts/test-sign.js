const { ethers } = require("ethers");
const { connectLedger, getAddress, signTransaction } = require("../src/ledger");

const SEPOLIA_RPC = "https://ethereum-sepolia-rpc.publicnode.com";

async function main() {
  const { signerEth } = await connectLedger({ verbose: false });
  const fromAddress = await getAddress(signerEth);
  console.log("From address:", fromAddress);

  const provider = new ethers.JsonRpcProvider(SEPOLIA_RPC);
  const network = await provider.getNetwork();
  const nonce = await provider.getTransactionCount(fromAddress, "pending");
  const feeData = await provider.getFeeData();
  console.log("chainId:", network.chainId, "nonce:", nonce);
  console.log("feeData:", feeData);

  const tx = ethers.Transaction.from({
    to: "0x000000000000000000000000000000000000dEaD",
    value: ethers.parseEther("0.0001"),
    chainId: network.chainId,
    nonce,
    gasLimit: 21000n,
    maxFeePerGas: feeData.maxFeePerGas,
    maxPriorityFeePerGas: feeData.maxPriorityFeePerGas,
    type: 2,
  });

  console.log("\nUnsigned tx hex:", tx.unsignedSerialized);
  const unsignedBytes = ethers.getBytes(tx.unsignedSerialized);

  console.log("\n>>> Sending to device for review/approval (Speculos)...");
  const signature = await signTransaction(signerEth, unsignedBytes, (state) => {
    console.log("  state:", state.status, state.intermediateValue?.requiredUserInteraction ?? "");
  });

  console.log("\nRaw signature from device:", signature);

  tx.signature = { r: signature.r, s: signature.s, v: signature.v };
  console.log("\nRecovered from address:", tx.from);
  console.log("Match expected?", tx.from?.toLowerCase() === fromAddress.toLowerCase());
  console.log("\nSigned tx hex:", tx.serialized);
}

main().catch((err) => {
  console.error("FAILED:", err);
  process.exit(1);
});
