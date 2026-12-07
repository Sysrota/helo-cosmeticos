// Usage: SHARP_MODULE_PATH=/path/to/node_modules/sharp node tools/optimize-public-images.mjs plan|apply /absolute/backup-directory
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { compressImage } from './image-compression.mjs';
const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(path.join(root, 'backend/package.json'));
require('dotenv').config({ path: path.join(root, 'backend/.env'), quiet: true });
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const [mode, backupArgument] = process.argv.slice(2);
if (!['plan', 'apply'].includes(mode) || !backupArgument || !path.isAbsolute(backupArgument)) throw new Error('Expected plan|apply and an absolute backup directory');
const backup = path.resolve(backupArgument);
const uploads = path.join(root, 'backend/uploads');
const hash = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
const manifestPath = path.join(backup, 'image-manifest.json');
function localFile(url) {
  if (!url.startsWith('/uploads/')) throw new Error('Only local upload paths are allowed');
  const file = path.resolve(uploads, url.slice('/uploads/'.length));
  if (!file.startsWith(uploads + path.sep)) throw new Error('Path outside uploads');
  return file;
}
try {
  if (mode === 'plan') {
    if (fs.existsSync(manifestPath)) throw new Error('Plan already exists; use a new backup directory');
    fs.mkdirSync(path.join(backup, 'originals'), { recursive: true, mode: 0o700 });
    fs.chmodSync(backup, 0o700);
    fs.mkdirSync(path.join(backup, 'staged'), { recursive: true, mode: 0o700 });
    const products = await prisma.product.findMany({ include: { images: true } });
    const reviews = await prisma.productReview.findMany({ where: { approved: true, photo_url: { not: null } }, select: { id: true, photo_url: true } });
    const urls = [...new Set([...products.flatMap((product) => [product.image_url, product.audience_fit_image_url, ...product.images.map((image) => image.image_url)]), ...reviews.map((review) => review.photo_url)].filter((url) => url?.startsWith('/uploads/')))];
    const entries = [];
    for (const url of urls) {
      const source = fs.readFileSync(localFile(url));
      const sourceHash = hash(source);
      const original = path.basename(url);
      fs.writeFileSync(path.join(backup, 'originals', original), source);
      const result = /-optimized-[a-f0-9]{10}\.(jpg|png)$/i.test(url) ? { skipped: 'already optimized' } : await compressImage(source);
      if (result.skipped) { entries.push({ originalUrl: url, before: source.length, after: source.length, skipped: result.skipped }); continue; }
      const filename = `${path.parse(original).name}-optimized-${sourceHash.slice(0, 10)}${result.extension}`;
      fs.writeFileSync(path.join(backup, 'staged', filename), result.output);
      entries.push({ originalUrl: url, newUrl: `/uploads/${filename}`, sourceHash, outputHash: hash(result.output), before: source.length, after: result.output.length, width: result.width, height: result.height, psnr: result.psnr, quality: result.quality });
      console.log(`${original}: ${source.length} -> ${result.output.length} bytes; ${result.width}x${result.height}; PSNR ${result.psnr.toFixed(2)}`);
    }
    fs.writeFileSync(manifestPath, JSON.stringify({ products, reviews, entries }, null, 2), { mode: 0o600 });
    const before = entries.reduce((sum, entry) => sum + entry.before, 0);
    const after = entries.reduce((sum, entry) => sum + entry.after, 0);
    console.log(JSON.stringify({ optimized: entries.filter((entry) => entry.newUrl).length, skipped: entries.filter((entry) => !entry.newUrl).length, before, after, reductionPercent: (1 - after / before) * 100, manifestPath }));
  } else {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (manifest.appliedAt) throw new Error('Manifest already applied');
    for (const entry of manifest.entries.filter((entry) => entry.newUrl)) {
      assert.equal(hash(fs.readFileSync(localFile(entry.originalUrl))), entry.sourceHash, 'Original changed after plan');
      const staged = fs.readFileSync(path.join(backup, 'staged', path.basename(entry.newUrl)));
      assert.equal(hash(staged), entry.outputHash, 'Staged image changed');
      if (fs.existsSync(localFile(entry.newUrl))) assert.equal(hash(fs.readFileSync(localFile(entry.newUrl))), entry.outputHash, 'Existing destination differs');
      else fs.writeFileSync(localFile(entry.newUrl), staged, { flag: 'wx', mode: 0o644 });
    }
    await prisma.$transaction(async (transaction) => {
      const before = await transaction.product.findMany({ orderBy: { id: 'asc' } });
      for (const entry of manifest.entries.filter((entry) => entry.newUrl)) {
        for (const field of ['image_url', 'audience_fit_image_url']) await transaction.product.updateMany({ where: { [field]: entry.originalUrl }, data: { [field]: entry.newUrl } });
        await transaction.productImage.updateMany({ where: { image_url: entry.originalUrl }, data: { image_url: entry.newUrl } });
        await transaction.productReview.updateMany({ where: { approved: true, photo_url: entry.originalUrl }, data: { photo_url: entry.newUrl } });
      }
      const after = await transaction.product.findMany({ orderBy: { id: 'asc' } });
      const commercial = (products) => products.map(({ image_url, audience_fit_image_url, updated_at, ...product }) => product);
      assert.deepEqual(commercial(after), commercial(before), 'Product content or prices changed');
    }, { timeout: 30000 });
    manifest.appliedAt = new Date().toISOString();
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), { mode: 0o600 });
    console.log('Optimized image references applied. Original files remain available for existing links and rollback.');
  }
} finally { await prisma.$disconnect(); }
