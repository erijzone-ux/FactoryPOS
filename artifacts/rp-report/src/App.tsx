import { useState, useCallback, useEffect, useRef } from "react";
import "./App.css";

const TIME_SLOTS = ["08-09", "09-10", "10-11", "11-12", "13-14", "14-15", "15-16", "16-17", "17-18"];
const MORNING_SLOTS = TIME_SLOTS.slice(0, 4);
const AFTERNOON_SLOTS = TIME_SLOTS.slice(4);

const PRODUCTS = [
  { id: "p1", name: "Sugar Cone", nameUrdu: "شوگر کون", stock: 5000 },
  { id: "p2", name: "Waffle Cone", nameUrdu: "واپل کون", stock: 3000 },
  { id: "p3", name: "Cake Cone", nameUrdu: "کیک کون", stock: 8000 },
  { id: "p4", name: "Waffle Bowl", nameUrdu: "واپل باؤل", stock: 2000 },
  { id: "p5", name: "Mini Cone", nameUrdu: "منی کون", stock: 4500 },
  { id: "p6", name: "Party Pack", nameUrdu: "پارٹی پیک", stock: 600 },
  { id: "p7", name: "Giant Waffle", nameUrdu: "جائنٹ واپل", stock: 1200 },
];

const ROW_LABELS = [
  { en: "Sugar Cone", ur: "شوگر کون" },
  { en: "Waffle Cone", ur: "واپل کون" },
  { en: "Cake Cone", ur: "کیک کون" },
  { en: "Waffle Bowl", ur: "واپل باؤل" },
  { en: "Mini Cone", ur: "منی کون" },
  { en: "Party Pack", ur: "پارٹی پیک" },
  { en: "Giant Waffle", ur: "جائنٹ واپل" },
];

const DEFAULT_DATA: number[][] = [
  [180, 170, 190, 160, 155, 145, 140, 130, 120],
  [90,  85,  95,  80,  75,  70,  65,  60,  55 ],
  [240, 230, 250, 220, 200, 190, 180, 170, 160],
  [50,  45,  55,  40,  38,  35,  32,  30,  28 ],
  [13000,12500,13200,12000,11800,11500,11000,10800,10500],
  [25,  22,  28,  20,  18,  16,  15,  14,  12 ],
  [40,  38,  42,  35,  33,  30,  28,  26,  24 ],
];

const DEFAULT_INVENTORY = PRODUCTS.map(p => ({ ...p }));

function getDefaultDate() {
  return "15/03/26";
}

function sumRow(row: number[]): number {
  return row.reduce((a, b) => a + b, 0);
}

function sumMorning(row: number[]): number {
  return row.slice(0, 4).reduce((a, b) => a + b, 0);
}

function sumAfternoon(row: number[]): number {
  return row.slice(4).reduce((a, b) => a + b, 0);
}

function sumColumn(data: number[][], col: number): number {
  return data.reduce((acc, row) => acc + (row[col] || 0), 0);
}

export default function App() {
  const [reportDate, setReportDate] = useState(getDefaultDate());
  const [tableData, setTableData] = useState<number[][]>(() =>
    DEFAULT_DATA.map(row => [...row])
  );
  const [inventory, setInventory] = useState(DEFAULT_INVENTORY.map(p => ({ ...p })));
  const [firstShift, setFirstShift] = useState(420);
  const [secondShift, setSecondShift] = useState(13000);
  const [bis, setBis] = useState(335);
  const [saveList, setSaveList] = useState<string[]>([]);
  const printRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const keys = Object.keys(localStorage).filter(k => k.startsWith("rp_report_"));
    setSaveList(keys.map(k => k.replace("rp_report_", "")));
  }, []);

  const handleCellChange = useCallback((rowIdx: number, colIdx: number, val: string) => {
    const num = val === "" ? 0 : Number(val);
    setTableData(prev => {
      const next = prev.map(r => [...r]);
      next[rowIdx][colIdx] = isNaN(num) ? 0 : num;
      return next;
    });
    // Update inventory: deduct total row from stock
    setInventory(prev => {
      const next = prev.map(p => ({ ...p }));
      const rowTotal = tableData[rowIdx].reduce((a, b) => a + b, 0);
      const baseStock = DEFAULT_INVENTORY[rowIdx]?.stock || 0;
      if (next[rowIdx]) {
        next[rowIdx].stock = Math.max(0, baseStock - rowTotal);
      }
      return next;
    });
  }, [tableData]);

  const grandTotal = tableData.reduce((sum, row) => sum + sumRow(row), 0);
  const morningColTotals = TIME_SLOTS.slice(0, 4).map((_, ci) => sumColumn(tableData, ci));
  const afternoonColTotals = TIME_SLOTS.slice(4).map((_, ci) => sumColumn(tableData, ci + 4));
  const grandMorning = morningColTotals.reduce((a, b) => a + b, 0);
  const grandAfternoon = afternoonColTotals.reduce((a, b) => a + b, 0);

  function handleSave() {
    const key = `rp_report_${reportDate.replace(/\//g, "-")}`;
    const payload = {
      date: reportDate,
      tableData,
      firstShift,
      secondShift,
      bis,
      inventory,
      savedAt: new Date().toISOString(),
    };
    localStorage.setItem(key, JSON.stringify(payload));
    const keys = Object.keys(localStorage).filter(k => k.startsWith("rp_report_"));
    setSaveList(keys.map(k => k.replace("rp_report_", "")));
    alert(`✅ Report saved for ${reportDate}`);
  }

  function handleLoad(dateKey: string) {
    const key = `rp_report_${dateKey}`;
    const raw = localStorage.getItem(key);
    if (!raw) return;
    try {
      const payload = JSON.parse(raw);
      setReportDate(payload.date || dateKey);
      setTableData(payload.tableData || DEFAULT_DATA);
      setFirstShift(payload.firstShift ?? 420);
      setSecondShift(payload.secondShift ?? 13000);
      setBis(payload.bis ?? 335);
      setInventory(payload.inventory || DEFAULT_INVENTORY);
    } catch {
      alert("Error loading report");
    }
  }

  function handleExportJSON() {
    const payload = { date: reportDate, tableData, firstShift, secondShift, bis, grandTotal, inventory };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rp_report_${reportDate.replace(/\//g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handlePrint() {
    window.print();
  }

  function handleReset() {
    if (confirm("Reset all data to defaults?")) {
      setTableData(DEFAULT_DATA.map(r => [...r]));
      setInventory(DEFAULT_INVENTORY.map(p => ({ ...p })));
      setFirstShift(420);
      setSecondShift(13000);
      setBis(335);
    }
  }

  return (
    <div className="page-wrapper">
      {/* Toolbar */}
      <div className="toolbar no-print">
        <div className="toolbar-left">
          <button className="btn btn-primary" onClick={handleSave}>💾 Save</button>
          <button className="btn btn-secondary" onClick={handleExportJSON}>📤 Export JSON</button>
          <button className="btn btn-print" onClick={handlePrint}>🖨️ Print / PDF</button>
          <button className="btn btn-danger" onClick={handleReset}>↺ Reset</button>
        </div>
        {saveList.length > 0 && (
          <div className="toolbar-right">
            <span className="load-label">Load:</span>
            <select className="date-select" onChange={e => e.target.value && handleLoad(e.target.value)} defaultValue="">
              <option value="">-- Previous Reports --</option>
              {saveList.map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="report-card" ref={printRef}>
        {/* Page Header */}
        <div className="report-header">
          <div className="header-right">
            <div className="urdu header-title-urdu">آر پی پکنگ ڈیلی رپورٹ</div>
            <div className="urdu header-sub-urdu">روزانہ کی رپورٹ</div>
          </div>
          <div className="header-center">
            <div className="company-logo">RP</div>
          </div>
          <div className="header-left">
            <div className="header-en-title">RP Packing</div>
            <div className="header-en-sub">Daily Production Report</div>
            <div className="date-row">
              <span className="date-label">Date:</span>
              <input
                type="text"
                className="date-input no-print"
                value={reportDate}
                onChange={e => setReportDate(e.target.value)}
                placeholder="DD/MM/YY"
              />
              <span className="date-print print-only">{reportDate}</span>
            </div>
          </div>
        </div>

        {/* Main Table */}
        <div className="table-wrapper">
          <table className="main-table">
            <thead>
              <tr className="header-row-top">
                <th className="col-label" rowSpan={2}>
                  <span>Product</span>
                  <span className="urdu" style={{ fontSize: 13 }}>پروڈکٹ</span>
                </th>
                <th colSpan={4} className="section-header morning-header">
                  <span className="urdu">صبح کا کام</span>
                  <span className="en-label">Morning Work</span>
                </th>
                <th className="total-header">
                  <span className="urdu">صبح</span>
                  <span className="en-label">AM Total</span>
                </th>
                <th colSpan={5} className="section-header afternoon-header">
                  <span className="urdu">دوپہر کا کام</span>
                  <span className="en-label">Afternoon Work</span>
                </th>
                <th className="total-header">
                  <span className="urdu">دوپہر</span>
                  <span className="en-label">PM Total</span>
                </th>
                <th className="grand-total-header">
                  <span className="urdu">کل</span>
                  <span className="en-label">Total</span>
                </th>
              </tr>
              <tr className="header-row-times">
                {MORNING_SLOTS.map(slot => (
                  <th key={slot} className="time-slot morning-slot">{slot}</th>
                ))}
                <th className="spacer-th"></th>
                {AFTERNOON_SLOTS.map(slot => (
                  <th key={slot} className="time-slot afternoon-slot">{slot}</th>
                ))}
                <th className="spacer-th"></th>
                <th className="spacer-th"></th>
              </tr>
            </thead>
            <tbody>
              {ROW_LABELS.map((label, rowIdx) => {
                const row = tableData[rowIdx] || Array(9).fill(0);
                const rowMorning = sumMorning(row);
                const rowAfternoon = sumAfternoon(row);
                const rowTotal = rowMorning + rowAfternoon;
                const inv = inventory[rowIdx];
                const isLowStock = inv && inv.stock < 500;
                return (
                  <tr key={rowIdx} className={`data-row ${rowIdx % 2 === 0 ? "row-even" : "row-odd"}`}>
                    <td className="row-label-cell">
                      <span className="row-en">{label.en}</span>
                      <span className="urdu row-ur">{label.ur}</span>
                      {isLowStock && <span className="low-stock-badge">LOW</span>}
                    </td>
                    {MORNING_SLOTS.map((_, ci) => (
                      <td key={ci} className="data-cell morning-cell">
                        <input
                          type="number"
                          className="cell-input"
                          value={row[ci] === 0 ? "" : row[ci]}
                          onChange={e => handleCellChange(rowIdx, ci, e.target.value)}
                          min="0"
                        />
                      </td>
                    ))}
                    <td className="total-cell morning-total">{rowMorning.toLocaleString()}</td>
                    {AFTERNOON_SLOTS.map((_, ci) => (
                      <td key={ci} className="data-cell afternoon-cell">
                        <input
                          type="number"
                          className="cell-input"
                          value={row[ci + 4] === 0 ? "" : row[ci + 4]}
                          onChange={e => handleCellChange(rowIdx, ci + 4, e.target.value)}
                          min="0"
                        />
                      </td>
                    ))}
                    <td className="total-cell afternoon-total">{rowAfternoon.toLocaleString()}</td>
                    <td className="grand-total-cell">{rowTotal.toLocaleString()}</td>
                  </tr>
                );
              })}
              {/* Column totals row */}
              <tr className="totals-row">
                <td className="totals-label">
                  <span>Column Total</span>
                  <span className="urdu" style={{ fontSize: 13 }}>کالم کل</span>
                </td>
                {morningColTotals.map((t, i) => (
                  <td key={i} className="col-total morning-col-total">{t.toLocaleString()}</td>
                ))}
                <td className="col-total morning-col-total font-bold">{grandMorning.toLocaleString()}</td>
                {afternoonColTotals.map((t, i) => (
                  <td key={i} className="col-total afternoon-col-total">{t.toLocaleString()}</td>
                ))}
                <td className="col-total afternoon-col-total font-bold">{grandAfternoon.toLocaleString()}</td>
                <td className="grand-total-cell grand-overall">{grandTotal.toLocaleString()}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Bottom Summary + Inventory */}
        <div className="bottom-section">
          {/* Summary Boxes */}
          <div className="summary-boxes">
            <div className="summary-box shift-1">
              <div className="summary-label">
                <span className="urdu">پہلا شفٹ</span>
                <span className="summary-en">First Shift</span>
              </div>
              <input
                type="number"
                className="summary-input no-print"
                value={firstShift}
                onChange={e => setFirstShift(Number(e.target.value))}
              />
              <div className="summary-value print-only">{firstShift.toLocaleString()}</div>
            </div>
            <div className="summary-box shift-2">
              <div className="summary-label">
                <span className="urdu">دوسری شفٹ</span>
                <span className="summary-en">Second Shift</span>
              </div>
              <input
                type="number"
                className="summary-input no-print"
                value={secondShift}
                onChange={e => setSecondShift(Number(e.target.value))}
              />
              <div className="summary-value print-only">{secondShift.toLocaleString()}</div>
            </div>
            <div className="summary-box bis-box">
              <div className="summary-label">
                <span>BIS</span>
                <span className="summary-en">9–2 Range</span>
              </div>
              <input
                type="number"
                className="summary-input no-print"
                value={bis}
                onChange={e => setBis(Number(e.target.value))}
              />
              <div className="summary-value print-only">{bis.toLocaleString()}</div>
            </div>
            <div className="summary-box grand-box">
              <div className="summary-label">
                <span className="urdu">کل</span>
                <span className="summary-en">Grand Total</span>
              </div>
              <div className="summary-big-value">{grandTotal.toLocaleString()}</div>
            </div>
          </div>

          {/* Inventory Sidebar */}
          <div className="inventory-panel">
            <div className="inventory-title">
              <span className="urdu">اسٹاک</span>
              <span>Inventory Status</span>
            </div>
            <div className="inventory-list">
              {inventory.map((item, idx) => {
                const used = sumRow(tableData[idx] || []);
                const remaining = Math.max(0, DEFAULT_INVENTORY[idx].stock - used);
                const pct = Math.min(100, (remaining / DEFAULT_INVENTORY[idx].stock) * 100);
                const isLow = pct < 20;
                const isCritical = remaining === 0;
                return (
                  <div key={item.id} className={`inv-item ${isLow ? "inv-low" : ""} ${isCritical ? "inv-critical" : ""}`}>
                    <div className="inv-header">
                      <span className="inv-name">{item.name}</span>
                      <span className={`inv-remaining ${isCritical ? "inv-critical-text" : isLow ? "inv-low-text" : ""}`}>
                        {remaining.toLocaleString()} / {DEFAULT_INVENTORY[idx].stock.toLocaleString()}
                      </span>
                    </div>
                    <div className="inv-bar-bg">
                      <div
                        className={`inv-bar-fill ${isCritical ? "inv-bar-critical" : isLow ? "inv-bar-low" : "inv-bar-ok"}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    {isLow && !isCritical && <span className="inv-warning">⚠️ Low Stock</span>}
                    {isCritical && <span className="inv-warning critical">🔴 Out of Stock</span>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="report-footer">
          <div className="urdu footer-urdu">آر پی پکنگ کمپنی — ڈیلی پروڈکشن رپورٹ</div>
          <div className="footer-en">RP Packing Co. · Printed: {new Date().toLocaleDateString()}</div>
        </div>
      </div>
    </div>
  );
}
