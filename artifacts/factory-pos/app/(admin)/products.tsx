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
  ScrollView,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import Colors from "@/constants/colors";

const C = Colors.light;

interface Product {
  id: number;
  name: string;
  price: number;
  unit: string;
  stock: number;
  lowStockThreshold: number;
  category: string;
}

const emptyProduct = { name: "", price: "", unit: "dozen", stock: "", lowStockThreshold: "10", category: "cones" };

export default function ProductsScreen() {
  const insets = useSafeAreaInsets();
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [modalVisible, setModalVisible] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState(emptyProduct);

  const domain = process.env.EXPO_PUBLIC_DOMAIN;

  const { data: products = [], isLoading, refetch } = useQuery<Product[]>({
    queryKey: ["products"],
    queryFn: async () => {
      const res = await fetch(`https://${domain}/api/products`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.json();
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (data: typeof emptyProduct) => {
      const url = editingProduct
        ? `https://${domain}/api/products/${editingProduct.id}`
        : `https://${domain}/api/products`;
      const res = await fetch(url, {
        method: editingProduct ? "PUT" : "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name: data.name,
          price: parseFloat(data.price),
          unit: data.unit,
          stock: parseInt(data.stock),
          lowStockThreshold: parseInt(data.lowStockThreshold),
          category: data.category,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || "Failed to save product");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
      setModalVisible(false);
      setEditingProduct(null);
      setForm(emptyProduct);
    },
    onError: (err: Error) => Alert.alert("Error", err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await fetch(`https://${domain}/api/products/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["products"] }),
  });

  const filtered = products.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase())
  );

  const openEdit = (p: Product) => {
    setEditingProduct(p);
    setForm({ name: p.name, price: String(p.price), unit: p.unit, stock: String(p.stock), lowStockThreshold: String(p.lowStockThreshold), category: p.category });
    setModalVisible(true);
  };

  const openCreate = () => {
    setEditingProduct(null);
    setForm(emptyProduct);
    setModalVisible(true);
  };

  const handleDelete = (p: Product) => {
    Alert.alert("Delete Product", `Delete "${p.name}"?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => deleteMutation.mutate(p.id) },
    ]);
  };

  const topPadding = insets.top + (Platform.OS === "web" ? 67 : 0);
  const bottomPadding = insets.bottom + (Platform.OS === "web" ? 34 : 0);

  return (
    <View style={[styles.container, { paddingTop: topPadding }]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Products</Text>
        <TouchableOpacity style={styles.addButton} onPress={openCreate}>
          <Feather name="plus" size={20} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* Search */}
      <View style={styles.searchWrapper}>
        <Feather name="search" size={16} color={C.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search products..."
          placeholderTextColor={C.textMuted}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {/* List */}
      {isLoading ? (
        <ActivityIndicator color={C.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottomPadding + 90, gap: 10 }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Feather name="box" size={40} color={C.textMuted} />
              <Text style={styles.emptyText}>No products found</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.productCard}>
              <View style={styles.productLeft}>
                <View style={styles.productIconBg}>
                  <Feather name="box" size={18} color={C.primary} />
                </View>
                <View style={styles.productInfo}>
                  <Text style={styles.productName}>{item.name}</Text>
                  <Text style={styles.productMeta}>
                    {item.category} · {item.unit}
                  </Text>
                  <View style={styles.productStockRow}>
                    <Feather
                      name="package"
                      size={12}
                      color={item.stock <= item.lowStockThreshold ? C.danger : C.success}
                    />
                    <Text
                      style={[
                        styles.productStock,
                        { color: item.stock <= item.lowStockThreshold ? C.danger : C.textSecondary },
                      ]}
                    >
                      {item.stock} in stock
                    </Text>
                  </View>
                </View>
              </View>
              <View style={styles.productRight}>
                <Text style={styles.productPrice}>${item.price.toFixed(2)}</Text>
                <View style={styles.productActions}>
                  <TouchableOpacity style={styles.editBtn} onPress={() => openEdit(item)}>
                    <Feather name="edit-2" size={16} color={C.primary} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.deleteBtn} onPress={() => handleDelete(item)}>
                    <Feather name="trash-2" size={16} color={C.danger} />
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}
        />
      )}

      {/* Modal */}
      <Modal visible={modalVisible} animationType="slide" transparent presentationStyle="pageSheet">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{editingProduct ? "Edit Product" : "New Product"}</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Feather name="x" size={24} color={C.text} />
              </TouchableOpacity>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14, paddingBottom: 30 }}>
              {[
                { label: "Product Name", key: "name", placeholder: "e.g. Sugar Cone" },
                { label: "Price ($)", key: "price", placeholder: "0.00", keyboard: "decimal-pad" as const },
                { label: "Unit", key: "unit", placeholder: "dozen" },
                { label: "Stock Quantity", key: "stock", placeholder: "0", keyboard: "number-pad" as const },
                { label: "Low Stock Threshold", key: "lowStockThreshold", placeholder: "10", keyboard: "number-pad" as const },
                { label: "Category", key: "category", placeholder: "cones" },
              ].map(({ label, key, placeholder, keyboard }) => (
                <View key={key} style={styles.formField}>
                  <Text style={styles.formLabel}>{label}</Text>
                  <TextInput
                    style={styles.formInput}
                    placeholder={placeholder}
                    placeholderTextColor={C.textMuted}
                    value={(form as any)[key]}
                    onChangeText={(v) => setForm((f) => ({ ...f, [key]: v }))}
                    keyboardType={keyboard || "default"}
                  />
                </View>
              ))}
              <TouchableOpacity
                style={[styles.saveButton, saveMutation.isPending && { opacity: 0.7 }]}
                onPress={() => saveMutation.mutate(form)}
                disabled={saveMutation.isPending}
              >
                {saveMutation.isPending ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.saveButtonText}>{editingProduct ? "Update Product" : "Add Product"}</Text>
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
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  title: { fontSize: 24, fontFamily: "Inter_700Bold", color: C.text },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: C.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  searchWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.card,
    borderRadius: 12,
    paddingHorizontal: 14,
    marginHorizontal: 16,
    marginBottom: 16,
    height: 46,
    gap: 10,
    borderWidth: 1,
    borderColor: C.border,
  },
  searchInput: { flex: 1, fontSize: 15, fontFamily: "Inter_400Regular", color: C.text },
  empty: { alignItems: "center", paddingTop: 60, gap: 12 },
  emptyText: { fontSize: 16, fontFamily: "Inter_400Regular", color: C.textMuted },
  productCard: {
    backgroundColor: C.card,
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  productLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  productIconBg: { width: 44, height: 44, borderRadius: 12, backgroundColor: C.primary + "15", alignItems: "center", justifyContent: "center" },
  productInfo: { flex: 1, gap: 2 },
  productName: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: C.text },
  productMeta: { fontSize: 12, fontFamily: "Inter_400Regular", color: C.textSecondary },
  productStockRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  productStock: { fontSize: 12, fontFamily: "Inter_500Medium" },
  productRight: { alignItems: "flex-end", gap: 8 },
  productPrice: { fontSize: 18, fontFamily: "Inter_700Bold", color: C.text },
  productActions: { flexDirection: "row", gap: 8 },
  editBtn: { width: 34, height: 34, borderRadius: 8, backgroundColor: C.primary + "15", alignItems: "center", justifyContent: "center" },
  deleteBtn: { width: 34, height: 34, borderRadius: 8, backgroundColor: C.danger + "15", alignItems: "center", justifyContent: "center" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
  modalContainer: { backgroundColor: C.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: "90%" },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 20 },
  modalTitle: { fontSize: 20, fontFamily: "Inter_700Bold", color: C.text },
  formField: { gap: 6 },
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
  saveButton: {
    backgroundColor: C.primary,
    borderRadius: 12,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  saveButtonText: { fontSize: 16, fontFamily: "Inter_700Bold", color: "#fff" },
});
