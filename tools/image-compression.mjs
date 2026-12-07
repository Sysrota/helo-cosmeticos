import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const sharp = require(process.env.SHARP_MODULE_PATH || 'sharp');

async function visualDifference(source, candidate) {
  const [before, after] = await Promise.all([source, candidate].map((input) => sharp(input).removeAlpha().toColourspace('srgb').raw().toBuffer()));
  if (before.length !== after.length) throw new Error('Decoded image dimensions changed');
  let squaredError = 0;
  for (let index = 0; index < before.length; index++) squaredError += (before[index] - after[index]) ** 2;
  return squaredError === 0 ? 100 : 10 * Math.log10(255 ** 2 / (squaredError / before.length));
}

// No resize, crop, sharpening, recoloring or generated content. Keep metadata/orientation.
export async function compressImage(source) {
  const metadata = await sharp(source).metadata();
  if (!['png', 'jpeg', 'webp'].includes(metadata.format) || (metadata.pages || 1) > 1) return { skipped: 'unsupported or animated image' };
  const { isOpaque } = await sharp(source).stats();
  let output;
  let quality;
  let psnr;
  if (isOpaque) {
    quality = metadata.format === 'jpeg' ? 90 : 94;
    output = await sharp(source).keepMetadata().jpeg({ quality, chromaSubsampling: '4:4:4', mozjpeg: true }).toBuffer();
    psnr = await visualDifference(source, output);
    if (psnr < 42) {
      quality = 97;
      output = await sharp(source).keepMetadata().jpeg({ quality, chromaSubsampling: '4:4:4', mozjpeg: true }).toBuffer();
      psnr = await visualDifference(source, output);
    }
    if (psnr < 42) return { skipped: 'visual fidelity threshold not met' };
  } else {
    output = await sharp(source).keepMetadata().png({ compressionLevel: 9, effort: 10 }).toBuffer();
    const [before, after] = await Promise.all([source, output].map((input) => sharp(input).ensureAlpha().toColourspace('srgb').raw().toBuffer()));
    if (!before.equals(after)) return { skipped: 'transparent pixels retained in original' };
    psnr = 100;
  }
  const result = await sharp(output).metadata();
  if (result.width !== metadata.width || result.height !== metadata.height || (result.orientation || 1) !== (metadata.orientation || 1)) throw new Error('Dimensions or orientation changed');
  if (output.length >= source.length * 0.97) return { skipped: 'already efficient' };
  return { output, extension: isOpaque ? '.jpg' : '.png', width: metadata.width, height: metadata.height, quality, psnr };
}
