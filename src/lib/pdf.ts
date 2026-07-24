import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import QRCode from "qrcode";
import type { Quotation, Partner } from "@/types";

// ── Mobile-safe PDF Save ──────────────────────────────────────
// jsPDF's doc.save() silently fails inside Capacitor WebViews because
// Android WebView blocks anchor[download], blob:, and data: navigation
// from triggering the system Download Manager.
//
// Strategy:
//   - Capacitor native (APK / iOS): write the PDF via @capacitor/filesystem
//     and OPEN it directly in the OS default PDF viewer via
//     @capacitor-community/file-opener (ACTION_VIEW intent). The user can
//     then print / save / share from inside the PDF viewer. If no PDF app
//     is installed, fall back to the system Share sheet.
//   - Desktop: File System Access API "Save As" dialog when available,
//     otherwise a standard anchor[download].
//   - Mobile web browser: anchor[download] + open blob in a new tab fallback.
async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onloadend = () => {
      const result = reader.result as string;
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.readAsDataURL(blob);
  });
}

export async function savePDFMobile(doc: jsPDF, filename: string) {
  const blob = doc.output("blob");

  // Detect Capacitor native runtime (Android APK / iOS app)
  let isNative = false;
  try {
    const { Capacitor } = await import("@capacitor/core");
    isNative = Capacitor.isNativePlatform();
  } catch {
    isNative = false;
  }

  // ── Native (APK): Filesystem + FileOpener (→ opens in default PDF viewer) ──
  if (isNative) {
    let writtenUri: string | null = null;
    try {
      const { Filesystem, Directory } = await import("@capacitor/filesystem");
      const base64 = await blobToBase64(blob);

      // Write to Cache dir — no runtime permissions required, and the
      // resulting file:// URI is shareable to other apps via FileProvider.
      const written = await Filesystem.writeFile({
        path: filename,
        data: base64,
        directory: Directory.Cache,
        recursive: true,
      });
      writtenUri = written.uri;

      // Best-effort copy to Documents so the file stays after cache purge
      // and is visible from any file manager.
      try {
        await Filesystem.writeFile({
          path: filename,
          data: base64,
          directory: Directory.Documents,
          recursive: true,
        });
      } catch {
        // Some devices/Android versions disallow Documents writes — ignore.
      }
    } catch (err: any) {
      throw new Error(`Failed to save PDF on device: ${err?.message || err}`);
    }

    // 1) Try to OPEN the PDF directly in the user's default PDF viewer.
    //    This is what the user actually wants — the file pops up full-screen
    //    and they can tap Save / Print / Share from the viewer itself.
    try {
      const { FileOpener } = await import("@capacitor-community/file-opener");
      await FileOpener.open({
        filePath: writtenUri!,
        contentType: "application/pdf",
        openWithDefault: true,
      });
      return;
    } catch (openErr: any) {
      // Could be: no PDF viewer installed, or plugin not yet synced into APK.
      // Fall through to Share sheet so the flow doesn't dead-end.
      console.warn("[pdf] FileOpener failed, falling back to Share:", openErr?.message || openErr);
    }

    // 2) Fallback: system Share/Save sheet.
    try {
      const { Share } = await import("@capacitor/share");
      await Share.share({
        title: filename,
        text: filename,
        url: writtenUri!,
        dialogTitle: "Open or save PDF",
      });
      return;
    } catch (shareErr: any) {
      throw new Error(
        `PDF saved to device but could not be opened automatically. Please open a file manager and look for "${filename}" in Documents. (${shareErr?.message || shareErr})`
      );
    }
  }

  // ── Desktop: File System Access API (Chrome/Edge) ───────────
  if (typeof window !== "undefined" && "showSaveFilePicker" in window) {
    try {
      const handle = await (window as any).showSaveFilePicker({
        suggestedName: filename,
        types: [
          {
            description: "PDF Document",
            accept: { "application/pdf": [".pdf"] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return;
    } catch (e: any) {
      if (e?.name === "AbortError") return; // user cancelled
      // fall through to anchor download
    }
  }

  // ── Web fallback: anchor[download] (+ new-tab fallback for mobile web) ──
  const url = URL.createObjectURL(blob);
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  if (isMobile) link.target = "_blank";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  if (isMobile) {
    // Some mobile browsers ignore download — open in a new tab so the
    // user can at least view/save the PDF from the viewer.
    setTimeout(() => {
      const win = window.open(url, "_blank");
      if (!win) window.location.href = url;
    }, 400);
  }

  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

// ── Brand Colors ──────────────────────────────────────────────
const BRAND_BLUE = { r: 37, g: 99, b: 235 };
const BRAND_BLACK = { r: 26, g: 26, b: 26 };
const BRAND_GRAY = { r: 120, g: 120, b: 120 };

// CreativeMark accent: same red as the sample bill letterhead
const CM_ACCENT = { r: 200, g: 16, b: 32 }; // matching BracketDex red for CreativeMark too

// ── Company Configs ──────────────────────────────────────────
export type BrandingOption = "BracketDex" | "CreativeMark";

const COMPANY_BRACKETDEX = {
  name: "BracketDex Technologies",
  tagline: "Advertising | Digital Marketing | Branding | Multimedia",
  phone1: "+91 7447332829",
  phone2: "+91 9890976952",
  email: "hello@bracketdex.com",
  website: "https://bracketdex.com/",
  address: "Pune, Maharashtra, India",
  whatsapp: "+91 9309393216",
  footerLabel: "BRACKETDEX TECHNOLOGIES",
  upiId: "choudharidarshan556-6@okaxis",
  upiName: "Darshan S. Choudhary",
};

const COMPANY_CREATIVEMARK = {
  name: "CreativeMark Advertising",
  tagline: "Advertising | Digital Marketing | Branding | Multimedia",
  phone1: "+91 7447332829",
  phone2: "+91 9890976952",
  email: "creativemarkadvertising@gmail.com",
  website: "https://creativemarkadvertising.com/",
  address: "Pune, Maharashtra, India",
  whatsapp: "+91 9309393216",
  footerLabel: "CREATIVEMARK ADVERTISING",
  upiId: "choudharidarshan556-6@okaxis",
  upiName: "Darshan S. Choudhary",
};

function getCompany(branding: BrandingOption) {
  return branding === "CreativeMark" ? COMPANY_CREATIVEMARK : COMPANY_BRACKETDEX;
}

function getAccent(branding: BrandingOption) {
  return branding === "CreativeMark" ? CM_ACCENT : BRAND_BLUE;
}

// ── UPI QR Code Generator ────────────────────────────────────
async function generateUPIQR(upiId: string, payeeName: string, amount?: number): Promise<string | null> {
  try {
    // Build UPI deep link
    let upiUrl = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payeeName)}&cu=INR`;
    if (amount && amount > 0) {
      upiUrl += `&am=${amount.toFixed(2)}`;
    }
    // Generate QR as base64 data URL
    const dataUrl = await QRCode.toDataURL(upiUrl, {
      width: 200,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#000000", light: "#FFFFFF" },
    });
    return dataUrl;
  } catch (err) {
    console.warn("[pdf] QR code generation failed:", err);
    return null;
  }
}

// Legacy alias so the rest of the file still compiles for non-quotation PDFs
const COMPANY = COMPANY_BRACKETDEX;

// ── Default Partner Agreement Terms ───────────────────────────
export const DEFAULT_PARTNER_TERMS = [
  "1. NATURE OF RELATIONSHIP: This agreement establishes a non-exclusive Referral Partnership. The Partner acts as an independent consultant and not as an employee, legal partner, or representative of BracketDex Technologies.",
  "2. COMMISSION ELIGIBILITY: Commission is calculated on the 'Net Project Value' (excluding GST, third-party media spends, hardware costs, and outsourced software licenses). Commission is only earned once the client makes the full payment.",
  "3. LEAD VALIDITY: All leads must be registered via the BracketDex CRM. A lead is valid for 90 days from registration. If no conversion occurs within this window, the lead becomes open for other partners or internal sales.",
  "4. PAYMENT TERMS: Commissions are disbursed within 10-15 working days after BracketDex Technologies receives the full and final payment from the client. TDS will be deducted as per government norms where applicable.",
  "5. CONFIDENTIALITY: The Partner agrees to maintain absolute confidentiality regarding BracketDex's internal pricing structures, strategic processes, and proprietary client data.",
  "6. BRAND GUIDELINES: The Partner may represent themselves as an 'Authorized Referral Partner'. Use of the company logo on any external marketing material requires prior written approval from the management.",
  "7. NON-SOLICITATION: During the term of this agreement and for one year thereafter, the Partner shall not directly or indirectly solicit or attempt to hire any employees of BracketDex Technologies.",
  "8. TERMINATION: Either party may terminate this agreement with a 15-day written notice. Any unethical practices or misrepresentation will lead to immediate termination and forfeiture of all pending commissions.",
  "9. LEGAL JURISDICTION: This agreement is governed by the laws of India. Any disputes arising shall be subject to the exclusive jurisdiction of the courts in Pune, Maharashtra."
];

// ── Default Professional Terms ────────────────────────────────
export const PROFESSIONAL_TERMS_QUOTATION = [
  "1. VALIDITY: This quotation is valid for 15 days from the date of issue. Prices are subject to change after the validity period or if the project scope is modified.",
  "2. PAYMENT MILESTONES: 50% Advance is required to initiate the project. 30% on completion of major milestones/drafts. 20% Balance before final delivery or deployment.",
  "3. TAXATION: All prices are exclusive of GST (18%) unless specifically mentioned as 'Inclusive'. GST will be added to the final invoice as per statutory requirements.",
  "4. REVISIONS: Two rounds of minor modifications are included in the quoted price. Any major design changes or additions to the scope will be billed separately as per hourly rates.",
  "5. CONTENT PROVISION: The client is responsible for providing all necessary text, images, logos, and specific data required for the project. Delays in content provision will impact the delivery timeline.",
  "6. APPROVALS: Approval of drafts must be provided in writing (Email/WhatsApp). BracketDex Technologies is not liable for errors missed by the client during the approval process.",
  "7. INTELLECTUAL PROPERTY: Final creative rights and source files are transferred to the client ONLY after the full and final payment is cleared in our bank account.",
];

export const PROFESSIONAL_TERMS_BILL = [
  "1. PAYMENT DUE: This invoice is payable immediately upon receipt. Late payments beyond 7 days may attract a 2% monthly interest on the outstanding balance.",
  "2. DISCREPANCIES: Any discrepancies in this invoice must be reported within 24 hours of receipt. After this period, the invoice will be considered final and accepted.",
  "3. BANK TRANSFERS: Please mention the Invoice Number in the payment remarks. Kindly share the transaction UTR number or screenshot on WhatsApp for faster reconciliation.",
  "4. TDS COMPLIANCE: If TDS is applicable, please ensure it is deducted as per current income tax slabs and provided with the TDS certificate in a timely manner.",
  "5. CANCELLATION: In case of project cancellation after initiation, the advance payment remains non-refundable to cover resource time and initial work completed.",
];

// ── Helpers ───────────────────────────────────────────────────
function formatDate(date: Date | string) {
  const d = new Date(date);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

function fmtINR(amount: number | string): string {
  const val = typeof amount === "string" ? parseFloat(amount.replace(/[^\d.]/g, "")) : amount;
  if (isNaN(val)) return "Rs. 0.00";
  return "Rs. " + formatIndianNumber(val);
}

function formatIndianNumber(num: number): string {
  const fixed = Math.abs(num).toFixed(2);
  const parts = fixed.split(".");
  let intPart = parts[0];
  const decPart = parts[1];
  const sign = num < 0 ? "-" : "";

  // Indian grouping: last 3 digits, then groups of 2
  if (intPart.length > 3) {
    const last3 = intPart.slice(-3);
    let remaining = intPart.slice(0, -3);
    const groups: string[] = [];
    while (remaining.length > 2) {
      groups.unshift(remaining.slice(-2));
      remaining = remaining.slice(0, -2);
    }
    if (remaining.length > 0) groups.unshift(remaining);
    intPart = groups.join(",") + "," + last3;
  }

  return sign + intPart + "." + decPart;
}

// ── Load logo as base64 for PDF embedding ─────────────────────
const logoCache: Partial<Record<BrandingOption, string | null>> = {};

async function loadLogoForBrand(branding: BrandingOption): Promise<string | null> {
  if (logoCache[branding] !== undefined) return logoCache[branding] as string | null;

  // BracketDex tries its own assets; CreativeMark only looks for CreativeMark-specific assets to avoid fallbacks.
  const logoPaths =
    branding === "CreativeMark"
      ? ["/cm-logo.png", "/cm-logo.jpeg"]
      : ["/logo-brand.png", "/logo-full.png", "/logo.jpeg"];

  for (const path of logoPaths) {
    try {
      const resp = await fetch(path);
      if (!resp.ok) continue;
      const contentType = resp.headers.get("content-type") || "";
      if (!contentType.startsWith("image/")) continue;
      const blob = await resp.blob();
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => {
          logoCache[branding] = reader.result as string;
          resolve(logoCache[branding] as string);
        };
        reader.onerror = () => {
          logoCache[branding] = null;
          resolve(null);
        };
        reader.readAsDataURL(blob);
      });
    } catch (e) {
      console.warn(`[pdf] Could not load logo from ${path}`);
    }
  }
  logoCache[branding] = null;
  return null;
}

// Keep the old single-brand helper for non-quotation PDFs (partner agreements etc.)
async function loadLogo(): Promise<string | null> {
  return loadLogoForBrand("BracketDex");
}

// ── Letterhead ────────────────────────────────────────────────
function addLetterhead(doc: jsPDF, logoBase64: string | null, branding: BrandingOption = "BracketDex") {
  const pageW = doc.internal.pageSize.getWidth();
  const company = getCompany(branding);
  const accent = getAccent(branding);

  // Decorative Top Accent
  doc.setFillColor(accent.r, accent.g, accent.b);
  doc.rect(0, 0, pageW, 1.5, "F");

  // Logo
  if (branding !== "CreativeMark") {
    if (logoBase64) {
      try {
        const props = doc.getImageProperties(logoBase64);
        const imgW = props.width;
        const imgH = props.height;
        const ratio = imgW / imgH;
        
        let finalW = 45;
        let finalH = finalW / ratio;
        
        if (finalH > 18) {
          finalH = 18;
          finalW = finalH * ratio;
        }
        
        const yPos = 6 + (18 - finalH) / 2;
        doc.addImage(logoBase64, props.fileType || "JPEG", 15, yPos, finalW, finalH, undefined, 'FAST');
      } catch (e) {
        doc.addImage(logoBase64, "JPEG", 15, 8, 35, 12, undefined, 'FAST');
      }
    } else {
      doc.setTextColor(accent.r, accent.g, accent.b);
      doc.setFontSize(22);
      doc.setFont("helvetica", "bold");
      doc.text(company.name, 15, 20);
    }
  }

  // Right side: Company details
  const rX = pageW - 15;
  doc.setFontSize(11);
  doc.setTextColor(BRAND_BLACK.r, BRAND_BLACK.g, BRAND_BLACK.b);
  doc.setFont("helvetica", "bold");
  doc.text(company.name, rX, 12, { align: "right" });
  
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);
  doc.text(company.tagline, rX, 16.5, { align: "right" });
  
  doc.setTextColor(BRAND_BLACK.r, BRAND_BLACK.g, BRAND_BLACK.b);
  doc.setFontSize(7.5);
  doc.text(`${company.phone1}  |  ${company.phone2}  |  ${company.email}`, rX, 21, { align: "right" });
  
  doc.setTextColor(accent.r, accent.g, accent.b);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  const displayUrl = company.website.replace("https://", "").replace(/\/$/, "");
  doc.text(displayUrl, rX, 26, { align: "right" });
  doc.link(rX - doc.getTextWidth(displayUrl), 23, doc.getTextWidth(displayUrl), 5, { url: company.website });

  doc.setDrawColor(230, 230, 230);
  doc.setLineWidth(0.3);
  doc.line(12, 30, pageW - 12, 30);
}

// ── Footer ────────────────────────────────────────────────────
function addFooter(doc: jsPDF, pageNum: number, branding: BrandingOption = "BracketDex") {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const footerY = pageH - 32;
  const company = getCompany(branding);
  const accent = getAccent(branding);
  
  doc.setDrawColor(220, 220, 220);
  doc.setLineWidth(0.2);
  doc.line(15, footerY, pageW - 15, footerY);

  const centerX = pageW / 2;
  doc.setFontSize(7.5);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);
  doc.text(company.footerLabel, centerX, footerY + 6, { align: "center" });

  doc.setTextColor(accent.r, accent.g, accent.b);
  doc.setFontSize(9);
  const footerUrl = company.website.replace("https://", "").replace(/\/$/, "");
  doc.text(footerUrl, centerX, footerY + 11, { align: "center" });
  doc.link(centerX - (doc.getTextWidth(footerUrl) / 2), footerY + 8, doc.getTextWidth(footerUrl), 5, { url: company.website });

  doc.setFont("helvetica", "normal");
  doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);
  doc.setFontSize(7);
  doc.text(`${company.address}  •  ${company.phone1}  •  ${company.phone2}  •  ${company.email}`, centerX, footerY + 16, { align: "center" });

  // WhatsApp Customer Support line
  doc.setFontSize(7);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(37, 211, 102); // WhatsApp green
  const waText = `WhatsApp Support: ${company.whatsapp}`;
  doc.text(waText, centerX, footerY + 21, { align: "center" });
  const waUrl = `https://wa.me/${company.whatsapp.replace(/[^\d]/g, "")}`;
  const waTextW = doc.getTextWidth(waText);
  doc.link(centerX - waTextW / 2, footerY + 18, waTextW, 5, { url: waUrl });

  doc.setFillColor(accent.r, accent.g, accent.b);
  doc.rect(centerX - 20, pageH - 5, 40, 0.5, "F");

  doc.setFontSize(8);
  doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);
  doc.text(`Page ${pageNum}`, pageW - 15, footerY + 11, { align: "right" });
}

// ── Quotation / Bill PDF ──────────────────────────────────────
export async function generateQuotationPDF(q: any, branding: BrandingOption = "BracketDex", includeQR: boolean = false) {
  const doc = new jsPDF();
  const pageW = doc.internal.pageSize.getWidth();
  const accent = getAccent(branding);
  const company = getCompany(branding);
  const logoBase64 = await loadLogoForBrand(branding);
  addLetterhead(doc, logoBase64, branding);

  const isBill = q.type === "Bill";
  let y = 38;

  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(BRAND_BLACK.r, BRAND_BLACK.g, BRAND_BLACK.b);
  doc.text(isBill ? "TAX INVOICE" : "QUOTATION", 15, y);

  const docNum = q.quoteNumber || q.quote_number || q.number || "";
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(accent.r, accent.g, accent.b);
  doc.text(docNum, pageW - 15, y, { align: "right" });
  y += 10;

  doc.setFillColor(248, 248, 248);
  doc.roundedRect(12, y - 2, 85, 26, 2, 2, "F");

  doc.setFontSize(7);
  doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);
  doc.text("BILL TO", 16, y + 3);
  doc.setTextColor(BRAND_BLACK.r, BRAND_BLACK.g, BRAND_BLACK.b);
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text(q.clientName || q.client_name || "Client", 16, y + 9);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  if (q.clientPhone || q.client_phone) doc.text(`Phone: ${q.clientPhone || q.client_phone}`, 16, y + 14);
  if (q.clientEmail || q.client_email) doc.text(`Email: ${q.clientEmail || q.client_email}`, 16, y + 19);

  const metaX = 120;
  doc.setFontSize(8);
  doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);
  doc.text("Date:", metaX, y + 4);
  doc.text(isBill ? "Due Date:" : "Valid Until:", metaX, y + 10);
  doc.text("Status:", metaX, y + 16);

  doc.setTextColor(BRAND_BLACK.r, BRAND_BLACK.g, BRAND_BLACK.b);
  doc.setFont("helvetica", "bold");
  doc.text(formatDate(q.date || new Date()), metaX + 25, y + 4);
  doc.text(formatDate(q.dueDate || q.due_date || q.validUntil || q.valid_until || q.date || new Date()), metaX + 25, y + 10);
  doc.text(q.status || "Draft", metaX + 25, y + 16);

  y += 32;

  const items = q.items || q.quotation_items || [];
  autoTable(doc, {
    startY: y,
    head: [["#", "Service & Description", "Qty", "Rate (Rs.)", "Amount (Rs.)"]],
    body: items.map((item: any, i: number) => [
      String(i + 1),
      item.serviceName || item.service_name || item.description || "",
      String(item.quantity || 1),
      fmtINR(item.rate || 0),
      fmtINR(item.amount || 0),
    ]),
    headStyles: { fillColor: [accent.r, accent.g, accent.b], textColor: [255, 255, 255], fontStyle: "bold", fontSize: 8.5, cellPadding: 3 },
    bodyStyles: { fontSize: 8.5, cellPadding: 3, textColor: [BRAND_BLACK.r, BRAND_BLACK.g, BRAND_BLACK.b] },
    alternateRowStyles: { fillColor: [252, 252, 252] },
    columnStyles: {
      0: { cellWidth: 12, halign: "center" },
      1: { cellWidth: "auto" },
      2: { cellWidth: 14, halign: "center" },
      3: { cellWidth: 38, halign: "right" },
      4: { cellWidth: 40, halign: "right", fontStyle: "bold" }
    },
    margin: { left: 12, right: 12 },
    tableLineColor: [230, 230, 230],
    tableLineWidth: 0.1,
  });

  y = (doc as any).lastAutoTable.finalY + 10;
  const totalsX = 115;

  doc.setFontSize(9);
  doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);
  doc.text("Subtotal:", totalsX, y);
  doc.setTextColor(BRAND_BLACK.r, BRAND_BLACK.g, BRAND_BLACK.b);
  doc.text(fmtINR(q.subtotal || 0), pageW - 15, y, { align: "right" });
  y += 6;

  if ((q.discountAmount || q.discount_amount || 0) > 0) {
    doc.setTextColor(34, 150, 80);
    doc.text(`Discount (${q.discountPercent || q.discount_percent || 0}%):`, totalsX, y);
    doc.text(`- ${fmtINR(q.discountAmount || q.discount_amount || 0)}`, pageW - 15, y, { align: "right" });
    y += 6;
  }

  if (q.gstApplicable || q.gst_applicable) {
    doc.setFontSize(8);
    doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);
    doc.text("CGST (9%):", totalsX, y);
    doc.setTextColor(BRAND_BLACK.r, BRAND_BLACK.g, BRAND_BLACK.b);
    doc.text(fmtINR(q.cgstAmount || q.cgst || 0), pageW - 15, y, { align: "right" });
    y += 5;
    doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);
    doc.text("SGST (9%):", totalsX, y);
    doc.setTextColor(BRAND_BLACK.r, BRAND_BLACK.g, BRAND_BLACK.b);
    doc.text(fmtINR(q.sgstAmount || q.sgst || 0), pageW - 15, y, { align: "right" });
    y += 6;
  }

  doc.setDrawColor(accent.r, accent.g, accent.b);
  doc.setLineWidth(0.5);
  doc.line(totalsX - 2, y - 2, pageW - 12, y - 2);

  doc.setFillColor(accent.r, accent.g, accent.b);
  doc.roundedRect(totalsX - 2, y, pageW - totalsX + 2 - 12, 10, 1, 1, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text("Total Amount:", totalsX + 2, y + 6.5);
  doc.text(fmtINR(q.grandTotal || q.grand_total || q.total || 0), pageW - 15, y + 6.5, { align: "right" });
  y += 18;

  const totalVal = q.grandTotal || q.grand_total || q.total || 0;

  // Amount Received & Balance Due for bills with payments
  if (isBill) {
    const amountPaid = q.amountPaid || q.amount_paid || 0;
    if (amountPaid > 0) {
      doc.setFontSize(9);
      doc.setTextColor(34, 150, 80);
      doc.setFont("helvetica", "bold");
      doc.text("Amount Received:", totalsX, y);
      doc.text(fmtINR(amountPaid), pageW - 15, y, { align: "right" });
      y += 7;

      const balanceDue = totalVal - amountPaid;
      doc.setDrawColor(accent.r, accent.g, accent.b);
      doc.setLineWidth(0.3);
      doc.line(totalsX - 2, y - 2, pageW - 12, y - 2);

      doc.setFontSize(10);
      doc.setFont("helvetica", "bold");
      if (balanceDue <= 0) {
        doc.setTextColor(34, 150, 80);
        doc.text("Balance Due:", totalsX, y + 2);
        doc.text("PAID IN FULL", pageW - 15, y + 2, { align: "right" });
      } else {
        doc.setTextColor(accent.r, accent.g, accent.b);
        doc.text("Balance Due:", totalsX, y + 2);
        doc.text(fmtINR(balanceDue), pageW - 15, y + 2, { align: "right" });
      }
      y += 12;
    }
  }

  if (totalVal > 0) {
    doc.setFontSize(8);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);
    doc.text(`Amount in words: ${numberToWords(totalVal)} Rupees Only`, 15, y);
    y += 8;
  }

  if (isBill) {
    // Dynamically calculate box height based on content
    let bankContentLines = 0;
    const bankLineHeight = 5;
    const bankPaddingTop = 10; // space for title
    const bankPaddingBottom = 6;

    if (q.bankDetails || q.upiId) {
      const bDetails = q.bankDetails ? q.bankDetails.split('\n').filter((l: string) => l.trim()) : [];
      bankContentLines = bDetails.length;
      if (q.upiId) bankContentLines += 1;
    } else {
      bankContentLines = 3; // placeholder lines
    }

    const bankBoxHeight = bankPaddingTop + (bankContentLines * bankLineHeight) + bankPaddingBottom;

    // Check if bank box fits on current page, else add a new page
    const pageH = doc.internal.pageSize.getHeight();
    if (y + bankBoxHeight + 45 > pageH) {
      addFooter(doc, doc.getNumberOfPages(), branding);
      doc.addPage();
      addLetterhead(doc, logoBase64, branding);
      y = 42;
    }

    const bankBoxWidth = includeQR ? 112 : pageW - 24;

    doc.setFillColor(245, 247, 250);
    doc.roundedRect(12, y, bankBoxWidth, bankBoxHeight, 2, 2, "F");
    doc.setDrawColor(220, 220, 220);
    doc.roundedRect(12, y, bankBoxWidth, bankBoxHeight, 2, 2, "S");
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(accent.r, accent.g, accent.b);
    doc.text("BANK DETAILS FOR PAYMENT", 16, y + 6);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);
    
    if (q.bankDetails || q.upiId) {
      const bDetails = q.bankDetails ? q.bankDetails.split('\n').filter((l: string) => l.trim()) : [];
      let bY = y + bankPaddingTop + 3;
      bDetails.forEach((line: string) => {
        doc.text(line.trim(), 16, bY);
        bY += bankLineHeight;
      });
      if (q.upiId) {
        doc.text(`UPI: ${q.upiId}`, 16, bY);
      }
    } else {
      doc.text("Account Name: ______________________________", 16, y + bankPaddingTop + 3);
      doc.text("A/C No: ______________________________", 16, y + bankPaddingTop + 3 + bankLineHeight);
      doc.text("UPI: ______________________________", 16, y + bankPaddingTop + 3 + bankLineHeight * 2);
    }

    // Draw QR Code next to bank details
    if (includeQR) {
      const qrAmount = q.grandTotal || q.grand_total || q.total || 0;
      const qrBase64 = await generateUPIQR(company.upiId, company.upiName, qrAmount > 0 ? qrAmount : undefined);
      if (qrBase64) {
        const qrX = 135;
        const qrW = pageW - qrX - 12; // 210 - 135 - 12 = 63
        const qrBoxH = Math.max(bankBoxHeight, 58); // ensure enough height for QR + text
        doc.setFillColor(245, 247, 250);
        doc.roundedRect(qrX, y, qrW, qrBoxH, 2, 2, "F");
        doc.setDrawColor(220, 220, 220);
        doc.roundedRect(qrX, y, qrW, qrBoxH, 2, 2, "S");

        // Title
        doc.setFontSize(8);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(accent.r, accent.g, accent.b);
        doc.text("SCAN TO PAY", qrX + qrW / 2, y + 7, { align: "center" });

        // QR image — placed below the title with spacing
        const qrSize = Math.min(32, qrBoxH - 24);
        const qrImageX = qrX + (qrW - qrSize) / 2;
        const qrImageY = y + 11;
        doc.addImage(qrBase64, "PNG", qrImageX, qrImageY, qrSize, qrSize);

        // UPI text — placed below the QR image
        doc.setFontSize(6);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);
        doc.text(`UPI ID: ${company.upiId}`, qrX + qrW / 2, qrImageY + qrSize + 4, { align: "center" });
        doc.setFontSize(5.5);
        doc.text("Scan with any UPI app", qrX + qrW / 2, qrImageY + qrSize + 8, { align: "center" });
      }
    }

    const finalBoxHeight = includeQR ? Math.max(bankBoxHeight, 58) : bankBoxHeight;
    y += finalBoxHeight + 6;
  } else if (includeQR) {
    // If it's a quotation but QR code is requested, draw the QR box on the right
    const qrAmount = q.grandTotal || q.grand_total || q.total || 0;
    const qrBase64 = await generateUPIQR(company.upiId, company.upiName, qrAmount > 0 ? qrAmount : undefined);
    if (qrBase64) {
      const qrBoxHeight = 58;
      const pageH = doc.internal.pageSize.getHeight();
      if (y + qrBoxHeight + 45 > pageH) {
        addFooter(doc, doc.getNumberOfPages(), branding);
        doc.addPage();
        addLetterhead(doc, logoBase64, branding);
        y = 42;
      }

      const qrX = 135;
      const qrW = pageW - qrX - 12; // 63
      doc.setFillColor(245, 247, 250);
      doc.roundedRect(qrX, y, qrW, qrBoxHeight, 2, 2, "F");
      doc.setDrawColor(220, 220, 220);
      doc.roundedRect(qrX, y, qrW, qrBoxHeight, 2, 2, "S");

      // Title
      doc.setFontSize(8);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(accent.r, accent.g, accent.b);
      doc.text("SCAN TO PAY", qrX + qrW / 2, y + 7, { align: "center" });

      // QR image — below title with spacing
      const qrSize = 32;
      const qrImageX = qrX + (qrW - qrSize) / 2;
      const qrImageY = y + 11;
      doc.addImage(qrBase64, "PNG", qrImageX, qrImageY, qrSize, qrSize);

      // UPI text — below QR image
      doc.setFontSize(6);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);
      doc.text(`UPI ID: ${company.upiId}`, qrX + qrW / 2, qrImageY + qrSize + 4, { align: "center" });
      doc.setFontSize(5.5);
      doc.text("Scan with any UPI app", qrX + qrW / 2, qrImageY + qrSize + 8, { align: "center" });

      y += qrBoxHeight + 6;
    }
  }

  // Check if terms fit on current page — if not, add a new page
  const pageH = doc.internal.pageSize.getHeight();
  if (y + 40 > pageH) {
    addFooter(doc, doc.getNumberOfPages(), branding);
    doc.addPage();
    addLetterhead(doc, logoBase64, branding);
    y = 42;
  }

  const termsToUse = q.terms ? q.terms.split("\n") : isBill ? PROFESSIONAL_TERMS_BILL : PROFESSIONAL_TERMS_QUOTATION;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(BRAND_BLACK.r, BRAND_BLACK.g, BRAND_BLACK.b);
  doc.text("Terms & Conditions", 15, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);
  termsToUse.forEach((term: string) => {
    const termLines = doc.splitTextToSize(term.trim(), 170);
    // Check if this term block fits, else add a new page
    if (y + termLines.length * 3.5 + 2 > pageH - 30) {
      addFooter(doc, doc.getNumberOfPages(), branding);
      doc.addPage();
      addLetterhead(doc, logoBase64, branding);
      y = 42;
    }
    doc.text(termLines, 15, y);
    y += termLines.length * 3.5 + 1;
  });

  // ── Computer Generated Notice (replaces Authorized Signatory) ──
  const noticeBlockHeight = 12;
  if (y + noticeBlockHeight > pageH - 30) {
    addFooter(doc, doc.getNumberOfPages(), branding);
    doc.addPage();
    addLetterhead(doc, logoBase64, branding);
    y = 42;
  }

  y = Math.max(y + 4, Math.min(265, pageH - 40));
  doc.setDrawColor(220, 220, 220);
  doc.setLineWidth(0.2);
  doc.line(15, y, pageW - 15, y);
  y += 5;
  doc.setFontSize(7);
  doc.setFont("helvetica", "italic");
  doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);
  doc.text("This is a computer generated document and does not require a physical signature.", pageW / 2, y, { align: "center" });

  addFooter(doc, doc.getNumberOfPages(), branding);
  await savePDFMobile(doc, `${q.quoteNumber || q.quote_number || q.number || "document"}.pdf`);
}

export async function generatePartnerAgreementPDF(partner: Partner) {
  const doc = new jsPDF();
  const pageW = doc.internal.pageSize.getWidth();
  const logoBase64 = await loadLogo();
  
  // Custom Styles
  const margin = 15;
  const contentW = pageW - (margin * 2);
  
  addLetterhead(doc, logoBase64);

  let y = 42;

  // ── Title Header ──
  doc.setFillColor(BRAND_BLUE.r, BRAND_BLUE.g, BRAND_BLUE.b);
  doc.rect(margin, y, contentW, 10, "F");
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(255, 255, 255);
  doc.text("REFERRAL PARTNERSHIP AGREEMENT", pageW / 2, y + 7, { align: "center" });
  y += 18;

  // ── Preamble ──
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(BRAND_BLACK.r, BRAND_BLACK.g, BRAND_BLACK.b);
  const preamble = `This Agreement is made on this ${formatDate(partner.agreementDate || new Date())} ("Effective Date") by and between:`;
  doc.text(preamble, margin, y);
  y += 8;

  // Company Box
  doc.setFont("helvetica", "bold");
  doc.text(COMPANY.name, margin, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const companyAddr = doc.splitTextToSize(`Address: ${COMPANY.address}`, contentW);
  doc.text(companyAddr, margin, y + 5);
  y += 15;

  doc.setFontSize(10);
  doc.text("AND", pageW / 2, y, { align: "center" });
  y += 8;

  // Partner Box
  doc.setFont("helvetica", "bold");
  doc.text(partner.name.toUpperCase(), margin, y);
  if (partner.businessName) {
    doc.setFontSize(9);
    doc.text(`Proprietor/Director of ${partner.businessName}`, margin, y + 5);
  }
  y += 15;

  // ── Agreement Details Table ──
  doc.setFillColor(250, 250, 250);
  doc.rect(margin, y, contentW, 45, "F");
  doc.setDrawColor(220, 220, 220);
  doc.rect(margin, y, contentW, 45, "S");

  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(BRAND_BLUE.r, BRAND_BLUE.g, BRAND_BLUE.b);
  doc.text("ENGAGEMENT OVERVIEW", margin + 5, y + 8);

  doc.setFontSize(9);
  doc.setTextColor(BRAND_BLACK.r, BRAND_BLACK.g, BRAND_BLACK.b);
  doc.setFont("helvetica", "normal");
  
  let gridY = y + 16;
  doc.text("Partner ID:", margin + 5, gridY);
  doc.setFont("helvetica", "bold");
  doc.text(`BD-PRT-${String(partner.id).slice(0, 5).toUpperCase()}`, margin + 45, gridY);
  
  gridY += 7;
  doc.setFont("helvetica", "normal");
  doc.text("Category:", margin + 5, gridY);
  doc.setFont("helvetica", "bold");
  doc.text(partner.category || "Strategic Referral Partner", margin + 45, gridY);

  gridY += 7;
  doc.setFont("helvetica", "normal");
  doc.text("Commission Type:", margin + 5, gridY);
  doc.setFont("helvetica", "bold");
  doc.text(partner.commissionType || "Percentage", margin + 45, gridY);

  gridY += 7;
  doc.setFont("helvetica", "normal");
  doc.text("Commission Rate:", margin + 5, gridY);
  doc.setFont("helvetica", "bold");
  const rateText = partner.commissionType === "Percentage" 
    ? `${partner.commissionRate}% of Net Project Value` 
    : `${fmtINR(partner.commissionRate || 0)} Flat per Project`;
  doc.setTextColor(BRAND_BLUE.r, BRAND_BLUE.g, BRAND_BLUE.b);
  doc.text(rateText, margin + 45, gridY);

  y += 55;

  // ── Terms & Conditions ──
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(BRAND_BLACK.r, BRAND_BLACK.g, BRAND_BLACK.b);
  doc.text("TERMS & CONDITIONS", margin, y);
  y += 2;
  doc.setDrawColor(BRAND_BLUE.r, BRAND_BLUE.g, BRAND_BLUE.b);
  doc.setLineWidth(0.8);
  doc.line(margin, y, margin + 30, y);
  y += 8;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);

  const partnerTerms = partner.agreementTerms 
    ? partner.agreementTerms.split('\n').filter(t => t.trim() !== '') 
    : DEFAULT_PARTNER_TERMS;
    
  let pageNum = 1;
  partnerTerms.forEach((term) => {
    const lines = doc.splitTextToSize(term, contentW - 5);
    if (y + (lines.length * 4) > 260) {
      addFooter(doc, pageNum);
      doc.addPage();
      pageNum++;
      addLetterhead(doc, logoBase64);
      y = 40;
    }
    doc.text(lines, margin, y);
    y += (lines.length * 4) + 3;
  });

  // ── Banking Details ──
  if (y > 220) {
    addFooter(doc, pageNum);
    doc.addPage();
    pageNum++;
    addLetterhead(doc, logoBase64);
    y = 40;
  }

  y += 5;
  doc.setFillColor(245, 245, 245);
  doc.roundedRect(margin, y, contentW, 25, 2, 2, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(BRAND_BLUE.r, BRAND_BLUE.g, BRAND_BLUE.b);
  doc.text("PARTNER SETTLEMENT DETAILS (As Provided)", margin + 5, y + 7);
  
  doc.setFontSize(8);
  doc.setTextColor(BRAND_BLACK.r, BRAND_BLACK.g, BRAND_BLACK.b);
  doc.setFont("helvetica", "normal");
  if (partner.bankAccount) {
    doc.text(`Bank Name: ${partner.bankName || "N/A"}  |  A/C No: ${partner.bankAccount}  |  IFSC: ${partner.ifsc || "N/A"}`, margin + 5, y + 15);
    doc.text(`Account Holder: ${partner.accountHolder || partner.name}`, margin + 5, y + 20);
  } else if (partner.upi) {
    doc.text(`Settlement via UPI: ${partner.upi}`, margin + 5, y + 15);
  } else {
    doc.text("Banking details to be provided separately for commission disbursement.", margin + 5, y + 15);
  }

  y += 35;

  // ── Signature Block ──
  doc.setDrawColor(230, 230, 230);
  doc.line(margin, y, pageW - margin, y);
  y += 10;

  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text(`For ${COMPANY.name}`, margin, y);
  doc.text(`For The Partner`, pageW - margin - 50, y);
  
  y += 20;
  doc.setDrawColor(180, 180, 180);
  doc.setLineWidth(0.2);
  doc.line(margin, y, margin + 60, y);
  doc.line(pageW - margin - 60, y, pageW - margin, y);
  
  y += 5;
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.text("Authorized Signatory", margin, y);
  doc.text("Accepted & Signed By Partner", pageW - margin - 60, y);
  
  y += 5;
  doc.setFontSize(7);
  doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);
  doc.text(`Digital ID: ${partner.id}`, margin, y);

  addFooter(doc, pageNum);
  await savePDFMobile(doc, `Agreement_${partner.name.replace(/\s+/g, "_")}.pdf`);
}


function numberToWords(num: number): string {
  if (num === 0) return "Zero";
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  function convert(n: number): string {
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : "");
    if (n < 1000) return ones[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " and " + convert(n % 100) : "");
    if (n < 100000) return convert(Math.floor(n / 1000)) + " Thousand" + (n % 1000 ? " " + convert(n % 1000) : "");
    if (n < 10000000) return convert(Math.floor(n / 100000)) + " Lakh" + (n % 100000 ? " " + convert(n % 100000) : "");
    return convert(Math.floor(n / 10000000)) + " Crore" + (n % 10000000 ? " " + convert(n % 10000000) : "");
  }
  return convert(Math.round(num));
}

// ── Receipt PDF ──────────────────────────────────────────────
export async function generateReceiptPDF(receipt: {
  clientName: string;
  invoiceNo: string;
  date: string;
  amount: number;
  paymentMode: string;
  chequeNo?: string;
  transactionId?: string;
  notes?: string;
  totalBilled?: number;
  totalPaid?: number;
  balanceDue?: number;
  services?: string[];
}) {
  const doc = new jsPDF();
  const pageW = doc.internal.pageSize.getWidth();
  const logoBase64 = await loadLogo();
  
  const margin = 15;
  const contentW = pageW - (margin * 2);

  addLetterhead(doc, logoBase64);

  let y = 45;

  // ── Header Section ──
  doc.setFontSize(22);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(BRAND_BLACK.r, BRAND_BLACK.g, BRAND_BLACK.b);
  doc.text("PAYMENT RECEIPT", margin, y);
  
  // Receipt reference number
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(BRAND_BLUE.r, BRAND_BLUE.g, BRAND_BLUE.b);
  const receiptRef = `RCPT/${formatDate(receipt.date || new Date()).replace(/\//g, '')}/${receipt.invoiceNo || 'GEN'}`;
  doc.text(`Ref: ${receiptRef}`, pageW - margin, y, { align: "right" });
  y += 14;

  // ── Client & Payment Info Grid ──
  doc.setFillColor(250, 250, 250);
  const infoBoxH = (receipt.paymentMode === "Cheque" && receipt.chequeNo) ? 50 : 38;
  doc.roundedRect(margin, y, contentW, infoBoxH, 2, 2, "F");
  doc.setDrawColor(230, 230, 230);
  doc.roundedRect(margin, y, contentW, infoBoxH, 2, 2, "S");

  const col1 = margin + 6;
  const col2 = pageW / 2 + 6;
  let rowY = y + 8;

  const addGridItem = (label: string, value: string, lx: number, ly: number) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);
    doc.text(label, lx, ly);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(BRAND_BLACK.r, BRAND_BLACK.g, BRAND_BLACK.b);
    doc.text(value || "N/A", lx, ly + 5.5);
  };

  addGridItem("RECEIVED FROM", receipt.clientName.toUpperCase(), col1, rowY);
  addGridItem("DATE", formatDate(receipt.date), col2, rowY);
  
  rowY += 16;
  addGridItem("INVOICE REFERENCE", receipt.invoiceNo || "General Payment", col1, rowY);
  addGridItem("PAYMENT METHOD", receipt.paymentMode, col2, rowY);

  // Show Cheque No / Transaction ID in info grid
  if (receipt.paymentMode === "Cheque" && receipt.chequeNo) {
    rowY += 16;
    addGridItem("CHEQUE NUMBER", receipt.chequeNo, col1, rowY);
  } else if (receipt.transactionId && receipt.paymentMode !== "Cash") {
    rowY += 16;
    addGridItem("TRANSACTION ID / REF", receipt.transactionId, col1, rowY);
  }

  y += infoBoxH + 10;

  // ── Amount Section (Blue Banner) ──
  doc.setFillColor(BRAND_BLUE.r, BRAND_BLUE.g, BRAND_BLUE.b);
  doc.roundedRect(margin, y, contentW, 28, 2, 2, "F");
  
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.text("AMOUNT RECEIVED", margin + 10, y + 8);
  
  doc.setFontSize(24);
  doc.setFont("helvetica", "bold");
  doc.text(fmtINR(receipt.amount), margin + 10, y + 21);
  
  // Amount in words
  doc.setFontSize(9);
  doc.setFont("helvetica", "italic");
  const wordsText = `${numberToWords(receipt.amount)} Rupees Only`;
  const wordLines = doc.splitTextToSize(wordsText, 80);
  doc.text(wordLines, pageW - margin - 8, y + 12, { align: "right" });

  y += 38;

  // ── Account Summary ──
  // Compute totalBilled: if not provided or 0, estimate from totalPaid + balanceDue
  const effectiveTotalBilled = (receipt.totalBilled && receipt.totalBilled > 0)
    ? receipt.totalBilled
    : (receipt.totalPaid || receipt.amount) + (receipt.balanceDue || 0);

  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(BRAND_BLACK.r, BRAND_BLACK.g, BRAND_BLACK.b);
  doc.text("Account Summary", margin, y);
  y += 2;
  doc.setDrawColor(BRAND_BLUE.r, BRAND_BLUE.g, BRAND_BLUE.b);
  doc.setLineWidth(0.6);
  doc.line(margin, y, margin + 25, y);
  y += 7;
  
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  let balY = y;
  
  const addBalRow = (l: string, v: number, bold?: boolean, color?: {r:number,g:number,b:number}) => {
    doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);
    doc.setFont("helvetica", "normal");
    doc.text(l, margin, balY);
    if (bold) doc.setFont("helvetica", "bold");
    if (color) doc.setTextColor(color.r, color.g, color.b);
    else doc.setTextColor(BRAND_BLACK.r, BRAND_BLACK.g, BRAND_BLACK.b);
    doc.text(fmtINR(v), pageW - margin, balY, { align: "right" });
    balY += 7;
  };

  addBalRow("Total Billed:", effectiveTotalBilled);
  addBalRow("Total Paid (incl. this payment):", receipt.totalPaid || receipt.amount, true);
  
  doc.setDrawColor(220, 220, 220);
  doc.setLineWidth(0.2);
  doc.line(margin, balY - 3, pageW - margin, balY - 3);
  
  const outstanding = receipt.balanceDue || 0;
  addBalRow(
    "Balance Outstanding:",
    outstanding,
    true,
    outstanding > 0 ? BRAND_BLUE : {r:34,g:150,b:80}
  );

  y = balY + 8;

  // ── Services Covered ──
  if (receipt.services && receipt.services.length > 0) {
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(BRAND_BLACK.r, BRAND_BLACK.g, BRAND_BLACK.b);
    doc.text("Services Covered:", margin, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);
    receipt.services.forEach((svc) => {
      doc.text(`- ${svc}`, margin + 3, y);
      y += 4.5;
    });
    y += 4;
  }

  // ── Notes ──
  if (receipt.notes) {
    doc.setFontSize(8);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);
    const noteLines = doc.splitTextToSize(`Note: ${receipt.notes}`, contentW);
    doc.text(noteLines, margin, y);
    y += noteLines.length * 4 + 5;
  }

  // ── Signatures & Paid Stamp ──
  y = Math.max(y + 15, 235);

  // Signature line
  doc.setDrawColor(BRAND_BLUE.r, BRAND_BLUE.g, BRAND_BLUE.b);
  doc.setLineWidth(0.5);
  doc.line(margin, y, margin + 55, y);
  
  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(BRAND_BLACK.r, BRAND_BLACK.g, BRAND_BLACK.b);
  doc.text("FOR BRACKETDEX TECHNOLOGIES", margin, y + 5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);
  doc.text("Authorized Signatory", margin, y + 9);

  // "PAID" stamp
  doc.setDrawColor(34, 150, 80);
  doc.setLineWidth(1.5);
  doc.setTextColor(34, 150, 80);
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.roundedRect(pageW - margin - 42, y - 18, 38, 16, 2, 2, "S");
  doc.text("PAID", pageW - margin - 32, y - 7);

  // Small disclaimer
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(BRAND_GRAY.r, BRAND_GRAY.g, BRAND_GRAY.b);
  doc.text("This is a computer-generated receipt and does not require a physical signature.", margin, y + 16);

  addFooter(doc, 1);
  await savePDFMobile(doc, `Receipt_${receipt.clientName.replace(/\s+/g, "_")}_${formatDate(receipt.date || new Date()).replace(/\//g, '')}.pdf`);
}

