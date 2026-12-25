import express, { Router } from "express";
import { requireAuth, requireRole } from "../../shared/auth.middleware.js";
import {
  getFarmerProfile,
  updateFarmerProfile,
} from "./farmer.controller.js";

const farmerRouter: Router = Router();

farmerRouter.use(requireAuth, requireRole("FARMER"));
farmerRouter.get("/profile", getFarmerProfile);
farmerRouter.put("/profile", express.json({ limit: "8mb" }), updateFarmerProfile);

export { farmerRouter };
