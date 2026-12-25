import { Router } from "express";
import { requireAuth } from "../../shared/auth.middleware.js";
import {
  listMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "./notifications.controller.js";

const notificationsRouter: Router = Router();

notificationsRouter.use(requireAuth);
notificationsRouter.get("/", listMyNotifications);
notificationsRouter.patch("/read-all", markAllNotificationsRead);
notificationsRouter.patch("/:id/read", markNotificationRead);

export { notificationsRouter };
