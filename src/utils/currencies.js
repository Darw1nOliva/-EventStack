export const CURRENCIES = {
  HNL: { code: 'HNL', name: 'Lempira', symbol: 'L', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  USD: { code: 'USD', name: 'Dólar', symbol: '$', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  NIO: { code: 'NIO', name: 'Córdoba', symbol: 'C$', badge: 'bg-cyan-50 text-cyan-700 border-cyan-200' },
  GTQ: { code: 'GTQ', name: 'Quetzal', symbol: 'Q', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  CRC: { code: 'CRC', name: 'Colón', symbol: '₡', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  MXN: { code: 'MXN', name: 'Peso Mexicano', symbol: 'MX$', badge: 'bg-purple-50 text-purple-700 border-purple-200' },
};

export function formatMoney(monto, moneda = 'USD') {
  const curr = CURRENCIES[moneda] || CURRENCIES.USD;
  const num = Number(monto) || 0;
  return `${curr.symbol} ${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}