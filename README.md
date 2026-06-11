# Gas Price Watcher Agent

An autonomous agent that watches Ethereum mainnet gas prices and, when they
drop below a threshold you set, prepares a pre-queued transaction and sends
it to a **Ledger device** for review and signing — "execute when cheap."

Built on the [Ledger Device Management Kit (DMK)](https://developers.ledger.com/docs/ai-tools/overview)
and [`@ledgerhq/device-signer-kit-ethereum`](https://www.npmjs.com/package/@ledgerhq/device-signer-kit-ethereum),
talking to a [Speculos](https://github.com/LedgerHQ/speculos) emulator over
DMK's official Speculos transport. The same code talks to a real Ledger
device — just swap `speculosTransportFactory()` for the real device
transport.

## How it works

1. **Watch**: every `POLL_INTERVAL_MS` (default 15s), the agent fetches the
   current Ethereum mainnet gas price via public RPC
   (`src/gasOracle.js`).
2. **Decide**: it compares the price against `maxGasPriceGwei` for each
   pending job in `config/queue.json`.
3. **Prepare**: once the threshold is met, it builds an EIP-1559 transaction
   for **Sepolia testnet** (nonce, fees, chain ID — all live from the
   network) using ethers.js.
4. **Request signature**: the unsigned transaction is sent to the Ledger
   device via DMK's Ethereum signer. The device screen shows the full
   transaction details (from, amount, to, fees, network) for human review.
5. **Human approves on-device**: the agent only ever *requests* a signature —
   the actual signing requires explicit confirmation on the Ledger's screen
   and buttons. Nothing is ever signed or sent without that physical
   approval.
6. **Broadcast**: once signed, the agent serializes the transaction and
   broadcasts it to Sepolia, then records the result (status, tx hash) back
   into `config/queue.json`.

This is a "watch-and-wait" autonomy pattern: the agent owns the *decision of
when to act*, but the cryptographic signing authority never leaves the
Ledger device.

> **Note on mainnet vs. testnet**: the trigger condition watches *real
> mainnet* gas prices (so the demo reflects genuine market conditions), but
> the queued transaction itself executes on **Sepolia testnet** for safety.

## Prerequisites

- Node.js 18+
- Docker (for the Speculos emulator)

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Start the Speculos emulator (Ledger Nano X + Ethereum app)

The Ethereum app binary is bundled at `apps/ethereum-nanox.elf`.

```bash
docker run -d --name speculos \
  -p 5000:5000 -p 40000:40000 -p 41000:41000 \
  -v "$(pwd)/apps:/speculos/apps" \
  ghcr.io/ledgerhq/speculos \
  --model nanox --display headless \
  /speculos/apps/ethereum-nanox.elf
```

Verify it's up:

```bash
npm run screen
# => Ethereum
#    app is ready
```

### 3. Configure the queue

Edit `config/queue.json`. Each entry is a transaction the agent will execute
once the gas-price condition is met:

```json
{
  "id": "demo-1",
  "to": "0x000000000000000000000000000000000000dEaD",
  "amountEth": "0.0001",
  "network": "sepolia",
  "maxGasPriceGwei": 0.05,
  "status": "pending"
}
```

### 4. Fund the signing address (for live broadcast)

The agent derives its address from the Speculos test seed at path
`44'/60'/0'/0/0`. Print it with:

```bash
node scripts/test-connect.cjs
```

Send a small amount of Sepolia ETH to that address from a faucet (e.g.
https://www.alchemy.com/faucets/ethereum-sepolia).

## Running the agent

```bash
npm run watch
```

Example output:

```
=== Gas Price Watcher Agent ===
Polling mainnet gas price every 15s
Connecting to Ledger device (Speculos)...
Ledger address: 0xDad77910DbDFdE764fC21FCD4E74D71bBACA6D8D

[2026-06-11T09:23:04.966Z] Mainnet gas price: 0.1903 gwei
  [demo-1] waiting — needs <= 0.05 gwei (currently 0.1903)
...
[demo-1] >>> Threshold met. Preparing queued transaction...
[demo-1] Sending to Ledger for review — please approve on device...
[demo-1]   device: sign-transaction
```

At this point the Speculos screen shows the transaction for review
("Review transaction" → From → Amount → To → Max fees → Network → "Sign
transaction"). Approve it on the device:

```bash
npm run approve   # presses through the review screens and confirms
npm run reject    # or, to reject the transaction instead
```

On approval, the agent signs, broadcasts to Sepolia, and updates
`config/queue.json` with the resulting `txHash`.

### Dry run (sign without broadcasting)

```bash
DRY_RUN=1 npm run watch
```

## Project structure

```
src/
  gasOracle.js   # mainnet gas price via public RPC
  ledger.js      # DMK + Speculos connection, getAddress, signTransaction
  watcher.js     # main poll → decide → sign → broadcast loop
scripts/
  screen.js      # print current Speculos screen text
  approve.js     # drive Speculos buttons to approve/reject a review
  test-connect.cjs  # connectivity smoke test (discover, connect, getAddress)
  test-sign.js   # end-to-end sign test (build, sign, recover, serialize)
config/
  queue.json     # queued transactions + thresholds
apps/
  ethereum-nanox.elf  # Ledger Ethereum app for Speculos
```

## Why this matters

Most "agent + crypto" demos either need full custody (an agent holding keys)
or are purely reactive (user asks, agent acts immediately). This agent
demonstrates a third pattern: **autonomous monitoring with deferred,
human-confirmed execution**. The agent can run unattended for hours watching
market conditions, but the moment it decides to act, it hands control back to
a human holding a Ledger — the agent automates *when* to ask, never *whether*
to sign.

---

Built for the Ledger Agent Stack — Build & Show bounty (College.xyz x Ledger
N3XT). Uses [DMK](https://developers.ledger.com/docs/ai-tools/overview) and
the patterns from [github.com/LedgerHQ/agent-skills](https://github.com/LedgerHQ/agent-skills).
