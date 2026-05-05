function pad(value) {
  return String(value).padStart(2, "0");
}

function formatDate(date = new Date()) {
  const parsed = new Date(date);

  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`;
}

function isValidDateString(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00`);
  return !Number.isNaN(parsed.valueOf());
}

function resolveDate(value) {
  if (!value) {
    return formatDate();
  }

  return isValidDateString(value) ? value : null;
}

function shiftDate(dateString, deltaDays) {
  const parsed = new Date(`${dateString}T00:00:00`);
  parsed.setDate(parsed.getDate() + deltaDays);
  return formatDate(parsed);
}

function buildDateWindow(days = 7, endDate = formatDate()) {
  const safeDays = Math.max(1, Number(days) || 1);
  const dates = [];

  for (let index = safeDays - 1; index >= 0; index -= 1) {
    dates.push(shiftDate(endDate, -index));
  }

  return dates;
}

module.exports = {
  formatDate,
  isValidDateString,
  resolveDate,
  shiftDate,
  buildDateWindow,
};
