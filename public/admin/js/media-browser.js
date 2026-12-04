/**
 * MEDIA BROWSER - Gestion des images Firebase Storage
 *
 * - Chaque image indique si elle est utilisée sur le site (et où) et son poids.
 * - Une image utilisée ne peut pas être supprimée depuis ici.
 * - Les images non utilisées peuvent être revues et supprimées en lot (sélection manuelle).
 * - Les uploads sont compressés (2400 px, JPEG 85) avant envoi.
 *   (Pas de recompression des images existantes depuis le navigateur : le bucket
 *   n'autorise pas la relecture des fichiers en CORS.)
 */

import { ref, listAll, getDownloadURL, getMetadata } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js';
import { getImageReferences, deleteUnreferenced } from './storage-cleanup.js';
import { uploadCompressedImage } from './image-tools.js';

// Variable globale pour storage (set par loadMedia)
let storageInstance = null;
// Dernier inventaire affiché : [{ path, name, url, size, type, usedIn: [] }]
let mediaIndex = [];

const formatSize = bytes => bytes >= 1048576
  ? `${(bytes / 1048576).toFixed(1)} Mo`
  : `${Math.max(1, Math.round(bytes / 1024))} Ko`;

const escapeAttr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/**
 * Inventaire récursif du dossier images/ (URL + métadonnées)
 */
async function listAllImages(storage, folderRef, out = []) {
  const result = await listAll(folderRef);
  const items = await Promise.all(result.items.map(async itemRef => {
    const [url, meta] = await Promise.all([getDownloadURL(itemRef), getMetadata(itemRef)]);
    return { path: itemRef.fullPath, name: itemRef.name, url, size: meta.size, type: meta.contentType || '' };
  }));
  out.push(...items);
  for (const prefixRef of result.prefixes) {
    await listAllImages(storage, prefixRef, out);
  }
  return out;
}

function folderOf(path) {
  const parts = path.split('/');
  return parts.slice(1, -1).join('/');
}

/**
 * Charger et afficher tous les médias
 * @param {boolean} selectionMode - Si true, affiche en mode sélection (cliquable pour choisir)
 */
export async function loadMedia(storage, contentArea, selectionMode = false) {
  storageInstance = storage;

  contentArea.innerHTML = `
    ${!selectionMode ? `
      <div class="section-header">
        <h1>📁 Bibliothèque de médias</h1>
        <button class="btn btn-primary btn-small" onclick="window.uploadMedia()">⬆️ Upload</button>
      </div>
      <div class="card media-summary" id="media-summary">Analyse du stockage...</div>
    ` : ''}

    <div class="media-grid" id="media-grid">
      <div class="loading">Chargement des images...</div>
    </div>

    ${!selectionMode ? '<input type="file" id="media-upload-input" multiple accept="image/*" style="display: none;">' : ''}
  `;

  const mediaGrid = contentArea.querySelector('#media-grid');

  try {
    const [files, refs] = await Promise.all([
      listAllImages(storage, ref(storage, 'images')),
      selectionMode ? Promise.resolve(new Map()) : getImageReferences()
    ]);
    mediaIndex = files.map(f => ({ ...f, usedIn: refs.get(f.path) || [] }));
  } catch (error) {
    console.error('Erreur chargement médias:', error);
    showToast('❌ Erreur chargement médias', 'error');
    mediaGrid.innerHTML = '';
    return;
  }

  // Grille, groupée par dossier
  let html = '';
  let currentFolder = null;
  mediaIndex
    .slice()
    .sort((a, b) => folderOf(a.path).localeCompare(folderOf(b.path)))
    .forEach(item => {
      const folder = folderOf(item.path);
      if (folder !== currentFolder) {
        currentFolder = folder;
        if (folder) {
          html += `
            <div class="media-folder-separator" style="grid-column: 1 / -1; margin: 1rem 0; padding: 0.5rem; background: #f8f9fa; border-radius: 6px;">
              <strong>📁 ${escapeAttr(folder)}</strong>
            </div>`;
        }
      }
      html += createMediaItem(item, selectionMode);
    });
  mediaGrid.innerHTML = html || '<p style="color: #6c757d; text-align: center; padding: 2rem;">Aucune image pour le moment</p>';

  if (!selectionMode) renderSummary();
}

/**
 * Bandeau récapitulatif : poids total, images non utilisées, images lourdes
 */
function renderSummary() {
  const box = document.getElementById('media-summary');
  if (!box) return;
  const total = mediaIndex.reduce((s, f) => s + f.size, 0);
  const unused = mediaIndex.filter(f => !f.usedIn.length);
  const unusedSize = unused.reduce((s, f) => s + f.size, 0);
  const heavy = mediaIndex.filter(isHeavy);

  box.innerHTML = `
    <div style="display:flex; flex-wrap:wrap; gap:1.5rem; align-items:center; justify-content:space-between;">
      <div>
        <strong>${mediaIndex.length} images</strong> · ${formatSize(total)} au total<br>
        <span style="color:#6c757d;">${unused.length} non utilisée(s) sur le site (${formatSize(unusedSize)}) · ${heavy.length} image(s) lourde(s) (&gt; 1 Mo)</span>
      </div>
      <div style="display:flex; gap:.5rem; flex-wrap:wrap;">
        ${unused.length ? `<button class="btn btn-secondary btn-small" onclick="window.reviewUnusedMedia()">🧹 Revoir les images non utilisées</button>` : ''}
      </div>
    </div>`;
}

const isHeavy = f => f.size > 1048576 && /jpe?g/i.test(f.type);

/**
 * Créer un item média
 */
function createMediaItem(item, selectionMode = false) {
  const { url, name, path, size, usedIn } = item;
  const shortName = name.length > 20 ? name.substring(0, 17) + '...' : name;

  if (selectionMode) {
    // Vérifier si on est en mode sélection multiple (galerie) ou carrousel ou simple (ImagePicker)
    const isMultipleMode = typeof window.galleryPhotosSelectionMode !== 'undefined' && window.galleryPhotosSelectionMode;
    const isCarouselMode = typeof window.carouselSelectionMode !== 'undefined' && window.carouselSelectionMode;
    const action = isMultipleMode ? 'toggleGalleryPhotoSelection' : isCarouselMode ? 'selectImageForCarousel' : 'selectImageFromBrowser';
    const hint = isCarouselMode ? 'Cliquer pour ajouter au carrousel' : 'Cliquer pour sélectionner';

    return `
      <div class="media-item media-item-selectable" onclick="${action}('${url}')" style="cursor: pointer;">
        <div class="media-item-image">
          <img src="${url}" alt="${escapeAttr(name)}" loading="lazy">
        </div>
        <div class="media-item-info">
          <p class="media-item-name" title="${escapeAttr(name)}">${escapeAttr(shortName)}</p>
          <small style="color: #28a745;">${hint}</small>
        </div>
      </div>
    `;
  }

  const used = usedIn.length > 0;
  const badge = used
    ? `<span class="media-badge media-badge-used" title="${escapeAttr(usedIn.join('\n'))}">Utilisée</span>`
    : `<span class="media-badge media-badge-unused" title="Référencée nulle part sur le site">Non utilisée</span>`;

  return `
    <div class="media-item${used ? '' : ' media-item-unused'}">
      <div class="media-item-image">
        <img src="${url}" alt="${escapeAttr(name)}" loading="lazy">
      </div>
      <div class="media-item-info">
        <p class="media-item-name" title="${escapeAttr(name)}">${escapeAttr(shortName)}</p>
        <p class="media-item-meta">${badge} <span>${formatSize(size)}</span></p>
        <div class="media-item-actions">
          <button class="btn btn-secondary btn-tiny" onclick="window.copyMediaURL(this.dataset.url)" data-url="${escapeAttr(url)}" title="Copier URL">
            📋
          </button>
          <button class="btn btn-danger btn-tiny" onclick="window.deleteMedia(this.dataset.path)" data-path="${escapeAttr(path)}" title="Supprimer">
            🗑️
          </button>
        </div>
      </div>
    </div>
  `;
}

async function reloadMediaSection() {
  const contentArea = document.getElementById('content-area');
  await loadMedia(storageInstance, contentArea);
  initMediaUpload(storageInstance);
}

/**
 * Upload média (compressé). Les images envoyées ici restent dans la médiathèque
 * même si elles ne sont pas encore utilisées : c'est la réserve du photographe.
 */
export function initMediaUpload(storage) {
  storageInstance = storage;

  window.uploadMedia = function() {
    document.getElementById('media-upload-input').click();
  };

  const input = document.getElementById('media-upload-input');
  if (!input) return;

  input.addEventListener('change', async (e) => {
    const files = e.target.files;
    if (!files.length) return;

    const uploadBtn = document.querySelector('.section-header .btn-primary');
    if (uploadBtn) setLoading(uploadBtn, true, 'Upload...');

    let successCount = 0;
    let errorCount = 0;

    for (const file of files) {
      try {
        await uploadCompressedImage(storage, 'images', file);
        successCount++;
      } catch (error) {
        console.error('Erreur upload:', error);
        errorCount++;
      }
    }

    if (uploadBtn) setLoading(uploadBtn, false);

    if (successCount > 0) {
      showToast(`✅ ${successCount} image(s) uploadée(s)`);
      await reloadMediaSection();
    }
    if (errorCount > 0) {
      showToast(`❌ ${errorCount} erreur(s)`, 'error');
    }

    e.target.value = '';
  });
}

/**
 * Copier URL média
 */
window.copyMediaURL = function(url) {
  navigator.clipboard.writeText(url).then(() => {
    showToast('📋 URL copiée dans le presse-papier !');
  }).catch(err => {
    console.error('Erreur copie:', err);
    showToast('❌ Erreur lors de la copie', 'error');
  });
};

/**
 * Supprimer un média : refusé s'il est utilisé sur le site
 */
window.deleteMedia = async function(fullPath) {
  const refs = await getImageReferences();
  const usedIn = refs.get(fullPath) || [];
  const name = fullPath.split('/').pop();

  if (usedIn.length) {
    alert(`Impossible de supprimer « ${name} » : elle est utilisée sur le site.\n\n• ${usedIn.join('\n• ')}\n\nRetirez-la d'abord de ces endroits ; elle sera alors supprimée automatiquement à l'enregistrement.`);
    return;
  }

  if (!confirm(`Supprimer définitivement l'image « ${name} » ?\n\nElle n'est utilisée nulle part sur le site.\n⚠️ Cette action est irréversible.`)) {
    return;
  }

  try {
    const deleted = await deleteUnreferenced([fullPath]);
    showToast(deleted.length ? '✅ Image supprimée' : '⚠️ Image non supprimée', deleted.length ? 'success' : 'warning');
    await reloadMediaSection();
  } catch (error) {
    console.error('Erreur suppression:', error);
    showToast('❌ Erreur lors de la suppression', 'error');
  }
};

/**
 * Revue des images non utilisées : sélection manuelle puis suppression en lot
 */
window.reviewUnusedMedia = function() {
  const unused = mediaIndex.filter(f => !f.usedIn.length);
  if (!unused.length) return;

  const rows = unused.map(f => `
    <label class="unused-row">
      <input type="checkbox" class="unused-check" value="${escapeAttr(f.path)}" data-size="${f.size}">
      <img src="${f.url}" alt="" loading="lazy">
      <span><strong>${escapeAttr(f.name)}</strong><br><small>${escapeAttr(folderOf(f.path) || 'images')} · ${formatSize(f.size)}</small></span>
    </label>`).join('');

  window.showModal(`
    <h2>🧹 Images non utilisées (${unused.length})</h2>
    <p style="color:#6c757d;">Ces images ne sont référencées nulle part sur le site (galeries, accueil, profil, expositions, publications, collaborations).
    Cochez celles à supprimer ; les autres restent dans la médiathèque comme réserve.</p>
    <div style="display:flex; gap:.5rem; margin:1rem 0;">
      <button type="button" class="btn btn-secondary btn-small" onclick="document.querySelectorAll('.unused-check').forEach(c => c.checked = true); window.updateUnusedCount()">Tout cocher</button>
      <button type="button" class="btn btn-secondary btn-small" onclick="document.querySelectorAll('.unused-check').forEach(c => c.checked = false); window.updateUnusedCount()">Tout décocher</button>
    </div>
    <div class="unused-list" onchange="window.updateUnusedCount()">${rows}</div>
    <button type="button" class="btn btn-danger" id="delete-unused-btn" style="margin-top:1rem;" onclick="window.deleteSelectedUnused()" disabled>Supprimer la sélection</button>
  `);
};

window.updateUnusedCount = function() {
  const checked = [...document.querySelectorAll('.unused-check:checked')];
  const size = checked.reduce((s, c) => s + Number(c.dataset.size), 0);
  const btn = document.getElementById('delete-unused-btn');
  if (!btn) return;
  btn.disabled = !checked.length;
  btn.textContent = checked.length
    ? `Supprimer définitivement ${checked.length} image(s) (${formatSize(size)})`
    : 'Supprimer la sélection';
};

window.deleteSelectedUnused = async function() {
  const paths = [...document.querySelectorAll('.unused-check:checked')].map(c => c.value);
  if (!paths.length) return;
  if (!confirm(`Supprimer définitivement ${paths.length} image(s) du stockage ?\n\n⚠️ Cette action est irréversible.`)) return;

  const btn = document.getElementById('delete-unused-btn');
  setLoading(btn, true, 'Suppression...');
  try {
    // Revérifie les références juste avant de supprimer
    const deleted = await deleteUnreferenced(paths);
    showToast(`✅ ${deleted.length} image(s) supprimée(s)`);
    if (deleted.length < paths.length) {
      showToast(`⚠️ ${paths.length - deleted.length} image(s) conservée(s) car utilisée(s) entre-temps`, 'warning');
    }
  } catch (error) {
    console.error('Erreur suppression en lot:', error);
    showToast('❌ Erreur lors de la suppression', 'error');
  }
  window.hideModal();
  await reloadMediaSection();
};
