import QRCode from "qrcode";

/** QR vzniká v aplikaci. Žádná externí služba adresu nedostane. */
export async function qrSpoluprace(url: string): Promise<string | null> {
  const svg = await QRCode.toString(url, {
    type: "svg",
    margin: 2,
    width: 280,
    errorCorrectionLevel: "M",
    color: { dark: "#2F2F2F", light: "#FAF8F5" },
  });
  if (!svg.startsWith("<svg") || svg.toLowerCase().includes("<script") || svg.toLowerCase().includes("javascript:")) {
    return null;
  }
  return svg;
}
