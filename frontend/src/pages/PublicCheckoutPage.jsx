import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Lock,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
  TicketPercent,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import { OrderCreditCardCard } from "../components/orders/OrderCreditCardCard";
import { OrderPixCard } from "../components/orders/OrderPixCard";
import { OrderBoletoCard } from "../components/orders/OrderBoletoCard";
import ShippingEstimate from "../components/ShippingEstimate";
import { validShippingQuote, selectedQuoteOption } from "../utils/shippingQuote";
import UpsellProducts from "../components/UpsellProducts";
import ProductImagePreview from "../components/ProductImagePreview";
import { useCart } from "../context/CartContext";
import { api } from "../services/api";
import Formatter from "../utils/Formatter";
import { socket } from "../websocket/socket";
import { useCommercialPolicy } from "../context/useCommercialPolicy";
import {
  buildMetaContentIds,
  buildMetaContents,
  buildMetaNumItems,
  getFbc,
  getFbp,
  trackMetaCustomEvent,
  trackMetaEvent,
} from "../services/metaPixel";

const API_URL =
  import.meta.env.VITE_API_URL ||
  "/api";
const INFLUENCER_COUPON_STORAGE_KEY =
  "helo_influencer_coupon";

const steps = [
  { id: 1, label: "Dados" },
  { id: 2, label: "Entrega" },
  { id: 3, label: "Pagamento" },
];

const emptyCustomer = {
  email: "",
  name: "",
  phone: "",
  cpf: "",
  zipcode: "",
  street: "",
  number: "",
  complement: "",
  district: "",
  city: "",
  state: "",
};

function formatMoney(value) {
  return Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatShippingPrice(value) {
  return Number(value) === 0
    ? "Grátis"
    : formatMoney(value);
}

function formatShippingOptionPrice(option) {
  if (
    String(option?.name || "").startsWith("Moto Uber") &&
    Number(option?.price || 0) === 0
  ) {
    return "Grátis";
  }

  return formatShippingPrice(
    option?.price ?? 0
  );
}

function isLocalDeliveryOption(option) {
  const name = String(option?.name || "");

  return (
    name.startsWith("Moto Uber") ||
    name.startsWith("Retirar em mãos")
  );
}

function getPublicShippingLabel(option) {
  return isLocalDeliveryOption(option)
    ? option.name
    : "Transportadora";
}

function getCheckoutImageUrl(item) {
  const image =
    item.product?.images?.[0]?.image_url ||
    item.product?.image_url ||
    "";
  const apiBase =
    API_URL.replace(/\/$/, "");

  if (!image) {
    return "";
  }

  if (
    image.startsWith("http") ||
    image.startsWith("data:") ||
    image === apiBase ||
    image.startsWith(`${apiBase}/`)
  ) {
    return image;
  }

  return `${apiBase}${image.startsWith("/") ? "" : "/"}${image}`;
}

function itemProductId(item) {
  return item.product_id ?? item.id;
}

function getOrderDisplayNumber(order) {
  return order?.order_number || order?.id;
}

function getCouponFromSearch(search) {
  const params =
    new URLSearchParams(search);
  const code =
    params.get("cupom") ||
    params.get("coupon") ||
    params.get("ref") ||
    "";

  return code.trim().toUpperCase();
}

function getSavedInfluencerCoupon() {
  return (
    localStorage.getItem(
      INFLUENCER_COUPON_STORAGE_KEY
    ) || ""
  )
    .trim()
    .toUpperCase();
}

function mergeCartItems(items) {
  return items.reduce((combined, item) => {
    const existingIndex = combined.findIndex(
      (currentItem) =>
        itemProductId(currentItem) ===
        itemProductId(item)
    );

    if (existingIndex < 0) {
      return [
        ...combined,
        {
          ...item,
          quantity: Number(item.quantity || 1),
        },
      ];
    }

    return combined.map((currentItem, index) =>
      index === existingIndex
        ? {
          ...currentItem,
          quantity:
            Number(currentItem.quantity || 1) +
            Number(item.quantity || 1),
        }
        : currentItem
    );
  }, []);
}

function InputField({
  className = "",
  error,
  label,
  help,
  helpId,
  ...props
}) {
  return (
    <div className={className}><label className="block">
      <span className="mb-2 block text-[13px] font-medium text-zinc-700">
        {label}
      </span>
      <input
        {...props}
        aria-describedby={help ? helpId : undefined}
        className={`
          h-14 w-full rounded-2xl border bg-white px-4 text-sm text-zinc-900
          outline-none transition
          ${error
            ? "border-red-300 ring-2 ring-red-50"
            : "border-[#eadfe3] focus:border-[#d85c7a] focus:ring-4 focus:ring-[#fbe9ee]"}
        `}
      />
      </label>
      {help && <span id={helpId} className="mt-2 block text-xs leading-5 text-zinc-500">{help}</span>}
      {error && (
        <span className="mt-1.5 block text-xs text-red-600">
          {error}
        </span>
      )}
    </div>
  );
}

export default function PublicCheckoutPage() {
  const commercialPolicy = useCommercialPolicy();
  const {
    pix_discount_percent: pixDiscountPercent,
    cardLabel,
    freeShippingLabel,
    free_shipping_minimum: shippingMinimum,
    loaded: policyLoaded,
    public_content: publicContent,
    card_max_installments: maxInstallments,
  } = useCommercialPolicy();
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const {
    cart,
    shippingQuote,
    clearCart,
    addToCart,
    removeFromCart,
    setCart,
    increaseQuantity,
    decreaseQuantity,
  } = useCart();
  const directPurchaseItem =
    location.state?.directPurchaseItem || null;

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(Boolean(id));
  const [saving, setSaving] = useState(false);
  const [order, setOrder] = useState(null);
  const [paymentApproved, setPaymentApproved] = useState(false);
  const [resumeOpen, setResumeOpen] = useState(true);
  const [customer, setCustomer] = useState(() => ({ ...emptyCustomer, zipcode: shippingQuote?.cep || "" }));
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState("");
  const [loadingAddress, setLoadingAddress] = useState(false);
  const [loadingShipping, setLoadingShipping] = useState(false);
  const [shippingOptions, setShippingOptions] = useState([]);
  const [selectedShipping, setSelectedShipping] = useState(null);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState("pix");
  const [influencerCouponCode, setInfluencerCouponCode] = useState(() =>
    getCouponFromSearch(location.search) ||
    getSavedInfluencerCoupon()
  );
  const [couponCode, setCouponCode] = useState(() =>
    getCouponFromSearch(location.search) ||
    getSavedInfluencerCoupon()
  );
  const [couponPreview, setCouponPreview] = useState(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [pixData, setPixData] = useState(null);
  const [loadingPix, setLoadingPix] = useState(false);
  const [boletoData, setBoletoData] = useState(null);
  const [loadingBoleto, setLoadingBoleto] = useState(false);
  const [directPurchaseCart, setDirectPurchaseCart] = useState(() =>
    directPurchaseItem
      ? mergeCartItems([directPurchaseItem, ...cart])
      : []
  );
  const addressRequestRef = useRef(0);
  const purchaseTrackedRef = useRef(null);
  const autoCouponAppliedRef = useRef("");

  // InitiateCheckout com event_id é disparado em createOrderFromCart (quando
  // o pedido é criado), garantindo deduplicação correta com o order.id.
  // O disparo antigo sem event_id (no mount) foi removido para evitar duplicação.

  useEffect(() => {
    const codeFromUrl =
      getCouponFromSearch(
        location.search
      );

    if (!codeFromUrl) {
      return;
    }

    localStorage.setItem(
      INFLUENCER_COUPON_STORAGE_KEY,
      codeFromUrl
    );
    setInfluencerCouponCode(
      codeFromUrl
    );
    setCouponCode(
      codeFromUrl
    );
    autoCouponAppliedRef.current = "";
  }, [
    location.search,
  ]);

  useEffect(() => {
    if (
      !id &&
      !cart.length &&
      !directPurchaseItem &&
      !order &&
      !saving
    ) {
      navigate("/carrinho", { replace: true });
      return;
    }

    if (!id) {
      setLoading(false);
    }
  }, [
    cart.length,
    directPurchaseItem,
    id,
    navigate,
    order,
    saving,
  ]);

  useEffect(() => {
    if (!id) {
      return undefined;
    }

    let active = true;

    async function loadOrder() {
      try {
        const { data } = await api.get(`/orders/${id}`);

        if (!active) {
          return;
        }

        const savedAddress =
          data.contact?.addresses?.[0];

        setOrder(data);
        setCouponCode(
          data.coupon_code || ""
        );
        setCouponPreview(null);
        setStep(
          data.shipping_method
            ? 3
            : savedAddress
              ? 2
              : 1
        );
        setSelectedPaymentMethod(
          data.payment_method === "credit_card"
            ? "credit_card"
            : data.payment_method === "boleto"
              ? "boleto"
              : "pix"
        );
        setPixData(
          data.pix_code
            ? {
              qr_code: data.pix_code,
              qr_code_base64: data.pix_qrcode,
              amount: data.total,
              discount: data.discount,
            }
            : null
        );
        setBoletoData(
          data.boleto_url || data.boleto_barcode
            ? {
              boleto_url: data.boleto_url,
              boleto_barcode: data.boleto_barcode,
              amount: data.total,
            }
            : null
        );
        setCustomer((previous) => ({
          ...previous,
          name: data.contact?.name || previous.name,
          email: data.contact?.email || previous.email,
          phone: data.contact?.phone || previous.phone,
          cpf: data.contact?.cpf || previous.cpf,
          zipcode: savedAddress?.cep || previous.zipcode,
          street: savedAddress?.street || previous.street,
          number: savedAddress?.number || previous.number,
          complement: savedAddress?.complement || previous.complement,
          district: savedAddress?.district || previous.district,
          city: savedAddress?.city || previous.city,
          state: savedAddress?.state || previous.state,
        }));
      } catch {
        if (active) {
          setOrder(null);
          setNotice("Não foi possível carregar este pedido.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadOrder();

    return () => {
      active = false;
    };
  }, [
    id,
  ]);

  useEffect(() => {
    if (!id) {
      return undefined;
    }

    function handleOrderUpdated(updatedOrder) {
      if (updatedOrder.id !== Number(id)) {
        return;
      }

      setOrder(updatedOrder);

      if (
        updatedOrder.payment_status === "approved" ||
        updatedOrder.payment_status === "paid"
      ) {
        setPaymentApproved(true);
        // Purchase é rastreado pela OrderTrackingPage (com dados completos)
        // e pela Conversions API no backend. Não disparar aqui para evitar
        // evento incompleto (sem items) e duplicação com event_id.
      }
    }

    socket.on("order_updated", handleOrderUpdated);

    return () => {
      socket.off("order_updated", handleOrderUpdated);
    };
  }, [id]);

  const checkoutCart = useMemo(
    () => directPurchaseItem
      ? directPurchaseCart
      : cart,
    [cart, directPurchaseCart, directPurchaseItem]
  );

  const checkoutItems = useMemo(() => {
    if (order?.items) {
      return order.items;
    }

    return checkoutCart.map((item) => ({
      product_id: item.product_id ?? item.id,
      quantity: item.quantity || 1,
      unit_price: item.price,
      product: {
        title: item.title,
        free_shipping: item.free_shipping,
        subtitle: item.subtitle || "",
        images: item.image ? [{ image_url: item.image }] : [],
      },
    }));
  }, [checkoutCart, order]);

  const subtotal = useMemo(
    () =>
      checkoutItems.reduce(
        (value, item) =>
          value + Number(item.unit_price) * Number(item.quantity || 1),
        0
      ),
    [checkoutItems]
  );

  useEffect(() => {
    if (
      !order &&
      couponPreview &&
      Number(couponPreview.totals?.subtotal || 0) !==
        Number(subtotal || 0)
    ) {
      setCouponPreview(null);
      setNotice("O carrinho mudou. Aplique o cupom novamente para recalcular o desconto.");
    }
  }, [
    couponPreview,
    order,
    subtotal,
  ]);

  const estimatedOption = validShippingQuote(shippingQuote, checkoutItems, commercialPolicy, customer.zipcode) ? selectedQuoteOption(shippingQuote) : null;

  const shippingPrice = Number(
    selectedShipping?.price ??
    order?.shipping ??
    0
  );
  const couponDiscount =
    Number(
      order?.coupon_discount ??
      couponPreview?.totals?.couponDiscount ??
      0
    );
  const appliedCouponCode =
    order?.coupon_code ||
    couponPreview?.coupon?.code ||
    "";
  const total =
    Number(
      Math.max(
        0,
        subtotal +
        shippingPrice -
        couponDiscount
      ).toFixed(2)
    );
  const selectedCoupon =
    order?.coupon ||
    couponPreview?.coupon;
  const couponAllowsPixDiscount =
    !selectedCoupon ||
    selectedCoupon.allow_pix_discount !== false;

  useEffect(() => {
    const code =
      influencerCouponCode
        .trim()
        .toUpperCase();

    if (
      !code ||
      appliedCouponCode ||
      applyingCoupon ||
      autoCouponAppliedRef.current === code ||
      !checkoutItems.length ||
      Number(subtotal || 0) <= 0 ||
      order?.mercado_pago_payment_id ||
      pixData ||
      boletoData
    ) {
      return;
    }

    autoCouponAppliedRef.current =
      code;
    setCouponCode(
      code
    );
    void applyCoupon({
      automatic: true,
      codeOverride: code,
    });
  }, [
    appliedCouponCode,
    applyingCoupon,
    boletoData,
    checkoutItems.length,
    influencerCouponCode,
    order?.mercado_pago_payment_id,
    pixData,
    subtotal,
  ]);

  const pixDiscount =
    step === 3 &&
    selectedPaymentMethod === "pix" &&
    couponAllowsPixDiscount
      ? Number((total * (pixDiscountPercent / 100)).toFixed(2))
      : 0;
  const paymentTotal =
    Number(
      (
        total -
        pixDiscount
      ).toFixed(2)
    );

  function getPixelItems() {
    return checkoutItems.map((item) => ({
      ...item,
      product_id:
        item.product_id ??
        item.product?.id,
      price:
        item.price ??
        item.unit_price,
    }));
  }

  function trackCheckoutEvent(
    eventName,
    extra = {},
    eventId
  ) {
    const items =
      getPixelItems();

    trackMetaEvent(
      eventName,
      {
        currency: "BRL",
        value:
          Number(
            extra.value ??
            paymentTotal ??
            total ??
            subtotal ??
            0
          ),
        contents:
          buildMetaContents(
            items
          ),
        content_ids:
          buildMetaContentIds(
            items
          ),
        content_type:
          "product",
        num_items:
          buildMetaNumItems(
            items
          ),
        ...extra,
      },
      eventId
        ? {
          eventId,
        }
        : undefined
    );
  }

  function trackCheckoutCustomEvent(
    eventName,
    extra = {},
    eventId
  ) {
    const items =
      getPixelItems();

    trackMetaCustomEvent(
      eventName,
      {
        currency:
          "BRL",
        value:
          Number(
            extra.value ??
            paymentTotal ??
            total ??
            subtotal ??
            0
          ),
        contents:
          buildMetaContents(
            items
          ),
        content_ids:
          buildMetaContentIds(
            items
          ),
        content_type:
          "product",
        ...extra,
      },
      eventId
        ? {
          eventId,
        }
        : undefined
    );
  }

  function trackPurchase(
    paidOrder
  ) {
    const orderId =
      paidOrder?.id ||
      order?.id;
    const orderOrigin =
      paidOrder?.origin ||
      order?.origin;

    if (
      !orderId ||
      // Pedido criado manualmente no admin (ex: venda por WhatsApp) — nunca
      // enviar Purchase, pois não veio do funil/anúncios do site.
      orderOrigin === "manual" ||
      purchaseTrackedRef.current ===
        orderId
    ) {
      return;
    }

    purchaseTrackedRef.current =
      orderId;

    trackCheckoutEvent(
      "Purchase",
      {
        value:
          Number(
            paidOrder?.total ??
            paymentTotal ??
            0
          ),
        order_id:
          String(orderId),
      },
      `purchase_${orderId}`
    );
  }

  function updateCustomer(field, value) {
    setCustomer((previous) => ({
      ...previous,
      [field]: value,
    }));
    setErrors((previous) => ({
      ...previous,
      [field]: "",
    }));
    setNotice("");
  }

  function addCheckoutExtra(item) {
    if (
      directPurchaseItem
    ) {
      setDirectPurchaseCart(
        (previous) =>
          mergeCartItems([
            ...previous,
            item,
          ])
      );
    }

    addToCart(
      item
    );
  }

  function removeCheckoutItem(index) {
    if (directPurchaseItem) {
      const item = checkoutCart[index];
      const removedProductId = itemProductId(item);

      setDirectPurchaseCart((previous) =>
        previous.filter((_, itemIndex) => itemIndex !== index)
      );
      setCart((previous) =>
        previous.filter(
          (cartItem) =>
            itemProductId(cartItem) !== removedProductId
        )
      );

      if (checkoutCart.length === 1) {
        navigate("/carrinho", { replace: true });
      }

      return;
    }

    removeFromCart(index);
  }

  function updateCheckoutQuantity(index, change) {
    if (directPurchaseItem) {
      setDirectPurchaseCart((previous) =>
        previous.map((item, itemIndex) =>
          itemIndex === index
            ? {
              ...item,
              quantity: Math.max(
                1,
                Number(item.quantity || 1) + change
              ),
            }
            : item
        )
      );
      return;
    }

    if (change > 0) {
      increaseQuantity(index);
      return;
    }

    decreaseQuantity(index);
  }

  function validatePersonalData() {
    const nextErrors = {};

    if (!customer.name.trim()) {
      nextErrors.name = "Informe seu nome completo.";
    }
    if (!/\S+@\S+\.\S+/.test(customer.email)) {
      nextErrors.email = "Informe um e-mail válido.";
    }
    if (Formatter.onlyNumbers(customer.phone).length < 10) {
      nextErrors.phone = "Informe um celular válido.";
    }
    if (Formatter.onlyNumbers(customer.cpf).length !== 11) {
      nextErrors.cpf = "Informe os 11 digitos do CPF.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  function validateAddress() {
    const nextErrors = {};

    if (Formatter.onlyNumbers(customer.zipcode).length !== 8) {
      nextErrors.zipcode = "Informe um CEP válido.";
    }
    if (!customer.street.trim()) {
      nextErrors.street = "Informe o endereço.";
    }
    if (!customer.number.trim()) {
      nextErrors.number = "Informe o número.";
    }
    if (!customer.district.trim()) {
      nextErrors.district = "Informe o bairro.";
    }
    if (!customer.city.trim()) {
      nextErrors.city = "Informe a cidade.";
    }
    if (!customer.state.trim()) {
      nextErrors.state = "Informe a UF.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function loadAddressByZipcode(zipcode, requestId) {
    try {
      setLoadingAddress(true);
      const { data } = await api.get(
        `/shipping/address/${Formatter.onlyNumbers(zipcode)}`
      );

      if (addressRequestRef.current !== requestId) {
        return;
      }

      setCustomer((previous) => ({
        ...previous,
        zipcode: data.zipcode || previous.zipcode,
        street: data.street || "",
        district: data.district || "",
        city: data.city || "",
        state: data.state || "",
      }));
      setErrors((previous) => ({
        ...previous,
        zipcode: "",
        street: "",
        district: "",
        city: "",
        state: "",
      }));
    } catch {
      if (addressRequestRef.current === requestId) {
        setErrors((previous) => ({
          ...previous,
          zipcode: "CEP não encontrado.",
        }));
      }
    } finally {
      if (addressRequestRef.current === requestId) {
        setLoadingAddress(false);
      }
    }
  }

  function handleZipcodeChange(value) {
    const zipcode = Formatter.cep(
      Formatter.onlyNumbers(value).slice(0, 8)
    );
    const requestId = addressRequestRef.current + 1;

    addressRequestRef.current = requestId;
    setShippingOptions([]);
    setSelectedShipping(null);
    setCustomer((previous) => ({
      ...previous,
      zipcode,
      street: "",
      district: "",
      city: "",
      state: "",
    }));
    setErrors((previous) => ({
      ...previous,
      zipcode: "",
      street: "",
      district: "",
      city: "",
      state: "",
    }));

    if (Formatter.onlyNumbers(zipcode).length === 8) {
      loadAddressByZipcode(zipcode, requestId);
    } else {
      setLoadingAddress(false);
    }
  }

  async function createOrderFromCart() {
    const { data } = await api.post("/checkout", {
      customer,
      cart: checkoutCart,
      coupon_code:
        couponPreview?.coupon?.code ||
        couponCode.trim() ||
        undefined,
      // Dados de correspondência da Meta — persistidos no pedido para a
      // Conversions API usar depois, quando o Purchase for confirmado de
      // forma assíncrona (webhook do Mercado Pago) e não houver mais
      // requisição do navegador para ler esses cookies.
      fbp: getFbp(),
      fbc: getFbc(),
    });

    setOrder(data);
    setCouponPreview(null);

    clearCart();

    trackCheckoutEvent(
      "InitiateCheckout",
      {
        value:
          Number(data.total || subtotal || 0),
        order_id:
          String(data.id),
      },
      `initiate_checkout_${data.id}`
    );

    navigate(`/checkout/${getOrderDisplayNumber(data)}`, { replace: true });
    return data;
  }

  async function continueFromPersonalData() {
    if (!validatePersonalData()) {
      setNotice("Revise os dados indicados para continuar.");
      return;
    }

    try {
      setSaving(true);

      trackCheckoutCustomEvent(
        "CheckoutPersonalDataSubmitted",
        {
          has_order:
            !!order,
        },
        order?.id
          ? `checkout_personal_data_${order.id}`
          : undefined
      );

      if (!order) {
        await createOrderFromCart();
      }

      setNotice("");
      setStep(2);
      if (Formatter.onlyNumbers(customer.zipcode).length === 8 && !customer.street) {
        addressRequestRef.current += 1;
        await loadAddressByZipcode(customer.zipcode, addressRequestRef.current);
      }
    } catch {
      setNotice("Não foi possível iniciar seu pedido. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  async function applyCoupon({
    automatic = false,
    codeOverride = "",
  } = {}) {
    const code =
      (codeOverride || couponCode)
        .trim()
        .toUpperCase();

    if (!code) {
      if (!automatic) {
        setNotice("Informe o código do cupom.");
      }
      return;
    }

    try {
      setApplyingCoupon(true);
      setNotice("");

      if (!order) {
        const { data } =
          await api.post(
            "/coupons/preview",
            {
              code,
              cart:
                checkoutCart,
              shipping_price:
                shippingPrice,
            }
          );

        setCouponPreview(data);
        setCouponCode(data.coupon.code);
        setNotice(
          automatic
            ? "Cupom da influencer aplicado."
            : data.message || "Cupom aplicado."
        );
        return;
      }

      const { data } =
        await api.post(
          `/checkout/${order.id}/coupon`,
          {
            code,
          }
        );

      setOrder(data.order);
      setCouponPreview(null);
      setCouponCode(data.order.coupon_code || code.toUpperCase());
      setPixData(null);
      setBoletoData(null);
      setNotice(
        automatic
          ? "Cupom da influencer aplicado."
          : data.message || "Cupom aplicado."
      );
    } catch (error) {
      if (automatic) {
        localStorage.removeItem(
          INFLUENCER_COUPON_STORAGE_KEY
        );
        setInfluencerCouponCode("");
      }

      setNotice(
        error?.response?.data?.error ||
          "Não foi possível aplicar este cupom."
      );
    } finally {
      setApplyingCoupon(false);
    }
  }

  async function removeCoupon() {
    localStorage.removeItem(
      INFLUENCER_COUPON_STORAGE_KEY
    );
    setInfluencerCouponCode("");
    autoCouponAppliedRef.current = "";

    if (!order) {
      setCouponCode("");
      setCouponPreview(null);
      setNotice("Cupom removido.");
      return;
    }

    try {
      setApplyingCoupon(true);
      setNotice("");

      const { data } =
        await api.delete(
          `/checkout/${order.id}/coupon`
        );

      setOrder(data.order);
      setCouponPreview(null);
      setCouponCode("");
      setPixData(null);
      setBoletoData(null);
      setNotice(data.message || "Cupom removido.");
    } catch (error) {
      setNotice(
        error?.response?.data?.error ||
          "Não foi possível remover o cupom."
      );
    } finally {
      setApplyingCoupon(false);
    }
  }

  async function calculateShipping() {
    if (!validateAddress() || !order) {
      setNotice("Preencha o endereço completo para consultar a entrega.");
      return;
    }

    try {
      setLoadingShipping(true);
      setNotice("");
      trackCheckoutCustomEvent(
        "CheckoutAddressSubmitted",
        {
          order_id:
            String(order.id),
          has_zipcode:
            true,
          has_number:
            !!customer.number,
        },
        `checkout_address_submitted_${order.id}`
      );
      const { data } = await api.post("/shipping/calculate", {
        cep: customer.zipcode,
        order_id: order.id,
      });

      setShippingOptions(data);
      setSelectedShipping(data.find((option) => option.name === shippingQuote?.selectedName) || data[0] || null);
      trackCheckoutCustomEvent(
        "CheckoutShippingCalculated",
        {
          order_id:
            String(order.id),
          options_count:
            data.length,
        },
        `checkout_shipping_calculated_${order.id}`
      );
    } catch {
      setNotice("Não foi possível calcular a entrega para este CEP.");
    } finally {
      setLoadingShipping(false);
    }
  }

  async function continueFromDelivery() {
    if (!selectedShipping) {
      setNotice("Selecione uma opção de entrega para continuar.");
      return;
    }

    try {
      setSaving(true);
      setNotice("");
      const { data } = await api.put(`/checkout/${order.id}/delivery`, {
        customer,
        shipping_method: selectedShipping.name,
      });

      setOrder(data);
      trackCheckoutCustomEvent(
        "CheckoutDeliverySelected",
        {
          value:
            Number(
              data.total ||
              paymentTotal ||
              0
            ),
          order_id:
            String(data.id),
          shipping_method:
            selectedShipping.name,
          shipping_price:
            Number(
              selectedShipping.price || 0
            ),
        },
        `checkout_delivery_selected_${data.id}`
      );
      // AddPaymentInfo é disparado quando o usuário efetivamente escolhe
      // o método (gerar PIX ou confirmar cartão) — não antecipado aqui.
      setStep(3);
    } catch {
      setNotice("Não foi possível salvar a entrega. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  async function generatePix() {
    try {
      setLoadingPix(true);
      setNotice("");
      const { data } = await api.post("/payment/pix", {
        order_id: order.id,
      });
      setPixData(data);
      setOrder((previous) =>
        previous
          ? {
              ...previous,
              total:
                data.amount,
              discount:
                data.discount,
              coupon_discount:
                data.coupon_discount ??
                previous.coupon_discount,
              payment_discount:
                data.payment_discount ??
                previous.payment_discount,
              payment_method:
                "pix",
              payment_status:
                "pending",
            }
          : previous
      );
      trackCheckoutEvent(
        "AddPaymentInfo",
        {
          value:
            Number(
              data.amount ||
              paymentTotal ||
              0
            ),
          order_id:
            String(order.id),
          payment_method:
            "pix",
        },
        `add_payment_info_${order.id}_pix`
      );
    } catch {
      setNotice("Não foi possível gerar o PIX.");
    } finally {
      setLoadingPix(false);
    }
  }

  async function generateBoleto(cpf) {
    try {
      setLoadingBoleto(true);
      setNotice("");
      const { data } = await api.post("/payment/boleto", {
        order_id: order.id,
        cpf: cpf || undefined,
      });
      setBoletoData(data);
      setOrder((previous) =>
        previous
          ? {
              ...previous,
              total:
                data.amount,
              payment_method:
                "boleto",
              payment_status:
                "pending",
            }
          : previous
      );
      trackCheckoutEvent(
        "AddPaymentInfo",
        {
          value: Number(data.amount || paymentTotal || 0),
          order_id: String(order.id),
          payment_method: "boleto",
        },
        `add_payment_info_${order.id}_boleto`
      );
    } catch (error) {
      setNotice(
        error?.response?.data?.error ||
          "Não foi possível gerar o boleto. Verifique seus dados e tente novamente."
      );
    } finally {
      setLoadingBoleto(false);
    }
  }

  function previousStep() {
    setNotice("");
    setErrors({});
    setStep((current) => Math.max(1, current - 1));
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fbf8f8]">
        <p className="text-sm text-zinc-500">Carregando checkout seguro...</p>
      </div>
    );
  }

  if (!order && id) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fbf8f8] px-5 text-center">
        <div className="max-w-md rounded-[28px] border border-[#eee2e6] bg-white p-8 shadow-[0_12px_40px_rgba(68,31,42,0.04)]">
          <p className="font-display text-2xl text-[#43232d]">
            Não foi possível carregar este pedido
          </p>
          <p className="mt-3 text-sm leading-6 text-zinc-500">
            Confira se o link está correto ou fale com nosso atendimento para receber ajuda.
          </p>
          {notice && (
            <p className="mt-4 rounded-2xl bg-red-50 p-3 text-sm text-red-700">
              {notice}
            </p>
          )}
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <Link
              to="/carrinho"
              className="inline-flex h-12 items-center justify-center rounded-2xl border border-[#eadfe3] text-sm font-semibold text-[#873c50] transition hover:bg-[#fff5f7]"
            >
              Ir ao carrinho
            </Link>
            <Link
              to="/contato"
              className="inline-flex h-12 items-center justify-center rounded-2xl bg-[#d85c7a] text-sm font-semibold text-white transition hover:bg-[#c9506d]"
            >
              Atendimento
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fbf8f8] text-zinc-900">
      <header className="border-b border-[#eee2e6] bg-white">
        <div className="mx-auto flex h-[76px] max-w-[1200px] items-center justify-between px-5 lg:px-8">
          <Link to="/" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#d85c7a] text-white">
              <Sparkles size={17} />
            </div>
            <div>
              <p className="font-display text-xl text-[#713a49]">
                Helô Cosméticos
              </p>
              <p className="text-xs text-zinc-500">Checkout seguro</p>
            </div>
          </Link>
          <div className="hidden items-center gap-5 text-xs text-zinc-500 sm:flex">
            <Link to="/carrinho" className="flex items-center gap-1.5 hover:text-[#d85c7a]">
              <ArrowLeft size={14} />
              Voltar ao carrinho
            </Link>
            <span className="h-4 w-px bg-[#eee2e6]" />
            <span className="flex items-center gap-1.5">
              <Lock size={14} className="text-[#d85c7a]" />
              Ambiente protegido
            </span>
          </div>
        </div>
      </header>

      {paymentApproved && (
        <div className="mx-auto mt-6 max-w-[1200px] px-5 lg:px-8">
          <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-800">
            <CheckCircle2 size={20} />
            <div>
              <p className="text-sm font-semibold">Pagamento aprovado</p>
              <p className="text-xs">Seu pedido foi confirmado com sucesso.</p>
              <Link
                to="/acompanhar-pedido"
                state={{
                  orderId:
                    getOrderDisplayNumber(order),
                  email:
                    customer.email,
                }}
                className="mt-2 inline-block text-xs font-semibold underline"
              >
                Acompanhar meu pedido
              </Link>
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-[1200px] px-5 py-6 lg:px-8 lg:py-10">
        <button
          onClick={() => setResumeOpen((open) => !open)}
          className="mb-5 flex w-full items-center justify-between rounded-2xl border border-[#eee2e6] bg-white p-4 lg:hidden"
        >
          <span className="text-left">
            <span className="block text-xs text-zinc-500">Resumo do pedido</span>
            <span className="mt-1 block text-xl font-semibold">{formatMoney(paymentTotal)}</span>
          </span>
          <ChevronDown
            size={18}
            className={`transition-transform ${resumeOpen ? "rotate-180" : ""}`}
          />
        </button>

        <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_390px]">
          <section className="rounded-[28px] border border-[#eee2e6] bg-white p-5 shadow-[0_12px_40px_rgba(68,31,42,0.04)] sm:p-8 lg:p-10">
            <div className="mb-9 flex items-center justify-between gap-2">
              {steps.map((item, index) => {
                const active = step >= item.id;
                const current = step === item.id;

                return (
                  <div key={item.id} className="flex flex-1 items-center last:flex-none">
                    <div className="flex items-center gap-2.5">
                      <span className={`
                        flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold
                        ${active ? "bg-[#d85c7a] text-white" : "bg-[#f5eff1] text-zinc-400"}
                      `}>
                        {step > item.id ? <Check size={16} /> : item.id}
                      </span>
                      <span className={`hidden text-sm sm:block ${current ? "font-semibold text-zinc-900" : "text-zinc-500"}`}>
                        {item.label}
                      </span>
                    </div>
                    {index < steps.length - 1 && (
                      <span className={`mx-3 h-px flex-1 ${step > item.id ? "bg-[#d85c7a]" : "bg-[#eee2e6]"}`} />
                    )}
                  </div>
                );
              })}
            </div>

            {notice && (
              <div className="mb-6 rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
                {notice}
              </div>
            )}

            {step === 1 && (
              <>
                <h1 className="font-display text-3xl text-[#43232d]">
                  Seus dados
                </h1>
                <p className="mt-2 text-sm text-zinc-500">
                  Precisamos destas informações para preparar sua entrega.
                </p>
                <div className="mt-7 grid gap-5 sm:grid-cols-2">
                  <InputField
                    className="sm:col-span-2"
                    label="Nome completo"
                    value={customer.name}
                    error={errors.name}
                    onChange={(event) => updateCustomer("name", event.target.value)}
                  />
                  <InputField
                    className="sm:col-span-2"
                    label="E-mail"
                    type="email"
                    value={customer.email}
                    error={errors.email}
                    onChange={(event) => updateCustomer("email", event.target.value)}
                  />
                  <InputField
                    label="Celular"
                    value={Formatter.telefone(customer.phone)}
                    error={errors.phone}
                    onChange={(event) => updateCustomer("phone", event.target.value)}
                  />
                  <InputField
                    label="CPF"
                    helpId="cpf-purpose"
                    help={publicContent.cpf_explanation && <>{publicContent.cpf_explanation} <Link to="/politica-de-privacidade" className="underline">Política de privacidade</Link></>}
                    value={Formatter.cpfCnpj(customer.cpf)}
                    error={errors.cpf}
                    onChange={(event) => updateCustomer("cpf", event.target.value)}
                  />
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h1 className="font-display text-3xl text-[#43232d]">
                      Entrega
                    </h1>
                    <p className="mt-2 text-sm text-zinc-500">
                      Informe o CEP e escolha a melhor forma de receber.
                    </p>
                    <p className="mt-2 text-xs font-medium text-[#b74662]">
                      {freeShippingLabel} nas opções elegíveis.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={previousStep}
                    className="text-sm text-zinc-500 transition hover:text-[#d85c7a]"
                  >
                    Voltar
                  </button>
                </div>

                <div className="mt-7 grid gap-5 sm:grid-cols-2">
                  <InputField
                    className="sm:col-span-2"
                    label="CEP"
                    value={Formatter.cep(customer.zipcode)}
                    error={errors.zipcode}
                    onChange={(event) => handleZipcodeChange(event.target.value)}
                  />
                  {loadingAddress && (
                    <p className="-mt-3 text-xs text-[#d85c7a] sm:col-span-2">
                      Buscando endereço...
                    </p>
                  )}
                  <InputField
                    className="sm:col-span-2"
                    label="Rua"
                    value={customer.street}
                    error={errors.street}
                    onChange={(event) => updateCustomer("street", event.target.value)}
                  />
                  <InputField
                    label="Número"
                    value={customer.number}
                    error={errors.number}
                    onChange={(event) => updateCustomer("number", event.target.value)}
                  />
                  <InputField
                    label="Complemento (opcional)"
                    value={customer.complement}
                    onChange={(event) => updateCustomer("complement", event.target.value)}
                  />
                  <InputField
                    className="sm:col-span-2"
                    label="Bairro"
                    value={customer.district}
                    error={errors.district}
                    onChange={(event) => updateCustomer("district", event.target.value)}
                  />
                  <InputField
                    label="Cidade"
                    value={customer.city}
                    error={errors.city}
                    onChange={(event) => updateCustomer("city", event.target.value)}
                  />
                  <InputField
                    label="UF"
                    value={customer.state}
                    error={errors.state}
                    onChange={(event) => updateCustomer("state", event.target.value.toUpperCase().slice(0, 2))}
                  />
                </div>

                {shippingOptions.length > 0 && (
                  <div className="mt-8">
                    <p className="mb-3 text-sm font-semibold text-zinc-900">
                      Opções de entrega
                    </p>
                    <div className="space-y-3">
                      {shippingOptions.map((option) => {
                        const selected = selectedShipping?.name === option.name;

                        return (
                          <button
                            key={`${option.name}-${option.price}`}
                            type="button"
                            onClick={() => {
                              setSelectedShipping(option);
                              setNotice("");
                            }}
                            className={`
                              flex w-full items-center justify-between rounded-2xl border p-4 text-left transition
                              ${selected
                                ? "border-[#d85c7a] bg-[#fff5f7]"
                                : "border-[#eee2e6] bg-white hover:border-[#e7bdc8]"}
                            `}
                          >
                            <span className="flex items-center gap-3">
                              <span className={`
                                flex h-5 w-5 items-center justify-center rounded-full border
                                ${selected ? "border-[#d85c7a]" : "border-zinc-300"}
                              `}>
                                {selected && <span className="h-2.5 w-2.5 rounded-full bg-[#d85c7a]" />}
                              </span>
                              <span>
                                <span className="block text-sm font-semibold text-zinc-900">
                                  {getPublicShippingLabel(option)}
                                </span>
                                <span className="block text-xs text-zinc-500">
                                  {option.deadline}
                                </span>
                                {Number(option.discount || 0) > 0 && (
                                  <span className="mt-1 block text-xs font-medium text-emerald-700">
                                    Frete grátis aplicado pela condição da compra
                                  </span>
                                )}
                              </span>
                            </span>
                            <span className="text-right">
                              {Number(option.original_price) > Number(option.price) && (
                                <span className="block text-xs text-zinc-400 line-through">
                                  {formatMoney(option.original_price)}
                                </span>
                              )}
                              <span className="block text-sm font-semibold text-[#b74662]">
                                {formatShippingOptionPrice(option)}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}

            {step === 3 && (
              <>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h1 className="font-display text-3xl text-[#43232d]">
                      Pagamento
                    </h1>
                    <p className="mt-2 text-sm text-zinc-500">
                      Escolha a forma de pagamento mais conveniente.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={previousStep}
                    className="text-sm text-zinc-500 transition hover:text-[#d85c7a]"
                  >
                    Voltar
                  </button>
                </div>

                <div className="mt-7 rounded-2xl border border-[#eee2e6] bg-[#fcf9fa] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span>
                      <span className="block text-sm font-semibold">{selectedShipping ? getPublicShippingLabel(selectedShipping) : ""}</span>
                      <span className="block text-xs text-zinc-500">{selectedShipping?.deadline}</span>
                    </span>
                    <span className="text-right">
                      {Number(selectedShipping?.original_price) > Number(selectedShipping?.price) && (
                        <span className="block text-xs text-zinc-400 line-through">
                          {formatMoney(selectedShipping.original_price)}
                        </span>
                      )}
                      <span className="block text-sm font-semibold text-[#b74662]">
                        {formatShippingOptionPrice(selectedShipping)}
                      </span>
                    </span>
                  </div>
                  {Number(selectedShipping?.discount || 0) > 0 && (
                    <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
                      Frete grátis aplicado: sua compra atende à condição de {freeShippingLabel.toLowerCase()}.
                    </p>
                  )}
                </div>

                <div className="mt-6 grid grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedPaymentMethod("pix")}
                    className={`rounded-2xl border p-4 text-left transition ${
                      selectedPaymentMethod === "pix"
                        ? "border-[#d85c7a] bg-[#fff5f7]"
                        : "border-[#eee2e6]"
                    }`}
                  >
                    <Sparkles size={17} className="mb-3 text-[#d85c7a]" />
                    <p className="text-sm font-semibold">PIX</p>
                    <p className="mt-1 text-xs text-zinc-500">Desconto exclusivo no PIX</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPaymentMethod("credit_card")}
                    className={`rounded-2xl border p-4 text-left transition ${
                      selectedPaymentMethod === "credit_card"
                        ? "border-[#d85c7a] bg-[#fff5f7]"
                        : "border-[#eee2e6]"
                    }`}
                  >
                    <CreditCard size={17} className="mb-3 text-[#d85c7a]" />
                    <p className="text-sm font-semibold">Cartão</p>
                    <p className="mt-1 text-xs text-zinc-500">{cardLabel}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPaymentMethod("boleto")}
                    className={`rounded-2xl border p-4 text-left transition ${
                      selectedPaymentMethod === "boleto"
                        ? "border-[#d85c7a] bg-[#fff5f7]"
                        : "border-[#eee2e6]"
                    }`}
                  >
                    <svg className="mb-3 text-[#d85c7a]" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="2" y="5" width="20" height="14" rx="2" />
                      <line x1="2" y1="10" x2="22" y2="10" />
                    </svg>
                    <p className="text-sm font-semibold">Boleto</p>
                    <p className="mt-1 text-xs text-zinc-500">Vence em 3 dias úteis</p>
                  </button>
                </div>

                <div className="mt-6">
                  {selectedPaymentMethod === "pix" && (
                    <OrderPixCard
                      generatePix={generatePix}
                      loadingPix={loadingPix}
                      pixData={pixData}
                      order={order}
                      pixDiscount={pixDiscount}
                      pixTotal={paymentTotal}
                      pixDiscountPercent={pixDiscountPercent}
                    />
                  )}
                  {selectedPaymentMethod === "credit_card" && (
                    <OrderCreditCardCard
                      order={order}
                      maxInstallments={maxInstallments}
                      initialCustomer={customer}
                      onPaymentApproved={trackPurchase}
                    />
                  )}
                  {selectedPaymentMethod === "boleto" && (
                    <OrderBoletoCard
                      generateBoleto={generateBoleto}
                      loadingBoleto={loadingBoleto}
                      boletoData={boletoData}
                      order={order}
                      total={paymentTotal}
                      initialCpf={customer.cpf}
                    />
                  )}
                </div>
              </>
            )}

            {step < 3 && (
              <div className="mt-8">
                {step === 1 && (
                  <button
                    type="button"
                    onClick={continueFromPersonalData}
                    disabled={saving}
                    className="h-14 w-full rounded-2xl bg-[#d85c7a] text-sm font-semibold text-white transition hover:bg-[#c9506d] disabled:opacity-50"
                  >
                    {saving ? "Preparando pedido..." : "Continuar para entrega"}
                  </button>
                )}
                {step === 2 && shippingOptions.length === 0 && (
                  <button
                    type="button"
                    onClick={calculateShipping}
                    disabled={loadingAddress || loadingShipping}
                    className="h-14 w-full rounded-2xl bg-[#d85c7a] text-sm font-semibold text-white transition hover:bg-[#c9506d] disabled:opacity-50"
                  >
                    {loadingShipping ? "Consultando entrega..." : "Ver opções de entrega"}
                  </button>
                )}
                {step === 2 && shippingOptions.length > 0 && (
                  <button
                    type="button"
                    onClick={continueFromDelivery}
                    disabled={saving || !selectedShipping}
                    className="h-14 w-full rounded-2xl bg-[#d85c7a] text-sm font-semibold text-white transition hover:bg-[#c9506d] disabled:opacity-50"
                  >
                    {saving ? "Salvando entrega..." : "Continuar para pagamento"}
                  </button>
                )}
                <p className="mt-3 text-center text-xs text-zinc-500">
                  Seus dados são protegidos e usados apenas para concluir a compra.
                </p>
              </div>
            )}
          </section>

          <aside className={`${resumeOpen ? "block" : "hidden"} lg:sticky lg:top-8 lg:block`}>
            <div className="rounded-[28px] border border-[#eee2e6] bg-white p-5 shadow-[0_12px_40px_rgba(68,31,42,0.04)] sm:p-6">
              <h2 className="font-display text-2xl text-[#43232d]">
                Seu pedido
              </h2>
              <div className="mt-6 space-y-4">
                {checkoutItems.map((item, index) => {
                  const imageUrl =
                    getCheckoutImageUrl(item);

                  return (
                    <div key={`${item.product?.title}-${index}`} className="flex gap-4">
                      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-[#eee2e6] bg-[#fcf9fa]">
                        <ProductImagePreview
                          src={imageUrl}
                          alt={item.product?.title}
                          className="h-full w-full"
                          imageClassName="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold leading-snug text-zinc-900">
                          {item.product?.title}
                        </p>
                        {item.product?.subtitle && (
                          <p className="mt-1 line-clamp-2 text-xs leading-4 text-zinc-500">
                            {item.product.subtitle}
                          </p>
                        )}
                        {!order ? (
                          <div className="mt-2 inline-flex items-center rounded-full border border-[#eee2e6] bg-white">
                            <button
                              type="button"
                              aria-label={`Diminuir quantidade de ${item.product?.title}`}
                              onClick={() => updateCheckoutQuantity(index, -1)}
                              disabled={Number(item.quantity || 1) <= 1}
                              className="flex h-8 w-8 items-center justify-center text-zinc-500 transition hover:text-[#d85c7a] disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <Minus size={13} />
                            </button>
                            <span className="min-w-7 text-center text-xs font-semibold text-zinc-700">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`Aumentar quantidade de ${item.product?.title}`}
                              onClick={() => updateCheckoutQuantity(index, 1)}
                              className="flex h-8 w-8 items-center justify-center text-zinc-500 transition hover:text-[#d85c7a]"
                            >
                              <Plus size={13} />
                            </button>
                          </div>
                        ) : (
                          <p className="mt-1 text-xs text-zinc-500">
                            Quantidade: {item.quantity}
                          </p>
                        )}
                        <p className="mt-2 text-sm font-semibold">
                          {formatMoney(Number(item.unit_price) * Number(item.quantity || 1))}
                        </p>
                        {!order && (
                          <button
                            type="button"
                            onClick={() => removeCheckoutItem(index)}
                            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-zinc-500 transition hover:text-[#d85c7a]"
                          >
                            <Trash2 size={13} />
                            Remover
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-7 border-t border-[#eee2e6] pt-6">
                <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-zinc-900">
                  <TicketPercent size={16} className="text-[#d85c7a]" />
                  Cupom de desconto
                </div>

                {appliedCouponCode ? (
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-emerald-800">
                        {appliedCouponCode}
                      </span>
                      <span className="block text-xs text-emerald-700">
                        Desconto aplicado
                      </span>
                    </span>
                    {!order?.mercado_pago_payment_id && !pixData && !boletoData && (
                      <button
                        type="button"
                        onClick={removeCoupon}
                        disabled={applyingCoupon}
                        aria-label="Remover cupom"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-emerald-700 transition hover:text-[#d85c7a] disabled:opacity-50"
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      value={couponCode}
                      onChange={(event) =>
                        setCouponCode(event.target.value.toUpperCase())
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          applyCoupon();
                        }
                      }}
                      placeholder="EX: HELO10"
                      className="h-12 min-w-0 flex-1 rounded-2xl border border-[#eee2e6] px-4 text-sm uppercase outline-none transition focus:border-[#d85c7a] focus:ring-4 focus:ring-[#fbe9ee]"
                    />
                    <button
                      type="button"
                      onClick={applyCoupon}
                      disabled={applyingCoupon}
                      className="h-12 shrink-0 rounded-2xl bg-[#43232d] px-4 text-xs font-semibold text-white transition hover:bg-[#d85c7a] disabled:opacity-50"
                    >
                      {applyingCoupon ? "..." : "Aplicar"}
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-7 space-y-3 border-t border-[#eee2e6] pt-6 text-sm">
                <div className="flex justify-between text-zinc-600">
                  <span>Subtotal</span>
                  <span>{formatMoney(subtotal)}</span>
                </div>
                <div className="flex justify-between text-zinc-600">
                  <span>Entrega</span>
                  <span>
                    {selectedShipping || order?.shipping_method
                      ? Number(selectedShipping?.discount || 0) > 0
                          ? formatMoney(selectedShipping.original_price)
                          : formatShippingPrice(shippingPrice)
                      : estimatedOption ? (Number(estimatedOption.price) === 0 ? "Grátis (simulação)" : formatMoney(estimatedOption.price)) : policyLoaded && (subtotal > shippingMinimum || (checkoutItems.length > 0 && checkoutItems.every((item) => item.product?.free_shipping))) ? "Grátis nas opções elegíveis" : "Informe o CEP"}
                  </span>
                </div>
                {Number(selectedShipping?.discount || 0) > 0 && (
                  <div className="flex justify-between font-medium text-emerald-700">
                    <span>Desconto no frete</span>
                    <span>- {formatMoney(selectedShipping.discount)}</span>
                  </div>
                )}
                {couponDiscount > 0 && (
                  <div className="flex justify-between gap-4 font-medium text-emerald-700">
                    <span>Cupom {appliedCouponCode}</span>
                    <span>- {formatMoney(couponDiscount)}</span>
                  </div>
                )}
                {pixDiscount > 0 && (
                  <div className="flex justify-between font-medium text-emerald-700">
                    <span>Desconto exclusivo no PIX</span>
                    <span>- {formatMoney(pixDiscount)}</span>
                  </div>
                )}
                {selectedPaymentMethod === "pix" && (order?.coupon || couponPreview?.coupon) && !couponAllowsPixDiscount && (
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
                    Este cupom não acumula com o desconto de PIX.
                  </p>
                )}
                <div className="flex items-end justify-between border-t border-[#eee2e6] pt-5">
                  <span className="text-sm font-medium">Total</span>
                  <span className="text-3xl font-semibold text-[#43232d]">
                    {formatMoney(paymentTotal)}
                  </span>
                </div>
              </div>

              {!selectedShipping && !order?.shipping_method && <ShippingEstimate items={checkoutItems} onQuote={(quote) => setCustomer((previous) => ({ ...previous, zipcode: quote.cep, ...(Formatter.onlyNumbers(previous.zipcode) !== quote.cep ? { street: "", district: "", city: "", state: "" } : {}) }))} />}
              <p className="mt-4 text-xs leading-6 text-zinc-500"><Link to="/trocas-e-devolucoes" className="underline">Trocas e devoluções</Link> · <Link to="/politica-de-envio" className="underline">Envio e prazos</Link></p>
              <div className="mt-7 space-y-3 rounded-2xl bg-[#fcf9fa] p-4 text-xs text-zinc-600">
                <p className="flex items-center gap-2">
                  <ShieldCheck size={15} className="text-[#d85c7a]" />
                  Compra protegida pelo Mercado Pago
                </p>
                <p className="flex items-center gap-2">
                  <Truck size={15} className="text-[#d85c7a]" />
                  Entrega calculada com segurança
                </p>
                <p className="flex items-center gap-2">
                  <Lock size={15} className="text-[#d85c7a]" />
                  Seus dados permanecem protegidos
                </p>
              </div>
            </div>
          </aside>
        </div>

        {!order && step === 1 && (
          <UpsellProducts
            relatedIds={checkoutCart.map((item) => item.product_id ?? item.id)}
            excludedIds={
              checkoutCart.map(
                (item) =>
                  item.product_id ??
                  item.id
              )
            }
            onAdd={addCheckoutExtra}
            title="Adicione ao seu pedido"
            description="Complete sua rotina agora; o item entrará no mesmo checkout."
          />
        )}
      </main>
    </div>
  );
}
