export function formatRp(value) {
  const num = Number(value || 0);
  const neg = num < 0;
  const abs = Math.abs(num);
  const hasDecimals = Math.round(abs * 100) % 100 !== 0;
  const formatted = abs.toLocaleString('id-ID', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return `${neg ? '-' : ''}Rp ${formatted}`;
}

export function formatNum(value, maxFrac = 2) {
  const num = Number(value || 0);
  return num.toLocaleString('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFrac,
  });
}

export function formatPercent(value) {
  const num = Number(value || 0);
  return `${num.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}%`;
}

export function formatDateTimeID(str) {
  if (!str) return '-';
  const clean = String(str).replace('T', ' ').slice(0, 16);
  const [datePart, timePart] = clean.split(' ');
  if (!datePart) return str;
  const [y, m, d] = datePart.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const monthLabel = months[parseInt(m, 10) - 1] || m;
  return `${d} ${monthLabel} ${y}${timePart ? `, ${timePart} WIB` : ''}`;
}

export function formatDateID(str) {
  if (!str) return '-';
  const datePart = String(str).slice(0, 10);
  const [y, m, d] = datePart.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const monthLabel = months[parseInt(m, 10) - 1] || m;
  return `${d} ${monthLabel} ${y}`;
}

export function todayYMD() {
  const wib = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 10);
}

export function monthStartYMD() {
  return `${todayYMD().slice(0, 7)}-01`;
}

export function daysAgoYMD(days) {
  const wib = new Date(Date.now() - days * 86400000 + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 10);
}
