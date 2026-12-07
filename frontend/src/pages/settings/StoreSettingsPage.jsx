import {
  useEffect,
  useState,
} from "react";
import Formatter from "../../utils/Formatter.js";

const API_URL =
  import.meta.env.VITE_API_URL ||
  "/api";

const PAYMENT_METHODS = [
  {
    id: "pix",
    label: "PIX",
  },
  {
    id: "credit_card",
    label: "Cartão de Crédito",
  },
  {
    id: "boleto",
    label: "Boleto Bancário",
  },
];

function normalizePaymentMethods(methods = []) {
  return PAYMENT_METHODS.map((method) => {
    const current =
      methods.find((item) =>
        item.id === method.id
      );

    return {
      ...method,
      enabled:
        current
          ? current.enabled !== false
          : method.id !== "boleto",
    };
  });
}

export default function StoreSettingsPage() {

  const [config, setConfig] =
    useState(null);

  const [saving, setSaving] =
    useState(false);

  async function loadConfig() {

    const res =
      await fetch(
        `${API_URL}/store-config`
      );

    const data =
      await res.json();

    setConfig({
      ...data,
      payment_methods:
        normalizePaymentMethods(
          data.payment_methods
        ),
      show_secure_purchase:
        data.show_secure_purchase !==
        false,
    });
  }

  useEffect(() => {

    loadConfig();

  }, []);

  async function saveConfig() {

    try {

      setSaving(true);

      const response = await fetch(
        `${API_URL}/store-config`,
        {
          method: "PUT",

          headers: {
            "Content-Type":
              "application/json",
            Authorization:
              `Bearer ${localStorage.getItem("auth_token") || ""}`,
          },

          body: JSON.stringify(
            config
          ),
        }
      );

      if (!response.ok) throw new Error("Falha ao salvar configurações");
      alert(
        "Configurações salvas!"
      );

    } catch (error) {

      console.log(error);

      alert(
        "Erro ao salvar"
      );

    } finally {

      setSaving(false);
    }
  }

  function updatePaymentMethod(
    methodId,
    enabled
  ) {
    setConfig({
      ...config,
      payment_methods:
        normalizePaymentMethods(
          config.payment_methods
        ).map((method) =>
          method.id === methodId
            ? {
                ...method,
                enabled,
              }
            : method
        ),
    });
  }

  if (!config) {

    return (
      <div className="
        min-h-screen
        flex
        items-center
        justify-center
      ">
        Carregando...
      </div>
    );
  }

  return (
    <div className="
      bg-zinc-100
      min-h-screen
      p-3
      md:p-6
    ">

      <div className="
        max-w-5xl
        mx-auto

        flex
        flex-col
        gap-6
      ">

        {/* HEADER */}
        <div className="
          bg-white
          border
          rounded-2xl
          p-5
          md:p-6

          flex
          flex-col
          md:flex-row

          md:items-center
          md:justify-between

          gap-4
        ">

          <div>

            <h1 className="
              text-2xl
              md:text-3xl
              font-bold
            ">
              Configurações da Loja
            </h1>

            <p className="
              text-zinc-500
              mt-1
            ">
              Operação da empresa
            </p>
          </div>

          <button
            onClick={saveConfig}

            disabled={saving}

            className="
              bg-black
              text-white

              px-5
              py-3

              rounded-xl
            "
          >
            {saving
              ? "Salvando..."
              : "Salvar"}
          </button>
        </div>

        <section className="rounded-2xl border bg-white p-5">
          <h2 className="text-xl font-semibold">Conteúdo público e políticas</h2>
          <p className="mt-2 text-sm text-zinc-500">Textos exibidos no site. Preços, economia e descontos são calculados pelo cadastro e pelas regras comerciais; não digite valores nos textos.</p>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {Object.entries({ company_name: 'Razão social / identificação da empresa', company_cnpj: 'CNPJ', company_address: 'Endereço comercial', contact_email: 'E-mail de contato', contact_email_label: 'Descrição do canal de e-mail', response_time: 'Prazo de resposta', home_title: 'Título da página inicial', home_intro: 'Introdução da página inicial', catalog_intro: 'Introdução do catálogo completo', skincare_intro: 'Introdução de skincare', cabelos_intro: 'Introdução de cabelos', cpf_explanation: 'Explicação do CPF no checkout', privacy_policy: 'Política de privacidade (Markdown)', terms_of_use: 'Termos de uso (Markdown)', shipping_policy: 'Política de envio (Markdown)' }).map(([key, label]) => <label key={key} className="text-sm text-zinc-600">
              {label}<textarea rows={key.endsWith('policy') || key === 'terms_of_use' ? 12 : 3} className="mt-2 w-full rounded-xl border p-3 text-zinc-900" value={config.public_content?.[key] || ''} onChange={(event) => setConfig({ ...config, public_content: { ...config.public_content, [key]: event.target.value } })} />
            </label>)}
          </div>
        </section>
        {/* PAGAMENTOS */}
        <div className="
          bg-white
          border
          rounded-2xl
          p-5
        ">

          <h2 className="
            text-xl
            font-semibold
            mb-2
          ">
            Comercial
          </h2>

          <p className="mb-5 text-sm leading-6 text-zinc-500">
            Regras que aparecem no site, na IA e afetam checkout/pagamento.
          </p>

          <div className="
            flex
            flex-col
            gap-4
          ">

            <div className="grid gap-4 md:grid-cols-3">
              <label className="text-sm text-zinc-600">
                Desconto no PIX (%)
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={config.pix_discount_percent ?? 10}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      pix_discount_percent:
                        Number(e.target.value),
                    })
                  }
                  className="mt-2 h-12 w-full rounded-xl border px-4 text-zinc-900"
                />
              </label>

              <label className="text-sm text-zinc-600">
                Parcelas sem juros
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={config.card_interest_free_installments ?? 3}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      card_interest_free_installments:
                        Number(e.target.value),
                    })
                  }
                  className="mt-2 h-12 w-full rounded-xl border px-4 text-zinc-900"
                />
              </label>

              <label className="text-sm text-zinc-600">
                Máximo de parcelas
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={config.card_max_installments ?? 12}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      card_max_installments:
                        Number(e.target.value),
                    })
                  }
                  className="mt-2 h-12 w-full rounded-xl border px-4 text-zinc-900"
                />
              </label>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
              <p className="text-sm font-semibold text-zinc-900">
                Formas de pagamento
              </p>

              <div className="mt-3 grid gap-3 md:grid-cols-3">
                {normalizePaymentMethods(config.payment_methods).map((method) => (
                  <label
                    key={method.id}
                    className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm font-medium text-zinc-700"
                  >
                    <input
                      type="checkbox"
                      checked={method.enabled}
                      onChange={(event) =>
                        updatePaymentMethod(
                          method.id,
                          event.target.checked
                        )
                      }
                      className="h-5 w-5"
                    />
                    {method.label}
                  </label>
                ))}
              </div>
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
              <input
                type="checkbox"
                checked={config.show_secure_purchase !== false}
                onChange={(event) =>
                  setConfig({
                    ...config,
                    show_secure_purchase:
                      event.target.checked,
                  })
                }
                className="mt-1 h-5 w-5"
              />
              <span>
                <span className="block font-medium text-zinc-900">
                  Exibir "Compra segura"
                </span>
                <span className="mt-1 block text-sm leading-6 text-zinc-500">
                  A IA e os textos comerciais só mencionam esse benefício quando
                  esta opção estiver habilitada.
                </span>
              </span>
            </label>

            <p className="rounded-xl bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-800">
              As parcelas sem juros divulgadas no site devem estar habilitadas
              também na sua conta do Mercado Pago; é o Mercado Pago quem
              confirma a cobrança sem juros no cartão.
            </p>
          </div>
        </div>

        {/* FRETE */}
        <div className="
          bg-white
          border
          rounded-2xl
          p-5
        ">

          <h2 className="
            text-xl
            font-semibold
            mb-2
          ">
            Entrega
          </h2>

          <p className="mb-5 text-sm leading-6 text-zinc-500">
            O frete é calculado automaticamente pelo CEP no checkout. Aqui ficam
            apenas as regras que realmente mudam o cálculo.
          </p>

          <div className="
            flex
            flex-col
            gap-5
          ">

            <div>

              <label className="
                text-sm
                text-zinc-500
              ">
                Frete grátis em compras acima de (R$)
              </label>

              <input
                type="number"
                min="0"
                step="0.01"
                value={
                  config.free_shipping_minimum ?? 99
                }
                onChange={(e) =>
                  setConfig({
                    ...config,
                    free_shipping_minimum:
                      Number(e.target.value),
                  })
                }
                className="
                  mb-5
                  mt-2
                  h-12
                  w-full
                  rounded-xl
                  border
                  px-4
                "
              />

              <label className="mb-5 flex items-start gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
                <input
                  type="checkbox"
                  checked={config.moto_uber_enabled ?? true}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      moto_uber_enabled:
                        e.target.checked,
                    })
                  }
                  className="mt-1 h-5 w-5"
                />
                <span>
                  <span className="block font-medium text-zinc-900">
                    Disponibilizar retirada e Moto Uber
                  </span>
                  <span className="mt-1 block text-sm leading-6 text-zinc-500">
                    Retirar em mãos grátis e Moto Uber ficam disponíveis para
                    Goiânia e região metropolitana. Acima do valor de frete
                    grátis, Moto Uber tem valor fixo de R$ 10,00; abaixo disso,
                    o valor é pago ao entregador.
                  </span>
                </span>
              </label>

              <p className="rounded-xl bg-blue-50 px-4 py-3 text-xs leading-5 text-blue-800">
                Transportadoras e valores são consultados automaticamente no
                cálculo de frete. Retirada e Moto Uber aparecem quando
                estiverem ativas e disponíveis para a região.
              </p>
            </div>
          </div>
        </div>

        {/* GESTORES */}
        <div className="
          bg-white
          border
          rounded-2xl
          p-5
        ">

          <h2 className="
            text-xl
            font-semibold
            mb-2
          ">
            Notificações para Gestores
          </h2>

          <p className="mb-5 text-sm leading-6 text-zinc-500">
            Números que recebem notificações administrativas da IA (vendas, pedidos etc).
            O gestor precisa enviar uma mensagem para a IA para abrir a janela de 24h.
          </p>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-sm text-zinc-600">
              Gestor 1 — WhatsApp
              <input
                type="text"
                placeholder="(62) 9 9999-9999"
                value={Formatter.telefone(config.manager_phone_1 ?? "")}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    manager_phone_1: Formatter.onlyNumbers(e.target.value),
                  })
                }
                className="mt-2 h-12 w-full rounded-xl border px-4 text-zinc-900"
              />
            </label>

            <label className="text-sm text-zinc-600">
              Gestor 2 — WhatsApp
              <input
                type="text"
                placeholder="(62) 9 9999-9999"
                value={Formatter.telefone(config.manager_phone_2 ?? "")}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    manager_phone_2: Formatter.onlyNumbers(e.target.value),
                  })
                }
                className="mt-2 h-12 w-full rounded-xl border px-4 text-zinc-900"
              />
            </label>
          </div>

          <p className="mt-4 rounded-xl bg-blue-50 px-4 py-3 text-xs leading-5 text-blue-800">
            A IA envia pings de renovação a cada 30 minutos após 19h sem resposta do gestor,
            para manter a janela de 24h ativa e evitar cobranças da Meta por mensagens template.
            Notificações enviadas fora da janela ficam na fila e são entregues quando o gestor responder.
          </p>
        </div>

        {/* ATENDIMENTO */}
        <div className="
          bg-white
          border
          rounded-2xl
          p-5
        ">

          <h2 className="
            text-xl
            font-semibold
            mb-2
          ">
            Atendimento e IA
          </h2>

          <p className="mb-5 text-sm leading-6 text-zinc-500">
            Textos usados para orientar a IA nas conversas com clientes.
          </p>

          <label className="mb-2 block text-sm font-medium text-zinc-700">
            Horário comercial
          </label>

          <textarea
            value={
              config.business_hours
            }

            onChange={(e) =>
              setConfig({
                ...config,

                business_hours:
                  e.target.value,
              })
            }

            rows={4}

            className="
              w-full
              border
              rounded-2xl
              px-4
              py-3
            "
          />

          <label className="mb-2 mt-5 block text-sm font-medium text-zinc-700">
            Política de troca
          </label>

          <textarea
            value={
              config.exchange_policy
            }

            onChange={(e) =>
              setConfig({
                ...config,

                exchange_policy:
                  e.target.value,
              })
            }

            rows={5}

            className="
              w-full
              border
              rounded-2xl
              px-4
              py-3
            "
          />

          <label className="mb-2 mt-5 block text-sm font-medium text-zinc-700">
            Regras da IA
          </label>

          <textarea
            value={
              config.ai_rules
            }

            onChange={(e) =>
              setConfig({
                ...config,

                ai_rules:
                  e.target.value,
              })
            }

            rows={6}

            className="
              w-full
              border
              rounded-2xl
              px-4
              py-3
            "
          />
        </div>
      </div>
    </div>
  );
}
