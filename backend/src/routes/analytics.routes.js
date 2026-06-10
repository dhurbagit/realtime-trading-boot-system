const router = require("express").Router();
const { summary } = require("../controllers/analytics.controller");
const { optionalAuth } = require("../middleware/auth.middleware");

router.get("/summary", optionalAuth, summary);

module.exports = router;
