/**
 * STORAGE CLEANUP - Suppressions effectives des images
 *
 * Principe : une image n'est effacée de Firebase Storage que si plus aucun
 * document Firestore ne la référence (réglages, carrousel, galeries, photos,
 * expositions, publications, collaborations). Une même image peut servir à
 * plusieurs endroits : elle n'est supprimée qu'au retrait de sa dernière utilisation.
 */

import { ref, deleteObject } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js';
import { collection, collectionGroup, getDocs, getDoc, doc } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';
import { db, storage } from './firebase-init.js';
import { extractStoragePath } from './storage-helpers.js';

/**
 * Normalise une valeur (chemin relatif, URL Firebase complète) en chemin Storage "images/…".
 * Renvoie null si ce n'est pas une image du Storage (URL externe, texte…).
 */
export function toStoragePath(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  let p = extractStoragePath(value.trim());
  try { p = decodeURIComponent(p); } catch (e) { /* déjà décodé */ }
  p = p.split('?')[0].replace(/^\/+/, '');
  return p.startsWith('images/') ? p : null;
}

/** Tous les chemins d'images contenus dans un objet (parcours récursif). */
export function imagePathsIn(obj, out = new Set()) {
  if (typeof obj === 'string') {
    const p = toStoragePath(obj);
    if (p) out.add(p);
  } else if (obj && typeof obj === 'object') {
    Object.values(obj).forEach(v => imagePathsIn(v, out));
  }
  return out;
}

function titleOf(data) {
  const t = data && (data.title || data.organization);
  return (t && (t.fr || t.en || t)) || '';
}

/**
 * Recense toutes les images référencées dans la base.
 * @returns {Promise<Map<string, string[]>>} chemin -> liste des endroits où elle est utilisée
 */
export async function getImageReferences() {
  const refs = new Map();
  const add = (data, label) => {
    imagePathsIn(data).forEach(p => {
      if (!refs.has(p)) refs.set(p, []);
      refs.get(p).push(label);
    });
  };

  const settings = await getDoc(doc(db, 'settings', 'global'));
  if (settings.exists()) {
    const s = settings.data();
    add(s.photographer, 'Paramètres (photo de profil)');
    add({ hero: s.homepage?.hero_image }, 'Accueil (image principale)');
    add(s.homepage?.carousel, 'Accueil (sélection / carrousel)');
    const { photographer, homepage, ...rest } = s;
    add(rest, 'Paramètres');
  }

  const galleryTitles = {};
  const galleries = await getDocs(collection(db, 'galleries'));
  galleries.docs.forEach(d => {
    galleryTitles[d.id] = titleOf(d.data()) || d.id;
    add(d.data(), `Galerie « ${galleryTitles[d.id]} » (couverture)`);
  });

  // collectionGroup : inclut aussi d'éventuelles photos restées sous une galerie supprimée
  const photos = await getDocs(collectionGroup(db, 'photos'));
  photos.docs.forEach(d => {
    const gid = d.ref.parent.parent ? d.ref.parent.parent.id : '?';
    add(d.data(), `Galerie « ${galleryTitles[gid] || gid} » (photo)`);
  });

  for (const [col, label] of [['exhibitions', 'Exposition'], ['publications', 'Publication'], ['collaborations', 'Collaboration']]) {
    const snap = await getDocs(collection(db, col));
    snap.docs.forEach(d => add(d.data(), `${label} « ${titleOf(d.data()) || d.id} »`));
  }

  return refs;
}

/**
 * Chemins d'images d'un document (et de ses photos s'il s'agit d'une galerie),
 * à lire AVANT une modification ou une suppression.
 */
export async function imagePathsOfDoc(col, id, withPhotos = false) {
  const out = new Set();
  if (!id) return out;
  const snap = await getDoc(doc(db, col, id));
  if (snap.exists()) imagePathsIn(snap.data(), out);
  if (withPhotos) {
    const photos = await getDocs(collection(db, col, id, 'photos'));
    photos.docs.forEach(p => imagePathsIn(p.data(), out));
  }
  return out;
}

/**
 * Supprime du Storage les chemins donnés qui ne sont plus référencés nulle part.
 * @returns {Promise<string[]>} chemins effectivement supprimés
 */
export async function deleteUnreferenced(candidates) {
  const list = [...new Set([...candidates].map(toStoragePath).filter(Boolean))];
  if (!list.length) return [];

  const refs = await getImageReferences();
  const deleted = [];
  for (const p of list) {
    if (refs.has(p)) continue;
    try {
      await deleteObject(ref(storage, p));
      deleted.push(p);
    } catch (e) {
      if (e.code !== 'storage/object-not-found') console.error('Suppression impossible :', p, e);
    }
  }
  return deleted;
}

// Images envoyées pendant l'édition en cours, pas encore enregistrées
const pendingUploads = new Set();

export function trackUpload(path) {
  const p = toStoragePath(path);
  if (p) pendingUploads.add(p);
}

/**
 * À appeler après un enregistrement ou une suppression : efface les anciennes
 * images devenues inutiles et les uploads de la session qui n'ont pas été utilisés.
 */
export async function cleanupImages(candidates = []) {
  const all = [...candidates, ...pendingUploads];
  pendingUploads.clear();
  try {
    const deleted = await deleteUnreferenced(all);
    if (deleted.length && window.showToast) {
      window.showToast(`🗑️ ${deleted.length} image(s) inutilisée(s) supprimée(s) du stockage`);
    }
    return deleted;
  } catch (e) {
    console.error('Nettoyage des images :', e);
    return [];
  }
}

/** Annulation d'une édition : efface les images envoyées mais jamais enregistrées. */
export function discardPendingUploads() {
  if (pendingUploads.size) return cleanupImages([]);
  return Promise.resolve([]);
}
