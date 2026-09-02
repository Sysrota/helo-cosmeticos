import {
  prisma,
} from "../../../config/prisma.js";

import {
  buildContext,
} from "./context.service.js";

import {
  executeAiAgent,
} from "./ai-agent.service.js";

import {
  updateConversationMemory,
} from "./conversation-memory.service.js";
import {
  buildSiteEntryResponse,
} from "./site-entry-response.service.js";

interface SendWebChatMessageInput {
  sessionId: string;
  message: string;
  siteContext?: string;
}

const SITE_ATTENDANCE_STARTED =
  "ATENDIMENTO_INICIADO_PELO_SITE";

const SITE_PAGE_UPDATED =
  "ATENDIMENTO_PAGINA_ATUALIZADA_PELO_SITE";

function normalizeText(
  value: string
) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function wantsHumanAttendance(
  message: string
) {
  const normalized =
    normalizeText(message);

  const mentionsWhatsApp =
    normalized.includes("whatsapp") ||
    normalized.includes("whatsp") ||
    normalized.includes("zap") ||
    normalized.includes("wpp");

  const asksToTalk =
    normalized.includes("falar") ||
    normalized.includes("conversar") ||
    normalized.includes("chamar") ||
    normalized.includes("atendente") ||
    normalized.includes("humano") ||
    normalized.includes("pessoa") ||
    normalized.includes("me passa") ||
    normalized.includes("passa") ||
    normalized.includes("manda") ||
    normalized.includes("quero") ||
    normalized.includes("numero") ||
    normalized.includes("contato");

  const onlyWhatsApp =
    mentionsWhatsApp &&
    (
      normalized.includes("so whatsapp") ||
      normalized.includes("somente whatsapp") ||
      normalized.includes("apenas whatsapp") ||
      normalized.includes("so pelo whatsapp") ||
      normalized.includes("somente pelo whatsapp") ||
      normalized.includes("apenas pelo whatsapp") ||
      normalized.trim() === "whatsapp" ||
      normalized.trim() === "zap" ||
      normalized.trim() === "wpp"
    );

  const asksHumanContact =
    (
      normalized.includes("contato") ||
      normalized.includes("numero") ||
      normalized.includes("telefone")
    ) &&
    (
      normalized.includes("pessoa") ||
      normalized.includes("humano") ||
      normalized.includes("atendente") ||
      normalized.includes("vendedor") ||
      normalized.includes("consultora")
    );

  const humanTerms = [
    "humano",
    "atendente",
    "atendimento humano",
    "pessoa real",
    "falar com alguem",
    "falar com uma pessoa",
    "falar com vendedor",
    "falar com consultora",
    "falar com suporte",
    "falar no whatsapp",
    "falar pelo whatsapp",
    "conversar no whatsapp",
    "conversar pelo whatsapp",
    "ir para o whatsapp",
    "abrir whatsapp",
    "abre o whatsapp",
    "chamar alguem",
    "quero whatsapp",
    "manda whatsapp",
    "me passa o whatsapp",
    "passa whatsapp",
    "passa o whatsapp",
    "passa wpp",
    "passa o wpp",
    "passa zap",
    "passa o zap",
    "manda wpp",
    "manda o wpp",
    "numero do wpp",
    "numero do zap",
    "numero do whatsapp",
  ];

  return (
    humanTerms.some((term) =>
      normalized.includes(term)
    ) ||
    onlyWhatsApp ||
    asksHumanContact ||
    mentionsWhatsApp && asksToTalk
  );
}

function buildWhatsAppHandoffUrl() {
  const phone =
    process.env.ORDER_SUPPORT_WHATSAPP ||
    process.env.SUPPORT_WHATSAPP ||
    "5562994445197";

  const message =
    "Oi, vim pelo atendimento do site e quero falar com uma atendente.";

  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

function normalizeSessionId(
  sessionId: string
) {
  return sessionId
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 80);
}

async function findOrCreateWebConversation(
  sessionId: string
) {
  const normalizedSessionId =
    normalizeSessionId(sessionId);

  const phone =
    `site-${normalizedSessionId}`;

  const contact =
    await prisma.contact.upsert({
      where: {
        phone,
      },
      update: {},
      create: {
        phone,
        name:
          "Cliente do site",
      },
    });

  const existingConversation =
    await prisma.conversation.findFirst({
      where: {
        contact_id:
          contact.id,
        status:
          "open",
      },
      orderBy: {
        updated_at:
          "desc",
      },
    });

  if (existingConversation) {
    return existingConversation;
  }

  return prisma.conversation.create({
    data: {
      contact_id:
        contact.id,
      sector:
        "site",
    },
  });
}

async function saveMessage({
  conversationId,
  senderType,
  content,
}: {
  conversationId: number;
  senderType: "client" | "agent";
  content: string;
}) {
  const message =
    await prisma.message.create({
      data: {
        conversation_id:
          conversationId,
        sender_type:
          senderType,
        content,
        type:
          "text",
      },
    });

  await prisma.conversation.update({
    where: {
      id:
        conversationId,
    },
    data: {
      last_message:
        content,
      last_message_at:
        new Date(),
      unread_count:
        senderType === "client"
          ? {
              increment: 1,
            }
          : undefined,
    },
  });

  return message;
}

export async function sendWebChatMessage({
  sessionId,
  message,
  siteContext = "",
}: SendWebChatMessageInput) {
  const conversation =
    await findOrCreateWebConversation(
      sessionId
    );

  const contextMessage =
    siteContext
      ? `${message}\n\nContexto do site: ${siteContext}`
      : message;

  if (
    message === SITE_ATTENDANCE_STARTED ||
    message === SITE_PAGE_UPDATED
  ) {
    const entryResponse =
      await buildSiteEntryResponse({
        message:
          [
            message === SITE_PAGE_UPDATED
              ? "Cliente mudou de página no site."
              : "Cliente abriu o atendimento pelo site.",
            "Contexto do site:",
            siteContext,
          ].join("\n"),
        conversationId:
          conversation.id,
      });

    const finalEntryResponse =
      entryResponse ||
      "Oi! Vi que você está navegando pela Helô Cosméticos. Posso tirar qualquer dúvida ou te ajudar a escolher o produto ideal.";

    const assistantMessage =
      await saveMessage({
        conversationId:
          conversation.id,
        senderType:
          "agent",
        content:
          finalEntryResponse,
      });

    await updateConversationMemory({
      conversationId:
        conversation.id,
    });

    return {
      conversation_id:
        conversation.id,
      user_message_id:
        null,
      assistant_message_id:
        assistantMessage.id,
      reply:
        finalEntryResponse,
    };
  }

  if (
    wantsHumanAttendance(message)
  ) {
    const userMessage =
      await saveMessage({
        conversationId:
          conversation.id,
        senderType:
          "client",
        content:
          contextMessage,
      });

    const whatsappUrl =
      buildWhatsAppHandoffUrl();
    const reply =
      [
        "Claro, para falar com uma atendente é só clicar no link abaixo:",
        whatsappUrl,
      ].join("\n");

    const assistantMessage =
      await saveMessage({
        conversationId:
          conversation.id,
        senderType:
          "agent",
        content:
          reply,
      });

    return {
      conversation_id:
        conversation.id,
      user_message_id:
        userMessage.id,
      assistant_message_id:
        assistantMessage.id,
      reply,
    };
  }

  const userMessage =
    await saveMessage({
      conversationId:
        conversation.id,
      senderType:
        "client",
      content:
        contextMessage,
    });

  const messages =
    await buildContext(
      conversation.id
    );

  const aiResponse =
    await executeAiAgent({
      conversationId:
        conversation.id,
      messages,
    });

  const finalResponse =
    aiResponse.trim() ||
    "Vou verificar essa informação para você.";

  const assistantMessage =
    await saveMessage({
      conversationId:
        conversation.id,
      senderType:
        "agent",
      content:
        finalResponse,
    });

  await updateConversationMemory({
    conversationId:
      conversation.id,
  });

  return {
    conversation_id:
      conversation.id,
    user_message_id:
      userMessage.id,
    assistant_message_id:
      assistantMessage.id,
    reply:
      finalResponse,
  };
}
