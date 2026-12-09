module.exports = async function globalTeardown() {
  await globalThis.__ORBITOS_MONGO__?.stop();
};
