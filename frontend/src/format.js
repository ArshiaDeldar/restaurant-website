export function money(cents) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
}

export function labelTime(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function prettyCode(code) {
  if (!code) return '';
  return `${code.slice(0, 1)}-${code.slice(1)}`;
}

export function prettyDate(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function prettyWhen(value) {
  const date = new Date(value);
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function todayInput() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export const ORDER_FLOW = [
  ['received', 'Received'],
  ['preparing', 'On the fire'],
  ['ready', 'Ready'],
  ['completed', 'Done'],
  ['cancelled', 'Cancel'],
];

export const BOOKING_FLOW = [
  ['pending', 'Pending'],
  ['confirmed', 'Confirmed'],
  ['seated', 'Seated'],
  ['completed', 'Done'],
  ['no_show', 'No-show'],
  ['cancelled', 'Cancel'],
];

export const GLAZES = ['tomato', 'saffron', 'basil', 'cobalt', 'plum', 'clay'];
