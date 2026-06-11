// Drives the Speculos screen to approve (or reject) the transaction
// currently being reviewed on the emulated Ledger device.
//
// Usage: node scripts/approve.js [reject]

const SPECULOS_API = process.env.SPECULOS_API || "http://localhost:5000";
const MAX_STEPS = 12;
const STEP_DELAY_MS = 400;

const mode = process.argv[2] === "reject" ? "reject" : "approve";
const targetText = mode === "reject" ? "reject transaction" : "sign transaction";

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function press(button) {
  await fetch(`${SPECULOS_API}/button/${button}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "press-and-release" }),
  });
}

async function getScreenText() {
  const res = await fetch(`${SPECULOS_API}/events?currentscreenonly=true`);
  const json = await res.json();
  return json.events.map((e) => e.text).join(" ");
}

async function main() {
  console.log(`Driving Speculos screen toward: "${targetText}"`);

  for (let i = 0; i < MAX_STEPS; i++) {
    const text = await getScreenText();
    console.log(`  screen: ${text}`);

    if (text.toLowerCase().includes(targetText)) {
      console.log(`>>> Pressing BOTH to ${mode}`);
      await press("both");
      await sleep(STEP_DELAY_MS);
      console.log(`  result: ${await getScreenText()}`);
      return;
    }

    await press("right");
    await sleep(STEP_DELAY_MS);
  }

  throw new Error(
    `Did not find "${targetText}" screen after ${MAX_STEPS} steps`,
  );
}

main().catch((err) => {
  console.error("FAILED:", err.message);
  process.exit(1);
});
