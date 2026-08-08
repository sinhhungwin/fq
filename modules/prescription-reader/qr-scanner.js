export function createQrScanner({ readerId, onResult, onError }) {
  let scanner = null;
  let running = false;

  async function startCamera() {
    await stop();
    if (!window.Html5Qrcode) throw new Error("Thư viện quét QR chưa sẵn sàng.");
    scanner = new Html5Qrcode(readerId, { verbose: false });
    try {
      running = true;
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: calculateQrBox, aspectRatio: 1 },
        async (text) => {
          if (!running) return;
          await stop();
          onResult(text);
        },
        () => {}
      );
    } catch (error) {
      running = false;
      try { scanner?.clear?.(); } catch (clearError) { console.warn("Không thể dọn QR scanner.", clearError); }
      scanner = null;
      onError?.(error);
      throw error;
    }
  }

  async function scanFile(file) {
    await stop();
    if (!file) return;
    if (!window.Html5Qrcode) throw new Error("Thư viện quét QR chưa sẵn sàng.");
    scanner = new Html5Qrcode(readerId, { verbose: false });
    try {
      const text = await scanner.scanFile(file, true);
      onResult(text);
    } catch (error) {
      onError?.(error);
      throw error;
    } finally {
      scanner?.clear?.();
      scanner = null;
    }
  }

  async function stop() {
    running = false;
    const current = scanner;
    scanner = null;
    if (!current) return;
    try {
      if (current.isScanning) await current.stop();
      current.clear();
    } catch (error) {
      console.warn("Không thể đóng QR scanner sạch sẽ.", error);
    }
  }

  return { startCamera, scanFile, stop };
}

function calculateQrBox(viewWidth, viewHeight) {
  const size = Math.floor(Math.min(viewWidth, viewHeight, 280) * 0.82);
  return { width: size, height: size };
}
