const router = require("express").Router();
const ctrl = require("../controllers/broker.controller");
const { requireAuth, rejectViewerWrite } = require("../middleware/auth.middleware");

router.use(requireAuth);
router.get("/accounts", ctrl.getAccounts);
router.post("/accounts", rejectViewerWrite, ctrl.postAccount);
router.post("/accounts/:id/verify", ctrl.verifyBroker);
router.patch("/accounts/:id/kill-switch", rejectViewerWrite, ctrl.patchKillSwitch);
router.delete("/accounts/:id", rejectViewerWrite, ctrl.removeAccount);
router.post("/order", rejectViewerWrite, ctrl.postOrder);
router.get("/orders", ctrl.getOrders);

module.exports = router;
