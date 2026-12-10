const express = require("express");
const router = express.Router();
const emailTrackingController = require("../controllers/emailTrackingController");
const { createTrackingRateLimiter } = require("../middlewares/trackingRateLimit");

const openLimiter = createTrackingRateLimiter({ windowMs: 60 * 1000, maxRequests: 120 });
const clickLimiter = createTrackingRateLimiter({ windowMs: 60 * 1000, maxRequests: 90 });

router.get("/track/:trackingId", openLimiter, emailTrackingController.trackOpen);
router.get("/click/:trackingToken", clickLimiter, emailTrackingController.trackClick);

module.exports = router;