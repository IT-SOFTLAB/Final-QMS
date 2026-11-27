// ==============================================================================
// Subscription Validity Calculator Utility
//
// Handles accurate calendar arithmetic for subscription start/end dates.
// Respects variable month lengths and leap years (does not treat every month as
// 30 days or every year as 365 days).
// ==============================================================================

/**
 * Accurately adds calendar months to a given date, handling end-of-month clamp.
 * e.g., Jan 31 + 1 Month = Feb 28 (or Feb 29 on leap years), Aug 31 + 1 Month = Sep 30.
 *
 * @param {Date} date - The starting Date object
 * @param {number} monthsToAdd - Positive integer number of months to add
 * @returns {Date}
 */
function addCalendarMonths(date, monthsToAdd) {
  const result = new Date(date.getTime());
  const originalDay = result.getDate();

  // Move forward by setting the month
  result.setMonth(result.getMonth() + monthsToAdd);

  // If the day changed, month overflowed into the next month
  // e.g. Jan 31 + 1 month -> setting month to Feb resulted in March 2/3
  // Setting day to 0 resets to the last valid day of the target month
  if (result.getDate() !== originalDay) {
    result.setDate(0);
  }

  return result;
}

/**
 * Accurately adds calendar years to a given date.
 * Handles Feb 29 on leap years (e.g. Feb 29, 2024 + 1 Year = Feb 28, 2025).
 *
 * @param {Date} date
 * @param {number} yearsToAdd
 * @returns {Date}
 */
function addCalendarYears(date, yearsToAdd) {
  return addCalendarMonths(date, yearsToAdd * 12);
}

/**
 * Accurately adds days to a given date.
 *
 * @param {Date} date
 * @param {number} daysToAdd
 * @returns {Date}
 */
function addCalendarDays(date, daysToAdd) {
  const result = new Date(date.getTime());
  result.setDate(result.getDate() + daysToAdd);
  return result;
}

/**
 * Calculate the exact subscription end date from a start date, duration, and unit.
 *
 * @param {Date|string|number} startDate - Starting date
 * @param {number} validityDuration - Positive whole number
 * @param {'Day'|'Month'|'Year'|'Days'|'Months'|'Years'} billingPeriodUnit - Duration unit
 * @returns {Date} The calculated end date
 */
function calculateSubscriptionEndDate(startDate, validityDuration, billingPeriodUnit) {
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
      throw new Error(
        `Unsupported billing period unit "${billingPeriodUnit}". Must be 'Day', 'Month', or 'Year'.`
      );
  }
}

/**
 * Formats duration and unit into a clean, human-readable label.
 * e.g. (1, 'Month') => '1 Month', (6, 'Month') => '6 Months', (1, 'Year') => '1 Year'
 *
 * @param {number} duration
 * @param {string} unit
 * @returns {string}
 */
function formatPlanDuration(duration, unit) {
  const num = parseInt(duration, 10) || 1;
  const cleanUnit = (unit || 'Month').replace(/s$/i, ''); // Strip trailing 's'
  return `${num} ${cleanUnit}${num > 1 ? 's' : ''}`;
}

module.exports = {
  calculateSubscriptionEndDate,
  formatPlanDuration,
  addCalendarDays,
  addCalendarMonths,
  addCalendarYears,
};
