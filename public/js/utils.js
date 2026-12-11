// public/js/utils.js

// Get value of a standard input/textarea
export const getVal = (id) => document.getElementById(id)?.value.trim() || "";

// Set value of an input
export const setVal = (id, val) => {
  const el = document.getElementById(id);
  if (el) el.value = val;
};

// Get the checked radio button value
export const getRadioVal = (name) => {
  const checked = document.querySelector(`input[name="${name}"]:checked`);
  return checked ? checked.value : "";
};

// Get current date in YYYY-MM-DD format
export const getToday = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// Get current time in HH:MM format
export const getNowTime = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

// Extract data from the Spare Parts tables
export const getSpareParts = (tableId) => {
  const parts = [];
  const rows = document.querySelectorAll(`#${tableId} tbody tr`);
  rows.forEach(row => {
    const inputs = row.querySelectorAll('input');
    const desc = inputs[0]?.value.trim();
    const unit = inputs[1]?.value.trim();
    const qty = inputs[2]?.value.trim();
    
    // Only add if description is filled out
    if (desc) {
      parts.push({ description: desc, unit, quantity: qty });
    }
  });
  return parts;
};