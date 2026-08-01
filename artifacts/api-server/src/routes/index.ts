import { Router, type IRouter } from "express";
import healthRouter from "./health";
import intelligenceRouter from "./intelligence";
import authRouter from "./auth";
import subscriptionRouter from "./subscription";
import conversationsRouter from "./conversations";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/auth", authRouter);
router.use("/intelligence", intelligenceRouter);
router.use("/subscription", subscriptionRouter);
router.use("/conversations", conversationsRouter);

export default router;
