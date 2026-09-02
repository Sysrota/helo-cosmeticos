import {
  Request,
  Response,
} from "express";

import {
  sendWebChatMessage,
} from "../services/web-chat.service.js";

export async function sendWebChatMessageController(
  req: Request,
  res: Response
) {
  const sessionId =
    typeof req.body?.session_id === "string"
      ? req.body.session_id.trim()
      : "";

  const message =
    typeof req.body?.message === "string"
      ? req.body.message.trim()
      : "";

  const siteContext =
    typeof req.body?.site_context === "string"
      ? req.body.site_context.trim()
      : "";

  if (!sessionId || !message) {
    return res.status(400).json({
      error:
        "Sessão e mensagem são obrigatórias",
    });
  }

  const result =
    await sendWebChatMessage({
      sessionId,
      message,
      siteContext,
    });

  return res.json(result);
}
