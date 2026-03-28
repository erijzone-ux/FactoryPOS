import { Router } from "express";
import { db } from "@workspace/db";
import { productsTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { authMiddleware, adminOnly } from "../middlewares/auth.js";

const router = Router();

router.get("/", authMiddleware, async (_req, res) => {
  const products = await db.select().from(productsTable).orderBy(productsTable.name);
  return res.json(
    products.map((p) => ({
      ...p,
      price: parseFloat(p.price),
    }))
  );
});

router.post("/", authMiddleware, adminOnly, async (req, res) => {
  const { name, price, unit, stock, lowStockThreshold, category } = req.body;
  if (!name || price === undefined) {
    return res.status(400).json({ message: "Name and price are required" });
  }
  const [product] = await db
    .insert(productsTable)
    .values({ name, price: String(price), unit: unit || "piece", stock: stock || 0, lowStockThreshold: lowStockThreshold || 10, category: category || "general" })
    .returning();
  return res.status(201).json({ ...product, price: parseFloat(product.price) });
});

router.put("/:id", authMiddleware, adminOnly, async (req, res) => {
  const id = parseInt(req.params.id);
  const { name, price, unit, stock, lowStockThreshold, category } = req.body;
  const [updated] = await db
    .update(productsTable)
    .set({ name, price: String(price), unit, stock, lowStockThreshold, category })
    .where(eq(productsTable.id, id))
    .returning();
  if (!updated) return res.status(404).json({ message: "Product not found" });
  return res.json({ ...updated, price: parseFloat(updated.price) });
});

router.delete("/:id", authMiddleware, adminOnly, async (req, res) => {
  const id = parseInt(req.params.id);
  await db.delete(productsTable).where(eq(productsTable.id, id));
  return res.json({ message: "Product deleted" });
});

export default router;
