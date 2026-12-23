// Shared by the upload route and the apps that check a file before sending it.
// No server imports here, so the browser bundle can use it too.

/** Largest file POST /api/files/upload accepts (#128). */
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
