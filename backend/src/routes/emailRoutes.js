const express = require("express");
const router = express.Router({ mergeParams: true });
const authenticateJWT = require("../middlewares/authMiddleware");
const upload = require("../middlewares/upload");
const email = require("../controllers/emailController");
const emailTracking = require("../controllers/emailTrackingController");

router.get("/status", email.getConnectionStatus);

// Secure subsequent email routes
router.use(authenticateJWT);

router.get("/profile/me", email.getProfile);

router.get("/folders", email.getFolders);

router.get("/search/all", email.searchEmails);

router.get("/inbox", email.getInbox);

router.get("/sent", email.getSent);

router.get("/drafts", email.getDrafts);

router.get("/trash", email.getTrash);

router.get("/logs", email.getEmailLogs);

router.get("/logs/:id/tracking", emailTracking.getTrackingDetails);

router.get("/timeline", emailTracking.getEmailTimeline);

router.post("/sync-bounces", emailTracking.syncBounces);

router.get("/conversation/:id", email.getConversation);

router.get("/:id/attachments", email.getAttachments);

router.get(
    "/:messageId/attachments/:attachmentId",
    email.downloadAttachment
);

router.post(
    "/send",
    upload.array("attachments", 10),
    email.sendMail
);

router.post(
    "/send-bulk",
    upload.array("attachments", 10),
    email.sendBulkMail
);
// ---------- Dynamic Routes ----------
router.get("/:id", email.getEmailById);

router.post("/:id/reply", email.replyMail);

router.post("/:id/reply-all", email.replyAllMail);

router.post("/:id/forward", email.forwardMail);

router.post("/:id/restore", email.restoreMail);

router.patch("/:id/read", email.markRead);

router.patch("/:id/unread", email.markUnread);

router.delete("/:id/permanent", email.permanentDelete);

router.delete("/:id", email.deleteMail);

router.post("/draft", email.createDraft);
router.patch("/draft/:id", email.updateDraft);
router.post("/draft/:id/send", email.sendDraft);

module.exports = router;