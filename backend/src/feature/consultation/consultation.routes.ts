import { Router } from "express";
import { requireAuth, requireRole } from "../../shared/auth.middleware.js";
import {
  acceptBooking,
  completeBooking,
  createBooking,
  deleteBooking,
  deleteChatRoom,
  getBookingMessages,
  getChatMessageImageFile,
  listApprovedTechnicians,
  listMyBookings,
  listMyChatRooms,
  postBookingMessage,
  rejectBooking,
  submitBookingReview,
} from "./consultation.controller.js";

const consultationRouter: Router = Router();

consultationRouter.get("/technicians", listApprovedTechnicians);

consultationRouter.post("/bookings", requireAuth, requireRole("FARMER"), createBooking);
consultationRouter.get("/bookings/my", requireAuth, listMyBookings);
consultationRouter.patch("/bookings/:id/accept", requireAuth, requireRole("TECHNICIAN"), acceptBooking);
consultationRouter.patch("/bookings/:id/reject", requireAuth, requireRole("TECHNICIAN"), rejectBooking);
consultationRouter.patch("/bookings/:id/complete", requireAuth, requireRole("TECHNICIAN"), completeBooking);
consultationRouter.post("/bookings/:id/review", requireAuth, requireRole("FARMER"), submitBookingReview);
consultationRouter.delete("/bookings/:id", requireAuth, deleteBooking);

consultationRouter.get("/chat-rooms", requireAuth, listMyChatRooms);
consultationRouter.delete("/chat-rooms/:bookingId", requireAuth, deleteChatRoom);
consultationRouter.get("/chat-rooms/:bookingId/messages", requireAuth, getBookingMessages);
consultationRouter.post("/chat-rooms/:bookingId/messages", requireAuth, postBookingMessage);
consultationRouter.get(
  "/chat-rooms/:bookingId/messages/:messageId/image",
  requireAuth,
  getChatMessageImageFile
);

export { consultationRouter };
