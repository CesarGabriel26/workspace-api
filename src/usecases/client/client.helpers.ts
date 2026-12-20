export function normalizeWhatsAppPhone(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  if (/^\d{10,15}@c\.us$/i.test(trimmed)) return trimmed.toLowerCase();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length >= 10 && digits.length <= 15) {
    return `${digits}@c.us`;
  }
  return trimmed;
}
