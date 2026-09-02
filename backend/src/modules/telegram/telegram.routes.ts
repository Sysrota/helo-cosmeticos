import {
  Router,
} from "express";

import {
  receiveTelegramWebhookController,
} from "./telegram.controller.js";

const router =
  Router();

router.post(
  "/webhook",
  receiveTelegramWebhookController
);

export {
  router as telegramRoutes,
};
