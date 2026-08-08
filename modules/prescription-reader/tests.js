import { QR_ERRORS, parseAndDetectEye, parsePrescriptionQR, normalizeSphere, normalizeAxis } from "./qr-parser.js";

const output = document.querySelector("#output");
let passed = 0;
function test(name, callback) {
  try { callback(); passed++; output.textContent += `✅ ${name}\n`; }
  catch (error) { output.textContent += `❌ ${name}: ${error.message}\n`; }
}
function equal(actual, expected) { if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`nhận ${JSON.stringify(actual)}, cần ${JSON.stringify(expected)}`); }
function throwsCode(callback, code) { try { callback(); } catch (error) { return equal(error.code, code); } throw new Error("không phát sinh lỗi"); }

test("Mắt phải", () => equal(parseAndDetectEye("LM2RK No=02302 R: S=+00.75 C=+00.00 A=000 PX=0 L: S=+00.00 C=+00.00 A=000 E"), { eye: "OD", prescription: { sph: .75, cyl: 0, axis: 0 } }));
test("Mắt trái", () => equal(parseAndDetectEye("R: S=+00.00 C=+00.00 A=000 L: S=-02.50 C=-01.25 A=175 PX=0"), { eye: "OS", prescription: { sph: -2.5, cyl: -1.25, axis: 175 } }));
test("Khoảng trắng thay đổi", () => equal(parseAndDetectEye("R:   S=-01.00    C=-00.75   A=090     L: S=+00.00 C=+00.00 A=000").eye, "OD"));
test("Không có độ", () => throwsCode(() => parseAndDetectEye("R: S=0 C=0 A=090 L: S=0 C=0 A=000"), QR_ERRORS.EMPTY));
test("Cả hai mắt có độ", () => throwsCode(() => parseAndDetectEye("R:S=1 C=0 A=0 L:S=-1 C=0 A=0"), QR_ERRORS.AMBIGUOUS));
test("Thiếu trường", () => throwsCode(() => parsePrescriptionQR("R:S=1 C=0 L:S=0 C=0 A=0"), QR_ERRORS.INVALID));
test("Dấu phẩy thập phân", () => equal(parseAndDetectEye("R:S=+0,75 C=0 A=5 L:S=0 C=0 A=0").prescription.sph, .75));
test("Chuẩn hóa số", () => equal([normalizeSphere(0), normalizeSphere(-2.5), normalizeAxis(5)], ["+0.00", "-2.50", "005"]));
output.textContent += `\nKết quả: ${passed}/8 test đạt.\n`;
