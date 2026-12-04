/**
 * IMAGE TOOLS - Compression des images dans le navigateur avant upload
 *
 * Les photos d'appareil (8 à 15 Mo) sont ramenées à 2400 px sur le grand côté,
 * en JPEG qualité 85 : environ 0,5 à 1 Mo, largement suffisant pour le site et la lightbox.
 * Les PNG avec transparence restent en PNG (redimensionnés si besoin).
 */

import { ref, uploadBytes } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js';

export const MAX_SIZE = 2400;
export const JPEG_QUALITY = 0.85;

function canvasToBlob(canvas, type, quality) {
  return new Promise(resolve => canvas.toBlob(resolve, type, quality));
}

function hasTransparency(ctx, width, height) {
  const data = ctx.getImageData(0, 0, width, height).data;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 255) return true;
  }
  return false;
}

/**
 * Compresse une image. Renvoie le fichier d'origine s'il n'y a rien à gagner
 * (format non pris en charge, image déjà légère).
 * @param {File|Blob} file
 * @param {string} [name] - nom du fichier (par défaut file.name)
 * @returns {Promise<File>}
 */
export async function compressImage(file, name = file.name || 'image.jpg') {
  if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) return file;

  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch (e) {
    console.warn('Compression impossible, envoi du fichier original :', name, e);
    return file;
  }

  const scale = Math.min(1, MAX_SIZE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close && bitmap.close();

  const keepPng = /png|webp/i.test(file.type) && hasTransparency(ctx, width, height);
  const type = keepPng ? 'image/png' : 'image/jpeg';
  const blob = await canvasToBlob(canvas, type, keepPng ? undefined : JPEG_QUALITY);

  // Rien à gagner : on garde l'original
  if (!blob || (scale === 1 && blob.size >= file.size * 0.9)) return file;

  const newName = keepPng ? name : name.replace(/\.(jpe?g|png|webp)$/i, '') + '.jpg';
  return new File([blob], newName, { type });
}

/**
 * Compresse puis envoie une image dans Storage.
 * @param {object} storage - instance Firebase Storage
 * @param {string} folder - dossier, ex. "images" ou "images/galleries/xxx"
 * @param {File} file
 * @returns {Promise<string>} chemin Storage relatif (ex. "images/123_photo.jpg")
 */
export async function uploadCompressedImage(storage, folder, file) {
  const compressed = await compressImage(file);
  const safeName = compressed.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `${folder}/${Date.now()}_${safeName}`;
  await uploadBytes(ref(storage, storagePath), compressed, { contentType: compressed.type });
  return storagePath;
}
