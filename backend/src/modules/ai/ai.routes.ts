import {
  Router,
} from "express";

import {
  getAiCartController,
} from "./controllers/ai-cart.controller.js";
import {
  sendWebChatMessageController,
} from "./controllers/web-chat.controller.js";

const aiRoutes =
  Router();

aiRoutes.get(
  "/cart/:token",
  getAiCartController
);

aiRoutes.post(
  "/web-chat",
  sendWebChatMessageController
);

export {
  aiRoutes,
};
