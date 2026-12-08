export interface CurrencyInfo {
  code: string;
  symbol: string;
  name: string;
  locale: string;
}

export const PRESET_CURRENCIES: CurrencyInfo[] = [
  { code: "INR", symbol: "₹", name: "Indian Rupee", locale: "en-IN" },
  { code: "USD", symbol: "$", name: "US Dollar", locale: "en-US" },
  { code: "GBP", symbol: "£", name: "British Pound", locale: "en-GB" },
  { code: "EUR", symbol: "€", name: "Euro", locale: "en-IE" },
  { code: "CAD", symbol: "C$", name: "Canadian Dollar", locale: "en-CA" },
  { code: "AUD", symbol: "A$", name: "Australian Dollar", locale: "en-AU" },
  { code: "AED", symbol: "AED ", name: "UAE Dirham", locale: "en-AE" },
  { code: "SGD", symbol: "S$", name: "Singapore Dollar", locale: "en-SG" },
  { code: "JPY", symbol: "¥", name: "Japanese Yen", locale: "ja-JP" },
];

export const PRESET_CURRENCY_CODES = PRESET_CURRENCIES.map((c) => c.code);

export const getCurrencySymbol = (currency?: string | null): string => {
  const code = (currency || "INR").trim().toUpperCase();
  const found = PRESET_CURRENCIES.find((c) => c.code === code);
  if (found) return found.symbol;
  return code ? `${code} ` : "₹";
};

export const getCurrencyLocale = (currency?: string | null): string => {
  const code = (currency || "INR").trim().toUpperCase();
  const found = PRESET_CURRENCIES.find((c) => c.code === code);
  return found ? found.locale : "en-US";
};

export const formatCurrency = (
  value: number | string | null | undefined,
  currency: string | null | undefined = "INR",
  options?: Intl.NumberFormatOptions
): string => {
  const num = Number(value);
  const symbol = getCurrencySymbol(currency);
  if (isNaN(num)) return `${symbol}0`;
  const locale = getCurrencyLocale(currency);
  return `${symbol}${num.toLocaleString(locale, options)}`;
};
