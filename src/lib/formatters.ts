/**
 * Centralized formatting and cleaning utilities for Control Seguros Sociales.
 */

/**
 * Strips non-digit characters from a phone number and ensures international prefix 34 for Spain.
 */
export function cleanPhone(raw?: string | null): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  // If 9 digits (standard Spanish mobile/landline), prepend Spain's 34 country code
  if (digits.length === 9) {
    return `34${digits}`;
  }
  // If already starts with 0034, convert to 34
  if (digits.startsWith('0034')) {
    return digits.slice(2);
  }
  return digits;
}

/**
 * Returns a human-friendly display string for a phone number.
 * Example: "612345678" -> "612 34 56 78"
 */
export function formatPhoneDisplay(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, '');

  if (digits.length === 9) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 5)} ${digits.slice(5, 7)} ${digits.slice(7, 9)}`;
  }
  if (digits.length === 11 && digits.startsWith('34')) {
    const local = digits.slice(2);
    return `+34 ${local.slice(0, 3)} ${local.slice(3, 5)} ${local.slice(5, 7)} ${local.slice(7, 9)}`;
  }
  return trimmed;
}

/**
 * Cleans a Código de Cuenta de Cotización (CCC), removing all whitespace, hyphens, and dots.
 */
export function cleanCcc(raw?: string | null): string {
  if (!raw) return '';
  return raw.replace(/[\s\-_./]/g, '').trim();
}

/**
 * Standardizes CCC display formatting if it matches standard lengths (11 to 15 digits).
 * E.g., "016304120091770" -> "0163 04 120 091 770" or "0111 04 1234567 89"
 */
export function formatCccDisplay(raw?: string | null): string {
  if (!raw) return '';
  const clean = cleanCcc(raw);
  if (clean.length === 15) {
    // Format: 0163 04 120 091 770
    return `${clean.slice(0, 4)} ${clean.slice(4, 6)} ${clean.slice(6, 9)} ${clean.slice(9, 12)} ${clean.slice(12)}`;
  }
  if (clean.length === 11) {
    // Format: 28 1234567 89
    return `${clean.slice(0, 2)} ${clean.slice(2, 9)} ${clean.slice(9)}`;
  }
  return raw.trim();
}

/**
 * Formats an ISO date string into short localized date & time ("DD/MM HH:mm").
 */
export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return (
    d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' }) +
    ' ' +
    d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
  );
}

/**
 * Normalizes text for search comparisons by stripping accents, diacritics, and lowercase.
 */
export function normalizeSearchText(text?: string | null): string {
  if (!text) return '';
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Smart search matcher for companies that matches names (accent-insensitive),
 * CIF, CCC (full or partial digits), phone numbers, and notes.
 */
export function matchSmartSearch(
  query: string,
  target: {
    nombre?: string | null;
    cif?: string | null;
    ccc?: string | null;
    telefono?: string | null;
    nota_mensual?: string | null;
    notas_fijas?: string | null;
  }
): boolean {
  if (!query) return true;
  const qNorm = normalizeSearchText(query);
  if (!qNorm) return true;

  // Name match (accent-insensitive)
  if (target.nombre && normalizeSearchText(target.nombre).includes(qNorm)) return true;

  // CIF match
  if (target.cif && normalizeSearchText(target.cif).includes(qNorm)) return true;

  // CCC match: check normalized text or digits-only partial match (e.g. searching "9770" or "0163")
  if (target.ccc) {
    const cccClean = target.ccc.replace(/\s+/g, '').toLowerCase();
    const qClean = qNorm.replace(/\s+/g, '');
    if (cccClean.includes(qClean)) return true;

    const cccDigits = target.ccc.replace(/\D/g, '');
    const qDigits = query.replace(/\D/g, '');
    if (qDigits.length >= 3 && cccDigits.includes(qDigits)) return true;
  }

  // Phone match (partial digits)
  if (target.telefono) {
    const telDigits = target.telefono.replace(/\D/g, '');
    const qDigits = query.replace(/\D/g, '');
    if (qDigits.length >= 3 && telDigits.includes(qDigits)) return true;
  }

  // Monthly or fixed notes match
  if (target.nota_mensual && normalizeSearchText(target.nota_mensual).includes(qNorm)) return true;
  if (target.notas_fijas && normalizeSearchText(target.notas_fijas).includes(qNorm)) return true;

  return false;
}
