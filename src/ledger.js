const {
  ConsoleLogger,
  DeviceManagementKitBuilder,
} = require("@ledgerhq/device-management-kit");
const {
  speculosTransportFactory,
} = require("@ledgerhq/device-transport-kit-speculos");
const { SignerEthBuilder } = require("@ledgerhq/device-signer-kit-ethereum");

const DERIVATION_PATH = "44'/60'/0'/0/0";

async function connectLedger({ verbose = false } = {}) {
  const builder = new DeviceManagementKitBuilder().addTransport(
    speculosTransportFactory(),
  );
  if (verbose) builder.addLogger(new ConsoleLogger());
  const dmk = builder.build();

  const device = await new Promise((resolve, reject) => {
    const sub = dmk.startDiscovering({}).subscribe({
      next: (d) => {
        resolve(d);
        setTimeout(() => sub.unsubscribe(), 0);
      },
      error: reject,
    });
    setTimeout(() => reject(new Error("Speculos discovery timeout")), 10000);
  });

  const sessionId = await dmk.connect({ device });
  const signerEth = new SignerEthBuilder({ dmk, sessionId }).build();
  return { dmk, sessionId, signerEth };
}

function runDeviceAction(observable) {
  return new Promise((resolve, reject) => {
    observable.subscribe({
      next: (state) => {
        if (state.status === "completed") resolve(state.output);
        else if (state.status === "error") reject(state.error);
      },
      error: reject,
    });
  });
}

async function getAddress(signerEth, { checkOnDevice = false } = {}) {
  const { observable } = signerEth.getAddress(DERIVATION_PATH, {
    checkOnDevice,
  });
  const out = await runDeviceAction(observable);
  return out.address;
}

function signTransaction(signerEth, unsignedTxBytes, onState) {
  const { observable } = signerEth.signTransaction(
    DERIVATION_PATH,
    unsignedTxBytes,
  );
  return new Promise((resolve, reject) => {
    observable.subscribe({
      next: (state) => {
        if (onState) onState(state);
        if (state.status === "completed") resolve(state.output);
        else if (state.status === "error") reject(state.error);
        else if (state.status === "stopped")
          reject(new Error("Signing was rejected/cancelled on device"));
      },
      error: reject,
    });
  });
}

module.exports = {
  DERIVATION_PATH,
  connectLedger,
  getAddress,
  signTransaction,
};
