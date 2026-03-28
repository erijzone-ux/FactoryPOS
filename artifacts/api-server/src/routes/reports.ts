import { Router } from "express";
import { db } from "@workspace/db";
import { salesTable, productionTable, productsTable } from "@workspace/db/schema";
import { sql, lte } from "drizzle-orm";
import { authMiddleware, adminOnly } from "../middlewares/auth.js";

const router = Router();

router.get("/summary", authMiddleware, adminOnly, async (_req, res) => {
  const today = new Date().toISOString().split("T")[0];
  const firstOfMonth = today.slice(0, 8) + "01";

  const todaySalesResult = await db.execute(
    sql`SELECT COALESCE(SUM(total_amount), 0) as total, COUNT(*) as count FROM sales WHERE DATE(created_at) = ${today}`
  );
  const monthSalesResult = await db.execute(
    sql`SELECT COALESCE(SUM(total_amount), 0) as total FROM sales WHERE DATE(created_at) >= ${firstOfMonth}`
  );

  const todayProdResult = await db.execute(
    sql`SELECT COALESCE(SUM(quantity), 0) as total FROM production WHERE date = ${today}`
  );
  const monthProdResult = await db.execute(
    sql`SELECT COALESCE(SUM(quantity), 0) as total FROM production WHERE date >= ${firstOfMonth}`
  );

  const salesCountResult = await db.execute(sql`SELECT COUNT(*) as count FROM sales`);

  const lowStockProducts = await db
    .select()
    .from(productsTable)
    .where(sql`${productsTable.stock} <= ${productsTable.lowStockThreshold}`);

  return res.json({
    totalSalesToday: parseFloat((todaySalesResult.rows[0] as any)?.total || "0"),
    totalSalesThisMonth: parseFloat((monthSalesResult.rows[0] as any)?.total || "0"),
    totalProductionToday: parseInt((todayProdResult.rows[0] as any)?.total || "0"),
    totalProductionThisMonth: parseInt((monthProdResult.rows[0] as any)?.total || "0"),
    salesCount: parseInt((salesCountResult.rows[0] as any)?.count || "0"),
    lowStockProducts: lowStockProducts.map((p) => ({ ...p, price: parseFloat(p.price) })),
  });
});

export default router;
