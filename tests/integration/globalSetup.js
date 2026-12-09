// Starts one in-memory MongoDB for the whole integration run (#106).
// The first run downloads the MongoDB binary set in package.json ("config"),
// then reuses it from ~/.cache/mongodb-binaries, so it needs network once.
const { MongoMemoryServer } = require('mongodb-memory-server');

module.exports = async function globalSetup() {
  const mongo = await MongoMemoryServer.create();
  // Read by tests/integration/setup.js, which gives each test file its own
  // database on this server.
  process.env.ORBITOS_TEST_MONGO_URI = mongo.getUri();
  globalThis.__ORBITOS_MONGO__ = mongo;
};
