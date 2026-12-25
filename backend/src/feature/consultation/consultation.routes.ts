import { Router } from "express";
import { requireAuth, requireRole } from "../../shared/auth.middleware.js";
import {
  acceptBooking,
  completeBooking,
  createBooking,
  getBookingMessages,
  listApprovedTechnicians,
  listMyBookings,
  listMyChatRooms,
  payBookingInstallment,
  postBookingMessage,
  rejectBooking,
} from "./consultation.controller.js";

const consultationRouter: Router = Router();

consultationRouter.get("/technicians", listApprovedTechnicians);

consultationRouter.post("/bookings", requireAuth, requireRole("FARMER"), createBooking);
consultationRouter.get("/bookings/my", requireAuth, listMyBookings);
consultationRouter.patch("/bookings/:id/accept", requireAuth, requireRole("TECHNICIAN"), acceptBooking);
consultationRouter.patch("/bookings/:id/reject", requireAuth, requireRole("TECHNICIAN"), rejectBooking);
consultationRouter.patch("/bookings/:id/pay", requireAuth, requireRole("FARMER"), payBookingInstallment);
consultationRouter.patch("/bookings/:id/complete", requireAuth, requireRole("TECHNICIAN"), completeBooking);

consultationRouter.get("/chat-rooms", requireAuth, listMyChatRooms);
consultationRouter.get("/chat-rooms/:bookingId/messages", requireAuth, getBookingMessages);
consultationRouter.post("/chat-rooms/:bookingId/messages", requireAuth, postBookingMessage);

export { consultationRouter };
