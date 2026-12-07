import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useCommercialPolicy } from "../context/useCommercialPolicy";
import Hero from "../components/Hero";
import HomeBenefits from "../components/HomeBenefits";
import ProductsSection from "../components/ProductsSection";

const API_URL = import.meta.env.VITE_API_URL || "/api";

export default function Home() {
  const { public_content: content } = useCommercialPolicy();
  const [products, setProducts] = useState([]);
  const [featuredProduct, setFeaturedProduct] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadFeaturedProducts() {
      try {
        const [productsResponse, featuredResponse] = await Promise.all([
          fetch(`${API_URL}/products?active=true&limit=4&sort=display`),
          fetch(`${API_URL}/products?active=true&featured=true&limit=1`),
        ]);

        if (!productsResponse.ok || !featuredResponse.ok) {
          throw new Error("Falha ao carregar produtos");
        }

        const [productsData, featuredData] = await Promise.all([
          productsResponse.json(),
          featuredResponse.json(),
        ]);
        const highlights = Array.isArray(productsData.items)
          ? productsData.items.slice(0, 4)
          : [];
        const featured =
          Array.isArray(featuredData.items) && featuredData.items[0]
            ? featuredData.items[0]
            : highlights[0] || null;

        if (active) {
          setProducts(highlights);
          setFeaturedProduct(featured);
        }
      } catch {
        if (active) {
          setProducts([]);
          setFeaturedProduct(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadFeaturedProducts();

    return () => {
      active = false;
    };
  }, []);

  return (
    <div>
      <Hero featuredProduct={featuredProduct} />
      <section className="home-container grid gap-4 py-6 sm:grid-cols-2" aria-label="Linhas de produtos">
        {['skincare', 'cabelos'].map((family) => <Link key={family} to={`/produtos/${family}`} className="rounded-2xl border border-[#f0dfe5] bg-white p-6 transition hover:border-[#d9536f]">
          <h2 className="font-display text-2xl text-[#873c50]">{family === 'skincare' ? 'Skincare' : 'Cabelos'}</h2>
          <p className="mt-2 text-sm text-zinc-600">{content[`${family}_intro`]}</p>
        </Link>)}
      </section>
      <HomeBenefits />
      <ProductsSection items={products} loading={loading} />
    </div>
  );
}
