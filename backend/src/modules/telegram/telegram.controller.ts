import {
  Request,
  Response,
} from "express";

import {
  normalizeWhatsAppMessage,
} from "../whatsapp/services/meta.service.js";
import {
  executeAdminAgent,
} from "../manager/manager-agent.service.js";
import {
  renewManagerWindow,
} from "../manager/manager-notification.service.js";
import {
  findOrCreateContactByPhone,
} from "../contact/contact-phone.service.js";
import {
  prisma,
} from "../../config/prisma.js";
import {
  isManagerTelegramChat,
  sendTelegramMessage,
} from "./telegram.service.js";

function getTelegramText(
  body: any
) {
  return String(
    body?.message?.text ||
    body?.edited_message?.text ||
    ""
  ).trim();
}

function getTelegramChat(
  body: any
) {
  return (
    body?.message?.chat ||
    body?.edited_message?.chat ||
    null
  );
}

function getTelegramName(
  body: any
) {
  const from =
    body?.message?.from ||
    body?.edited_message?.from ||
    {};

  return [
    from.first_name,
    from.last_name,
  ]
    .filter(Boolean)
    .join(" ")
    .trim() ||
    from.username ||
    "Gestor Telegram";
}

export async function receiveTelegramWebhookController(
  req: Request,
  res: Response
) {
  try {
    const chat =
      getTelegramChat(
        req.body
      );
    const chatId =
      chat?.id;
    const text =
      getTelegramText(
        req.body
      );

    if (!chatId || !text) {
      return res.sendStatus(200);
    }

    if (
      !isManagerTelegramChat(chatId)
    ) {
      return res.sendStatus(200);
    }

    await renewManagerWindow(
      `telegram-${chatId}`
    );

    await handleTelegramManagerMessage({
      chatId:
        String(chatId),
      name:
        getTelegramName(req.body),
      text,
    });

    return res.sendStatus(200);
  } catch (error) {
    console.error(
      "Erro webhook Telegram:",
      error
    );

    return res.sendStatus(500);
  }
}

async function handleTelegramManagerMessage({
  chatId,
  name,
  text,
}: {
  chatId: string;
  name: string;
  text: string;
}) {
  const contact =
    await findOrCreateContactByPhone({
      phone:
        `telegram-${chatId}`,
      name,
    });

  let conversation =
    await prisma.conversation.findFirst({
      where: {
        contact_id:
          contact.id,
      },
    });

  if (!conversation) {
    conversation =
      await prisma.conversation.create({
        data: {
          contact_id:
            contact.id,
          sector:
            "telegram_manager",
          last_message:
            text,
          last_message_at:
            new Date(),
        },
      });
  }

  await prisma.message.create({
    data: {
      conversation_id:
        conversation.id,
      sender_type:
        "client",
      content:
        text,
      type:
        "text",
    },
  });

  await prisma.conversation.update({
    where: {
      id:
        conversation.id,
    },
    data: {
      last_message:
        text,
      last_message_at:
        new Date(),
    },
  });

  const recentMessages =
    await prisma.message.findMany({
      where: {
        conversation_id:
          conversation.id,
      },
      orderBy: {
        created_at:
          "desc",
      },
      take:
        20,
    });

  const messages =
    recentMessages
      .reverse()
      .map((message) => ({
        role:
          message.sender_type === "client"
            ? "user"
            : "assistant",
        content:
          message.content,
      }));

  const response =
    await executeAdminAgent({
      conversationId:
        conversation.id,
      messages,
    });

  if (!response) {
    return;
  }

  const normalizedResponse =
    normalizeWhatsAppMessage(
      response
    );

  await sendTelegramMessage(
    chatId,
    normalizedResponse
  );

  await prisma.message.create({
    data: {
      conversation_id:
        conversation.id,
      sender_type:
        "agent",
      content:
        normalizedResponse,
      type:
        "text",
    },
  });

  await prisma.conversation.update({
    where: {
      id:
        conversation.id,
    },
    data: {
      last_message:
        normalizedResponse,
      last_message_at:
        new Date(),
    },
  });
}
