const router = require("express").Router();
const { readSettings, updateSettings } = require("../controllers/settings.controller");
const { optionalAuth, rejectViewerWrite } = require("../middleware/auth.middleware");

router.get("/", optionalAuth, readSettings);
router.put("/", optionalAuth, rejectViewerWrite, updateSettings);

module.exports = router;
