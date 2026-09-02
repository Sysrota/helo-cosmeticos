import {
  MessageCircle,
  Minus,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  useLocation,
} from "react-router-dom";

import {
  api,
} from "../services/api";

const CHAT_SESSION_KEY =
  "helo_site_chat_session";

const CHAT_DISMISSED_KEY =
  "helo_site_chat_dismissed";

const CHAT_STARTED_KEY =
  "helo_site_chat_started";

function getSessionId() {
  const saved =
    localStorage.getItem(
      CHAT_SESSION_KEY
    );

  if (saved) {
    return saved;
  }

  const generated =
    crypto.randomUUID();

  localStorage.setItem(
    CHAT_SESSION_KEY,
    generated
  );

  return generated;
}

function buildSiteContext(
  location
) {
  const path =
    location.pathname;

  if (
    path.startsWith("/produto/")
  ) {
    const productId =
      path.split("/produto/")[1];

    return [
      "origem=produto",
      `produto_id=${productId}`,
      `pagina=${path}`,
    ].join("\n");
  }

  if (
    path.startsWith("/produtos")
  ) {
    return [
      "origem=produtos",
      `pagina=${path}`,
    ].join("\n");
  }

  if (
    path.startsWith("/carrinho")
  ) {
    return [
      "origem=carrinho",
      `pagina=${path}`,
    ].join("\n");
  }

  return [
    path === "/"
      ? "origem=home"
      : "origem=site",
    `pagina=${path}`,
  ].join("\n");
}

function formatMessage(
  text
) {
  const lines =
    text.split("\n");

  return lines
    .map((line, lineIndex) => {
      const parts =
        line.split(
          /(https?:\/\/[^\s]+)/g
        );

      return (
        <span key={`${line}-${lineIndex}`}>
          {parts.map((part, partIndex) => {
            if (
              /^https?:\/\//.test(part)
            ) {
              return (
                <a
                  key={`${part}-${partIndex}`}
                  href={part}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold underline underline-offset-2"
                >
                  {part}
                </a>
              );
            }

            return part;
          })}

          {lineIndex < lines.length - 1 && <br />}
        </span>
      );
    });
}

export default function SiteChatModal() {
  const location =
    useLocation();
  const [open, setOpen] =
    useState(false);
  const [messages, setMessages] =
    useState([]);
  const [input, setInput] =
    useState("");
  const [sending, setSending] =
    useState(false);
  const [error, setError] =
    useState("");
  const sessionIdRef =
    useRef(null);
  const messagesEndRef =
    useRef(null);
  const chatRef =
    useRef(null);
  const startedRef =
    useRef(false);
  const lastContextRef =
    useRef("");

  const siteContext =
    useMemo(
      () => buildSiteContext(location),
      [location]
    );

  useEffect(() => {
    sessionIdRef.current =
      getSessionId();

    const previousSession =
      sessionStorage.getItem(
        CHAT_STARTED_KEY
      );

    if (
      previousSession !==
      sessionIdRef.current
    ) {
      sessionStorage.removeItem(
        CHAT_DISMISSED_KEY
      );
    }

    return undefined;
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }

    messagesEndRef.current
      ?.scrollIntoView({
        behavior:
          "smooth",
      });
  }, [
    messages,
    open,
  ]);

  useEffect(() => {
    if (
      !open ||
      !sessionIdRef.current ||
      lastContextRef.current === siteContext
    ) {
      return;
    }

    const isFirstContext =
      !startedRef.current;

    startedRef.current =
      true;
    lastContextRef.current =
      siteContext;

    async function syncCurrentPage() {
      setSending(true);
      setError("");

      try {
        const response =
          await api.post(
            "/ai/web-chat",
            {
              session_id:
                sessionIdRef.current,
              message:
                isFirstContext
                  ? "ATENDIMENTO_INICIADO_PELO_SITE"
                  : "ATENDIMENTO_PAGINA_ATUALIZADA_PELO_SITE",
              site_context:
                siteContext,
            }
          );

        sessionStorage.setItem(
          CHAT_STARTED_KEY,
          sessionIdRef.current
        );

        setMessages((current) => [
          ...current,
          {
            id:
              `agent-${response.data.assistant_message_id}`,
            sender:
              "agent",
            content:
              response.data.reply,
          },
        ]);
      } catch {
        setMessages((current) => [
          ...current,
          {
            id:
              `greeting-fallback-${Date.now()}`,
            sender:
              "agent",
            content:
              "Oi, sou a Helô. Que bom ter você aqui. Como posso te ajudar a viver uma experiência maravilhosa no site e conhecer melhor nossos produtos?",
          },
        ]);
        setError(
          "Não consegui carregar o contexto da página agora."
        );
      } finally {
        setSending(false);
      }
    }

    syncCurrentPage();
  }, [
    open,
    siteContext,
  ]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    function handlePointerDown(
      event
    ) {
      if (
        chatRef.current &&
        !chatRef.current.contains(
          event.target
        )
      ) {
        setOpen(false);
      }
    }

    document.addEventListener(
      "pointerdown",
      handlePointerDown
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handlePointerDown
      );
    };
  }, [
    open,
  ]);

  function minimizeChat() {
    setOpen(false);
  }

  function closeChat() {
    sessionStorage.setItem(
      CHAT_DISMISSED_KEY,
      "true"
    );
    setOpen(false);
  }

  async function handleSubmit(
    event
  ) {
    event.preventDefault();

    const text =
      input.trim();

    if (
      !text ||
      sending
    ) {
      return;
    }

    setInput("");
    setError("");
    setSending(true);

    const userMessage = {
      id:
        `user-${Date.now()}`,
      sender:
        "client",
      content:
        text,
    };

    setMessages((current) => [
      ...current,
      userMessage,
    ]);

    try {
      const response =
        await api.post(
          "/ai/web-chat",
          {
            session_id:
              sessionIdRef.current,
            message:
              text,
            site_context:
              siteContext,
          }
        );

      setMessages((current) => [
        ...current,
        {
          id:
            `agent-${response.data.assistant_message_id}`,
          sender:
            "agent",
          content:
            response.data.reply,
        },
      ]);
    } catch {
      setError(
        "Não consegui responder agora. Tente novamente em instantes."
      );
    } finally {
      setSending(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Abrir atendimento da Helô"
        className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(0.9rem,env(safe-area-inset-right))] z-50 flex h-14 items-center gap-2 rounded-full border border-white/70 bg-helo-dark px-5 text-sm font-bold text-white shadow-[0_18px_42px_rgba(217,83,111,0.45)] transition hover:scale-105 sm:bottom-[max(1.5rem,env(safe-area-inset-bottom))] sm:right-[max(1.5rem,env(safe-area-inset-right))]"
      >
        <MessageCircle size={22} />
        Atendimento
      </button>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-50">
      <section
        ref={chatRef}
        role="dialog"
        aria-label="Atendimento da Helô"
        className="pointer-events-auto fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-[max(0.75rem,env(safe-area-inset-right))] flex h-[min(72vh,560px)] w-[calc(100vw-1.5rem)] max-w-[390px] flex-col overflow-hidden rounded-2xl bg-white text-left shadow-2xl sm:bottom-[max(1.5rem,env(safe-area-inset-bottom))] sm:right-[max(1.5rem,env(safe-area-inset-right))] sm:h-[560px]"
      >
        <header className="flex items-center gap-3 border-b border-rose-100 bg-white px-4 py-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-helo-dark">
            <Sparkles size={20} />
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-bold text-helo-dark">
              Atendimento Helô
            </h2>
          </div>

          <button
            type="button"
            onClick={minimizeChat}
            aria-label="Minimizar atendimento"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-gray-500 transition hover:bg-gray-100 hover:text-helo-dark"
          >
            <Minus size={20} />
          </button>

          <button
            type="button"
            onClick={closeChat}
            aria-label="Fechar atendimento"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-gray-500 transition hover:bg-gray-100 hover:text-helo-dark"
          >
            <X size={20} />
          </button>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto bg-rose-50/45 px-4 py-4">
          {messages.map((message) => {
            const isClient =
              message.sender === "client";

            return (
              <div
                key={message.id}
                className={`flex ${isClient ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[86%] overflow-hidden break-words rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm [overflow-wrap:anywhere] ${
                    isClient
                      ? "rounded-br-md bg-helo-dark text-white"
                      : "rounded-bl-md bg-white text-helo-dark"
                  }`}
                >
                  {formatMessage(message.content)}
                </div>
              </div>
            );
          })}

          {sending && (
            <div className="flex justify-start">
              <div
                aria-label="Atendente digitando"
                className="flex items-center gap-1 rounded-2xl rounded-bl-md bg-white px-4 py-4 shadow-sm"
              >
                <span className="h-2 w-2 rounded-full bg-rose-300" />
                <span className="h-2 w-2 rounded-full bg-rose-300" />
                <span className="h-2 w-2 rounded-full bg-rose-300" />
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        <form
          onSubmit={handleSubmit}
          className="border-t border-rose-100 bg-white p-3"
        >
          {error && (
            <p className="mb-2 text-xs font-medium text-red-600">
              {error}
            </p>
          )}

          <div className="flex items-end gap-2">
            <textarea
              value={input}
              onChange={(event) =>
                setInput(event.target.value)
              }
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey
                ) {
                  event.preventDefault();
                  handleSubmit(event);
                }
              }}
              rows={1}
              placeholder="Digite sua dúvida..."
              className="max-h-28 min-h-11 flex-1 resize-none rounded-2xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-helo-text outline-none transition placeholder:text-gray-400 focus:border-helo-dark focus:bg-white"
            />

            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Enviar mensagem"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-helo-dark text-white shadow-md transition hover:brightness-95 disabled:cursor-not-allowed disabled:bg-gray-300"
            >
              <Send size={18} />
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
