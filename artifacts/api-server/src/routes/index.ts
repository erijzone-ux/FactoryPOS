import { Router, type IRouter } from "express";
import healthRouter from "./health.js";
import authRouter from "./auth.js";
import productsRouter from "./products.js";
import salesRouter from "./sales.js";
import productionRouter from "./production.js";
import reportsRouter from "./reports.js";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/auth", authRouter);
router.use("/products", productsRouter);
router.use("/sales", salesRouter);
router.use("/production", productionRouter);
router.use("/reports", reportsRouter);

export default router;
