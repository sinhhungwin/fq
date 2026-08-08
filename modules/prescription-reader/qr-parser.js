const NUMBER_PATTERN = "[+-]?(?:\\d+(?:[.,]\\d+)?|[.,]\\d+)";

export const QR_ERRORS = Object.freeze({
  INVALID: "INVALID",
  EMPTY: "EMPTY",
  AMBIGUOUS: "AMBIGUOUS",
});

export function parsePrescriptionQR(rawText) {
  const text = String(rawText || "").replace(/\s+/g, " ").trim();
  const right = extractSection(text, "R", "L");
  const left = extractSection(text, "L");
  if (!right || !left) throw parserError(QR_ERRORS.INVALID);
  return { R: right, L: left };
}

function extractSection(text, label, nextLabel) {
  const end = nextLabel ? `(?=\\b${nextLabel}\\s*:)` : "$";
  const section = text.match(new RegExp(`\\b${label}\\s*:\\s*([\\s\\S]*?)${end}`, "i"))?.[1];
  if (!section) return null;
  const sph = readNumber(section, "S");
  const cyl = readNumber(section, "C");
  const axis = readNumber(section, "A");
  if (![sph, cyl, axis].every(Number.isFinite)) return null;
  if (!Number.isInteger(axis) || axis < 0 || axis > 180) return null;
  return { sph, cyl, axis };
}

function readNumber(section, label) {
  const match = section.match(new RegExp(`(?:^|\\s)${label}\\s*=\\s*(${NUMBER_PATTERN})(?=\\s|$)`, "i"));
  return match ? Number(match[1].replace(",", ".")) : NaN;
}

export function detectEye(parsedData) {
  if (!parsedData?.R || !parsedData?.L) throw parserError(QR_ERRORS.INVALID);
  const rightActive = hasPrescription(parsedData.R);
  const leftActive = hasPrescription(parsedData.L);
  if (!rightActive && !leftActive) throw parserError(QR_ERRORS.EMPTY);
  if (rightActive && leftActive) throw parserError(QR_ERRORS.AMBIGUOUS);
  return rightActive
    ? { eye: "OD", prescription: { ...parsedData.R } }
    : { eye: "OS", prescription: { ...parsedData.L } };
}

export function parseAndDetectEye(rawText) {
  return detectEye(parsePrescriptionQR(rawText));
}

export function hasPrescription(eye) {
  return Number(eye?.sph) !== 0 || Number(eye?.cyl) !== 0;
}

export function normalizeSphere(value) { return formatSigned(value); }
export function normalizeCylinder(value) { return formatSigned(value); }
export function normalizeAxis(value) { return String(Math.round(Number(value))).padStart(3, "0"); }

function formatSigned(value) {
  const number = Object.is(Number(value), -0) ? 0 : Number(value);
  return `${number >= 0 ? "+" : ""}${number.toFixed(2)}`;
}

function parserError(code) {
  return Object.assign(new Error(code), { code });
}
