import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { routeMetadata } from "../data/siteRoutes";
import { useCommercialPolicy } from "../context/useCommercialPolicy";
import { setSeoMeta } from "../utils/seo";
export default function RouteSeo() {
  const { pathname } = useLocation();
  const { public_content: content } = useCommercialPolicy();
  useEffect(() => {
    const route = routeMetadata(pathname.replace(/\/$/, '') || '/', content);
    const product = /^\/produto\/\d+$/.test(pathname);
    if (route) setSeoMeta({ ...route, url: new URL(pathname, window.location.origin).href });
    const robots = document.querySelector('meta[name="robots"]');
    if (robots) robots.content = route?.noindex || (!route && !product) ? 'noindex, follow' : 'index, follow';
    const ogType = document.querySelector('meta[property="og:type"]');
    if (ogType) ogType.content = product ? 'product' : 'website';
    // Generated data belongs to the initial route; don't carry it to another URL.
    document.querySelectorAll('script[type="application/ld+json"][data-page-url]').forEach((script) => {
      if (new URL(script.dataset.pageUrl).pathname !== pathname) script.remove();
    });
  }, [pathname, content]);
  return null;
}
