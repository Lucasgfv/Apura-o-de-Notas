export const digitsOnly = (value: string): string => value.replace(/\D/g, "");

export const formatNcm = (value: string | null): string => {
  if (!value) return "—";
  const digits = digitsOnly(value);
  if (digits.length !== 8) return value;
  return `${digits.slice(0, 4)}.${digits.slice(4, 6)}.${digits.slice(6, 8)}`;
};

export const taxRegimeLabel = (value: ClientRegime): string => ({
  SIMPLES_NACIONAL: "Simples Nacional",
  LUCRO_PRESUMIDO: "Lucro Presumido",
  LUCRO_REAL: "Lucro Real",
})[value];

type ClientRegime = "SIMPLES_NACIONAL" | "LUCRO_PRESUMIDO" | "LUCRO_REAL";

export const formatPercent = (value: number | null): string => value === null
  ? "—"
  : `${Math.round(value * 100)}%`;

