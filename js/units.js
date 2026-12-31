// The app works in °C, km/h, mm and metres. This is only for showing things.

const MINUS = '\u2212';

const number = (value, digits = 0) => {
  const rounded = Number(value.toFixed(digits));
  return `${rounded < 0 ? MINUS : ''}${Math.abs(rounded).toLocaleString('en', { maximumFractionDigits: digits })}`;
};

export const toUnit = (celsius, units) => (units === 'imperial' ? celsius * 1.8 + 32 : celsius);

export const temperature = (celsius, units) => `${number(toUnit(celsius, units))}°`;

export const speedNumber = (kmh, units) => number(units === 'imperial' ? kmh / 1.609344 : kmh);

export const speed = (kmh, units) => `${speedNumber(kmh, units)} ${units === 'imperial' ? 'mph' : 'km/h'}`;

export function amount(mm, units) {
  if (units === 'imperial') return mm < 0.254 ? 'a trace' : `${number(mm / 25.4, 2)} in`;
  return `${number(mm, mm < 10 ? 1 : 0)} mm`;
}

export function distance(metres, units) {
  const value = units === 'imperial' ? metres / 1609.344 : metres / 1000;
  return `${number(value, value < 10 ? 1 : 0)} ${units === 'imperial' ? 'mi' : 'km'}`;
}

export const pressure = (hpa, units) => (units === 'imperial' ? `${number(hpa / 33.8639, 2)} inHg` : `${number(hpa)} hPa`);

export function duration(seconds) {
  const minutes = Math.round(seconds / 60);
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

// "3 pm" on the hour, "7:50 am" otherwise.
export function clockFor(timezone) {
  const options = { timeZone: timezone, hour: 'numeric', hourCycle: 'h12' };
  const short = new Intl.DateTimeFormat('en-US', options);
  const long = new Intl.DateTimeFormat('en-US', { ...options, minute: '2-digit' });
  const minutes = new Intl.DateTimeFormat('en-US', { timeZone: timezone, minute: 'numeric' });
  return (time) => {
    const date = new Date(time * 1000);
    const text = (Number(minutes.format(date)) === 0 ? short : long).format(date);
    return text.toLowerCase().replace(/\s/g, ' ');
  };
}

const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' });
const shortWeekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' });
const monthDay = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });

export function dayName(date, index, short = false) {
  if (index === 0) return 'Today';
  if (index === 1 && !short) return 'Tomorrow';
  return (short ? shortWeekday : weekday).format(new Date(`${date}T12:00:00Z`));
}

export const calendarDay = (date) => monthDay.format(new Date(`${date}T12:00:00Z`));
