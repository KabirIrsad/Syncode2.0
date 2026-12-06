// Each user always gets the same colour for their live cursor (picked from their user ID).
// The matching selection colours are the .remote-selection-N classes in styles/index.css.
export const CURSOR_COLORS = ["#e11d48", "#2563eb", "#16a34a", "#d97706", "#9333ea", "#0891b2", "#db2777", "#4f46e5"];

export const getCursorColorIndex = (userId = "") => {
  let hash = 0;
  for (const char of userId) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return Math.abs(hash) % CURSOR_COLORS.length;
};
