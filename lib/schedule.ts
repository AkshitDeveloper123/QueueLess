import type { DeliveryWindow, MenuItem, OpeningSchedule, TimeInterval, Vendor } from './types';

const IST_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const IST_WEEKDAY = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short' });
const IST_MINUTE = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function istParts(at: Date = new Date()) {
  const date = IST_DATE.format(at);
  const weekday = WEEKDAYS.indexOf(IST_WEEKDAY.format(at));
  const [hour, minute] = IST_MINUTE.format(at).split(':').map(Number);
  return { date, weekday, minute: hour * 60 + minute };
}

export function formatMinute(minute: number): string {
  const normalized = ((minute % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const display = h % 12 === 0 ? 12 : h % 12;
  return `${display}:${m.toString().padStart(2, '0')} ${suffix}`;
}

function inInterval(minute: number, interval: TimeInterval): boolean {
  return interval.endMinute > interval.startMinute
    ? minute >= interval.startMinute && minute < interval.endMinute
    : minute >= interval.startMinute || minute < interval.endMinute;
}

function minutesUntilNextStart(schedule: OpeningSchedule, at: Date): number | undefined {
  const current = istParts(at);
  const candidates: number[] = [];
  for (let dayOffset = 0; dayOffset <= 7; dayOffset += 1) {
    const day = (current.weekday + dayOffset) % 7;
    for (const interval of schedule.intervals.filter((item) => item.day === day)) {
      const sameDay = dayOffset === 0 && interval.startMinute > current.minute;
      if (dayOffset > 0 || sameDay) {
        candidates.push(dayOffset * 1440 + interval.startMinute - current.minute);
      }
    }
  }
  return candidates.length ? Math.min(...candidates) : undefined;
}

export function getVendorOpenState(vendor: Vendor, at: Date = new Date()) {
  const current = istParts(at);
  const exception = vendor.schedule.exceptions.find((item) => item.date === current.date);
  const intervals = exception ? exception.intervals : vendor.schedule.intervals.filter((item) => item.day === current.weekday);
  const timeOpen = !exception?.closed && intervals.some((interval) => inInterval(current.minute, interval));

  let reason = 'Open and accepting orders';
  if (vendor.approvalStatus !== 'APPROVED') reason = 'Not yet approved to take orders';
  else if (timeOpen === false) reason = exception?.label ? `Closed today — ${exception.label}` : 'Currently closed';
  else if (vendor.paused) reason = vendor.pauseReason || 'Kitchen temporarily paused';
  else if (!vendor.acceptingOrders) reason = 'Not accepting new orders right now';
  else if (!vendor.deliveryEnabled) reason = 'Pickup only at the moment';

  const nextMinutes = minutesUntilNextStart(vendor.schedule, at);
  return {
    open: vendor.approvalStatus === 'APPROVED' && timeOpen && !vendor.paused && vendor.acceptingOrders,
    paused: vendor.paused || !vendor.acceptingOrders,
    approved: vendor.approvalStatus === 'APPROVED',
    reason,
    nextOpenAt: nextMinutes === undefined ? undefined : new Date(at.getTime() + nextMinutes * 60000).toISOString(),
  };
}

export function canDeliverTo(vendor: Vendor, locationId: string, at: Date = new Date()): boolean {
  if (!vendor.deliveryEnabled || !vendor.serviceLocationIds.includes(locationId)) return false;
  const current = istParts(at);
  const windows = vendor.deliveryWindows.filter(
    (window) => !window.locationId || window.locationId === locationId,
  );
  if (windows.length === 0) return true;
  return windows.some((window) => window.day === current.weekday && inInterval(current.minute, window));
}

/** Per-item windows use the same IST minute convention as vendor schedules. */
export function isMenuItemAvailableAt(
  item: Pick<MenuItem, 'availableFromMinute' | 'availableToMinute'>,
  at: Date = new Date(),
): boolean {
  if (item.availableFromMinute === null || item.availableToMinute === null) return true;
  return inInterval(istParts(at).minute, {
    day: 0,
    startMinute: item.availableFromMinute,
    endMinute: item.availableToMinute,
  });
}

export function itemScheduleLabel(
  item: Pick<MenuItem, 'availableFromMinute' | 'availableToMinute'>,
): string | null {
  if (item.availableFromMinute === null || item.availableToMinute === null) return null;
  const from = formatMinute(item.availableFromMinute);
  if (item.availableToMinute === 0) return `From ${from}`;
  return `${from}–${formatMinute(item.availableToMinute)}`;
}

export function deliveryWindowLabel(windows: DeliveryWindow[]): string {
  if (windows.length === 0) return 'Delivery hours not configured';
  return windows
    .slice(0, 2)
    .map((window) => `${WEEKDAYS[window.day]?.slice(0, 3)} ${formatMinute(window.startMinute)}–${formatMinute(window.endMinute)}`)
    .join(' · ');
}

export function weekdayLabels(): Array<{ value: number; label: string }> {
  return WEEKDAYS.map((label, value) => ({ label, value }));
}
