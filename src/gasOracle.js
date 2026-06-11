const MAINNET_RPC = "https://ethereum.publicnode.com";

async function getMainnetGasPriceGwei() {
  const res = await fetch(MAINNET_RPC, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "eth_gasPrice",
      params: [],
    }),
  });
  const json = await res.json();
  if (json.error) throw new Error(json.error.message);
  const wei = BigInt(json.result);
  return Number(wei) / 1e9;
}

module.exports = { getMainnetGasPriceGwei, MAINNET_RPC };
