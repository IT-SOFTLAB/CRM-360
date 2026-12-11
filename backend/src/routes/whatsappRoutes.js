const express = require("express");
const router = express.Router({ mergeParams: true });

const authenticateJWT = require("../middlewares/authMiddleware");
const { requireSuperAdmin } = require("../middlewares/roleMiddleware");
const whatsappController = require("../controllers/whatsappController");

router.use(authenticateJWT);

// Super Admin integration config (Settings)
router.get("/integration", requireSuperAdmin, whatsappController.getWhatsAppIntegration);
router.put("/integration", requireSuperAdmin, whatsappController.saveWhatsAppIntegration);
router.delete("/integration", requireSuperAdmin, whatsappController.deleteWhatsAppIntegration);

// Messaging & Quotation sending (All authenticated CRM users)
router.get("/templates", whatsappController.getWhatsAppTemplates);
router.post("/send", whatsappController.sendMessage);
router.post("/send-quotation/:id", whatsappController.sendQuotationOnWhatsApp);
router.get("/logs", whatsappController.getWhatsAppLogs);
router.post("/send-daily-reminders", whatsappController.triggerDailyReminders);
module.exports = router;