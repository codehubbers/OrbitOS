import { isTextFile } from '@/lib/fileTypes';

export const isFileId = (id) =>
  typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id);

export function isCodeFile(file) {
  return (
    isFileId(file?._id) &&
    !file.isDirectory &&
    typeof file.name === 'string' &&
    !/^(audio|image|video)\//i.test(file.mimeType || '') &&
    isTextFile(file)
  );
}

export function canWriteFile(file, userId) {
  const accountId = (account) => account?._id ?? account;
  return Boolean(
    userId &&
    (accountId(file.owner) === userId ||
      file.collaborators?.some(
        ({ user, permission }) =>
          accountId(user) === userId && permission === 'edit',
      )),
  );
}

export class FileRequestError extends Error {
  constructor(status) {
    super('File request failed');
    this.status = status;
  }
}

async function request(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw new FileRequestError(response.status);
  return response;
}

export async function listTextFiles(signal) {
  const response = await request('/api/files?meta=1', { signal });
  const { files } = await response.json();
  return files.filter(isCodeFile).sort((a, b) => a.name.localeCompare(b.name));
}

export async function readTextFile(id, signal) {
  const response = await request('/api/files/' + encodeURIComponent(id), {
    signal,
  });
  const bytes = await response.arrayBuffer();
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new FileRequestError(415);
  }
  if (text.includes('\0')) throw new FileRequestError(415);
  return text;
}

export function writeTextFile({ id, name, text }, signal) {
  if (!isFileId(id)) throw new FileRequestError(404);
  return request('/api/files', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, name, content: text }),
    signal,
  });
}
