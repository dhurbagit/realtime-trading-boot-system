const router = require("express").Router();
const { readSettings, updateSettings } = require("../controllers/settings.controller");
const { optionalAuth } = require("../middleware/auth.middleware");

router.get("/", optionalAuth, readSettings);
router.put("/", optionalAuth, updateSettings);

module.exports = router;
