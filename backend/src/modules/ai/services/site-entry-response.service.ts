import {
  searchProductsTool,
} from "../tools/search-products.tool.js";
import {
  prisma,
} from "../../../config/prisma.js";
import {
  getConversationCustomerFirstName,
} from "./customer-name.service.js";

function normalizeText(
  value: string
) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function cleanField(
  value?: string
) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim();
}

function productDisplayName(
  title: string
) {
  return cleanField(title)
    .replace(/\s*-\s*Rotina.*$/i, "")
    .replace(/\s*-\s*Helo Cosméticos.*$/i, "")
    .replace(/\s*-\s*Helô Cosméticos.*$/i, "");
}

function shortText(
  value?: string,
  maxLength = 180
) {
  const cleaned =
    cleanField(value);

  if (
    !cleaned ||
    cleaned.length <= maxLength
  ) {
    return cleaned;
  }

  return `${cleaned.slice(0, maxLength).trim()}...`;
}

function formatPrice(
  value?: number
) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value)
  ) {
    return "";
  }

  return value.toLocaleString("pt-BR", {
    style:
      "currency",
    currency:
      "BRL",
  });
}

function productField(
  product: unknown,
  fields: string[]
) {
  if (
    !product ||
    typeof product !== "object"
  ) {
    return "";
  }

  const record =
    product as Record<string, unknown>;

  for (const field of fields) {
    const value =
      record[field];

    if (
      typeof value === "string" &&
      cleanField(value)
    ) {
      return value;
    }
  }

  return "";
}

function splitHighlights(
  value: string
) {
  return cleanField(value)
    .split(
      /\s+(?=[^\s]+\s)/g
    )
    .map(cleanField)
    .filter(Boolean)
    .reduce<string[]>(
      (items, part) => {
        const last =
          items[items.length - 1];

        if (
          !last ||
          /[\p{Emoji_Presentation}\p{Extended_Pictographic}]/u.test(part)
        ) {
          items.push(part);
          return items;
        }

        items[items.length - 1] =
          `${last} ${part}`;

        return items;
      },
      []
    )
    .slice(0, 6);
}

function fieldValue(
  message: string,
  field: string
) {
  const match =
    message.match(
      new RegExp(
        `(?:^|\\n)${field}=([^\\n]+)`,
        "i"
      )
    );

  return cleanField(
    match?.[1]
  );
}

function naturalProductName(
  message: string
) {
  const match =
    message.match(
      /p[aá]gina do (.+?)(?:\.|\n|$)/i
    );

  const value =
    cleanField(match?.[1]);

  if (
    !value ||
    normalizeText(value).includes("produto da helo")
  ) {
    return "";
  }

  return value;
}

function naturalCategoryName(
  message: string
) {
  const match =
    message.match(
      /categoria (.+?) da hel[oô]/i
    );

  return cleanField(
    match?.[1]
  );
}

function naturalCartItems(
  message: string
) {
  const lines =
    message
      .split(/\r?\n/)
      .map(cleanField)
      .filter(Boolean);

  const items =
    lines
      .filter((line) =>
        line.startsWith("•")
      )
      .map((line) =>
        cleanField(
          line.replace(/^•\s*/, "")
        )
      )
      .filter(Boolean);

  return items.join("; ");
}

function naturalCartValue(
  message: string
) {
  const match =
    message.match(
      /total:\s*([^\n]+)/i
    );

  return cleanField(
    match?.[1]
  );
}

function greeting(
  firstName: string
) {
  return firstName
    ? `Oi, ${firstName}! 😊`
    : "Oi! 😊";
}

function isSiteEntryMessage(
  message: string
) {
  const normalized =
    normalizeText(message);

  return (
    normalized.includes("vim pelo site") ||
    normalized.includes("vim pela pagina") ||
    normalized.includes("vim pela categoria") ||
    normalized.includes("vim pelo carrinho") ||
    normalized.includes("pagina inicial") ||
    normalized.includes("pagina do") ||
    normalized.includes("meu carrinho") ||
    normalized.includes("contexto do site") ||
    normalized.includes("origem=")
  );
}

function categoryResponse(
  category: string,
  firstName: string
) {
  const normalized =
    normalizeText(category);

  if (
    normalized.includes("skincare") ||
    normalized.includes("pele") ||
    normalized.includes("facial")
  ) {
    return [
      `${greeting(firstName)} Vi que você estava olhando nossa linha de cuidados com a pele.`,
      "Para eu indicar a rotina mais adequada, me conta o que você quer melhorar hoje:",
      "• Oleosidade",
      "• Ressecamento",
      "• Pele sem brilho",
      "• Quero começar uma rotina",
    ].join("\n");
  }

  if (
    normalized.includes("cabelo") ||
    normalized.includes("shampoo") ||
    normalized.includes("condicionador") ||
    normalized.includes("mascara") ||
    normalized.includes("redutor") ||
    normalized.includes("finalizador")
  ) {
    return [
      `${greeting(firstName)} Vi que você estava olhando nossa linha de cuidados com o cabelo.`,
      "Para eu te indicar o cuidado mais adequado, me conta o que você quer melhorar hoje:",
      "• Alinhamento e redução de volume",
      "• Hidratação",
      "• Reconstrução",
      "• Finalização",
    ].join("\n");
  }

  return [
    `${greeting(firstName)} Vi que você estava olhando nossos produtos.`,
    "O que você procura hoje?",
    "• Cuidados com a pele",
    "• Cuidados com o cabelo",
    "• Quero conhecer as duas linhas",
  ].join("\n");
}

function homeResponse(
  firstName: string
) {
  return [
    `${greeting(firstName)} Que bom receber você aqui na Helô Cosméticos.`,
    "O que você procura hoje?",
    "• Cuidados com a pele",
    "• Cuidados com o cabelo",
    "• Quero conhecer as duas linhas",
  ].join("\n");
}

export async function buildSiteEntryResponse({
  message,
  conversationId,
}: {
  message: string;
  conversationId: number;
}) {
  if (!isSiteEntryMessage(message)) {
    return null;
  }

  const customerFirstName =
    await getConversationCustomerFirstName(
      conversationId
    );

  const origin =
    normalizeText(
      fieldValue(message, "origem")
    );
  const productName =
    fieldValue(message, "produto") ||
    naturalProductName(message);
  const productId =
    Number(
      fieldValue(message, "produto_id")
    );
  const category =
    fieldValue(message, "categoria_nome") ||
    fieldValue(message, "categoria") ||
    naturalCategoryName(message);
  const cartItems =
    fieldValue(message, "carrinho_itens") ||
    naturalCartItems(message);
  const cartValue =
    fieldValue(message, "carrinho_valor") ||
    naturalCartValue(message);
  const genericProductPage =
    normalizeText(message)
      .includes("pagina de um produto");

  if (
    origin === "carrinho" ||
    cartItems && !productName
  ) {
    return [
      `${greeting(customerFirstName)} Vi que você ${
        origin === "carrinho"
          ? "está com"
          : "adicionou"
      } ${cartItems} no carrinho.`,
      cartValue
        ? `O total está em ${cartValue}.`
        : "",
      "Posso ajudar você a finalizar sua compra por aqui.",
    ].filter(Boolean)
      .join("\n");
  }

  if (
    origin === "produto" ||
    productName ||
    productId ||
    genericProductPage
  ) {
    const productById =
      Number.isFinite(productId) &&
      productId > 0
        ? await prisma.product.findUnique({
            where: {
              id:
                productId,
            },
          })
        : null;
    const products =
      productById
        ? []
        : productName
          ? await searchProductsTool({
            query:
              productName || message,
            conversationId,
          })
          : [];
    const product =
      productById ||
      products[0];

    if (productById) {
      await prisma.conversation.updateMany({
        where: {
          id:
            conversationId,
        },

        data: {
          last_product_id:
            productById.id,
        },
      });
    }

    const displayName =
      (
        product
          ? productDisplayName(product.title)
          : productDisplayName(productName)
      ) || "produto";
    const productSummary =
      product
        ? shortText(
            productField(
              product,
              [
                "sales_title",
                "subtitle",
                "description",
                "expected_experience",
                "o_que_vai_sentir",
                "meta_description",
              ]
            )
          )
        : "";
    const productHighlights =
      product
        ? splitHighlights(
            productField(product, [
              "highlights",
              "destaques",
            ])
          )
        : [];
    const productPrice =
      product
        ? formatPrice(
            product.price
          )
        : "";

    return [
      `${greeting(customerFirstName)} Vi que você estava olhando o ${displayName}.`,
      productSummary,
      productHighlights.length
        ? [
            "Ele tem como destaque:",
            ...productHighlights.map(
              (highlight) =>
                `• ${highlight}`
            ),
          ].join("\n")
        : "",
      productPrice
        ? `Hoje ele está por ${productPrice}.`
        : "",
      cartItems
        ? "Também vi que você já tem item no carrinho."
        : "",
      "Posso te explicar como usar, tirar dúvidas ou ajudar a finalizar sua compra.",
    ].filter(Boolean)
      .join("\n");
  }

  if (
    origin === "categoria" ||
    origin === "produtos" ||
    category
  ) {
    return categoryResponse(
      category,
      customerFirstName
    );
  }

  if (
    origin === "home" ||
    origin === "site" ||
    normalizeText(message).includes("pagina inicial")
  ) {
    return homeResponse(
      customerFirstName
    );
  }

  return null;
}
