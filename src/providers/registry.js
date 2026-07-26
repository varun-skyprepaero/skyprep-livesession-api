const env = require("../config/env");
const AppError = require("../common/errors/app-error");
const { PROVIDERS, PROVIDER_TO_PRISMA, PRISMA_TO_PROVIDER } = require("./types");
const agoraAdapter = require("./agora.adapter");
const livekitAdapter = require("./livekit.adapter");

const adaptersByName = {
  [PROVIDERS.AGORA]: agoraAdapter,
  [PROVIDERS.LIVEKIT]: livekitAdapter
};

/**
 * @param {string} featureKey
 * @returns {string} provider name (agora | livekit)
 */
function resolveProviderName(featureKey) {
  const key = String(featureKey || "").trim();
  const mapped = env.featureProviders[key];
  const name = String(mapped || env.defaultProvider || PROVIDERS.AGORA)
    .trim()
    .toLowerCase();

  if (!adaptersByName[name]) {
    throw new AppError(`Unsupported live session provider: ${name}`, 500, {
      code: "UNSUPPORTED_PROVIDER",
      featureKey: key
    });
  }

  return name;
}

/**
 * @param {string} featureKey
 */
function resolveAdapter(featureKey) {
  return adaptersByName[resolveProviderName(featureKey)];
}

/**
 * @param {string} providerNameOrPrisma
 */
function getAdapterByProvider(providerNameOrPrisma) {
  const name =
    PRISMA_TO_PROVIDER[providerNameOrPrisma] ||
    String(providerNameOrPrisma || "")
      .trim()
      .toLowerCase();
  const adapter = adaptersByName[name];
  if (!adapter) {
    throw new AppError(`Unsupported live session provider: ${name}`, 500, {
      code: "UNSUPPORTED_PROVIDER"
    });
  }
  return adapter;
}

function toPrismaProvider(providerName) {
  const value = PROVIDER_TO_PRISMA[providerName];
  if (!value) {
    throw new AppError(`Unsupported live session provider: ${providerName}`, 500);
  }
  return value;
}

module.exports = {
  resolveProviderName,
  resolveAdapter,
  getAdapterByProvider,
  toPrismaProvider,
  PROVIDERS
};
