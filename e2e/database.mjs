// Use a dedicated loopback server so the suite never seeds the app's usual DB.
export const testMongoUri = 'mongodb://127.0.0.1:27018/orbitos-e2e';
