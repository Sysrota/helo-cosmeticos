import { prisma } from "../../config/prisma.js";
import {
  getManagerTelegramChatIds,
  sendTelegramMessage,
} from "../telegram/telegram.service.js";

type ManagerNotificationType =
  | "order_created"
  | "delivery_selected"
  | "pix_generated"
  | "payment_paid"
  | "payment_rejected"
  | "payment_status";

function formatCurrency(value: number) {
  return Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatDate(date: Date) {
  return date.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
  });
}

function paymentStatusLabel(status?: string | null) {
  const labels: Record<string, string> = {
    paid: "Pago",
    approved: "Pago",
    pending: "Pendente",
    in_process: "Em análise",
    rejected: "Rejeitado",
    cancelled: "Cancelado",
    refunded: "Estornado",
    charged_back: "Contestação/chargeback",
  };

  return labels[String(status || "")] || String(status || "Não informado");
}

function paymentMethodLabel(method?: string | null) {
  const labels: Record<string, string> = {
    pix: "PIX",
    credit_card: "Cartão de crédito",
  };

  return labels[String(method || "")] || String(method || "Não informado");
}

function orderDisplayNumber(order: {
  id: number;
  order_number?: string | null;
}) {
  return order.order_number || String(order.id);
}

export async function renewManagerWindow(phone: string) {
  await drainManagerQueue(
    phone
  );
}

export async function notifyManagersAboutOrder(
  orderId: number,
  type: ManagerNotificationType,
  details?: string
) {
  if (
    ![
      "order_created",
      "payment_paid",
    ].includes(type)
  ) {
    return;
  }

  const order = await prisma.order.findUnique({
    where: {
      id: orderId,
    },
    include: {
      contact: true,
      items: {
        include: {
          product: true,
        },
      },
    },
  });

  if (!order) return;

  const titleByType: Record<ManagerNotificationType, string> = {
    order_created: "🛒 Pedido feito",
    delivery_selected: "🚚 Entrega definida",
    pix_generated: "💠 PIX gerado",
    payment_paid: "✅ Pagamento confirmado",
    payment_rejected: "⚠️ Pagamento não aprovado",
    payment_status: "ℹ️ Atualização de pagamento",
  };

  const items = order.items
    .map((item) => `- ${item.product.title} x${item.quantity}`)
    .join("\n");

  const customer =
    order.contact.name ||
    order.contact.phone ||
    "Cliente não identificado";

  const baseContent = `
${titleByType[type]}

Pedido #${orderDisplayNumber(order)}
Cliente: ${customer}
Telefone: ${order.contact.phone}
Total: ${formatCurrency(order.total)}
Entrega: ${order.shipping_method || "não definida"}

Itens:
${items || "- Sem itens"}
`.trim();

  const content =
    type === "payment_paid"
      ? `
${baseContent}

Pagamento: ${paymentMethodLabel(order.payment_method)}
Status: ${paymentStatusLabel(order.payment_status)}
${details ? `\n${details}` : ""}
`.trim()
      : `
${baseContent}

Data: ${formatDate(order.created_at)}
`.trim();

  await sendOrQueueNotification(content);
}

export async function sendOrQueueNotification(content: string) {
  const managerChatIds =
    getManagerTelegramChatIds();

  for (const chatId of managerChatIds) {
    try {
      await sendTelegramMessage(
        chatId,
        content
      );
    } catch (e) {
      console.error(
        "Erro ao enviar notificação Telegram para gestor:",
        e
      );
      await prisma.managerNotification.create({
        data: {
          phone:
            `telegram-${chatId}`,
          content,
        },
      });
    }
  }
}

async function drainManagerQueue(phone: string) {
  const chatId =
    phone.replace(
      /^telegram-/,
      ""
    );

  const pending = await prisma.managerNotification.findMany({
    where: {
      phone: {
        in: [
          phone,
          `telegram-${chatId}`,
        ],
      },
      sent_at:
        null,
    },
    orderBy: { created_at: "asc" },
  });

  for (const notification of pending) {
    try {
      await sendTelegramMessage(
        chatId,
        notification.content
      );
      await prisma.managerNotification.update({
        where: { id: notification.id },
        data: { sent_at: new Date() },
      });
    } catch (e) {
      console.error("Erro ao enviar notificação pendente:", e);
    }
  }
}
