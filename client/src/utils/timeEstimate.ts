export const TIME_ESTIMATE_MAX = 100;

export const formatTimeEstimate = (value: number | null) => (value == null ? '' : `${value}h`);

/** Zostawia tylko cyfry, jeden separator dziesiętny i opcjonalne `h` na końcu. */
export const sanitizeTimeEstimateInput = (raw: string): string => {
  let result = '';
  let seenSeparator = false;
  let seenDigit = false;

  for (const char of raw) {
    if (char >= '0' && char <= '9') {
      result += char;
      seenDigit = true;
      continue;
    }

    if ((char === ',' || char === '.') && !seenSeparator) {
      result += char;
      seenSeparator = true;
      continue;
    }

    if ((char === 'h' || char === 'H') && seenDigit) {
      result += 'h';
      break;
    }
  }

  return result;
};

export const parseTimeEstimate = (raw: string): number | null | 'invalid' => {
  const normalized = raw.trim().replace(/h$/i, '').trim().replace(',', '.');
  if (!normalized) return null;
  const value = Number(normalized);
  return Number.isFinite(value) && value >= 0 ? value : 'invalid';
};
