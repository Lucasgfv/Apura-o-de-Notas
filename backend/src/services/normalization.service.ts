const STOP_WORDS = new Set(["DE", "DA", "DO", "DAS", "DOS", "COM", "SEM", "PARA", "E", "EM"]);

export const normalizeDescription = (value: string): string => value
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toUpperCase()
  .replace(/[^A-Z0-9]+/g, " ")
  .trim()
  .replace(/\s+/g, " ");

export const normalizeNcm = (value: string): string => value.replace(/\D/g, "");

export const formatNcm = (value: string): string => {
  const digits = normalizeNcm(value);
  if (digits.length !== 8) return value;
  return `${digits.slice(0, 4)}.${digits.slice(4, 6)}.${digits.slice(6, 8)}`;
};

export const isValidNcmFormat = (value: string): boolean => normalizeNcm(value).length === 8;

const meaningfulTokens = (value: string): Set<string> => new Set(
  normalizeDescription(value)
    .split(" ")
    .filter((token) => token.length > 2 && !STOP_WORDS.has(token)),
);

export const tokenOverlap = (left: string, right: string): number => {
  const leftTokens = meaningfulTokens(left);
  const rightTokens = meaningfulTokens(right);
  if (!leftTokens.size || !rightTokens.size) return 0;

  let intersection = 0;
  for (const token of leftTokens) {
    if (rightTokens.has(token)) intersection += 1;
  }
  return intersection / Math.min(leftTokens.size, rightTokens.size);
};

