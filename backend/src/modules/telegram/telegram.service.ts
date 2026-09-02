import axios from "axios";

function getBotToken() {
  return String(
    process.env.TELEGRAM_BOT_TOKEN ||
    ""
  ).trim();
}

export function getManagerTelegramChatIds() {
  return String(
    process.env.TELEGRAM_MANAGER_CHAT_IDS ||
    ""
  )
    .split(",")
    .map((chatId) =>
      chatId.trim()
    )
    .filter(Boolean);
}

export function isManagerTelegramChat(
  chatId: string | number
) {
  const normalizedChatId =
    String(chatId);

  return getManagerTelegramChatIds()
    .includes(normalizedChatId);
}

export async function sendTelegramMessage(
  chatId: string | number,
  text: string
) {
  const botToken =
    getBotToken();

  if (!botToken) {
    throw new Error(
      "TELEGRAM_BOT_TOKEN não configurado"
    );
  }

  const response =
    await axios.post(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        chat_id:
          chatId,
        text,
        disable_web_page_preview:
          false,
      }
    );

  return response.data;
}
