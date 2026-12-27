# Design

- **Zero-migration unread tracking**: Uses `messages.read_at` from the initial schema. `listMyChatRooms` computes unread counts per room in SQL, and `getBookingMessages` marks the other participant's unread rows read when opened/polled, firing `CHATS_SYNC_EVENT` when `markedReadCount > 0`.
- **Portal lightbox**: Rendering `ChatImageBubble`'s dialog through `createPortal(..., document.body)` guarantees viewport-centered display regardless of ancestor transforms (`.animate-pop-in`) or overflow containers. Reusing the authenticated `blob:` URL for **Open in Tab** and **Download** avoids cross-origin cookie failures and ensures instant loading.
- **Always-open consultation chat**: `finalPaid` remains exposed strictly as a `PAID` status indicator and trigger for displaying **Rebook Technician** in the farmer chat header, without blocking `postBookingMessage` or disabling `ChatComposer`.
