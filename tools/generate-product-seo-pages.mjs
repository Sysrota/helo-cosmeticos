import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { buildSeoPages } from "./site-seo.mjs";
const rootDir = path.resolve(import.meta.dirname, '..');
const backendDir = path.join(rootDir, 'backend');
const frontendDistDir = process.env.SEO_DIST_DIR ? path.resolve(process.env.SEO_DIST_DIR) : path.join(rootDir, 'frontend', 'dist');
function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return;
  }

  const content =
    fs.readFileSync(
      filePath,
      "utf8"
    );

  for (const line of content.split(/\r?\n/)) {
    const trimmed =
      line.trim();

    if (
      !trimmed ||
      trimmed.startsWith("#") ||
      !trimmed.includes("=")
    ) {
      continue;
    }

    const [key,
      ...rest] =
      trimmed.split("=");
    const value =
      rest
        .join("=")
        .trim()
        .replace(/^["']|["']$/g, "");

    if (!process.env[key]) {
      process.env[key] =
        value;
    }
  }
}


loadEnvFile(path.join(backendDir, ".env"));
function publicSiteUrl() {
  const configuredUrl =
    process.env.SEO_SITE_URL ||
    process.env.PUBLIC_SITE_URL ||
    process.env.SITE_URL ||
    process.env.FRONTEND_URL ||
    "";

  if (
    !configuredUrl ||
    /localhost|127\.0\.0\.1/i.test(configuredUrl)
  ) {
    return "https://helocosmeticos.com";
  }

  return configuredUrl.replace(/\/$/, "");
}


const requireFromBackend = createRequire(path.join(backendDir, 'package.json'));
const { PrismaClient } = requireFromBackend('@prisma/client');
const prisma = new PrismaClient();
function atomicWrite(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, content);
  fs.renameSync(temp, file);
}
try {
  const indexPath = path.join(frontendDistDir, 'index.html');
  // Keep a clean Vite template so recurring content changes never reuse a rendered page.
  const templatePath = path.join(frontendDistDir, '.seo-template.html');
  if (!fs.existsSync(templatePath)) fs.copyFileSync(indexPath, templatePath);
  const [products, config] = await Promise.all([
    prisma.product.findMany({ include: {
      images: { orderBy: { sort_order: 'asc' } },
      kit_items: { include: { item_product: true }, orderBy: { sort_order: 'asc' } },
      reviews: { where: { approved: true }, select: { rating: true } },
    } }),
    prisma.storeConfig.findUniqueOrThrow({ where: { id: 1 } }),
  ]);
  const result = buildSeoPages({ template: fs.readFileSync(templatePath, 'utf8'), products, config, siteUrl: publicSiteUrl() });
  for (const [pathname, html] of result.pages) {
    if (pathname === '/') atomicWrite(indexPath, html);
    else {
      atomicWrite(path.join(frontendDistDir, `${pathname.slice(1)}.html`), html);
      atomicWrite(path.join(frontendDistDir, pathname.slice(1), 'index.html'), html);
    }
  }
  // Deleted products must not leave stale, indexable HTML behind.
  const productDir = path.join(frontendDistDir, 'produto');
  if (fs.existsSync(productDir)) for (const entry of fs.readdirSync(productDir)) {
    const id = entry.replace(/\.html$/, '');
    if (/^\d+$/.test(id) && !products.some((product) => String(product.id) === id)) fs.rmSync(path.join(productDir, entry), { recursive: true, force: true });
  }
  atomicWrite(path.join(frontendDistDir, 'sitemap.xml'), result.sitemap);
  atomicWrite(path.join(frontendDistDir, 'sitemap_index.xml'), result.sitemapIndex);
  atomicWrite(path.join(frontendDistDir, 'robots.txt'), result.robots);
  console.log(`SEO gerado: ${result.pages.size} páginas, sitemap e robots.txt.`);
} finally { await prisma.$disconnect(); }
