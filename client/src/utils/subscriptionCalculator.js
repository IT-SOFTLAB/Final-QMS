// ==============================================================================
// Subscription Validity Calculator Utility (Client-side)
// Handles accurate calendar arithmetic for previews & display formatting
// ==============================================================================

export function addCalendarMonths(date, monthsToAdd) {
  const result = new Date(date.getTime());
  const originalDay = result.getDate();

  result.setMonth(result.getMonth() + monthsToAdd);

  if (result.getDate() !== originalDay) {
    result.setDate(0);
  }

  return result;
}

export function addCalendarYears(date, yearsToAdd) {
  return addCalendarMonths(date, yearsToAdd * 12);
}

export function addCalendarDays(date, daysToAdd) {
  const result = new Date(date.getTime());
  result.setDate(result.getDate() + daysToAdd);
  return result;
}

export function calculateSubscriptionEndDate(startDate, validityDuration, billingPeriodUnit) {
  const start = new Date(startDate);
  if (isNaN(start.getTime())) {
    throw new Error('Invalid start date provided for subscription calculation.');
  }

  const duration = parseInt(validityDuration, 10);
  if (isNaN(duration) || duration <= 0) {
    throw new Error('Validity duration must be a positive integer.');
  }

  const unit = (billingPeriodUnit || '').trim().toLowerCase();

  switch (unit) {
    case 'day':
    case 'days':
      return addCalendarDays(start, duration);

    case 'month':
    case 'months':
      return addCalendarMonths(start, duration);

    case 'year':
    case 'years':
      return addCalendarYears(start, duration);

    default:
      return addCalendarMonths(start, duration);
  }
}

export function formatPlanDuration(duration, unit) {
  const num = parseInt(duration, 10) || 1;
  const cleanUnit = (unit || 'Month').replace(/s$/i, '');
  return `${num} ${cleanUnit}${num > 1 ? 's' : ''}`;
}
