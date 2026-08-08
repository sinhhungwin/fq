import {
  QR_ERRORS,
  parseAndDetectEye,
  normalizeSphere,
  normalizeCylinder,
  normalizeAxis,
} from "./qr-parser.js";
import { createQrScanner } from "./qr-scanner.js";

const ADD_MIN = 0.25;
const ADD_MAX = 4;
const ADD_STEP = 0.25;
const DEFAULT_ADD = 1;
const ROW_HEIGHT = 52;

export function createPrescriptionReaderModule({ ui }) {
  const prescription = { OD: null, OS: null, ADD: DEFAULT_ADD };
  let root = null;
  let scanner = null;
  let addScrollTimer = null;
  let replacementEye = null;

  async function mount(element) {
    root = element;
    root.innerHTML = getMarkup();
    scanner = createQrScanner({
      readerId: "prescription-qr-reader",
      onResult: handleQRCodeResult,
      onError: () => setScannerMessage("Không tìm thấy mã QR trong ảnh. Vui lòng thử ảnh khác.", true),
    });
    generateAddValues();
    bindEvents();
    updatePrescriptionUI();
  }

  async function unmount() {
    clearTimeout(addScrollTimer);
    await scanner?.stop();
    root?.replaceChildren();
    root = null;
  }

  function bindEvents() {
    root.addEventListener("click", handleClick);
    root.querySelector("#add-wheel").addEventListener("scroll", handleAddScroll, { passive: true });
    root.querySelector("#add-wheel").addEventListener("keydown", handleAddKeydown);
    root.querySelector("#qr-file-input").addEventListener("change", handleFileUpload);
    root.querySelector("#qr-camera-input").addEventListener("change", handleFileUpload);
  }

  async function handleClick(event) {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const action = button.dataset.action;
    if (action === "scan") return openScanner(null);
    if (action === "rescan") return openScanner(button.dataset.eye);
    if (action === "camera") return startCamera(button);
    if (action === "capture") return root.querySelector("#qr-camera-input").click();
    if (action === "upload") return root.querySelector("#qr-file-input").click();
    if (action === "cancel") return closeScanner();
    if (action === "reset") return resetPrescription();
    if (action === "export") return exportPrescriptionPNG(button);
  }

  function openScanner(eye) {
    replacementEye = eye || null;
    setScannerMessage("Đưa mã QR vào giữa khung hình, chụp ảnh hoặc chọn ảnh từ điện thoại.");
    root.querySelector("#scanner-overlay").hidden = false;
    document.body.classList.add("prescription-scanner-open");
    root.querySelector('[data-action="camera"]').focus();
  }

  async function startCamera(button) {
    button.disabled = true;
    setScannerMessage("Đang mở camera…");
    try {
      await scanner.startCamera();
      setScannerMessage("Giữ mã QR ổn định trong khung hình.");
    } catch (error) {
      console.error(error);
      setScannerMessage("Không mở được camera. Hãy cấp quyền camera hoặc tải ảnh QR lên.", true);
    } finally {
      button.disabled = false;
    }
  }

  async function handleFileUpload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setScannerMessage("Đang đọc ảnh…");
    try { await scanner.scanFile(file); }
    catch (error) { console.error(error); }
  }

  async function closeScanner() {
    await scanner.stop();
    root.querySelector("#scanner-overlay").hidden = true;
    document.body.classList.remove("prescription-scanner-open");
    replacementEye = null;
  }

  function handleQRCodeResult(rawText) {
    try {
      const result = parseAndDetectEye(rawText);
      if (replacementEye && replacementEye !== result.eye) {
        return setScannerMessage(`Đây là mã của ${eyeName(result.eye)}, không phải ${eyeName(replacementEye)}. Vui lòng quét lại.`, true);
      }
      if (!replacementEye && prescription[result.eye]) {
        return setScannerMessage("Anh đang quét hai mã QR của cùng một bên mắt.", true);
      }
      prescription[result.eye] = result.prescription;
      const readEye = result.eye;
      closeScanner();
      updatePrescriptionUI();
      ui.showToast(`Đã đọc ${eyeName(readEye)}.`);
    } catch (error) {
      const messages = {
        [QR_ERRORS.EMPTY]: "Không tìm thấy độ kính trong mã QR này.",
        [QR_ERRORS.AMBIGUOUS]: "Không thể xác định mắt từ mã QR này. Vui lòng kiểm tra lại.",
        [QR_ERRORS.INVALID]: "Không đọc được dữ liệu đơn kính. Vui lòng quét lại mã QR.",
      };
      setScannerMessage(messages[error.code] || messages[QR_ERRORS.INVALID], true);
    }
  }

  function generateAddValues() {
    const wheel = root.querySelector("#add-wheel");
    const values = [];
    for (let value = ADD_MIN; value <= ADD_MAX + 0.001; value += ADD_STEP) values.push(Number(value.toFixed(2)));
    wheel.replaceChildren(spacer(), ...values.map(addOption), spacer());
    setAddValue(DEFAULT_ADD, false);
  }

  function addOption(value) {
    const option = document.createElement("div");
    option.className = "add-option";
    option.dataset.value = value;
    option.role = "option";
    option.textContent = normalizeSphere(value);
    option.addEventListener("click", () => setAddValue(value, true));
    return option;
  }

  function spacer() { const item = document.createElement("div"); item.className = "add-spacer"; return item; }

  function handleAddScroll() {
    clearTimeout(addScrollTimer);
    const wheel = root.querySelector("#add-wheel");
    const index = Math.round(wheel.scrollTop / ROW_HEIGHT);
    const value = Math.min(ADD_MAX, Math.max(ADD_MIN, ADD_MIN + index * ADD_STEP));
    prescription.ADD = Number(value.toFixed(2));
    renderAddSelection();
    renderCard();
    addScrollTimer = setTimeout(() => setAddValue(prescription.ADD, true), 90);
  }

  function handleAddKeydown(event) {
    if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const change = event.key === "ArrowUp" ? -ADD_STEP : event.key === "ArrowDown" ? ADD_STEP : 0;
    const value = event.key === "Home" ? ADD_MIN : event.key === "End" ? ADD_MAX : prescription.ADD + change;
    setAddValue(value, true);
  }

  function setAddValue(value, smooth) {
    prescription.ADD = Number(Math.min(ADD_MAX, Math.max(ADD_MIN, value)).toFixed(2));
    const index = Math.round((prescription.ADD - ADD_MIN) / ADD_STEP);
    root.querySelector("#add-wheel").scrollTo({ top: index * ROW_HEIGHT, behavior: smooth ? "smooth" : "auto" });
    renderAddSelection();
    renderCard();
  }

  function renderAddSelection() {
    root.querySelectorAll(".add-option").forEach((option) => {
      const selected = Number(option.dataset.value) === prescription.ADD;
      option.classList.toggle("selected", selected);
      option.setAttribute("aria-selected", String(selected));
    });
  }

  function updatePrescriptionUI() {
    ["OD", "OS"].forEach((eye) => renderEye(eye));
    const complete = Boolean(prescription.OD && prescription.OS);
    root.querySelector("#prescription-result").hidden = !complete;
    root.querySelector("#scan-progress").textContent = complete ? "Đã đọc đủ 2 mã QR" : `Đã đọc ${Number(Boolean(prescription.OD)) + Number(Boolean(prescription.OS))}/2 mã QR`;
    root.querySelector('[data-action="scan"]').innerHTML = `<i class="bi bi-qr-code-scan"></i> ${complete ? "Quét mã khác" : "Quét mã QR"}`;
    renderCard();
  }

  function renderEye(eye) {
    const data = prescription[eye];
    const card = root.querySelector(`[data-eye-card="${eye}"]`);
    card.classList.toggle("complete", Boolean(data));
    card.querySelector(".eye-status").innerHTML = data
      ? `<i class="bi bi-check-circle-fill"></i><strong>${formatEye(data)}</strong>`
      : `<i class="bi bi-circle"></i><span>Chưa quét</span>`;
    card.querySelector('[data-action="rescan"]').hidden = !data;
  }

  function renderCard() {
    ["OD", "OS"].forEach((eye) => {
      const data = prescription[eye];
      if (!data) return;
      root.querySelector(`[data-result="${eye}-sph"]`).textContent = normalizeSphere(data.sph);
      root.querySelector(`[data-result="${eye}-cyl"]`).textContent = normalizeCylinder(data.cyl);
      root.querySelector(`[data-result="${eye}-axis"]`).textContent = normalizeAxis(data.axis);
    });
    root.querySelector("[data-result=add]").textContent = normalizeSphere(prescription.ADD);
  }

  function resetPrescription() {
    prescription.OD = null;
    prescription.OS = null;
    setAddValue(DEFAULT_ADD, false);
    updatePrescriptionUI();
    ui.showToast("Đã làm mới đơn kính.");
  }

  async function exportPrescriptionPNG(button) {
    if (!window.html2canvas) return ui.showToast("Chưa tải được công cụ xuất ảnh.");
    button.disabled = true;
    try {
      const canvas = await html2canvas(root.querySelector("#prescription-card"), { scale: 2, backgroundColor: "#ffffff", useCORS: true });
      const link = document.createElement("a");
      link.download = `prescription-${fileTimestamp(new Date())}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } catch (error) {
      console.error(error);
      ui.showToast("Không thể lưu ảnh đơn kính. Vui lòng thử lại.");
    } finally { button.disabled = false; }
  }

  function setScannerMessage(message, error = false) {
    const element = root.querySelector("#scanner-message");
    element.textContent = message;
    element.classList.toggle("error", error);
  }

  return { mount, unmount };
}

function eyeName(eye) { return eye === "OD" ? "mắt phải" : "mắt trái"; }
function formatEye(eye) { return `${normalizeSphere(eye.sph)} / ${normalizeCylinder(eye.cyl)} × ${normalizeAxis(eye.axis)}`; }
function fileTimestamp(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}

function getMarkup() {
  return `
    <section class="prescription-reader" aria-labelledby="prescription-reader-heading">
      <div class="reader-heading"><div><span class="reader-kicker">Optical prescription</span><h2 id="prescription-reader-heading">Đọc đơn kính</h2><p>Quét 2 mã QR để lấy thông số cho mắt phải và mắt trái.</p></div><button class="btn reader-reset" data-action="reset" type="button"><i class="bi bi-arrow-counterclockwise"></i> Làm mới</button></div>
      <section class="reader-panel qr-panel" aria-labelledby="qr-section-heading">
        <div class="panel-title"><span class="step-number">1</span><div><h3 id="qr-section-heading">Mã QR</h3><p id="scan-progress" aria-live="polite"></p></div></div>
        <button class="btn scan-button" data-action="scan" type="button"><i class="bi bi-qr-code-scan"></i> Quét mã QR</button>
        <div class="eye-slots">
          ${eyeSlot("OD", "Mắt phải")}${eyeSlot("OS", "Mắt trái")}
        </div>
      </section>
      <section class="reader-panel add-panel" aria-labelledby="add-heading">
        <div class="panel-title"><span class="step-number">2</span><div><h3 id="add-heading">Chọn ADD</h3><p>Cuộn để chọn độ cộng.</p></div></div>
        <div class="add-wheel-wrap"><div class="wheel-highlight" aria-hidden="true"></div><div id="add-wheel" class="add-wheel" role="listbox" aria-label="Chọn ADD" tabindex="0"></div></div>
      </section>
      <section id="prescription-result" class="result-section" aria-labelledby="result-heading" hidden>
        <div id="prescription-card" class="prescription-card">
          <div class="card-brand"><span class="card-icon"><i class="bi bi-eyeglasses"></i></span><div><h3 id="result-heading">ĐƠN KÍNH</h3><p>Thông số kính thuốc</p></div></div>
          <table><thead><tr><th></th><th>SPH</th><th>CYL</th><th>AXIS</th></tr></thead><tbody><tr><th>OD<small>Phải</small></th><td data-result="OD-sph"></td><td data-result="OD-cyl"></td><td data-result="OD-axis"></td></tr><tr><th>OS<small>Trái</small></th><td data-result="OS-sph"></td><td data-result="OS-cyl"></td><td data-result="OS-axis"></td></tr></tbody></table>
          <div class="card-add"><span>ADD</span><strong data-result="add">+1.00</strong></div>
        </div>
        <button class="btn save-button" data-action="export" type="button"><i class="bi bi-download"></i> Lưu đơn kính</button>
      </section>
      <div id="scanner-overlay" class="scanner-overlay" hidden>
        <section class="scanner-dialog" role="dialog" aria-modal="true" aria-labelledby="scanner-title"><div class="scanner-header"><div><span class="reader-kicker">QR scanner</span><h3 id="scanner-title">Quét mã đơn kính</h3></div><button class="btn scanner-close" data-action="cancel" type="button" aria-label="Đóng"><i class="bi bi-x-lg"></i></button></div><div id="prescription-qr-reader" class="camera-reader"></div><p id="scanner-message" class="scanner-message" aria-live="polite"></p><div class="scanner-actions"><button class="btn camera-button" data-action="camera" type="button"><i class="bi bi-qr-code-scan"></i> Quét trực tiếp</button><button class="btn capture-button" data-action="capture" type="button"><i class="bi bi-camera"></i> Chụp ảnh</button><button class="btn upload-button" data-action="upload" type="button"><i class="bi bi-image"></i> Tải ảnh QR</button><button class="btn cancel-button" data-action="cancel" type="button">Hủy</button></div><input id="qr-camera-input" type="file" accept="image/*" capture="environment" hidden><input id="qr-file-input" type="file" accept="image/*" hidden></section>
      </div>
    </section>`;
}

function eyeSlot(eye, label) {
  return `<article class="eye-slot" data-eye-card="${eye}"><div class="eye-code">${eye}</div><div class="eye-copy"><span>${label}</span><div class="eye-status"></div></div><button class="btn rescan-button" data-action="rescan" data-eye="${eye}" type="button" hidden>Quét lại</button></article>`;
}
