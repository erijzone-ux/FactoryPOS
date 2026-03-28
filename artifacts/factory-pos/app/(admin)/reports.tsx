import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import Colors from "@/constants/colors";

const C = Colors.light;

type Tab = "sales" | "production";

export default function ReportsScreen() {
  const insets = useSafeAreaInsets();
  const { token } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>("sales");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const domain = process.env.EXPO_PUBLIC_DOMAIN;

  const buildQuery = (base: string) => {
    const params = new URLSearchParams();
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    const q = params.toString();
    return `https://${domain}${base}${q ? `?${q}` : ""}`;
  };

  const { data: sales = [], isLoading: salesLoading, refetch: refetchSales } = useQuery({
    queryKey: ["sales", startDate, endDate],
    queryFn: async () => {
      const res = await fetch(buildQuery("/api/sales"), { headers: { Authorization: `Bearer ${token}` } });
      return res.json();
    },
  });

  const { data: production = [], isLoading: prodLoading, refetch: refetchProd } = useQuery({
    queryKey: ["production", startDate, endDate],
    queryFn: async () => {
      const res = await fetch(buildQuery("/api/production"), { headers: { Authorization: `Bearer ${token}` } });
      return res.json();
    },
  });

  const exportCSV = () => {
    const data = activeTab === "sales" ? sales : production;
    if (data.length === 0) {
      Alert.alert("No Data", "No data available to export.");
      return;
    }
    const keys = Object.keys(data[0]).filter((k) => k !== "items");
    const header = keys.join(",");
    const rows = data.map((row: any) => keys.map((k) => `"${String(row[k]).replace(/"/g, '""')}"`).join(","));
    const csv = [header, ...rows].join("\n");
    Alert.alert("CSV Export", `${csv.substring(0, 200)}...\n\n(${data.length} rows exported)`);
  };

  const totalSales = sales.reduce((sum: number, s: any) => sum + (s.totalAmount || 0), 0);
  const totalProd = production.reduce((sum: number, p: any) => sum + (p.quantity || 0), 0);

  const topPadding = insets.top + (Platform.OS === "web" ? 67 : 0);
  const bottomPadding = insets.bottom + (Platform.OS === "web" ? 34 : 0);

  return (
    <View style={[styles.container, { paddingTop: topPadding }]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Reports</Text>
        <TouchableOpacity style={styles.exportBtn} onPress={exportCSV}>
          <Feather name="download" size={18} color={C.primary} />
          <Text style={styles.exportBtnText}>Export CSV</Text>
        </TouchableOpacity>
      </View>

      {/* Date Filters */}
      <View style={styles.dateRow}>
        <View style={styles.dateField}>
          <Text style={styles.dateLabel}>From</Text>
          <TextInput
            style={styles.dateInput}
            value={startDate}
            onChangeText={setStartDate}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={C.textMuted}
          />
        </View>
        <Feather name="arrow-right" size={16} color={C.textMuted} />
        <View style={styles.dateField}>
          <Text style={styles.dateLabel}>To</Text>
          <TextInput
            style={styles.dateInput}
            value={endDate}
            onChangeText={setEndDate}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={C.textMuted}
          />
        </View>
        <TouchableOpacity
          style={styles.filterBtn}
          onPress={() => {
            refetchSales();
            refetchProd();
          }}
        >
          <Feather name="filter" size={16} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* Tabs */}
      <View style={styles.tabs}>
        {(["sales", "production"] as Tab[]).map((tab) => (
          <TouchableOpacity
            key={tab}
            style={[styles.tab, activeTab === tab && styles.tabActive]}
            onPress={() => setActiveTab(tab)}
          >
            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Summary */}
      {activeTab === "sales" ? (
        <View style={styles.summaryBar}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>Total Revenue</Text>
            <Text style={styles.summaryValue}>${totalSales.toFixed(2)}</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>Transactions</Text>
            <Text style={styles.summaryValue}>{sales.length}</Text>
          </View>
        </View>
      ) : (
        <View style={styles.summaryBar}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>Total Produced</Text>
            <Text style={styles.summaryValue}>{totalProd} units</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>Entries</Text>
            <Text style={styles.summaryValue}>{production.length}</Text>
          </View>
        </View>
      )}

      {/* List */}
      {activeTab === "sales" ? (
        salesLoading ? (
          <ActivityIndicator color={C.primary} style={{ marginTop: 40 }} />
        ) : (
          <FlatList
            data={sales}
            keyExtractor={(item: any) => String(item.id)}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottomPadding + 90, gap: 10 }}
            ListEmptyComponent={<View style={styles.empty}><Feather name="shopping-cart" size={40} color={C.textMuted} /><Text style={styles.emptyText}>No sales in this range</Text></View>}
            renderItem={({ item }: { item: any }) => (
              <View style={styles.saleCard}>
                <View style={styles.saleLeft}>
                  <Text style={styles.saleNumber}>{item.saleNumber}</Text>
                  <Text style={styles.saleMeta}>{item.staffName} · {new Date(item.createdAt).toLocaleDateString()}</Text>
                  <Text style={styles.saleItems}>{item.items?.length || 0} items</Text>
                </View>
                <Text style={styles.saleAmount}>${item.totalAmount?.toFixed(2)}</Text>
              </View>
            )}
          />
        )
      ) : prodLoading ? (
        <ActivityIndicator color={C.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={production}
          keyExtractor={(item: any) => String(item.id)}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottomPadding + 90, gap: 10 }}
          ListEmptyComponent={<View style={styles.empty}><Feather name="package" size={40} color={C.textMuted} /><Text style={styles.emptyText}>No production in this range</Text></View>}
          renderItem={({ item }: { item: any }) => (
            <View style={styles.saleCard}>
              <View style={styles.saleLeft}>
                <Text style={styles.saleNumber}>{item.productName}</Text>
                <Text style={styles.saleMeta}>{item.date}</Text>
                {item.notes ? <Text style={styles.saleItems}>{item.notes}</Text> : null}
              </View>
              <View style={styles.prodQtyBox}>
                <Text style={styles.prodQty}>{item.quantity}</Text>
                <Text style={styles.prodUnit}>units</Text>
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.background },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20, paddingVertical: 16 },
  title: { fontSize: 24, fontFamily: "Inter_700Bold", color: C.text },
  exportBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: C.primary + "15", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  exportBtnText: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: C.primary },
  dateRow: { flexDirection: "row", alignItems: "flex-end", paddingHorizontal: 16, gap: 8, marginBottom: 16 },
  dateField: { flex: 1, gap: 4 },
  dateLabel: { fontSize: 11, fontFamily: "Inter_600SemiBold", color: C.textMuted, textTransform: "uppercase" },
  dateInput: { backgroundColor: C.card, borderRadius: 10, borderWidth: 1, borderColor: C.border, paddingHorizontal: 10, height: 42, fontSize: 13, fontFamily: "Inter_400Regular", color: C.text },
  filterBtn: { width: 42, height: 42, borderRadius: 10, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" },
  tabs: { flexDirection: "row", marginHorizontal: 16, backgroundColor: C.surfaceSecondary, borderRadius: 12, padding: 4, marginBottom: 12 },
  tab: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: "center" },
  tabActive: { backgroundColor: C.card, shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 2 },
  tabText: { fontSize: 14, fontFamily: "Inter_500Medium", color: C.textSecondary },
  tabTextActive: { color: C.text, fontFamily: "Inter_700Bold" },
  summaryBar: { flexDirection: "row", marginHorizontal: 16, backgroundColor: C.card, borderRadius: 14, padding: 16, marginBottom: 12, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
  summaryItem: { flex: 1, alignItems: "center", gap: 2 },
  summaryLabel: { fontSize: 12, fontFamily: "Inter_400Regular", color: C.textSecondary },
  summaryValue: { fontSize: 20, fontFamily: "Inter_700Bold", color: C.text },
  summaryDivider: { width: 1, backgroundColor: C.border },
  empty: { alignItems: "center", paddingTop: 60, gap: 12 },
  emptyText: { fontSize: 15, fontFamily: "Inter_400Regular", color: C.textMuted },
  saleCard: { backgroundColor: C.card, borderRadius: 14, padding: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between", shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
  saleLeft: { gap: 2 },
  saleNumber: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: C.text },
  saleMeta: { fontSize: 12, fontFamily: "Inter_400Regular", color: C.textSecondary },
  saleItems: { fontSize: 12, fontFamily: "Inter_400Regular", color: C.textMuted },
  saleAmount: { fontSize: 20, fontFamily: "Inter_700Bold", color: C.success },
  prodQtyBox: { alignItems: "center" },
  prodQty: { fontSize: 22, fontFamily: "Inter_700Bold", color: C.warning },
  prodUnit: { fontSize: 11, fontFamily: "Inter_400Regular", color: C.textMuted },
});
