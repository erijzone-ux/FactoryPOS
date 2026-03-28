import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Modal,
  Platform,
  ScrollView,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import Colors from "@/constants/colors";

const C = Colors.light;

interface ProductionEntry {
  id: number;
  productId: number;
  productName: string;
  quantity: number;
  notes?: string;
  date: string;
  createdAt: string;
}

interface Product {
  id: number;
  name: string;
  unit: string;
}

export default function ProductionScreen() {
  const insets = useSafeAreaInsets();
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [quantity, setQuantity] = useState("");
  const [notes, setNotes] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);

  const domain = process.env.EXPO_PUBLIC_DOMAIN;

  const { data: entries = [], isLoading, refetch } = useQuery<ProductionEntry[]>({
    queryKey: ["production"],
    queryFn: async () => {
      const res = await fetch(`https://${domain}/api/production`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.json();
    },
  });

  const { data: products = [] } = useQuery<Product[]>({
    queryKey: ["products"],
    queryFn: async () => {
      const res = await fetch(`https://${domain}/api/products`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.json();
    },
  });

  const addMutation = useMutation({
    mutationFn: async () => {
      if (!selectedProductId || !quantity || !date) throw new Error("Fill in all required fields");
      const res = await fetch(`https://${domain}/api/production`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ productId: selectedProductId, quantity: parseInt(quantity), notes, date }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message);
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["production"] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      setModalVisible(false);
      setSelectedProductId(null);
      setQuantity("");
      setNotes("");
    },
    onError: (err: Error) => Alert.alert("Error", err.message),
  });

  const topPadding = insets.top + (Platform.OS === "web" ? 67 : 0);
  const bottomPadding = insets.bottom + (Platform.OS === "web" ? 34 : 0);

  return (
    <View style={[styles.container, { paddingTop: topPadding }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Production</Text>
        <TouchableOpacity style={styles.addButton} onPress={() => setModalVisible(true)}>
          <Feather name="plus" size={20} color="#fff" />
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <ActivityIndicator color={C.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={entries}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottomPadding + 90, gap: 10 }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Feather name="settings" size={40} color={C.textMuted} />
              <Text style={styles.emptyText}>No production entries yet</Text>
              <Text style={styles.emptySubText}>Tap + to log production</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.entryCard}>
              <View style={[styles.entryIconBg, { backgroundColor: C.warning + "20" }]}>
                <Feather name="package" size={20} color={C.warning} />
              </View>
              <View style={styles.entryInfo}>
                <Text style={styles.entryProduct}>{item.productName}</Text>
                <Text style={styles.entryDate}>{item.date}</Text>
                {item.notes ? <Text style={styles.entryNotes}>{item.notes}</Text> : null}
              </View>
              <View style={styles.entryQuantityBox}>
                <Text style={styles.entryQuantity}>{item.quantity}</Text>
                <Text style={styles.entryUnit}>units</Text>
              </View>
            </View>
          )}
        />
      )}

      {/* Add Modal */}
      <Modal visible={modalVisible} animationType="slide" transparent presentationStyle="pageSheet">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Log Production</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Feather name="x" size={24} color={C.text} />
              </TouchableOpacity>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 16, paddingBottom: 30 }}>
              {/* Product Picker */}
              <View style={styles.formField}>
                <Text style={styles.formLabel}>Product</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    {products.map((p) => (
                      <TouchableOpacity
                        key={p.id}
                        style={[styles.productChip, selectedProductId === p.id && styles.productChipSelected]}
                        onPress={() => setSelectedProductId(p.id)}
                      >
                        <Text style={[styles.productChipText, selectedProductId === p.id && { color: "#fff" }]}>
                          {p.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </ScrollView>
              </View>

              <View style={styles.formField}>
                <Text style={styles.formLabel}>Date</Text>
                <TextInput
                  style={styles.formInput}
                  value={date}
                  onChangeText={setDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={C.textMuted}
                />
              </View>

              <View style={styles.formField}>
                <Text style={styles.formLabel}>Quantity Produced</Text>
                <TextInput
                  style={styles.formInput}
                  value={quantity}
                  onChangeText={setQuantity}
                  keyboardType="number-pad"
                  placeholder="0"
                  placeholderTextColor={C.textMuted}
                />
              </View>

              <View style={styles.formField}>
                <Text style={styles.formLabel}>Notes (optional)</Text>
                <TextInput
                  style={[styles.formInput, { height: 80, textAlignVertical: "top", paddingTop: 12 }]}
                  value={notes}
                  onChangeText={setNotes}
                  multiline
                  placeholder="Any notes about this production run..."
                  placeholderTextColor={C.textMuted}
                />
              </View>

              <TouchableOpacity
                style={[styles.saveButton, addMutation.isPending && { opacity: 0.7 }]}
                onPress={() => addMutation.mutate()}
                disabled={addMutation.isPending}
              >
                {addMutation.isPending ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.saveButtonText}>Log Production</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.background },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20, paddingVertical: 16 },
  title: { fontSize: 24, fontFamily: "Inter_700Bold", color: C.text },
  addButton: { width: 44, height: 44, borderRadius: 12, backgroundColor: C.warning, alignItems: "center", justifyContent: "center" },
  empty: { alignItems: "center", paddingTop: 60, gap: 8 },
  emptyText: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: C.textMuted },
  emptySubText: { fontSize: 14, fontFamily: "Inter_400Regular", color: C.textMuted },
  entryCard: {
    backgroundColor: C.card,
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  entryIconBg: { width: 48, height: 48, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  entryInfo: { flex: 1, gap: 2 },
  entryProduct: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: C.text },
  entryDate: { fontSize: 12, fontFamily: "Inter_400Regular", color: C.textSecondary },
  entryNotes: { fontSize: 12, fontFamily: "Inter_400Regular", color: C.textMuted, fontStyle: "italic" },
  entryQuantityBox: { alignItems: "center" },
  entryQuantity: { fontSize: 22, fontFamily: "Inter_700Bold", color: C.warning },
  entryUnit: { fontSize: 11, fontFamily: "Inter_400Regular", color: C.textMuted },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
  modalContainer: { backgroundColor: C.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: "85%" },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 20 },
  modalTitle: { fontSize: 20, fontFamily: "Inter_700Bold", color: C.text },
  formField: { gap: 8 },
  formLabel: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: C.textSecondary },
  formInput: {
    backgroundColor: C.surfaceSecondary,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 14,
    height: 50,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: C.text,
  },
  productChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: C.surfaceSecondary,
    borderWidth: 1,
    borderColor: C.border,
  },
  productChipSelected: { backgroundColor: C.primary, borderColor: C.primary },
  productChipText: { fontSize: 13, fontFamily: "Inter_500Medium", color: C.text },
  saveButton: { backgroundColor: C.warning, borderRadius: 12, height: 56, alignItems: "center", justifyContent: "center", marginTop: 8 },
  saveButtonText: { fontSize: 16, fontFamily: "Inter_700Bold", color: "#fff" },
});
