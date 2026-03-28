/**
 * Professional Invoice Screen
 *
 * Image capture strategy:
 *  - WEB: html2canvas captures invoice HTML rendered in a hidden iframe,
 *         pre-generated on mount so navigator.share({ files }) is called
 *         synchronously from the user gesture (no await before share = no gesture loss)
 *  - NATIVE: react-native-view-shot captures the invoice card View as PNG,
 *            then expo-sharing opens the native share sheet
 *
 * Fallback when navigator.canShare({ files }) is unsupported:
 *   auto-download PNG + open WhatsApp web with a caption
 */
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
  Linking,
  Animated,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";

// Native-only import — guarded by Platform.OS check at runtime
let ViewShot: any = null;
if (Platform.OS !== "web") {
  ViewShot = require("react-native-view-shot").default;
}

const C = Colors.light;

// ─── Company Config (edit these to match your business) ──────────────────────
const COMPANY = {
  name: "Cone Manufacturing Co.",
  tagline: "Premium Cone Products",
  address: "Industrial Area, Block 7",
  city: "Karachi, Pakistan",
  phone: "+92 300 0000000",
  email: "billing@conemfg.com",
  website: "www.conemfg.com",
  taxId: "GST-123456",
  initials: "CM",
};

const TAX_RATE = 0; // Set to e.g. 0.05 for 5% GST

// ─── Types ────────────────────────────────────────────────────────────────────
interface SaleItem {
  productId: number;
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

interface Sale {
  id: number;
  saleNumber: string;
  totalAmount: number;
  staffName: string;
  createdAt: string;
  items: SaleItem[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function fmt(n: number) {
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function buildInvNumber(saleNumber: string) {
  const num = saleNumber.replace(/\D/g, "").slice(-5).padStart(5, "0");
  return `INV-${new Date().getFullYear()}-${num}`;
}

// ─── Invoice HTML Template (shared by PDF and image capture) ─────────────────
function buildInvoiceHtml(sale: Sale): string {
  const invNum = buildInvNumber(sale.saleNumber);
  const invDate = new Date(sale.createdAt);
  const dateStr = invDate.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const subtotal = sale.items.reduce((s, i) => s + i.subtotal, 0);
  const tax = subtotal * TAX_RATE;
  const total = subtotal + tax;

  const rows = sale.items
    .map(
      (item) => `
    <tr>
      <td class="td-name">${item.productName}</td>
      <td class="td-center">${item.quantity}</td>
      <td class="td-right">$${fmt(item.unitPrice)}</td>
      <td class="td-right bold">$${fmt(item.subtotal)}</td>
    </tr>`
    )
    .join("");

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/>
<style>
* { margin:0; padding:0; box-sizing:border-box; }
body { font-family:-apple-system,Helvetica,Arial,sans-serif; background:#fff; color:#1a202c; font-size:13px; }
.page { max-width:760px; margin:0 auto; padding:48px; background:#fff; }
.header { display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:36px; }
.logo-wrap { display:flex; align-items:center; gap:14px; }
.logo { width:52px; height:52px; border-radius:12px; background:#1C4ED8; display:flex; align-items:center; justify-content:center; color:#fff; font-weight:800; font-size:18px; flex-shrink:0; }
.company-name { font-size:20px; font-weight:800; color:#0f172a; }
.company-tag { font-size:12px; color:#64748b; margin-top:2px; }
.inv-badge { text-align:right; }
.inv-word { font-size:32px; font-weight:800; color:#1C4ED8; letter-spacing:-1px; }
.inv-num { font-size:13px; color:#64748b; margin-top:4px; }
.status-bar { background:#f0fdf4; border:1px solid #86efac; border-radius:10px; padding:12px 20px; display:flex; justify-content:space-between; align-items:center; margin-bottom:28px; }
.paid { font-weight:800; color:#16a34a; font-size:14px; }
.parties { display:grid; grid-template-columns:1fr 1fr; gap:20px; margin-bottom:24px; }
.party { background:#f8fafc; border-radius:10px; padding:16px 18px; }
.plabel { font-size:10px; font-weight:700; color:#94a3b8; text-transform:uppercase; letter-spacing:1px; margin-bottom:8px; }
.pname { font-size:15px; font-weight:700; color:#0f172a; margin-bottom:4px; }
.pdetail { font-size:12px; color:#64748b; line-height:1.7; }
.meta { display:flex; gap:12px; margin-bottom:24px; }
.mc { flex:1; background:#f8fafc; border-radius:10px; padding:14px; }
.mlabel { font-size:10px; font-weight:700; color:#94a3b8; text-transform:uppercase; letter-spacing:1px; margin-bottom:4px; }
.mval { font-size:14px; font-weight:600; color:#0f172a; }
table { width:100%; border-collapse:collapse; margin-bottom:20px; }
th { background:#1C4ED8; color:#fff; padding:11px 14px; font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.6px; }
th:first-child { border-radius:8px 0 0 8px; } th:last-child { border-radius:0 8px 8px 0; }
.td-name { padding:12px 14px; border-bottom:1px solid #f1f5f9; font-weight:600; color:#1e293b; }
.td-center { padding:12px 14px; border-bottom:1px solid #f1f5f9; text-align:center; color:#475569; }
.td-right { padding:12px 14px; border-bottom:1px solid #f1f5f9; text-align:right; color:#475569; }
.td-right.bold { font-weight:700; color:#1e293b; }
.totals { display:flex; justify-content:flex-end; margin-bottom:24px; }
.tbox { width:260px; }
.trow { display:flex; justify-content:space-between; padding:6px 0; font-size:13px; color:#475569; border-bottom:1px solid #f1f5f9; }
.trow.grand { padding-top:12px; font-size:18px; font-weight:800; color:#0f172a; border-top:2px solid #1C4ED8; border-bottom:none; margin-top:4px; }
.trow.grand .lbl { color:#1C4ED8; }
.footsep { height:1px; background:#e2e8f0; margin:20px 0; }
.footgrid { display:grid; grid-template-columns:1fr 1fr; gap:16px; }
.flabel { font-size:10px; font-weight:700; color:#94a3b8; text-transform:uppercase; letter-spacing:1px; margin-bottom:6px; }
.ftext { font-size:12px; color:#64748b; line-height:1.6; }
.fbrand { text-align:center; margin-top:28px; font-size:11px; color:#cbd5e1; }
@media print { body { -webkit-print-color-adjust:exact; print-color-adjust:exact; } }
</style></head><body>
<div class="page">
  <div class="header">
    <div class="logo-wrap">
      <div class="logo">${COMPANY.initials}</div>
      <div>
        <div class="company-name">${COMPANY.name}</div>
        <div class="company-tag">${COMPANY.tagline}</div>
      </div>
    </div>
    <div class="inv-badge">
      <div class="inv-word">Invoice</div>
      <div class="inv-num">${invNum}</div>
    </div>
  </div>
  <div class="status-bar">
    <span class="paid">✓ PAID IN FULL</span>
    <span style="font-size:12px;color:#374151">Processed by <strong>${sale.staffName}</strong> · ${dateStr}</span>
  </div>
  <div class="parties">
    <div class="party">
      <div class="plabel">From</div>
      <div class="pname">${COMPANY.name}</div>
      <div class="pdetail">${COMPANY.address}<br/>${COMPANY.city}<br/>${COMPANY.phone}<br/>${COMPANY.email}<br/>Tax ID: ${COMPANY.taxId}</div>
    </div>
    <div class="party">
      <div class="plabel">Bill To</div>
      <div class="pname">Walk-in Customer</div>
      <div class="pdetail">POS Cash Sale<br/>Served by: ${sale.staffName}<br/>Ref: ${sale.saleNumber}</div>
    </div>
  </div>
  <div class="meta">
    <div class="mc"><div class="mlabel">Invoice Date</div><div class="mval">${dateStr}</div></div>
    <div class="mc"><div class="mlabel">Due Date</div><div class="mval">On Receipt</div></div>
    <div class="mc"><div class="mlabel">Invoice #</div><div class="mval">${invNum}</div></div>
    <div class="mc"><div class="mlabel">Payment</div><div class="mval" style="color:#16a34a">Paid · Cash</div></div>
  </div>
  <table>
    <thead><tr>
      <th style="text-align:left">Description</th>
      <th style="text-align:center">Qty</th>
      <th style="text-align:right">Unit Price</th>
      <th style="text-align:right">Amount</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="totals">
    <div class="tbox">
      <div class="trow"><span>Subtotal</span><span>$${fmt(subtotal)}</span></div>
      ${TAX_RATE > 0 ? `<div class="trow"><span>Tax (${(TAX_RATE * 100).toFixed(0)}%)</span><span>$${fmt(tax)}</span></div>` : ""}
      <div class="trow"><span>Discount</span><span>—</span></div>
      <div class="trow grand"><span class="lbl">Total Due</span><span>$${fmt(total)}</span></div>
    </div>
  </div>
  <div class="footsep"></div>
  <div class="footgrid">
    <div><div class="flabel">Notes</div><div class="ftext">Thank you for your business.<br/>This is a computer-generated invoice.</div></div>
    <div><div class="flabel">Terms</div><div class="ftext">Payment due on receipt. All sales final.<br/>Disputes: ${COMPANY.email}</div></div>
  </div>
  <div class="fbrand">Generated by <strong>${COMPANY.name}</strong> · ${COMPANY.website}</div>
</div>
</body></html>`;
}

// ─── Web: Render invoice HTML in hidden iframe → html2canvas → PNG Blob ───────
async function renderInvoiceToPngBlob(sale: Sale): Promise<Blob> {
  const html = buildInvoiceHtml(sale);

  return new Promise((resolve, reject) => {
    const iframe = document.createElement("iframe");
    Object.assign(iframe.style, {
      position: "fixed",
      left: "-9999px",
      top: "0",
      width: "800px",
      height: "1400px",
      border: "none",
      visibility: "hidden",
      pointerEvents: "none",
    });

    document.body.appendChild(iframe);

    iframe.onload = async () => {
      try {
        const iframeDoc = iframe.contentDocument!;
        // Wait for fonts + full render
        if (iframeDoc.fonts?.ready) await iframeDoc.fonts.ready;
        await new Promise((r) => setTimeout(r, 700));

        const { default: html2canvas } = await import("html2canvas");
        const pageEl = iframeDoc.querySelector(".page") as HTMLElement;

        if (!pageEl) throw new Error("Invoice .page element not found in iframe");

        const canvas = await html2canvas(pageEl, {
          scale: 2,           // Retina-quality (2× pixel density)
          useCORS: true,
          backgroundColor: "#ffffff",
          logging: false,
          allowTaint: false,
          scrollX: 0,
          scrollY: 0,
        });

        document.body.removeChild(iframe);

        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error("canvas.toBlob returned null"))),
          "image/png",
          1.0
        );
      } catch (err) {
        try { document.body.removeChild(iframe); } catch {}
        reject(err);
      }
    };

    iframe.onerror = (e) => {
      try { document.body.removeChild(iframe); } catch {}
      reject(new Error("iframe load error: " + e));
    };

    // Write HTML synchronously into the iframe
    iframe.contentDocument!.open();
    iframe.contentDocument!.write(html);
    iframe.contentDocument!.close();
  });
}

// ─── Web: Trigger browser PNG download from a Blob ────────────────────────────
function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ─── Main Screen ──────────────────────────────────────────────────────────────
export default function InvoiceScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();

  // ── Loading states
  const [imageReady, setImageReady] = useState(false);
  const [imageGenerating, setImageGenerating] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [printLoading, setPrintLoading] = useState(false);
  const [waLoading, setWaLoading] = useState(false);
  const [downloadLoading, setDownloadLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // ── Pre-generated PNG blob (web only)
  const invoiceBlobRef = useRef<Blob | null>(null);

  // ── Native ViewShot ref
  const viewShotRef = useRef<any>(null);

  const sale: Sale = params.saleData ? JSON.parse(params.saleData as string) : null;

  // ── Pre-generate invoice image when screen mounts (web only)
  useEffect(() => {
    if (Platform.OS !== "web" || !sale) return;

    setImageGenerating(true);
    renderInvoiceToPngBlob(sale)
      .then((blob) => {
        invoiceBlobRef.current = blob;
        setImageReady(true);
      })
      .catch((e) => {
        console.error("[Invoice] Pre-generation failed:", e);
        // Still let user try — we'll regen on demand
        setImageReady(false);
      })
      .finally(() => setImageGenerating(false));
  }, []);

  const showToast = (msg: string, duration = 4000) => {
    setToast(msg);
    setTimeout(() => setToast(null), duration);
  };

  if (!sale) {
    return (
      <View style={[sty.screen, { paddingTop: insets.top }]}>
        <Text style={{ color: C.textSecondary, textAlign: "center", marginTop: 60 }}>
          No invoice data found.
        </Text>
      </View>
    );
  }

  const invNum = buildInvNumber(sale.saleNumber);
  const invDate = new Date(sale.createdAt);
  const dateStr = invDate.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const timeStr = invDate.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

  const subtotal = sale.items.reduce((s, i) => s + i.subtotal, 0);
  const tax = subtotal * TAX_RATE;
  const total = subtotal + tax;
  const fileName = `invoice-${invNum}.png`;

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);
  const botPad = insets.bottom + (Platform.OS === "web" ? 34 : 0);

  // ── Ensure blob is available (generate on demand if pre-gen failed)
  const ensureBlob = async (): Promise<Blob | null> => {
    if (invoiceBlobRef.current) return invoiceBlobRef.current;
    try {
      const blob = await renderInvoiceToPngBlob(sale);
      invoiceBlobRef.current = blob;
      setImageReady(true);
      return blob;
    } catch (e) {
      console.error("[Invoice] On-demand image gen failed:", e);
      return null;
    }
  };

  // ──────────────────────────────────────────────────────────────────────────
  // ACTION: Download Invoice as PNG Image
  // Web: download pre-generated PNG blob
  // Native: ViewShot → expo-sharing
  // ──────────────────────────────────────────────────────────────────────────
  const handleDownloadImage = async () => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setDownloadLoading(true);
    try {
      if (Platform.OS === "web") {
        const blob = await ensureBlob();
        if (!blob) { showToast("Could not generate image. Try again."); return; }
        downloadBlob(blob, fileName);
        showToast("Invoice image downloaded!");
      } else {
        const uri = await viewShotRef.current?.capture?.();
        if (!uri) throw new Error("ViewShot capture returned null");
        await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: `Invoice ${invNum}` });
      }
    } catch (e) {
      console.error("[Invoice] Download image error:", e);
      showToast("Download failed. Please try again.");
    } finally {
      setDownloadLoading(false);
    }
  };

  // ──────────────────────────────────────────────────────────────────────────
  // ACTION: Share to WhatsApp as Image
  //
  // Web strategy (avoids gesture-loss):
  //   1. Image is PRE-GENERATED on mount — no async work needed at share time
  //   2. navigator.share({ files }) is called SYNCHRONOUSLY from button press
  //      (no await before it = gesture token is still alive)
  //   3. Fallback: auto-download PNG + open WhatsApp
  //
  // Native: ViewShot → Sharing (opens native share sheet including WhatsApp)
  // ──────────────────────────────────────────────────────────────────────────
  const handleShareWhatsApp = async () => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    if (Platform.OS === "web") {
      const blob = invoiceBlobRef.current;

      if (blob) {
        const file = new File([blob], fileName, { type: "image/png" });
        const canFileShare =
          typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });

        if (canFileShare) {
          // Called synchronously from user gesture — gesture token preserved
          navigator.share({ files: [file], title: `Invoice ${invNum}` })
            .catch((e) => {
              // User cancelled — not an error worth showing
              if ((e as Error).name !== "AbortError") console.error("[Invoice] Share error:", e);
            });
          return;
        }
      }

      // Fallback: download image + open WhatsApp
      setWaLoading(true);
      try {
        const latestBlob = blob ?? await ensureBlob();
        if (latestBlob) {
          downloadBlob(latestBlob, fileName);
          showToast("Image downloaded! Open WhatsApp and send this image.");
        }
        // Open WhatsApp after a brief delay so download starts first
        setTimeout(() => {
          Linking.openURL("https://wa.me/").catch(() => {});
        }, 900);
      } finally {
        setWaLoading(false);
      }
      return;
    }

    // Native path
    setWaLoading(true);
    try {
      const uri = await viewShotRef.current?.capture?.();
      if (!uri) throw new Error("ViewShot capture returned null");
      await Sharing.shareAsync(uri, {
        mimeType: "image/png",
        dialogTitle: `Invoice ${invNum} — Share to WhatsApp`,
        UTI: "public.png",
      });
    } catch (e) {
      console.error("[Invoice] Native WA image share error:", e);
      showToast("Could not share image. Try again.");
    } finally {
      setWaLoading(false);
    }
  };

  // ──────────────────────────────────────────────────────────────────────────
  // ACTION: Export PDF
  // Web: window.open → browser print/save-as-PDF dialog
  // Native: expo-print → PDF file → expo-sharing
  // ──────────────────────────────────────────────────────────────────────────
  const handleExportPDF = async () => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const html = buildInvoiceHtml(sale);

    if (Platform.OS === "web") {
      const win = window.open("", "_blank");
      if (win) {
        win.document.write(html);
        win.document.close();
        win.focus();
        setTimeout(() => win.print(), 600);
      }
      return;
    }

    setPdfLoading(true);
    try {
      const { uri } = await Print.printToFileAsync({ html, base64: false });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, {
          mimeType: "application/pdf",
          dialogTitle: `Invoice ${invNum}`,
          UTI: "com.adobe.pdf",
        });
      } else {
        await Print.printAsync({ uri });
      }
    } catch (e) {
      console.error("[Invoice] PDF export error:", e);
    } finally {
      setPdfLoading(false);
    }
  };

  // ──────────────────────────────────────────────────────────────────────────
  // ACTION: Print Invoice
  // ──────────────────────────────────────────────────────────────────────────
  const handlePrint = async () => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const html = buildInvoiceHtml(sale);

    if (Platform.OS === "web") {
      const win = window.open("", "_blank");
      if (win) {
        win.document.write(html);
        win.document.close();
        win.focus();
        setTimeout(() => win.print(), 600);
      }
      return;
    }

    setPrintLoading(true);
    try {
      await Print.printAsync({ html });
    } catch (e) {
      console.error("[Invoice] Print error:", e);
    } finally {
      setPrintLoading(false);
    }
  };

  // ── Invoice card content (shared between ViewShot wrapper and plain View)
  const InvoiceCard = (
    <View style={sty.card}>
      {/* Company Header */}
      <View style={sty.companyHeader}>
        <View style={sty.logoBox}>
          <Text style={sty.logoText}>{COMPANY.initials}</Text>
        </View>
        <View style={sty.companyInfo}>
          <Text style={sty.companyName}>{COMPANY.name}</Text>
          <Text style={sty.companyTag}>{COMPANY.tagline}</Text>
        </View>
        <View style={sty.invLabelBox}>
          <Text style={sty.invWord}>INVOICE</Text>
          <Text style={sty.invNum}>{invNum}</Text>
        </View>
      </View>

      <View style={sty.sep} />

      {/* Meta Grid */}
      <View style={sty.metaGrid}>
        {[
          { label: "Invoice Date", value: dateStr },
          { label: "Due", value: "On Receipt" },
          { label: "Staff", value: sale.staffName },
          { label: "Ref", value: sale.saleNumber },
        ].map(({ label, value }) => (
          <View key={label} style={sty.metaCell}>
            <Text style={sty.metaLabel}>{label}</Text>
            <Text style={sty.metaValue} numberOfLines={1}>{value}</Text>
          </View>
        ))}
      </View>

      <View style={sty.sep} />

      {/* Party Row */}
      <View style={sty.partyRow}>
        <View style={sty.partyBlock}>
          <Text style={sty.partyLabel}>FROM</Text>
          <Text style={sty.partyName}>{COMPANY.name}</Text>
          <Text style={sty.partyDetail}>{COMPANY.address}</Text>
          <Text style={sty.partyDetail}>{COMPANY.city}</Text>
          <Text style={sty.partyDetail}>{COMPANY.phone}</Text>
        </View>
        <View style={[sty.partyBlock, { alignItems: "flex-end" }]}>
          <Text style={sty.partyLabel}>BILL TO</Text>
          <Text style={sty.partyName}>Walk-in Customer</Text>
          <Text style={sty.partyDetail}>POS Cash Sale</Text>
          <Text style={sty.partyDetail} numberOfLines={1}>Ref: {sale.saleNumber}</Text>
          <View style={sty.cashTag}>
            <Text style={sty.cashTagText}>Cash Payment</Text>
          </View>
        </View>
      </View>

      <View style={sty.sep} />

      {/* Line Items Table */}
      <View style={sty.tableHeader}>
        <Text style={[sty.th, { flex: 3 }]}>Description</Text>
        <Text style={[sty.th, { width: 36, textAlign: "center" }]}>Qty</Text>
        <Text style={[sty.th, { width: 68, textAlign: "right" }]}>Price</Text>
        <Text style={[sty.th, { width: 74, textAlign: "right" }]}>Amount</Text>
      </View>

      {sale.items.map((item, idx) => (
        <View key={idx} style={[sty.tableRow, idx % 2 === 0 ? sty.rowEven : null]}>
          <View style={{ flex: 3 }}>
            <Text style={sty.itemName}>{item.productName}</Text>
          </View>
          <Text style={[sty.itemCell, { width: 36, textAlign: "center" }]}>{item.quantity}</Text>
          <Text style={[sty.itemCell, { width: 68, textAlign: "right" }]}>${fmt(item.unitPrice)}</Text>
          <Text style={[sty.itemAmount, { width: 74 }]}>${fmt(item.subtotal)}</Text>
        </View>
      ))}

      <View style={sty.sep} />

      {/* Totals */}
      <View style={sty.totalsSection}>
        <TotalRow label="Subtotal" value={`$${fmt(subtotal)}`} />
        {TAX_RATE > 0 && (
          <TotalRow label={`Tax (${(TAX_RATE * 100).toFixed(0)}%)`} value={`$${fmt(tax)}`} />
        )}
        <TotalRow label="Discount" value="—" />
        <View style={sty.grandRow}>
          <Text style={sty.grandLabel}>Total Due</Text>
          <Text style={sty.grandValue}>${fmt(total)}</Text>
        </View>
      </View>

      <View style={sty.sep} />

      {/* Notes & Terms */}
      <View style={sty.footerSection}>
        <View>
          <Text style={sty.footerLabel}>NOTES</Text>
          <Text style={sty.footerText}>
            Thank you for your business. This invoice is computer-generated.
          </Text>
        </View>
        <View style={{ marginTop: 10 }}>
          <Text style={sty.footerLabel}>TERMS</Text>
          <Text style={sty.footerText}>
            Payment due on receipt. All sales are final.{"\n"}Disputes: {COMPANY.email}
          </Text>
        </View>
      </View>
    </View>
  );

  return (
    <View style={[sty.screen, { paddingTop: topPad }]}>

      {/* ── Top Bar ── */}
      <View style={sty.topBar}>
        <TouchableOpacity style={sty.iconBtn} onPress={() => router.back()}>
          <Feather name="x" size={20} color={C.text} />
        </TouchableOpacity>
        <View>
          <Text style={sty.topBarTitle}>Invoice</Text>
          <Text style={sty.topBarSub}>{invNum}</Text>
        </View>
        <TouchableOpacity
          style={[sty.iconBtn, { backgroundColor: "#1C4ED8" + "18" }]}
          onPress={handleExportPDF}
          disabled={pdfLoading}
        >
          {pdfLoading
            ? <ActivityIndicator size="small" color="#1C4ED8" />
            : <Feather name="download" size={20} color="#1C4ED8" />}
        </TouchableOpacity>
      </View>

      {/* ── Image Generation Status Bar ── */}
      {Platform.OS === "web" && (
        <View style={[sty.genBar, imageReady ? sty.genBarReady : imageGenerating ? sty.genBarLoading : sty.genBarIdle]}>
          {imageGenerating && <ActivityIndicator size="small" color="#1C4ED8" style={{ marginRight: 8 }} />}
          {imageReady && <Feather name="check-circle" size={14} color="#16a34a" style={{ marginRight: 6 }} />}
          <Text style={[sty.genBarText, imageReady ? { color: "#16a34a" } : { color: "#64748b" }]}>
            {imageGenerating ? "Generating invoice image…" : imageReady ? "Invoice image ready" : "Image not generated"}
          </Text>
        </View>
      )}

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: botPad + 24 }}>

        {/* ── Success Banner ── */}
        <View style={sty.successBanner}>
          <View style={sty.checkRing}>
            <Feather name="check" size={30} color="#fff" />
          </View>
          <Text style={sty.successTitle}>Payment Complete</Text>
          <Text style={sty.successSub}>{dateStr} · {timeStr}</Text>
          <View style={sty.paidBadge}>
            <Feather name="shield" size={12} color="#16a34a" />
            <Text style={sty.paidBadgeText}>PAID IN FULL</Text>
          </View>
        </View>

        {/* ── Invoice Card (ViewShot-wrapped on native) ── */}
        {Platform.OS !== "web" && ViewShot ? (
          <ViewShot
            ref={viewShotRef}
            options={{ format: "png", quality: 1, result: "tmpfile" }}
            style={{ marginHorizontal: 14, borderRadius: 20, overflow: "hidden", marginBottom: 16 }}
          >
            {InvoiceCard}
          </ViewShot>
        ) : (
          <View style={{ marginHorizontal: 14, marginBottom: 16 }}>{InvoiceCard}</View>
        )}

        {/* ── Action Buttons ── */}
        <View style={sty.actions}>

          {/* Row 1: Download Image + WhatsApp Image */}
          <View style={sty.actionRow}>
            <ActionBtn
              icon="image"
              label="Download Image"
              sublabel={Platform.OS === "web" ? "PNG invoice file" : "Save to device"}
              color="#0891b2"
              loading={downloadLoading}
              disabled={Platform.OS === "web" && imageGenerating}
              onPress={handleDownloadImage}
              flex
            />
            <ActionBtn
              icon="message-circle"
              label="WhatsApp"
              sublabel={
                imageGenerating
                  ? "Preparing…"
                  : imageReady
                  ? "Share as image"
                  : "Share invoice"
              }
              color="#16a34a"
              loading={waLoading || (Platform.OS === "web" && imageGenerating)}
              onPress={handleShareWhatsApp}
              flex
            />
          </View>

          {/* Row 2: Export PDF + Print */}
          <View style={sty.actionRow}>
            <ActionBtn
              icon="file-text"
              label="Export PDF"
              sublabel={Platform.OS === "web" ? "Print → Save as PDF" : "Share as PDF"}
              color="#1C4ED8"
              loading={pdfLoading}
              onPress={handleExportPDF}
              flex
            />
            <ActionBtn
              icon="printer"
              label="Print Invoice"
              sublabel="System print dialog"
              color="#7c3aed"
              loading={printLoading}
              onPress={handlePrint}
              flex
            />
          </View>

          {/* New Sale */}
          <TouchableOpacity style={sty.newSaleBtn} onPress={() => router.back()} activeOpacity={0.85}>
            <Feather name="plus-circle" size={20} color={C.primary} />
            <Text style={sty.newSaleBtnText}>New Sale</Text>
          </TouchableOpacity>

        </View>

      </ScrollView>

      {/* ── Toast notification ── */}
      {toast && (
        <View style={sty.toast}>
          <Feather name="info" size={14} color="#fff" />
          <Text style={sty.toastText}>{toast}</Text>
        </View>
      )}

    </View>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────
function TotalRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={sty.totalRow}>
      <Text style={sty.totalLabel}>{label}</Text>
      <Text style={sty.totalValue}>{value}</Text>
    </View>
  );
}

function ActionBtn({
  icon, label, sublabel, color, loading, disabled, onPress, flex,
}: {
  icon: string; label: string; sublabel: string; color: string;
  loading?: boolean; disabled?: boolean; onPress: () => void; flex?: boolean;
}) {
  const isDisabled = disabled || loading;
  return (
    <TouchableOpacity
      style={[
        sty.actionBtn,
        flex && { flex: 1 },
        { borderColor: color + "30", opacity: isDisabled ? 0.6 : 1 },
      ]}
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.8}
    >
      <View style={[sty.actionBtnIcon, { backgroundColor: color + "15" }]}>
        {loading
          ? <ActivityIndicator size="small" color={color} />
          : <Feather name={icon as any} size={20} color={color} />}
      </View>
      <Text style={[sty.actionBtnLabel, { color }]}>{label}</Text>
      <Text style={sty.actionBtnSub}>{sublabel}</Text>
    </TouchableOpacity>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const sty = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#eef2f8" },

  topBar: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 16, paddingVertical: 12,
  },
  iconBtn: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: C.card, alignItems: "center", justifyContent: "center",
    shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 2,
  },
  topBarTitle: { textAlign: "center", fontSize: 17, fontFamily: "Inter_700Bold", color: C.text },
  topBarSub: { textAlign: "center", fontSize: 11, fontFamily: "Inter_400Regular", color: C.textMuted },

  genBar: {
    flexDirection: "row", alignItems: "center",
    marginHorizontal: 14, marginBottom: 4, paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: 10,
  },
  genBarLoading: { backgroundColor: "#eff6ff", borderWidth: 1, borderColor: "#bfdbfe" },
  genBarReady: { backgroundColor: "#f0fdf4", borderWidth: 1, borderColor: "#bbf7d0" },
  genBarIdle: { backgroundColor: "#f8fafc", borderWidth: 1, borderColor: "#e2e8f0" },
  genBarText: { fontSize: 12, fontFamily: "Inter_500Medium" },

  successBanner: { alignItems: "center", paddingVertical: 24, gap: 8 },
  checkRing: {
    width: 72, height: 72, borderRadius: 36, backgroundColor: "#16a34a",
    alignItems: "center", justifyContent: "center",
    shadowColor: "#16a34a", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.35, shadowRadius: 16, elevation: 10,
  },
  successTitle: { fontSize: 22, fontFamily: "Inter_700Bold", color: C.text },
  successSub: { fontSize: 13, fontFamily: "Inter_400Regular", color: C.textSecondary },
  paidBadge: {
    flexDirection: "row", alignItems: "center", gap: 5,
    backgroundColor: "#f0fdf4", borderWidth: 1, borderColor: "#86efac",
    borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5,
  },
  paidBadgeText: { fontSize: 11, fontFamily: "Inter_700Bold", color: "#16a34a", letterSpacing: 0.5 },

  card: {
    backgroundColor: C.card, borderRadius: 20, overflow: "hidden",
    shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.09, shadowRadius: 20, elevation: 6,
  },
  companyHeader: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "#0f172a", padding: 20, gap: 12,
  },
  logoBox: {
    width: 46, height: 46, borderRadius: 12,
    backgroundColor: "#1C4ED8", alignItems: "center", justifyContent: "center",
  },
  logoText: { fontSize: 16, fontFamily: "Inter_700Bold", color: "#fff" },
  companyInfo: { flex: 1 },
  companyName: { fontSize: 14, fontFamily: "Inter_700Bold", color: "#fff" },
  companyTag: { fontSize: 11, color: "#94a3b8", fontFamily: "Inter_400Regular" },
  invLabelBox: { alignItems: "flex-end" },
  invWord: { fontSize: 18, fontFamily: "Inter_700Bold", color: "#3b82f6", letterSpacing: 1 },
  invNum: { fontSize: 10, color: "#64748b", fontFamily: "Inter_400Regular", marginTop: 2 },

  sep: { height: 1, backgroundColor: "#f1f5f9" },

  metaGrid: { flexDirection: "row", flexWrap: "wrap", padding: 16, gap: 12 },
  metaCell: { width: "45%", gap: 3 },
  metaLabel: { fontSize: 10, fontFamily: "Inter_700Bold", color: "#94a3b8", textTransform: "uppercase", letterSpacing: 0.8 },
  metaValue: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: C.text },

  partyRow: { flexDirection: "row", padding: 16, gap: 12 },
  partyBlock: { flex: 1, gap: 2 },
  partyLabel: { fontSize: 10, fontFamily: "Inter_700Bold", color: "#94a3b8", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 4 },
  partyName: { fontSize: 13, fontFamily: "Inter_700Bold", color: C.text },
  partyDetail: { fontSize: 11, fontFamily: "Inter_400Regular", color: C.textSecondary, lineHeight: 16 },
  cashTag: { marginTop: 6, backgroundColor: "#eff6ff", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  cashTagText: { fontSize: 10, fontFamily: "Inter_600SemiBold", color: "#3b82f6" },

  tableHeader: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "#1C4ED8", paddingHorizontal: 16, paddingVertical: 10,
  },
  th: { fontSize: 11, fontFamily: "Inter_700Bold", color: "rgba(255,255,255,0.85)", textTransform: "uppercase", letterSpacing: 0.5 },
  tableRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 11 },
  rowEven: { backgroundColor: "#f8fafc" },
  itemName: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: C.text },
  itemCell: { fontSize: 13, fontFamily: "Inter_400Regular", color: C.textSecondary },
  itemAmount: { fontSize: 14, fontFamily: "Inter_700Bold", color: C.text, textAlign: "right" },

  totalsSection: { paddingHorizontal: 16, paddingVertical: 12, alignItems: "flex-end" },
  totalRow: { flexDirection: "row", justifyContent: "space-between", width: 200, paddingVertical: 4 },
  totalLabel: { fontSize: 13, fontFamily: "Inter_400Regular", color: C.textSecondary },
  totalValue: { fontSize: 13, fontFamily: "Inter_500Medium", color: C.text },
  grandRow: {
    flexDirection: "row", justifyContent: "space-between", width: 200,
    paddingTop: 12, marginTop: 4, borderTopWidth: 2, borderTopColor: "#1C4ED8",
  },
  grandLabel: { fontSize: 16, fontFamily: "Inter_700Bold", color: "#1C4ED8" },
  grandValue: { fontSize: 22, fontFamily: "Inter_700Bold", color: C.text },

  footerSection: { padding: 16, backgroundColor: "#f8fafc" },
  footerLabel: { fontSize: 10, fontFamily: "Inter_700Bold", color: "#94a3b8", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 4 },
  footerText: { fontSize: 12, fontFamily: "Inter_400Regular", color: C.textSecondary, lineHeight: 18 },

  actions: { paddingHorizontal: 14, gap: 10, marginBottom: 10 },
  actionRow: { flexDirection: "row", gap: 10 },
  actionBtn: {
    backgroundColor: C.card, borderRadius: 16, padding: 14,
    alignItems: "center", gap: 6, borderWidth: 1,
    shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2,
  },
  actionBtnIcon: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  actionBtnLabel: { fontSize: 13, fontFamily: "Inter_700Bold" },
  actionBtnSub: { fontSize: 10, fontFamily: "Inter_400Regular", color: C.textMuted, textAlign: "center" },

  newSaleBtn: {
    backgroundColor: C.card, borderRadius: 14, height: 52,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10,
    borderWidth: 1, borderColor: C.border,
  },
  newSaleBtnText: { fontSize: 15, fontFamily: "Inter_700Bold", color: C.primary },

  toast: {
    position: "absolute", bottom: 100, left: 24, right: 24,
    backgroundColor: "#1e293b", borderRadius: 14,
    flexDirection: "row", alignItems: "center", gap: 10,
    paddingHorizontal: 16, paddingVertical: 14,
    shadowColor: "#000", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.2, shadowRadius: 16, elevation: 12,
  },
  toastText: { flex: 1, fontSize: 13, fontFamily: "Inter_500Medium", color: "#fff" },
});
