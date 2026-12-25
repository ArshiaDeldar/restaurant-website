export const CAPACITY = 36;
export const HOLD_MINUTES = 120;
export const NOTICE_MINUTES = 60;
export const LAST_SEATING_BEFORE_CLOSE = 90;
export const MAX_PARTY = 8;
export const MAX_DAYS_AHEAD = 45;

export const WEEK = {
  0: { open: '12:00', close: '20:00' },
  1: null,
  2: { open: '11:30', close: '21:30' },
  3: { open: '11:30', close: '21:30' },
  4: { open: '11:30', close: '21:30' },
  5: { open: '11:30', close: '22:30' },
  6: { open: '11:30', close: '22:30' },
};

const CLOSED_COPY = {
  1: 'Monday the burners stay off. The dough is resting.',
};

export function toMinutes(hhmm) {
  const [h, m] = hhmm.slice(0, 5).split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTime(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function parseCalendarDate(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  dt.setHours(0, 0, 0, 0);
  return dt;
}

export function startOfToday() {
  const dt = new Date();
  dt.setHours(0, 0, 0, 0);
  return dt;
}

export function dayPlan(date) {
  const hours = WEEK[date.getDay()];
  if (!hours) {
    return { closed: true, message: CLOSED_COPY[date.getDay()] || 'We are closed that day.', slots: [] };
  }
  const open = toMinutes(hours.open);
  const last = toMinutes(hours.close) - LAST_SEATING_BEFORE_CLOSE;
  const slots = [];
  for (let t = open; t <= last; t += 30) slots.push(minutesToTime(t));
  return { closed: false, message: null, slots, open: hours.open, close: hours.close };
}

export function seatsUsed(rows, slotMins) {
  return rows.reduce((sum, row) => {
    const start = toMinutes(String(row.booked_time));
    const overlaps = slotMins < start + HOLD_MINUTES && slotMins + HOLD_MINUTES > start;
    return overlaps ? sum + row.party_size : sum;
  }, 0);
}
