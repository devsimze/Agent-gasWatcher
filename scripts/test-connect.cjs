const {
  ConsoleLogger,
  DeviceManagementKitBuilder,
} = require("@ledgerhq/device-management-kit");
const {
  speculosTransportFactory,
} = require("@ledgerhq/device-transport-kit-speculos");
const { SignerEthBuilder } = require("@ledgerhq/device-signer-kit-ethereum");

async function main() {
  const dmk = new DeviceManagementKitBuilder()
    .addLogger(new ConsoleLogger())
    .addTransport(speculosTransportFactory())
    .build();

  const device = await new Promise((resolve, reject) => {
    const sub = dmk.startDiscovering({}).subscribe({
      next: (d) => {
        console.log("Discovered device:", d.id, d.deviceModel?.id);
        resolve(d);
        setTimeout(() => sub.unsubscribe(), 0);
      },
      error: reject,
    });
    setTimeout(() => reject(new Error("discovery timeout")), 10000);
  });

  const sessionId = await dmk.connect({ device });
  console.log("Connected, sessionId:", sessionId);

  const signerEth = new SignerEthBuilder({ dmk, sessionId }).build();

  const { observable } = signerEth.getAddress("44'/60'/0'/0/0", {
    checkOnDevice: false,
  });

  await new Promise((resolve, reject) => {
    observable.subscribe({
      next: (state) => {
        console.log("DeviceAction state:", JSON.stringify(state, null, 2));
        if (state.status === "completed" || state.status === "Completed") {
          resolve();
        }
        if (state.status === "error" || state.status === "Error") {
          reject(state.error);
        }
      },
      error: reject,
      complete: resolve,
    });
  });

  process.exit(0);
}

main().catch((err) => {
  console.error("FAILED:", err);
  process.exit(1);
});
