// Resets config/queue.json to the demo template (config/queue.demo.json),
// useful for re-running the demo multiple times.

const fs = require("fs");
const path = require("path");

const src = path.join(__dirname, "..", "config", "queue.demo.json");
const dest = path.join(__dirname, "..", "config", "queue.json");

fs.copyFileSync(src, dest);
console.log("queue.json reset to demo template:");
console.log(fs.readFileSync(dest, "utf8"));
