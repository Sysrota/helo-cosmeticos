// Run once after migration. Only fills blank content; existing settings and all prices are preserved.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(path.join(root, 'backend/package.json'));
require('dotenv').config({ path: path.join(root, 'backend/.env'), quiet: true });
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
try {
  await prisma.$transaction(async (tx) => {
    const config = await tx.storeConfig.findUniqueOrThrow({ where: { id: 1 } });
    const current = config.public_content || {};
    const defaults = JSON.parse(fs.readFileSync(path.join(root, 'tools/data/store-public-content.json'), 'utf8'));
    const merged = { ...current };
    for (const [key, value] of Object.entries(defaults)) if (key !== "returns_policy" && !String(merged[key] || '').trim()) merged[key] = value;
    await tx.storeConfig.update({ where: { id: 1 }, data: { public_content: merged, exchange_policy: config.exchange_policy?.trim() ? config.exchange_policy : defaults.returns_policy } });
    // Fix the visibly incomplete sentence without overwriting an already revised summary.
    const shampoos = await tx.product.findMany({ where: { category: 'shampoo' } });
    for (const product of shampoos) if (product.subtitle?.endsWith('naturalmente saudáv')) {
      await tx.product.update({ where: { id: product.id }, data: { subtitle: 'Limpeza profunda para remover resíduos e preparar os fios para o tratamento capilar.' } });
    }
  });
  console.log('Conteúdo público inicializado; preços e condições comerciais preservados.');
} finally { await prisma.$disconnect(); }
