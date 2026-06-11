const SPECULOS_API = process.env.SPECULOS_API || "http://localhost:5000";

async function main() {
  const res = await fetch(`${SPECULOS_API}/events?currentscreenonly=true`);
  const json = await res.json();
  for (const e of json.events) {
    console.log(e.text);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
