import { Router } from "express";
import { db } from "@workspace/db";
import { productionTable, productsTable } from "@workspace/db/schema";
import { eq, gte, lte, and, sql } from "drizzle-orm";
import { authMiddleware } from "../middlewares/auth.js";

const router = Router();

router.get("/", authMiddleware, async (req, res) => {
  const { startDate, endDate } = req.query as { startDate?: string; endDate?: string };

  let whereClause = undefined;
  if (startDate && endDate) {
    whereClause = and(gte(productionTable.date, startDate), lte(productionTable.date, endDate));
  } else if (startDate) {
    whereClause = gte(productionTable.date, startDate);
  } else if (endDate) {
    whereClause = lte(productionTable.date, endDate);
  }

  const entries = whereClause
    ? await db.select().from(productionTable).where(whereClause).orderBy(sql`${productionTable.createdAt} desc`)
    : await db.select().from(productionTable).orderBy(sql`${productionTable.createdAt} desc`);

  return res.json(entries);
});

router.post("/", authMiddleware, async (req, res) => {
  const { productId, quantity, notes, date } = req.body;
  if (!productId || !quantity || !date) {
    return res.status(400).json({ message: "productId, quantity, and date are required" });
  }

  const products = await db.select().from(productsTable).where(eq(productsTable.id, productId)).limit(1);
  const product = products[0];
  if (!product) return res.status(400).json({ message: "Product not found" });

  const [entry] = await db
    .insert(productionTable)
    .values({ productId, productName: product.name, quantity, notes, date })
    .returning();

  await db.execute(sql`UPDATE products SET stock = stock + ${quantity} WHERE id = ${productId}`);

  return res.status(201).json(entry);
});

export default router;
