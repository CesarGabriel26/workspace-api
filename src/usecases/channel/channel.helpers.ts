export function sanitizeChannelSettings(settings: Record<string, unknown> = {}) {
  const copy = { ...settings };
  if ('embedSecret' in copy) {
    copy.hasEmbedSecret = Boolean(copy.embedSecret);
    delete copy.embedSecret;
  }
  return copy;
}
