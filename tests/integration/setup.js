// Runs before each integration test file, before the API modules load:
// src/lib/mongodb.js reads MONGODB_URI when it is imported.
import { randomUUID } from 'crypto';
import mongoose from 'mongoose';

const serverUri = process.env.ORBITOS_TEST_MONGO_URI;
if (!serverUri) {
  throw new Error(
    'ORBITOS_TEST_MONGO_URI is not set: run these tests through Jest so tests/integration/globalSetup.js starts MongoDB.',
  );
}

// One database per test file, so files running in parallel never see each
// other's users or files. This also overrides the CI's dummy MONGODB_URI.
const url = new URL(serverUri);
url.pathname = `/orbitos-${randomUUID()}`;
process.env.MONGODB_URI = url.toString();

// bcrypt (cost 12) makes every register/login take a few hundred ms.
jest.setTimeout(30000);

afterAll(async () => {
  await mongoose.disconnect();
});
