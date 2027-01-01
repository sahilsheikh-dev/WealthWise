import type { ISODate } from '../domain/types';

const monthNames = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const shortMonthNames = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function groupIndianDigits(value: string): string {
  if (value.length <= 3) return value;
  const lastThree = value.slice(-3);
  const prefix = value.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${prefix},${lastThree}`;
}

export function formatINR(amount: number): string {
  const rounded = Math.round(Math.abs(amount));
  const sign = amount < 0 ? '-' : '';
  return `${sign}₹${groupIndianDigits(String(rounded))}`;
}

export function formatINRShort(amount: number): string {
  const absolute = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (absolute >= 10_000_000) return `${sign}₹${(absolute / 10_000_000).toFixed(2)} Cr`;
  if (absolute >= 100_000) return `${sign}₹${(absolute / 100_000).toFixed(2)} L`;
  return formatINR(amount);
}

export function formatINRCompact(amount: number): string {
  const absolute = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (absolute < 1_000) return formatINR(amount);
  const kilo = Number((absolute / 1_000).toFixed(2));
  if (kilo < 100) return `${sign}₹${kilo.toFixed(2)} K`;
  const lakh = Number((absolute / 100_000).toFixed(2));
  if (lakh < 100) return `${sign}₹${lakh.toFixed(2)} L`;
  return `${sign}₹${(absolute / 10_000_000).toFixed(2)} Cr`;
}

const weekdayNames = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export function formatDate(date: ISODate): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${shortMonthNames[(month ?? 1) - 1]} ${year}`;
}

/** Formats an ISO date as a readable full date, e.g. `Tuesday, November 10, 2026`. */
export function formatFullDate(date: ISODate): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  return `${weekdayNames[parsed.getUTCDay()]}, ${monthNames[parsed.getUTCMonth()]} ${parsed.getUTCDate()}, ${parsed.getUTCFullYear()}`;
}

export function formatMonth(month: string): string {
  const [year, index] = month.split('-').map(Number);
  return `${monthNames[(index ?? 1) - 1]} ${year}`;
}

/** Capitalizes the first character of a user-visible option or choice label without altering stored keys. */
export function capitalizeLabel(value: string): string {
  if (!value) return value;
  return `${value.charAt(0).toUpperCase()}${value.slice(1)}`;
}

// Inline examples: 0 -> ₹0; 12 -> ₹12; 1234 -> ₹1,234; 123456 -> ₹1,23,456; 1234567 -> ₹12,34,567; -12345678 -> -₹1,23,45,678.
