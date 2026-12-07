/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  buildMetaContentIds,
  buildMetaContents,
  buildMetaNumItems,
  trackMetaEvent,
} from "../services/metaPixel";

import { SHIPPING_QUOTE_STORAGE_KEY, SHIPPING_QUOTE_MAX_AGE } from "../utils/shippingQuote";

const CartContext =
  createContext();

export function useCart() {

  return useContext(
    CartContext
  );
}

export function CartProvider({
  children,
}) {

  // =====================
  // STATE
  // =====================

  const [shippingQuote, setShippingQuote] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(SHIPPING_QUOTE_STORAGE_KEY) || 'null');
      return saved && Date.now() - Number(saved.createdAt) >= 0 && Date.now() - Number(saved.createdAt) < SHIPPING_QUOTE_MAX_AGE ? saved : null;
    } catch { return null; }
  });
  useEffect(() => {
    try {
      if (shippingQuote) sessionStorage.setItem(SHIPPING_QUOTE_STORAGE_KEY, JSON.stringify(shippingQuote));
      else sessionStorage.removeItem(SHIPPING_QUOTE_STORAGE_KEY);
    } catch { /* The estimate remains available for this navigation when storage is unavailable. */ }
  }, [shippingQuote]);

  const [cart, setCart] =
    useState(() => {

      const saved =
        localStorage.getItem(
          "helo_cart"
        );

      if (!saved) {

        return [];
      }

      try {

        return JSON.parse(
          saved
        );

      } catch {

        return [];
      }
    });

  useEffect(() => {
    let active = true;
    const refresh = () => fetch(`${import.meta.env.VITE_API_URL || '/api'}/products?active=true&limit=100`)
      .then((response) => { if (!response.ok) throw new Error('Catálogo indisponível'); return response.json(); })
      .then((data) => {
        if (!active || !Array.isArray(data.items)) return;
        const current = new Map(data.items.map((product) => [Number(product.id), product]));
        setCart((items) => items.filter((item) => current.has(Number(item.product_id ?? item.id))).map((item) => {
          const product = current.get(Number(item.product_id ?? item.id));
          return { ...item, image: product.image_url ? `${import.meta.env.VITE_API_URL || '/api'}${product.image_url}` : item.image, price: Number(product.price), title: product.title, subtitle: product.subtitle || '', free_shipping: product.free_shipping, category: product.category };
        }));
      }).catch(() => {});
    refresh();
    window.addEventListener('focus', refresh);
    return () => { active = false; window.removeEventListener('focus', refresh); };
  }, []);

  // =====================
  // SAVE STORAGE
  // =====================

  useEffect(() => {

    localStorage.setItem(

      "helo_cart",

      JSON.stringify(cart)
    );

  }, [cart]);

  // =====================
  // ADD ITEM
  // =====================

  const addToCart =
    (product) => {
      const quantity =
        Number(product.quantity || 1);
      const price =
        Number(
          product.price ??
          product.unit_price ??
          0
        );
      const productId =
        product.product_id ??
        product.id;

      trackMetaEvent(
        "AddToCart",
        {
          currency:
            "BRL",
          value:
            Number(
              (
                price *
                quantity
              ).toFixed(2)
            ),
          contents:
            buildMetaContents([
              {
                ...product,
                product_id:
                  productId,
                quantity,
                price,
              },
            ]),
          content_ids:
            buildMetaContentIds([
              {
                ...product,
                product_id:
                  productId,
                quantity,
                price,
              },
            ]),
          content_type:
            "product",
          num_items:
            buildMetaNumItems([
              { quantity },
            ]),
        },
        { eventId: `add_to_cart_${productId}_${Date.now()}` }
      );

      setCart((prev) => {

        const existing =
          prev.find(
            (item) =>
              (item.product_id ?? item.id) ===
              (product.product_id ?? product.id)
          );

        // =====================
        // INCREASE EXISTING
        // =====================

        if (existing) {

          return prev.map(
            (item) => {

              if (
                (item.product_id ?? item.id) ===
                (product.product_id ?? product.id)
              ) {

                return {

                  ...item,

                  quantity:
                    Number(
                      item.quantity || 1
                    ) + Number(
                      product.quantity || 1
                    ),
                };
              }

              return item;
            }
          );
        }

        // =====================
        // NEW ITEM
        // =====================

        return [

          ...prev,

          {
            ...product,
            product_id:
              product.product_id ??
              product.id,

            quantity:
              Number(
                product.quantity || 1
              ),
          },
        ];
      });
    };

  // =====================
  // REMOVE
  // =====================

  const removeFromCart =
    (index) => {

      setCart((prev) =>

        prev.filter(
          (_, i) =>
            i !== index
        )
      );
    };

  // =====================
  // CLEAR
  // =====================

  const clearCart =
    () => {

      setCart([]);
    };

  // =====================
  // INCREASE
  // =====================

  const increaseQuantity =
    (index) => {

      setCart((prev) =>

        prev.map(
          (item, i) => {

            if (i === index) {

              return {

                ...item,

                quantity:
                  Number(
                    item.quantity || 1
                  ) + 1,
              };
            }

            return item;
          }
        )
      );
    };

  // =====================
  // DECREASE
  // =====================

  const decreaseQuantity =
    (index) => {

      setCart((prev) =>

        prev.map(
          (item, i) => {

            if (
              i === index
            ) {

              return {

                ...item,

                quantity:
                  Math.max(
                    1,
                    Number(
                      item.quantity || 1
                    ) - 1
                  ),
              };
            }

            return item;
          }
        )
      );
    };

  // =====================
  // TOTAL ITEMS
  // =====================

  const totalItems =
    useMemo(() => {

      return cart.reduce(

        (acc, item) => {

          return (
            acc +
            Number(
              item.quantity || 1
            )
          );
        },

        0
      );

    }, [cart]);

  // =====================
  // SUBTOTAL
  // =====================

  const subtotal =
    useMemo(() => {

      return cart.reduce(

        (acc, item) => {

          return (
            acc +
            (
              Number(item.price) *
              Number(
                item.quantity || 1
              )
            )
          );
        },

        0
      );

    }, [cart]);

  // =====================
  // PROVIDER
  // =====================

  return (

    <CartContext.Provider

      value={{

        cart,
        shippingQuote,
        setShippingQuote,

        setCart,

        addToCart,

        removeFromCart,

        clearCart,

        increaseQuantity,

        decreaseQuantity,

        subtotal,

        totalItems,
      }}
    >

      {children}

    </CartContext.Provider>
  );
}
