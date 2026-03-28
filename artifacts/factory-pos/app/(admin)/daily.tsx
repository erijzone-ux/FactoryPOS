import React, { useState, useCallback, useMemo } from "react";
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Platform,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Feather } from "@expo/vector-icons";
import Colors from "@/constants/colors";

const C = Colors.light;

// ── Data Definitions ────────────────────────────────────────────────────────

const TIME_SLOTS = ["08-09","09-10","10-11","11-12","13-14","14-15","15-16","16-17","17-18"];
const MORNING_COLS = [0,1,2,3];
const AFTERNOON_COLS = [4,5,6,7,8];

const ROW_LABELS = [
  { en: "Sugar Cone",   ur: "شوگر کون"  },
  { en: "Waffle Cone",  ur: "واپل کون"  },
  { en: "Cake Cone",    ur: "کیک کون"   },
  { en: "Waffle Bowl",  ur: "واپل باؤل" },
  { en: "Mini Cone",    ur: "منی کون"   },
  { en: "Party Pack",   ur: "پارٹی پیک" },
  { en: "Giant Waffle", ur: "جائنٹ واپل"},
];

const BASE_STOCKS = [5000, 3000, 8000, 2000, 4500, 600, 1200];

const DEFAULT_TABLE: number[][] = [
  [180,170,190,160,155,145,140,130,120],
  [90, 85, 95, 80, 75, 70, 65, 60, 55 ],
  [240,230,250,220,200,190,180,170,160],
  [50, 45, 55, 40, 38, 35, 32, 30, 28 ],
  [13000,12500,13200,12000,11800,11500,11000,10800,10500],
  [25, 22, 28, 20, 18, 16, 15, 14, 12 ],
  [40, 38, 42, 35, 33, 30, 28, 26, 24 ],
];

function todayStr() {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2,"0");
  const mm = String(d.getMonth()+1).padStart(2,"0");
  const yy = String(d.getFullYear()).slice(-2);
  return `${dd}/${mm}/${yy}`;
}

// ── Cell Width constants ────────────────────────────────────────────────────
const LABEL_W = 100;
const CELL_W  = 64;
const TOTAL_W = 76;

// ── Component ───────────────────────────────────────────────────────────────
export default function DailyReportScreen() {
  const insets = useSafeAreaInsets();
  const [reportDate, setReportDate] = useState("15/03/26");
  const [table, setTable] = useState<number[][]>(() => DEFAULT_TABLE.map(r => [...r]));
  const [firstShift, setFirstShift] = useState(420);
  const [secondShift, setSecondShift] = useState(13000);
  const [bis, setBis] = useState(335);
  const [loading, setLoading] = useState(false);

  // ── Derived totals
  const rowMorning = useMemo(() => table.map(r => MORNING_COLS.reduce((s,c) => s+r[c], 0)), [table]);
  const rowAfternoon = useMemo(() => table.map(r => AFTERNOON_COLS.reduce((s,c) => s+r[c], 0)), [table]);
  const rowTotal = useMemo(() => table.map((_,i) => rowMorning[i] + rowAfternoon[i]), [rowMorning, rowAfternoon]);
  const grandTotal = useMemo(() => rowTotal.reduce((s,v) => s+v, 0), [rowTotal]);
  const colTotals = useMemo(() => TIME_SLOTS.map((_,ci) => table.reduce((s,r) => s+r[ci],0)), [table]);

  // ── Cell edit
  const setCell = useCallback((ri: number, ci: number, val: string) => {
    const n = parseInt(val.replace(/[^0-9]/g,""),10);
    setTable(prev => {
      const next = prev.map(r => [...r]);
      next[ri][ci] = isNaN(n) ? 0 : n;
      return next;
    });
  }, []);

  // ── Inventory derived
  const inventory = useMemo(() => ROW_LABELS.map((_, i) => {
    const used = rowTotal[i];
    const rem = Math.max(0, BASE_STOCKS[i] - used);
    const pct = rem / BASE_STOCKS[i];
    return { used, rem, pct, isLow: pct < 0.2, isCritical: rem === 0 };
  }), [rowTotal]);

  // ── Save
  async function handleSave() {
    const key = `rp_daily_${reportDate.replace(/\//g,"-")}`;
    const payload = { date: reportDate, table, firstShift, secondShift, bis, grandTotal };
    await AsyncStorage.setItem(key, JSON.stringify(payload));
    Alert.alert("Saved ✓", `Report for ${reportDate} saved.`);
  }

  // ── Load
  async function handleLoad() {
    const allKeys = await AsyncStorage.getAllKeys();
    const reportKeys = allKeys.filter(k => k.startsWith("rp_daily_"));
    if (reportKeys.length === 0) { Alert.alert("No saved reports found."); return; }
    const dates = reportKeys.map(k => k.replace("rp_daily_","").replace(/-/g,"/"));
    Alert.alert("Load Report", "Select a date:", [
      ...dates.map(d => ({
        text: d,
        onPress: async () => {
          const raw = await AsyncStorage.getItem(`rp_daily_${d.replace(/\//g,"-")}`);
          if (!raw) return;
          const p = JSON.parse(raw);
          setReportDate(p.date || d);
          setTable(p.table || DEFAULT_TABLE);
          setFirstShift(p.firstShift ?? 420);
          setSecondShift(p.secondShift ?? 13000);
          setBis(p.bis ?? 335);
        },
      })),
      { text: "Cancel", style: "cancel" },
    ]);
  }

  // ── Export JSON
  async function handleExport() {
    setLoading(true);
    try {
      const payload = { date: reportDate, table, firstShift, secondShift, bis, grandTotal, exportedAt: new Date().toISOString() };
      const json = JSON.stringify(payload, null, 2);
      const fname = `rp_report_${reportDate.replace(/\//g,"-")}.json`;
      const path = FileSystem.documentDirectory + fname;
      await FileSystem.writeAsStringAsync(path, json, { encoding: FileSystem.EncodingType.UTF8 });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(path, { mimeType: "application/json", dialogTitle: "Export RP Report" });
      } else {
        Alert.alert("Exported", `Saved to: ${path}`);
      }
    } catch (e) {
      Alert.alert("Error", "Export failed.");
    }
    setLoading(false);
  }

  // ── Reset
  function handleReset() {
    Alert.alert("Reset", "Reset all data to defaults?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Reset", style: "destructive",
        onPress: () => {
          setTable(DEFAULT_TABLE.map(r => [...r]));
          setFirstShift(420); setSecondShift(13000); setBis(335);
          setReportDate("15/03/26");
        },
      },
    ]);
  }

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);
  const botPad = insets.bottom + (Platform.OS === "web" ? 34 : 0);

  return (
    <ScrollView style={sty.screen} contentContainerStyle={{ paddingTop: topPad, paddingBottom: botPad + 90 }}>
      {/* ── Header ── */}
      <View style={sty.header}>
        <View style={sty.headerLeft}>
          <Text style={sty.headerEn}>RP Packing</Text>
          <Text style={sty.headerEnSub}>Daily Report</Text>
          <View style={sty.dateRow}>
            <Text style={sty.dateLabel}>Date: </Text>
            <TextInput
              style={sty.dateInput}
              value={reportDate}
              onChangeText={setReportDate}
              placeholder="DD/MM/YY"
              placeholderTextColor="#93c5fd"
            />
          </View>
        </View>
        <View style={sty.headerLogo}>
          <Text style={sty.logoText}>RP</Text>
        </View>
        <View style={sty.headerRight}>
          <Text style={sty.headerUrdu}>آر پی پکنگ ڈیلی رپورٹ</Text>
          <Text style={sty.headerUrduSub}>روزانہ کی رپورٹ</Text>
        </View>
      </View>

      {/* ── Action Buttons ── */}
      <View style={sty.toolbar}>
        <ActionBtn icon="save" label="Save" color="#3b82f6" onPress={handleSave} />
        <ActionBtn icon="upload" label="Export" color="#10b981" onPress={handleExport} />
        <ActionBtn icon="download" label="Load" color="#8b5cf6" onPress={handleLoad} />
        <ActionBtn icon="refresh-cw" label="Reset" color="#ef4444" onPress={handleReset} />
      </View>
      {loading && <ActivityIndicator color={C.primary} style={{ marginBottom: 12 }} />}

      {/* ── Main Table ── */}
      <View style={sty.tableCard}>
        <Text style={sty.tableTitle}>Production Table — جدول</Text>

        {/* Column headers */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
            {/* Section headers */}
            <View style={sty.tRow}>
              <View style={[sty.tLabelCell, sty.tHeadBg]}>
                <Text style={sty.tHeadEn}>Product</Text>
                <Text style={sty.tHeadUr}>پروڈکٹ</Text>
              </View>
              <View style={[sty.tSectionHead, { width: CELL_W*4 }, sty.morningBg]}>
                <Text style={sty.tSectionUrdu}>صبح کا کام</Text>
                <Text style={sty.tSectionEn}>Morning Work</Text>
              </View>
              <View style={[sty.tTotalHead, sty.amTotalBg]}>
                <Text style={sty.tTotalUrdu}>صبح</Text>
                <Text style={sty.tSectionEn}>AM Total</Text>
              </View>
              <View style={[sty.tSectionHead, { width: CELL_W*5 }, sty.afternoonBg]}>
                <Text style={sty.tSectionUrdu}>دوپہر کا کام</Text>
                <Text style={sty.tSectionEn}>Afternoon Work</Text>
              </View>
              <View style={[sty.tTotalHead, sty.pmTotalBg]}>
                <Text style={sty.tTotalUrdu}>دوپہر</Text>
                <Text style={sty.tSectionEn}>PM Total</Text>
              </View>
              <View style={[sty.tTotalHead, sty.grandBg]}>
                <Text style={sty.tTotalUrdu}>کل</Text>
                <Text style={sty.tSectionEn}>Total</Text>
              </View>
            </View>

            {/* Time slot row */}
            <View style={sty.tRow}>
              <View style={[sty.tLabelCell, sty.tHeadBg]}/>
              {TIME_SLOTS.slice(0,4).map(s => (
                <View key={s} style={[sty.tTimeCell, sty.morningBg]}>
                  <Text style={sty.tTimeText}>{s}</Text>
                </View>
              ))}
              <View style={[sty.tTotalHead, sty.amTotalBg]}/>
              {TIME_SLOTS.slice(4).map(s => (
                <View key={s} style={[sty.tTimeCell, sty.afternoonBg]}>
                  <Text style={sty.tTimeText}>{s}</Text>
                </View>
              ))}
              <View style={[sty.tTotalHead, sty.pmTotalBg]}/>
              <View style={[sty.tTotalHead, sty.grandBg]}/>
            </View>

            {/* Data rows */}
            {ROW_LABELS.map((label, ri) => (
              <View key={ri} style={[sty.tRow, ri % 2 === 0 ? sty.rowEven : sty.rowOdd]}>
                <View style={sty.tLabelCell}>
                  <Text style={sty.rowEn}>{label.en}</Text>
                  <Text style={sty.rowUr}>{label.ur}</Text>
                </View>
                {MORNING_COLS.map(ci => (
                  <View key={ci} style={[sty.tDataCell, sty.morningCell]}>
                    <TextInput
                      style={sty.cellInput}
                      value={table[ri][ci] === 0 ? "" : String(table[ri][ci])}
                      onChangeText={v => setCell(ri, ci, v)}
                      keyboardType="numeric"
                      selectTextOnFocus
                    />
                  </View>
                ))}
                <View style={[sty.tTotalCell, sty.amTotalBg]}>
                  <Text style={sty.amTotalText}>{rowMorning[ri].toLocaleString()}</Text>
                </View>
                {AFTERNOON_COLS.map(ci => (
                  <View key={ci} style={[sty.tDataCell, sty.afternoonCell]}>
                    <TextInput
                      style={sty.cellInput}
                      value={table[ri][ci] === 0 ? "" : String(table[ri][ci])}
                      onChangeText={v => setCell(ri, ci, v)}
                      keyboardType="numeric"
                      selectTextOnFocus
                    />
                  </View>
                ))}
                <View style={[sty.tTotalCell, sty.pmTotalBg]}>
                  <Text style={sty.pmTotalText}>{rowAfternoon[ri].toLocaleString()}</Text>
                </View>
                <View style={[sty.tTotalCell, sty.grandBg]}>
                  <Text style={sty.grandText}>{rowTotal[ri].toLocaleString()}</Text>
                </View>
              </View>
            ))}

            {/* Column totals row */}
            <View style={[sty.tRow, sty.colTotalRow]}>
              <View style={sty.tLabelCell}>
                <Text style={sty.colTotalLabel}>Column Total</Text>
                <Text style={sty.colTotalUrdu}>کالم کل</Text>
              </View>
              {colTotals.slice(0,4).map((t,i) => (
                <View key={i} style={[sty.tDataCell, sty.morningTotalCell]}>
                  <Text style={sty.colTotalNum}>{t.toLocaleString()}</Text>
                </View>
              ))}
              <View style={[sty.tTotalCell, sty.amTotalBg]}>
                <Text style={[sty.amTotalText,{fontFamily:"Inter_700Bold"}]}>
                  {colTotals.slice(0,4).reduce((a,b)=>a+b,0).toLocaleString()}
                </Text>
              </View>
              {colTotals.slice(4).map((t,i) => (
                <View key={i} style={[sty.tDataCell, sty.afternoonTotalCell]}>
                  <Text style={sty.colTotalNum}>{t.toLocaleString()}</Text>
                </View>
              ))}
              <View style={[sty.tTotalCell, sty.pmTotalBg]}>
                <Text style={[sty.pmTotalText,{fontFamily:"Inter_700Bold"}]}>
                  {colTotals.slice(4).reduce((a,b)=>a+b,0).toLocaleString()}
                </Text>
              </View>
              <View style={[sty.tTotalCell, { backgroundColor:"#be185d" }]}>
                <Text style={[sty.grandText,{color:"white"}]}>{grandTotal.toLocaleString()}</Text>
              </View>
            </View>
          </View>
        </ScrollView>
      </View>

      {/* ── Summary Boxes ── */}
      <Text style={sty.sectionTitle}>خلاصہ — Summary</Text>
      <View style={sty.summaryRow}>
        <SummaryBox
          urdu="پہلا شفٹ"
          en="First Shift"
          value={firstShift}
          onChange={setFirstShift}
          accent="#3b82f6"
        />
        <SummaryBox
          urdu="دوسری شفٹ"
          en="Second Shift"
          value={secondShift}
          onChange={setSecondShift}
          accent="#10b981"
        />
        <SummaryBox
          urdu="BIS"
          en="9–2 Range"
          value={bis}
          onChange={setBis}
          accent="#f59e0b"
        />
        <View style={[sty.summaryBox, { borderColor:"#be185d", flex: 1 }]}>
          <Text style={sty.summaryUrdu}>کل</Text>
          <Text style={sty.summaryEn}>Grand Total</Text>
          <Text style={[sty.summaryBigValue,{color:"#be185d"}]}>{grandTotal.toLocaleString()}</Text>
        </View>
      </View>

      {/* ── Inventory ── */}
      <Text style={sty.sectionTitle}>اسٹاک — Inventory Status</Text>
      <View style={sty.invCard}>
        {inventory.map((inv, i) => (
          <View key={i} style={[sty.invRow, inv.isCritical ? sty.invCritical : inv.isLow ? sty.invLow : null]}>
            <View style={sty.invInfo}>
              <Text style={sty.invName}>{ROW_LABELS[i].en}</Text>
              <Text style={[sty.invUrdu]}>{ROW_LABELS[i].ur}</Text>
              <Text style={[sty.invStock, inv.isCritical ? sty.invCriticalText : inv.isLow ? sty.invLowText : null]}>
                {inv.rem.toLocaleString()} / {BASE_STOCKS[i].toLocaleString()} remaining
              </Text>
            </View>
            <View style={sty.invBarWrap}>
              <View style={sty.invBarBg}>
                <View style={[
                  sty.invBarFill,
                  { width: `${Math.round(inv.pct * 100)}%` as any },
                  inv.isCritical ? sty.barCritical : inv.isLow ? sty.barLow : sty.barOk,
                ]} />
              </View>
              {inv.isLow && !inv.isCritical && <Text style={sty.invWarning}>⚠️ Low Stock</Text>}
              {inv.isCritical && <Text style={[sty.invWarning,{color:"#dc2626"}]}>🔴 Out of Stock</Text>}
            </View>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

// ── Sub-components ──────────────────────────────────────────────────────────

function ActionBtn({ icon, label, color, onPress }: { icon: string; label: string; color: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={[sty.actionBtn, { backgroundColor: color }]} onPress={onPress} activeOpacity={0.8}>
      <Feather name={icon as any} size={14} color="white" />
      <Text style={sty.actionBtnText}>{label}</Text>
    </TouchableOpacity>
  );
}

function SummaryBox({ urdu, en, value, onChange, accent }: { urdu: string; en: string; value: number; onChange: (v: number) => void; accent: string }) {
  return (
    <View style={[sty.summaryBox, { borderColor: accent }]}>
      <Text style={sty.summaryUrdu}>{urdu}</Text>
      <Text style={sty.summaryEn}>{en}</Text>
      <TextInput
        style={[sty.summaryInput, { borderColor: accent }]}
        value={String(value)}
        onChangeText={v => { const n = parseInt(v.replace(/[^0-9]/g,""),10); onChange(isNaN(n)?0:n); }}
        keyboardType="numeric"
        selectTextOnFocus
      />
    </View>
  );
}

// ── Styles ──────────────────────────────────────────────────────────────────
const sty = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#eef2f7" },

  // Header
  header: {
    backgroundColor: "#1e40af",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 8,
  },
  headerLeft: { flex: 1 },
  headerEn: { fontSize: 18, fontFamily: "Inter_700Bold", color: "#fbbf24" },
  headerEnSub: { fontSize: 11, color: "#bfdbfe", fontFamily: "Inter_400Regular", marginBottom: 6 },
  dateRow: { flexDirection: "row", alignItems: "center" },
  dateLabel: { fontSize: 12, color: "#93c5fd", fontFamily: "Inter_400Regular" },
  dateInput: {
    color: "white", fontFamily: "Inter_700Bold", fontSize: 13,
    borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.4)",
    paddingBottom: 2, minWidth: 80,
  },
  headerLogo: {
    width: 52, height: 52, borderRadius: 26,
    backgroundColor: "rgba(255,255,255,0.15)",
    borderWidth: 2, borderColor: "rgba(255,255,255,0.4)",
    alignItems: "center", justifyContent: "center",
  },
  logoText: { fontSize: 18, fontFamily: "Inter_700Bold", color: "white" },
  headerRight: { flex: 1, alignItems: "flex-end" },
  headerUrdu: {
    fontSize: 15, color: "#fbbf24",
    fontFamily: "NotoNastaliqUrdu_700Bold",
    writingDirection: "rtl", textAlign: "right",
  },
  headerUrduSub: {
    fontSize: 12, color: "#bfdbfe",
    fontFamily: "NotoNastaliqUrdu_400Regular",
    writingDirection: "rtl", textAlign: "right",
  },

  // Toolbar
  toolbar: { flexDirection: "row", gap: 8, paddingHorizontal: 12, paddingVertical: 10, flexWrap: "wrap" },
  actionBtn: {
    flexDirection: "row", alignItems: "center", gap: 5,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8,
  },
  actionBtnText: { color: "white", fontFamily: "Inter_600SemiBold", fontSize: 12 },

  // Table
  tableCard: {
    backgroundColor: "white",
    marginHorizontal: 12, marginBottom: 16,
    borderRadius: 14,
    overflow: "hidden",
    shadowColor: "#000", shadowOffset: { width:0, height:2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  tableTitle: {
    fontFamily: "Inter_700Bold", fontSize: 13, color: C.text,
    paddingHorizontal: 14, paddingTop: 12, paddingBottom: 8,
    borderBottomWidth: 1, borderBottomColor: C.border,
  },
  tRow: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#e2e8f0" },
  tHeadBg: { backgroundColor: "#1e293b" },
  morningBg: { backgroundColor: "#1d4ed8" },
  afternoonBg: { backgroundColor: "#0f766e" },
  amTotalBg: { backgroundColor: "#4338ca" },
  pmTotalBg: { backgroundColor: "#0f766e" },
  grandBg: { backgroundColor: "#be185d" },

  tLabelCell: {
    width: LABEL_W, paddingHorizontal: 6, paddingVertical: 5,
    justifyContent: "center",
  },
  tHeadEn: { fontFamily: "Inter_600SemiBold", fontSize: 10, color: "white" },
  tHeadUr: {
    fontFamily: "NotoNastaliqUrdu_400Regular", fontSize: 11, color: "#94a3b8",
    writingDirection: "rtl", textAlign: "right",
  },

  tSectionHead: {
    justifyContent: "center", alignItems: "center",
    paddingVertical: 5, borderRightWidth: 1, borderRightColor: "rgba(255,255,255,0.2)",
  },
  tSectionUrdu: {
    fontFamily: "NotoNastaliqUrdu_700Bold", fontSize: 13, color: "white",
    writingDirection: "rtl", textAlign: "center",
  },
  tSectionEn: { fontFamily: "Inter_400Regular", fontSize: 9, color: "rgba(255,255,255,0.75)", textAlign: "center" },

  tTotalHead: {
    width: TOTAL_W, justifyContent: "center", alignItems: "center",
    paddingVertical: 5, borderRightWidth: 1, borderRightColor: "rgba(255,255,255,0.2)",
  },
  tTotalUrdu: {
    fontFamily: "NotoNastaliqUrdu_700Bold", fontSize: 13, color: "white",
    writingDirection: "rtl", textAlign: "center",
  },

  tTimeCell: {
    width: CELL_W, alignItems: "center", justifyContent: "center",
    paddingVertical: 4, borderRightWidth: 1, borderRightColor: "rgba(255,255,255,0.15)",
  },
  tTimeText: { fontFamily: "Inter_500Medium", fontSize: 10, color: "#93c5fd" },

  tDataCell: {
    width: CELL_W, borderRightWidth: 1, borderRightColor: "#e2e8f0",
    justifyContent: "center", alignItems: "center",
  },
  morningCell: { backgroundColor: "#eff6ff" },
  afternoonCell: { backgroundColor: "#f0fdfa" },

  cellInput: {
    width: "90%", textAlign: "center",
    fontFamily: "Inter_600SemiBold", fontSize: 12, color: "#1e293b",
    paddingVertical: 5,
  },

  tTotalCell: {
    width: TOTAL_W, alignItems: "center", justifyContent: "center",
    paddingVertical: 5, borderRightWidth: 1, borderRightColor: "rgba(255,255,255,0.2)",
  },
  amTotalText: { fontFamily: "Inter_600SemiBold", fontSize: 12, color: "#c7d2fe" },
  pmTotalText: { fontFamily: "Inter_600SemiBold", fontSize: 12, color: "#99f6e4" },
  grandText: { fontFamily: "Inter_700Bold", fontSize: 13, color: "#fbcfe8" },

  rowEven: { backgroundColor: "#f8faff" },
  rowOdd: { backgroundColor: "#ffffff" },
  rowEn: { fontFamily: "Inter_600SemiBold", fontSize: 10, color: "#1e293b" },
  rowUr: {
    fontFamily: "NotoNastaliqUrdu_400Regular", fontSize: 11, color: "#475569",
    writingDirection: "rtl", textAlign: "right",
  },

  colTotalRow: { backgroundColor: "#f1f5f9", borderTopWidth: 2, borderTopColor: "#94a3b8" },
  colTotalLabel: { fontFamily: "Inter_600SemiBold", fontSize: 10, color: C.text },
  colTotalUrdu: {
    fontFamily: "NotoNastaliqUrdu_400Regular", fontSize: 10, color: C.textSecondary,
    writingDirection: "rtl", textAlign: "right",
  },
  morningTotalCell: { backgroundColor: "#dbeafe" },
  afternoonTotalCell: { backgroundColor: "#ccfbf1" },
  colTotalNum: { fontFamily: "Inter_700Bold", fontSize: 11, color: "#1e293b", textAlign: "center" },

  // Section title
  sectionTitle: {
    fontFamily: "Inter_700Bold", fontSize: 15, color: C.text,
    marginHorizontal: 12, marginTop: 4, marginBottom: 10,
  },

  // Summary
  summaryRow: { flexDirection: "row", flexWrap: "wrap", gap: 10, paddingHorizontal: 12, marginBottom: 16 },
  summaryBox: {
    flex: 1, minWidth: 120, backgroundColor: "white",
    borderRadius: 12, padding: 12, borderWidth: 2,
    shadowColor: "#000", shadowOffset: {width:0, height:2}, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2,
  },
  summaryUrdu: {
    fontFamily: "NotoNastaliqUrdu_700Bold", fontSize: 15, color: "#1e293b",
    writingDirection: "rtl", textAlign: "right", lineHeight: 28,
  },
  summaryEn: { fontFamily: "Inter_400Regular", fontSize: 10, color: "#64748b", marginBottom: 6 },
  summaryInput: {
    borderWidth: 2, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10,
    fontFamily: "Inter_700Bold", fontSize: 18, color: "#1e293b",
    textAlign: "center", backgroundColor: "#f8fafc",
  },
  summaryBigValue: { fontFamily: "Inter_700Bold", fontSize: 24, textAlign: "center" },

  // Inventory
  invCard: {
    backgroundColor: "white", marginHorizontal: 12, marginBottom: 20,
    borderRadius: 14, padding: 14,
    shadowColor: "#000", shadowOffset: {width:0, height:2}, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2,
  },
  invRow: {
    flexDirection: "row", paddingVertical: 8,
    borderBottomWidth: 1, borderBottomColor: "#f1f5f9",
    borderRadius: 8, paddingHorizontal: 6, gap: 12,
  },
  invLow: { backgroundColor: "#fffbeb" },
  invCritical: { backgroundColor: "#fff1f2" },
  invInfo: { width: 130 },
  invName: { fontFamily: "Inter_600SemiBold", fontSize: 12, color: "#1e293b" },
  invUrdu: {
    fontFamily: "NotoNastaliqUrdu_400Regular", fontSize: 11, color: "#475569",
    writingDirection: "rtl", textAlign: "right", lineHeight: 22,
  },
  invStock: { fontFamily: "Inter_400Regular", fontSize: 10, color: "#64748b" },
  invLowText: { color: "#d97706" },
  invCriticalText: { color: "#dc2626" },
  invBarWrap: { flex: 1, justifyContent: "center", gap: 3 },
  invBarBg: { height: 8, backgroundColor: "#e2e8f0", borderRadius: 4, overflow: "hidden" },
  invBarFill: { height: "100%", borderRadius: 4 },
  barOk: { backgroundColor: "#10b981" },
  barLow: { backgroundColor: "#f59e0b" },
  barCritical: { backgroundColor: "#ef4444" },
  invWarning: { fontFamily: "Inter_600SemiBold", fontSize: 10, color: "#d97706" },
});
