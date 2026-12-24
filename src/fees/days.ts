/** A day as text, `2027-04-01`. Days compare as text. */
export type Day = string;

const two = (value: number): string => String(value).padStart(2, "0");

export function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  return month >= 1 && month <= 12 && day >= 1 && day <= daysIn(Number(value.slice(0, 4)), month);
}

export function daysIn(year: number, month: number): number {
  if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

/** A count of months since year 0, so that months can be added and compared. */
export const monthOf = (day: Day): number => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1;
const pad = (year: number): string => String(year).padStart(4, "0");
export const firstOf = (month: number): Day => `${pad(Math.floor(month / 12))}-${two((month % 12) + 1)}-01`;
export const lastOf = (month: number): Day => {
  const year = Math.floor(month / 12);
  return `${pad(year)}-${two((month % 12) + 1)}-${two(daysIn(year, (month % 12) + 1))}`;
};

export const later = (a: Day, b: Day): Day => (a > b ? a : b);
export const earlier = (a: Day, b: Day): Day => (a < b ? a : b);

/** Full years on a day. Somebody born on 29 February is a year older on 1 March. */
export function ageOn(born: Day, day: Day): number {
  const years = Number(day.slice(0, 4)) - Number(born.slice(0, 4));
  return day.slice(5) < born.slice(5) ? years - 1 : years;
}

/** The first day somebody has this age. */
export function birthday(born: Day, age: number): Day {
  const year = Number(born.slice(0, 4)) + age;
  return born.slice(5) === "02-29" && daysIn(year, 2) === 28 ? `${pad(year)}-03-01` : `${pad(year)}${born.slice(4)}`;
}

export const addDays = (day: Day, count: number): Day => new Date(Date.parse(`${day}T00:00:00Z`) + count * 86_400_000).toISOString().slice(0, 10);
