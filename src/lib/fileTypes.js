const TEXT_MIME = /^(text\/|application\/(json|xml|javascript))/i;
const TEXT_EXT =
  /\.(txt|md|markdown|json|js|jsx|ts|tsx|css|html?|xml|csv|log)$/i;

export const isTextFile = (file) =>
  TEXT_MIME.test(file.mimeType || '') || TEXT_EXT.test(file.name || '');
