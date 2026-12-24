import { httpError } from './http-error.util';

/**
 * Normaliza o telefone de WhatsApp digitado pelo usuário para o padrão canônico do banco:
 * `55<DDD><NUMERO>@c.us` (ex.: `18998055199` ou `(18) 99805-5199` -> `5518998055199@c.us`).
 *
 * Aceita entrada vazia (retorna `''`), número local com DDD (10 ou 11 dígitos),
 * número com `0` à frente do DDD (11 ou 12 dígitos), número com DDI `55` (12 ou 13 dígitos)
 * ou já no formato `...@c.us` / `...@s.whatsapp.net`.
 */
export function normalizeUserWhatsAppPhone(raw?: string | null): string {
  if (raw === undefined || raw === null) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const withoutSuffix = trimmed.replace(/@(?:c\.us|s\.whatsapp\.net)$/i, '');
  let digits = withoutSuffix.replace(/\D/g, '');
  if (!digits) return '';

  // Remove zero à esquerda do DDD (ex.: 018998055199 -> 18998055199)
  if ((digits.length === 11 || digits.length === 12) && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  // Número brasileiro sem DDI 55 (DDD + 8 ou 9 dígitos) -> completa com 55
  if (digits.length === 10 || digits.length === 11) {
    digits = `55${digits}`;
  }

  if (digits.length < 12 || digits.length > 15) {
    throw httpError(
      400,
      'Número de telefone inválido. Informe DDD e número (ex.: (18) 99999-9999).',
      'INVALID_PHONE_NUMBER',
    );
  }

  return `${digits}@c.us`;
}

/**
 * Formata o telefone salvo no banco (`5518998055199@c.us` ou dígitos puros)
 * para exibição amigável ao usuário (ex.: `(18) 99805-5199`).
 */
export function formatWhatsAppPhoneDisplay(raw?: string | null): string {
  if (!raw) return '';
  const withoutSuffix = raw.trim().replace(/@(?:c\.us|s\.whatsapp\.net)$/i, '');
  let digits = withoutSuffix.replace(/\D/g, '');
  if (!digits) return '';

  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
    digits = digits.slice(2);
  } else if ((digits.length === 11 || digits.length === 12) && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }

  return digits;
}
