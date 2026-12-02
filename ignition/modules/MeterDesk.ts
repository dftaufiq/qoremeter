import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/**
 * Deploys MeterDesk with the demo mandate:
 *   per-payment cap 1 QOR, daily cap 3 QOR (per buyer), funded with 5 QOR.
 * On QoreChain the deployer needs a registered ML-DSA-87 key and a live EVM
 * authorisation window first (see README: npm run window -- open).
 */
export default buildModule("MeterDeskModule", (m) => {
  const perPaymentCap = m.getParameter("perPaymentCap", 10n ** 18n); // 1 QOR
  const dailyCap = m.getParameter("dailyCap", 3n * 10n ** 18n); // 3 QOR
  const desk = m.contract("MeterDesk", [perPaymentCap, dailyCap], { value: 5n * 10n ** 18n });
  return { desk };
});
