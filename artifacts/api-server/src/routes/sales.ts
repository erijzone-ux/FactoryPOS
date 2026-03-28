import { Router } from "express";
import { db } from "@workspace/db";
import { salesTable, saleItemsTable, productsTable } from "@workspace/db/schema";
import { eq, gte, lte, and, sql } from "drizzle-orm";
import { authMiddleware } from "../middlewares/auth.js";

const router = Router();

router.get("/", authMiddleware, async (req, res) => {
  const { startDate, endDate } = req.query as { startDate?: string; endDate?: string };

  let whereClause = undefined;
  if (startDate && endDate) {
    whereClause = and(
      gte(salesTable.createdAt, new Date(startDate)),
      lte(salesTable.createdAt, new Date(endDate + "T23:59:59"))
    );
  } else if (startDate) {
    whereClause = gte(salesTable.createdAt, new Date(startDate));
  } else if (endDate) {
    whereClause = lte(salesTable.createdAt, new Date(endDate + "T23:59:59"));
  }

  const sales = whereClause
    ? await db.select().from(salesTable).where(whereClause).orderBy(sql`${salesTable.createdAt} desc`)
    : await db.select().from(salesTable).orderBy(sql`${salesTable.createdAt} desc`);

  const salesWithItems = await Promise.all(
    sales.map(async (sale) => {
      const items = await db.select().from(saleItemsTable).where(eq(saleItemsTable.saleId, sale.id));
      return {
        ...sale,
        totalAmount: parseFloat(sale.totalAmount),
        items: items.map((item) => ({
          ...item,
          unitPrice: parseFloat(item.unitPrice),
          subtotal: parseFloat(item.subtotal),
        })),
      };
    })
  );

  return res.json(salesWithItems);
});

router.post("/", authMiddleware, async (req, res) => {
  const { items } = req.body;
  if (!items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: "Items are required" });
  }

  const userId = req.user!.userId;

  const userRows = await db.execute(sql`SELECT name FROM users WHERE id = ${userId}`);
  const staffName = (userRows.rows[0] as any)?.name || "Staff";

  let totalAmount = 0;
  const saleItemsData = [];

  for (const item of items) {
    const products = await db.select().from(productsTable).where(eq(productsTable.id, item.productId)).limit(1);
    const product = products[0];
    if (!product) {
      return res.status(400).json({ message: `Product ${item.productId} not found` });
    }
    const unitPrice = parseFloat(product.price);
    const subtotal = unitPrice * item.quantity;
    totalAmount += subtotal;
    saleItemsData.push({
      productId: product.id,
      productName: product.name,
      quantity: item.quantity,
      unitPrice: String(unitPrice),
      subtotal: String(subtotal),
    });
  }

  const saleNumber = `SL-${Date.now()}`;
  const [sale] = await db
    .insert(salesTable)
    .values({ saleNumber, totalAmount: String(totalAmount), staffId: userId, staffName })
    .returning();

  const insertedItems = await db
    .insert(saleItemsTable)
    .values(saleItemsData.map((si) => ({ ...si, saleId: sale.id })))
    .returning();

  for (const item of items) {
    await db.execute(
      sql`UPDATE products SET stock = GREATEST(0, stock - ${item.quantity}) WHERE id = ${item.productId}`
    );
  }

  return res.status(201).json({
    ...sale,
    totalAmount: parseFloat(sale.totalAmount),
    items: insertedItems.map((item) => ({
      ...item,
      unitPrice: parseFloat(item.unitPrice),
      subtotal: parseFloat(item.subtotal),
    })),
  });
});

export default router;
