import JsBarcode from "jsbarcode";
import type { Product } from "@/lib/products-data";
import type { SystemSettings } from "@/lib/settings-data";

type LabelSettings = Pick<
  SystemSettings,
  "barcodeFormat" | "companyName" | "logoUrl"
>;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function barcodeFormat(value: string | undefined): string {
  switch (value?.trim().toLowerCase()) {
    case "ean-13":
    case "ean13":
      return "EAN13";
    case "upc-a":
    case "upc":
      return "UPC";
    case "code 39":
    case "code39":
      return "CODE39";
    default:
      return "CODE128";
  }
}

function productBarcode(product: Product): string {
  return product.barcode?.trim() || product.code.trim();
}

function barcodeSvg(value: string, format: string): string {
  const render = (nextFormat: string) => {
    const svg = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "svg",
    );
    JsBarcode(svg, value, {
      format: nextFormat,
      width: 2,
      height: 48,
      displayValue: false,
      margin: 0,
      background: "#ffffff",
      lineColor: "#111111",
    });
    return svg.outerHTML;
  };

  try {
    return render(format);
  } catch {
    try {
      return render("CODE128");
    } catch {
      return "";
    }
  }
}

export function printProductLabels(
  items: Product[],
  settings: LabelSettings,
): void {
  const targets = items.filter((product) => productBarcode(product) !== "");
  if (targets.length === 0) return;
  const format = barcodeFormat(settings.barcodeFormat);

  const labels = targets
    .map((product) => {
      const value = productBarcode(product);
      return `    <article class="label">
      <div class="label-company">${escapeHtml(settings.companyName || "Stocky")}</div>
      <div class="label-name">${escapeHtml(product.name)}</div>
      <div class="barcode">${barcodeSvg(value, format)}</div>
      <div class="barcode-value">${escapeHtml(value)}</div>
      <div class="label-footer">
        <span>${escapeHtml(product.code)}</span>
        <span>${product.price.toFixed(2)}</span>
      </div>
    </article>`;
    })
    .join("\n");

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>Stocky - Product Labels</title>
<style>
  *{box-sizing:border-box}
  body{font-family:"Plus Jakarta Sans",Arial,Helvetica,sans-serif;color:#111;margin:0;background:#fff}
  .label-grid{display:grid;grid-template-columns:repeat(3,60mm);gap:4mm;align-content:start}
  .label{width:60mm;height:38mm;border:1px dashed #d7d7df;border-radius:2mm;padding:2.5mm;display:flex;flex-direction:column;align-items:stretch;page-break-inside:avoid;break-inside:avoid;overflow:hidden}
  .label-company{font-size:7px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#777;text-align:center}
  .label-name{font-size:9px;font-weight:700;line-height:1.15;text-align:center;margin-top:1mm;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:4.5mm}
  .barcode{margin-top:auto;text-align:center}
  .barcode svg{display:block;width:54mm;height:13mm;margin:0 auto}
  .barcode-value{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:7px;letter-spacing:.12em;text-align:center;margin-top:.5mm}
  .label-footer{display:flex;justify-content:space-between;gap:2mm;font-size:7px;color:#555;margin-top:.8mm}
  @page{size:A4;margin:8mm}
</style>
</head>
<body>
<div class="label-grid">
${labels}
</div>
</body>
</html>`;

  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument;
  if (!doc) {
    iframe.remove();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  window.setTimeout(() => {
    const win = iframe.contentWindow;
    win?.focus();
    win?.print();
    window.setTimeout(() => iframe.remove(), 1000);
  }, 350);
}
