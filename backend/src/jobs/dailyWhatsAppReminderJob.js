const cron = require("node-cron");
const { sendDailyActivityReminders } = require("../services/whatsappReminderService");

let started = false;

function startDailyWhatsAppReminderJob() {
  if (started) return;
  started = true;

  const cronExpr = process.env.WHATSAPP_DAILY_REMINDER_CRON || "0 9 * * *"; // 9:00 AM daily
  const timezone = process.env.WHATSAPP_DAILY_REMINDER_TIMEZONE || "Asia/Kolkata";

  cron.schedule(
    cronExpr,
    async () => {
      console.log(`[WhatsApp Daily Reminder] Running 9:00 AM job (${timezone})...`);
      try {
        const result = await sendDailyActivityReminders();
        console.log("[WhatsApp Daily Reminder] Completed:", JSON.stringify(result));
      } catch (err) {
        console.error("[WhatsApp Daily Reminder] Job failed:", err);
      }
    },
    { timezone }
  );

  console.log(`⏰ WhatsApp Daily Reminder cron scheduled: "${cronExpr}" (${timezone})`);
}

module.exports = { startDailyWhatsAppReminderJob };