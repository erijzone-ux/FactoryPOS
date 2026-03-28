import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Platform,
  Modal,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useQuery, useMutation } from "@tanstack/react-query";
import { router } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import Colors from "@/constants/colors";
import * as Haptics from "expo-haptics";

const C = Colors.light;

interface Product {
  id: number;
  name: string;
  price: number;
  unit: string;
  stock: number;
  category: string;
}

interface CartItem {
  product: Product;
  quantity: number;
}

export default function POSScreen() {
  const insets = useSafeAreaInsets();
  const { user, token, logout } = useAuth();
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [qtyModal, setQtyModal] = useState<{ product: Product } | null>(null);
  const [qtyInput, setQtyInput] = useState("1");
  const [confirmModal, setConfirmModal] = useState(false);
  const [logoutModal, setLogoutModal] = useState(false);

  const domain = process.env.EXPO_PUBLIC_DOMAIN;

  const { data: products = [], isLoading } = useQuery<Product[]>({
    queryKey: ["products"],
    queryFn: async () => {
      const res = await fetch(`https://${domain}/api/products`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.json();
    },
  });

  const saleMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`https://${domain}/api/sales`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          items: cart.map((ci) => ({ productId: ci.product.id, quantity: ci.quantity })),
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message);
      }
      return res.json();
    },
    onSuccess: (sale) => {
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setCart([]);
      router.push({ pathname: "/(staff)/slip", params: { saleData: JSON.stringify(sale) } });
    },
    onError: (err: Error) => Alert.alert("Sale Error", err.message),
  });

  const filtered = products.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase())
  );

  const openQtyModal = (product: Product) => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setQtyModal({ product });
    setQtyInput("1");
  };

  const addToCart = () => {
    if (!qtyModal) return;
    const qty = parseInt(qtyInput);
    if (!qty || qty <= 0) {
      Alert.alert("Invalid Quantity", "Enter a quantity of at least 1.");
      return;
    }
    setCart((prev) => {
      const existing = prev.find((ci) => ci.product.id === qtyModal.product.id);
      if (existing) {
        return prev.map((ci) =>
          ci.product.id === qtyModal.product.id ? { ...ci, quantity: ci.quantity + qty } : ci
        );
      }
      return [...prev, { product: qtyModal.product, quantity: qty }];
    });
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setQtyModal(null);
  };

  const removeFromCart = (productId: number) => {
    setCart((prev) => prev.filter((ci) => ci.product.id !== productId));
  };

  const updateQty = (productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((ci) =>
          ci.product.id === productId ? { ...ci, quantity: ci.quantity + delta } : ci
        )
        .filter((ci) => ci.quantity > 0)
    );
  };

  const total = cart.reduce((sum, ci) => sum + ci.product.price * ci.quantity, 0);

  const handleSale = () => {
    if (cart.length === 0) return;
    setConfirmModal(true);
  };

  const confirmSale = () => {
    setConfirmModal(false);
    saleMutation.mutate();
  };

  const handleLogout = () => setLogoutModal(true);

  const topPadding = insets.top + (Platform.OS === "web" ? 67 : 0);
  const bottomPadding = insets.bottom + (Platform.OS === "web" ? 34 : 0);

  return (
    <View style={[styles.container, { paddingTop: topPadding }]}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>POS</Text>
          <Text style={styles.headerSub}>Hi, {user?.name}</Text>
        </View>
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Feather name="log-out" size={20} color={C.danger} />
        </TouchableOpacity>
      </View>

      <View style={styles.body}>
        {/* Products Panel */}
        <View style={styles.productsPanel}>
          {/* Search */}
          <View style={styles.searchRow}>
            <Feather name="search" size={16} color={C.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search products..."
              placeholderTextColor={C.textMuted}
              value={search}
              onChangeText={setSearch}
            />
          </View>

          {isLoading ? (
            <ActivityIndicator color={C.primary} style={{ marginTop: 40 }} />
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(item) => String(item.id)}
              numColumns={2}
              contentContainerStyle={{ gap: 10, paddingBottom: bottomPadding + 20 }}
              columnWrapperStyle={{ gap: 10 }}
              ListEmptyComponent={
                <View style={styles.empty}>
                  <Feather name="inbox" size={36} color={C.textMuted} />
                  <Text style={styles.emptyText}>No products</Text>
                </View>
              }
              renderItem={({ item }) => {
                const inCart = cart.find((ci) => ci.product.id === item.id);
                return (
                  <TouchableOpacity
                    style={[styles.productCard, inCart && styles.productCardSelected]}
                    onPress={() => openQtyModal(item)}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.productCardIcon, inCart && { backgroundColor: C.primary + "20" }]}>
                      <Feather name="box" size={20} color={inCart ? C.primary : C.textMuted} />
                    </View>
                    <Text style={styles.productCardName} numberOfLines={2}>{item.name}</Text>
                    <Text style={styles.productCardPrice}>${item.price.toFixed(2)}</Text>
                    <Text style={styles.productCardUnit}>per {item.unit}</Text>
                    {inCart && (
                      <View style={styles.cartBadge}>
                        <Text style={styles.cartBadgeText}>×{inCart.quantity}</Text>
                      </View>
                    )}
                    {item.stock <= 10 && (
                      <View style={styles.lowStockBadge}>
                        <Text style={styles.lowStockText}>Low</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              }}
            />
          )}
        </View>

        {/* Cart Panel */}
        <View style={styles.cartPanel}>
          <View style={styles.cartHeader}>
            <Feather name="shopping-cart" size={18} color={C.text} />
            <Text style={styles.cartTitle}>Cart</Text>
            <View style={styles.cartCount}>
              <Text style={styles.cartCountText}>{cart.length}</Text>
            </View>
          </View>

          {cart.length === 0 ? (
            <View style={styles.cartEmpty}>
              <Feather name="shopping-cart" size={32} color={C.border} />
              <Text style={styles.cartEmptyText}>Empty cart</Text>
            </View>
          ) : (
            <FlatList
              data={cart}
              keyExtractor={(item) => String(item.product.id)}
              contentContainerStyle={{ gap: 8 }}
              style={{ flex: 1 }}
              renderItem={({ item }) => (
                <View style={styles.cartItem}>
                  <View style={styles.cartItemLeft}>
                    <Text style={styles.cartItemName} numberOfLines={1}>{item.product.name}</Text>
                    <Text style={styles.cartItemPrice}>${item.product.price.toFixed(2)} each</Text>
                  </View>
                  <View style={styles.qtyControls}>
                    <TouchableOpacity style={styles.qtyBtn} onPress={() => updateQty(item.product.id, -1)}>
                      <Feather name="minus" size={14} color={C.text} />
                    </TouchableOpacity>
                    <Text style={styles.qtyText}>{item.quantity}</Text>
                    <TouchableOpacity style={styles.qtyBtn} onPress={() => updateQty(item.product.id, 1)}>
                      <Feather name="plus" size={14} color={C.text} />
                    </TouchableOpacity>
                  </View>
                  <TouchableOpacity onPress={() => removeFromCart(item.product.id)} style={styles.removeBtn}>
                    <Feather name="x" size={14} color={C.danger} />
                  </TouchableOpacity>
                </View>
              )}
            />
          )}

          {/* Total & Checkout */}
          <View style={styles.cartFooter}>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalAmount}>${total.toFixed(2)}</Text>
            </View>
            <TouchableOpacity
              style={[styles.checkoutBtn, (cart.length === 0 || saleMutation.isPending) && styles.checkoutBtnDisabled]}
              onPress={handleSale}
              disabled={cart.length === 0 || saleMutation.isPending}
              activeOpacity={0.85}
            >
              {saleMutation.isPending ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Feather name="check-circle" size={20} color="#fff" />
                  <Text style={styles.checkoutBtnText}>Process Sale</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Sale Confirmation Modal */}
      <Modal visible={confirmModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.qtyModalBox}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 4 }}>
              <Feather name="check-circle" size={24} color={C.success} />
              <Text style={styles.qtyModalTitle}>Confirm Sale</Text>
            </View>
            <Text style={[styles.qtyModalPrice, { marginBottom: 8 }]}>
              {cart.length} item{cart.length !== 1 ? "s" : ""} — Total: ${total.toFixed(2)}
            </Text>
            {cart.map(ci => (
              <View key={ci.product.id} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 }}>
                <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: C.text }}>
                  {ci.product.name} ×{ci.quantity}
                </Text>
                <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 13, color: C.text }}>
                  ${(ci.product.price * ci.quantity).toFixed(2)}
                </Text>
              </View>
            ))}
            <View style={[styles.qtyModalButtons, { marginTop: 12 }]}>
              <TouchableOpacity style={styles.qtyModalCancel} onPress={() => setConfirmModal(false)}>
                <Text style={styles.qtyModalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.qtyModalAdd, { backgroundColor: C.success }]}
                onPress={confirmSale}
                disabled={saleMutation.isPending}
              >
                {saleMutation.isPending ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <>
                    <Feather name="check" size={18} color="#fff" />
                    <Text style={styles.qtyModalAddText}>Confirm Sale</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Quantity Modal */}
      <Modal visible={!!qtyModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.qtyModalBox}>
            <Text style={styles.qtyModalTitle}>{qtyModal?.product.name}</Text>
            <Text style={styles.qtyModalPrice}>${qtyModal?.product.price.toFixed(2)} per {qtyModal?.product.unit}</Text>
            <Text style={styles.qtyModalLabel}>Quantity</Text>
            <TextInput
              style={styles.qtyModalInput}
              value={qtyInput}
              onChangeText={setQtyInput}
              keyboardType="number-pad"
              autoFocus
              selectTextOnFocus
            />
            <View style={styles.qtyModalButtons}>
              <TouchableOpacity style={styles.qtyModalCancel} onPress={() => setQtyModal(null)}>
                <Text style={styles.qtyModalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.qtyModalAdd} onPress={addToCart}>
                <Feather name="plus" size={18} color="#fff" />
                <Text style={styles.qtyModalAddText}>Add to Cart</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Logout Confirmation Modal */}
      <Modal visible={logoutModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.qtyModalBox}>
            <View style={{ alignItems: "center", marginBottom: 8 }}>
              <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.danger + "15", alignItems: "center", justifyContent: "center", marginBottom: 8 }}>
                <Feather name="log-out" size={26} color={C.danger} />
              </View>
              <Text style={styles.qtyModalTitle}>Sign Out</Text>
              <Text style={[styles.qtyModalPrice, { textAlign: "center", marginTop: 4 }]}>
                Are you sure you want to sign out?
              </Text>
            </View>
            <View style={[styles.qtyModalButtons, { marginTop: 8 }]}>
              <TouchableOpacity style={styles.qtyModalCancel} onPress={() => setLogoutModal(false)}>
                <Text style={styles.qtyModalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.qtyModalAdd, { backgroundColor: C.danger }]}
                onPress={async () => { setLogoutModal(false); await logout(); router.replace("/login"); }}
              >
                <Feather name="log-out" size={16} color="#fff" />
                <Text style={styles.qtyModalAddText}>Sign Out</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.background },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12 },
  headerTitle: { fontSize: 22, fontFamily: "Inter_700Bold", color: C.text },
  headerSub: { fontSize: 13, fontFamily: "Inter_400Regular", color: C.textSecondary },
  logoutBtn: { width: 40, height: 40, borderRadius: 10, backgroundColor: C.danger + "15", alignItems: "center", justifyContent: "center" },
  body: { flex: 1, flexDirection: "row" },
  productsPanel: { flex: 1.2, paddingLeft: 16, paddingRight: 8 },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.card,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    marginBottom: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: C.border,
  },
  searchInput: { flex: 1, fontSize: 14, fontFamily: "Inter_400Regular", color: C.text },
  empty: { alignItems: "center", paddingTop: 40, gap: 8 },
  emptyText: { fontSize: 14, fontFamily: "Inter_400Regular", color: C.textMuted },
  productCard: {
    flex: 1,
    backgroundColor: C.card,
    borderRadius: 14,
    padding: 12,
    gap: 4,
    borderWidth: 2,
    borderColor: "transparent",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
    position: "relative",
  },
  productCardSelected: { borderColor: C.primary },
  productCardIcon: { width: 40, height: 40, borderRadius: 10, backgroundColor: C.surfaceSecondary, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  productCardName: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: C.text, lineHeight: 18 },
  productCardPrice: { fontSize: 16, fontFamily: "Inter_700Bold", color: C.primary },
  productCardUnit: { fontSize: 11, fontFamily: "Inter_400Regular", color: C.textMuted },
  cartBadge: { position: "absolute", top: 8, right: 8, backgroundColor: C.primary, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  cartBadgeText: { fontSize: 11, fontFamily: "Inter_700Bold", color: "#fff" },
  lowStockBadge: { position: "absolute", bottom: 8, right: 8, backgroundColor: C.warning + "30", borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 },
  lowStockText: { fontSize: 10, fontFamily: "Inter_600SemiBold", color: C.warning },
  cartPanel: {
    width: 200,
    backgroundColor: C.card,
    borderLeftWidth: 1,
    borderLeftColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 12,
  },
  cartHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  cartTitle: { fontSize: 16, fontFamily: "Inter_700Bold", color: C.text, flex: 1 },
  cartCount: { backgroundColor: C.primary, borderRadius: 10, minWidth: 20, height: 20, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  cartCountText: { fontSize: 11, fontFamily: "Inter_700Bold", color: "#fff" },
  cartEmpty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8 },
  cartEmptyText: { fontSize: 13, fontFamily: "Inter_400Regular", color: C.textMuted },
  cartItem: { backgroundColor: C.surfaceSecondary, borderRadius: 10, padding: 10, gap: 6 },
  cartItemLeft: { gap: 1 },
  cartItemName: { fontSize: 12, fontFamily: "Inter_600SemiBold", color: C.text },
  cartItemPrice: { fontSize: 11, fontFamily: "Inter_400Regular", color: C.textSecondary },
  qtyControls: { flexDirection: "row", alignItems: "center", gap: 8 },
  qtyBtn: { width: 26, height: 26, borderRadius: 8, backgroundColor: C.card, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: C.border },
  qtyText: { fontSize: 14, fontFamily: "Inter_700Bold", color: C.text, minWidth: 20, textAlign: "center" },
  removeBtn: { alignSelf: "flex-end", padding: 4 },
  cartFooter: { gap: 10, borderTopWidth: 1, borderTopColor: C.border, paddingTop: 12 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  totalLabel: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: C.textSecondary },
  totalAmount: { fontSize: 20, fontFamily: "Inter_700Bold", color: C.text },
  checkoutBtn: {
    backgroundColor: C.primary,
    borderRadius: 12,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  checkoutBtnDisabled: { opacity: 0.5 },
  checkoutBtnText: { fontSize: 14, fontFamily: "Inter_700Bold", color: "#fff" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", padding: 24 },
  qtyModalBox: { backgroundColor: C.card, borderRadius: 20, padding: 24, width: "100%", maxWidth: 320, gap: 12 },
  qtyModalTitle: { fontSize: 18, fontFamily: "Inter_700Bold", color: C.text },
  qtyModalPrice: { fontSize: 14, fontFamily: "Inter_400Regular", color: C.textSecondary },
  qtyModalLabel: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: C.textSecondary },
  qtyModalInput: { backgroundColor: C.surfaceSecondary, borderRadius: 12, borderWidth: 1, borderColor: C.border, height: 56, fontSize: 28, fontFamily: "Inter_700Bold", color: C.text, textAlign: "center" },
  qtyModalButtons: { flexDirection: "row", gap: 10, marginTop: 4 },
  qtyModalCancel: { flex: 1, height: 50, borderRadius: 12, borderWidth: 1, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  qtyModalCancelText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: C.textSecondary },
  qtyModalAdd: { flex: 2, height: 50, borderRadius: 12, backgroundColor: C.primary, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  qtyModalAddText: { fontSize: 15, fontFamily: "Inter_700Bold", color: "#fff" },
});
