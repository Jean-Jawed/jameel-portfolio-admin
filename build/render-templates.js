const fs = require('fs');
const path = require('path');

const TEMPLATES_DIR = path.join(__dirname, '../src/templates');
const PARTIALS_DIR = path.join(__dirname, '../src/partials');
const TRANSLATIONS_FILE = path.join(__dirname, '../src/data/translations.json');

// Charger les traductions
const translations = JSON.parse(fs.readFileSync(TRANSLATIONS_FILE, 'utf8'));

function t(key, lang) {
    const keys = key.split('.');
    let value = translations;
    for (const k of keys) {
        value = value[k];
        if (!value) return key; // Fallback si clé inexistante
    }
    return value[lang] || value['fr']; // Fallback FR si langue manquante
}

/* =====================================================
   HELPERS
   ===================================================== */

const ICONS = {
    instagram: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line></svg>',
    facebook: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"></path></svg>',
    twitter: '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"></path></svg>'
};

// Échappe une valeur placée dans un attribut HTML
function attr(value) {
    return String(value || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

// Texte traduit avec repli sur le français
function tr(field, lang) {
    if (!field) return '';
    return (field[lang] || field.fr || field.en || '').trim();
}

// Paragraphes à partir d'un texte avec retours à la ligne
function paragraphs(text) {
    return String(text || '').split(/\n+/).map(p => p.trim()).filter(Boolean);
}

// N'affiche que les réseaux réellement renseignés
function socialLinksHTML(data) {
    const social = data.settings.photographer.social || {};
    const labels = { instagram: 'Instagram', facebook: 'Facebook', twitter: 'X' };
    return ['instagram', 'facebook', 'twitter']
        .filter(k => social[k] && social[k] !== '#')
        .map(k => `<a href="${attr(social[k])}" target="_blank" rel="noopener" class="social-link" aria-label="${labels[k]}">${ICONS[k]}</a>`)
        .join('\n');
}

// Flèche orientée selon le sens de lecture
function arrow(lang) {
    return lang === 'ar' ? '←' : '→';
}

// Numéro sur deux chiffres : 1 -> "01"
function num(i) {
    return String(i + 1).padStart(2, '0');
}

// Slug d'une galerie, avec repli si la traduction est vide
// (sinon plusieurs pages arabes s'écrasaient dans "galeries/.html")
function slugFor(gallery, lang) {
    const s = gallery.slug || {};
    return s[lang] || s.fr || s.en || gallery.id;
}

// Image de couverture, avec repli sur la première photo de la galerie
function galleryCover(gallery) {
    return gallery.cover_image || gallery.photos?.[0]?.image_url || '';
}

// Ligne de métadonnées : "17 photos · Lieu"
function galleryMeta(gallery, lang) {
    const parts = [];
    const count = (gallery.photos || []).length;
    if (count) parts.push(`${count} ${t('gallery.photos', lang)}`);
    const place = tr(gallery.map_location?.place_name, lang);
    if (place) parts.push(place);
    return parts.join(' · ');
}

// Chemin absolu pour les images locales ("images/x.jpg" depuis /fr/a-propos.html pointait vers /fr/images/x.jpg)
function assetUrl(src) {
    if (!src) return '';
    if (/^(https?:)?\/\//.test(src) || src.startsWith('data:')) return src;
    return '/' + src.replace(/^\/+/, '');
}

// Lien YouTube "watch" -> lien intégrable (YouTube refuse d'afficher /watch dans une iframe)
function embedUrl(url) {
    if (!url) return '';
    const m = url.match(/(?:youtube\.com\/watch\?(?:.*&)?v=|youtu\.be\/|youtube\.com\/shorts\/)([\w-]{6,})/);
    return m ? `https://www.youtube.com/embed/${m[1]}` : url;
}

// Masque proprement une image qui ne se charge pas
const IMG_FALLBACK = `onerror="this.classList.add('img-broken')"`;

/* =====================================================
   COMPOSANTS
   ===================================================== */

// Index éditorial des galeries : lignes alternées grande / petite image,
// la dernière en pleine largeur si le nombre est impair
function indexGridHTML(galleries, lang, allGalleries) {
    let html = '';
    galleries.forEach((gallery, i) => {
        let size;
        if (i % 2 === 0 && i === galleries.length - 1) {
            size = 'wide';
        } else {
            const row = Math.floor(i / 2);
            const first = i % 2 === 0;
            size = (row % 2 === 0) === first ? 'big' : 'small';
        }
        const cover = galleryCover(gallery);
        const title = tr(gallery.title, lang);
        const index = allGalleries.indexOf(gallery);
        html += `
        <a href="galeries/${slugFor(gallery, lang)}.html" class="index-item index-item--${size}" data-reveal>
          <div class="index-media">
            ${cover ? `<img src="${assetUrl(cover)}" alt="${attr(title)}" loading="lazy" ${IMG_FALLBACK}>` : ''}
          </div>
          <div class="index-caption">
            <span class="index-num">${num(index)}</span>
            <div>
              <h3 class="index-title">${title}</h3>
              <p class="index-meta">${galleryMeta(gallery, lang)}</p>
            </div>
          </div>
        </a>`;
    });
    return html;
}

// Sélection de l'accueil (anciennes images du carrousel), en mise en page éditoriale
function selectionHTML(items, galleries, lang) {
    return items.map((item, i) => {
        const gallery = galleries.find(g =>
            g.cover_image === item.image || (g.photos || []).some(p => p.image_url === item.image));
        const caption = tr(item.caption, lang) || (gallery ? tr(gallery.title, lang) : '');
        const img = `<img src="${assetUrl(item.image)}" alt="${attr(caption)}" loading="${i < 3 ? 'eager' : 'lazy'}" ${IMG_FALLBACK}>`;
        const media = gallery
            ? `<a href="galeries/${slugFor(gallery, lang)}.html" class="strip-link">${img}</a>`
            : img;
        return `
    <figure class="strip-item">
      ${media}
      ${caption ? `<figcaption class="strip-caption"><span class="index-num">${num(i)}</span> ${caption}</figcaption>` : ''}
    </figure>`;
    }).join('');
}

// Section de type CV (expositions, publications, collaborations)
function cvSection(label, rows) {
    if (!rows.trim()) return '';
    return `
    <section class="cv-section" data-reveal>
      <p class="label cv-label">${label}</p>
      <ul class="cv-list">
        ${rows}
      </ul>
    </section>`;
}

function cvRow({ year = '', title = '', desc = '', place = '', link = '' }) {
    return `
        <li class="cv-row">
          <span class="cv-year">${year}</span>
          <div class="cv-main">
            <h3 class="cv-title">${title}</h3>
            ${desc ? `<p class="cv-desc">${desc}</p>` : ''}
          </div>
          <div class="cv-place">${place}${link}</div>
        </li>`;
}

/* =====================================================
   LIENS DE LANGUE
   ===================================================== */

// URL publique du site (sitemap, canonical, hreflang)
const SITE_URL = 'https://jameelsubay.com';
const LANGS = ['fr', 'en', 'ar'];

// Chemin absolu d'une page dans une langue donnée
function pagePath(lang, pageName, gallery = null) {
    if (gallery) return `/${lang}/galeries/${encodeURIComponent(slugFor(gallery, lang))}.html`;
    if (pageName === 'index') return `/${lang}/`;
    return `/${lang}/${pageName}.html`;
}

// Balises canonical + hreflang pour le <head>
function seoLinks(lang, pageName, gallery) {
    const alt = LANGS.map(l =>
        `<link rel="alternate" hreflang="${l}" href="${SITE_URL}${pagePath(l, pageName, gallery)}">`);
    alt.push(`<link rel="alternate" hreflang="x-default" href="${SITE_URL}${pagePath('fr', pageName, gallery)}">`);
    return [`<link rel="canonical" href="${SITE_URL}${pagePath(lang, pageName, gallery)}">`, ...alt].join('\n  ');
}

// sitemap.xml (avec variantes de langue) et robots.txt
function writeSitemap(data, distDir) {
    const pages = [
        { pageName: 'index', priority: '1.0' },
        { pageName: 'galeries', priority: '0.9' },
        ...data.galleries.map(g => ({ pageName: 'gallery-detail', gallery: g, priority: '0.8' })),
        { pageName: 'a-propos', priority: '0.7' },
        { pageName: 'contact', priority: '0.5' }
    ];
    const today = new Date().toISOString().slice(0, 10);
    const urls = [];
    pages.forEach(({ pageName, gallery, priority }) => {
        const alternates = LANGS.map(l =>
            `    <xhtml:link rel="alternate" hreflang="${l}" href="${SITE_URL}${pagePath(l, pageName, gallery)}"/>`).join('\n');
        LANGS.forEach(lang => {
            urls.push(`  <url>
    <loc>${SITE_URL}${pagePath(lang, pageName, gallery)}</loc>
${alternates}
    <lastmod>${today}</lastmod>
    <priority>${priority}</priority>
  </url>`);
        });
    });
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`;
    fs.writeFileSync(path.join(distDir, 'sitemap.xml'), xml);
    fs.writeFileSync(path.join(distDir, 'robots.txt'),
        `User-agent: *
Allow: /
Disallow: /admin/

Sitemap: ${SITE_URL}/sitemap.xml
`);
}

function getLangLinks(currentLang, pageName, gallery = null) {
    const langs = ['fr', 'en', 'ar'];
    const links = {};

    if (gallery) {
        langs.forEach(lang => {
            links[lang] = `../../${lang}/galeries/${slugFor(gallery, lang)}.html`;
        });
    } else if (pageName === 'index') {
        langs.forEach(lang => {
            links[lang] = `../${lang}/`;
        });
    } else {
        langs.forEach(lang => {
            links[lang] = `../${lang}/${pageName}.html`;
        });
    }

    return links;
}

/* =====================================================
   RENDU DES PAGES
   ===================================================== */

function renderTemplates(data, distDir) {
    const languages = ['fr', 'en', 'ar'];

    const header = fs.readFileSync(path.join(PARTIALS_DIR, 'header.html'), 'utf8');
    const footer = fs.readFileSync(path.join(PARTIALS_DIR, 'footer.html'), 'utf8');
    const mobileMenu = fs.readFileSync(path.join(PARTIALS_DIR, 'mobile-menu.html'), 'utf8');
    const partials = { header, footer, mobileMenu };

    languages.forEach(lang => {
        const langDir = path.join(distDir, lang);
        fs.mkdirSync(langDir, { recursive: true });
        fs.mkdirSync(path.join(langDir, 'galeries'), { recursive: true });

        renderHome(lang, data, langDir, partials);
        renderGalleries(lang, data, langDir, partials);
        data.galleries.forEach((gallery, index) => {
            renderGalleryDetail(lang, gallery, index, data, langDir, partials);
        });
        renderAbout(lang, data, langDir, partials);
        renderContact(lang, data, langDir, partials);
    });

    writeSitemap(data, distDir);
}

function loadPage(template, partials) {
    let html = fs.readFileSync(path.join(TEMPLATES_DIR, template), 'utf8');
    html = html.replace('{{HEADER}}', partials.header);
    html = html.replace('{{FOOTER}}', partials.footer);
    html = html.replace('{{MOBILE_MENU}}', partials.mobileMenu);
    return html;
}

function renderHome(lang, data, langDir, partials) {
    let html = loadPage('home.html', partials);
    html = replaceLangVars(html, lang, data, 'index', null, 'page-home');

    const home = data.settings.homepage;
    html = html.replace(/\{\{HERO_IMAGE\}\}/g, home.hero_image);
    html = html.replace(/\{\{HERO_TITLE\}\}/g, tr(home.hero_title, lang));
    html = html.replace(/\{\{HERO_SUBTITLE\}\}/g, tr(home.hero_subtitle, lang));
    html = html.replace(/\{\{HERO_CTA\}\}/g, tr(home.hero_cta, lang));

    // Introduction : premier paragraphe de la biographie
    const intro = paragraphs(tr(data.settings.photographer.bio_long, lang))[0] || '';
    html = html.replace('{{INTRO_TEXT}}', intro);

    // Sélection d'images
    html = html.replace('{{SELECTION}}', selectionHTML(home.carousel || [], data.galleries, lang));

    // Galeries mises en avant
    const featuredIds = home.featured_galleries || [];
    const featured = data.galleries.filter(g => featuredIds.includes(g.id));
    html = html.replace('{{FEATURED_GALLERIES}}', indexGridHTML(featured, lang, data.galleries));

    fs.writeFileSync(path.join(langDir, 'index.html'), html);
}

function renderGalleries(lang, data, langDir, partials) {
    let html = loadPage('galleries.html', partials);
    html = replaceLangVars(html, lang, data, 'galeries');
    html = html.replace('{{GALLERIES_LIST}}', indexGridHTML(data.galleries, lang, data.galleries));
    fs.writeFileSync(path.join(langDir, 'galeries.html'), html);
}

function renderGalleryDetail(lang, gallery, index, data, langDir, partials) {
    let html = loadPage('gallery-detail.html', partials);
    html = replaceLangVars(html, lang, data, 'gallery-detail', gallery, 'theme-dark');

    const title = tr(gallery.title, lang);
    html = html.replace(/\{\{GALLERY_TITLE\}\}/g, title);
    html = html.replace(/\{\{GALLERY_NUMBER\}\}/g, num(index));
    html = html.replace(/\{\{GALLERY_META\}\}/g, galleryMeta(gallery, lang));
    html = html.replace(/\{\{GALLERY_COVER\}\}/g, galleryCover(gallery));

    // Texte d'introduction (si renseigné)
    const description = paragraphs(tr(gallery.description_long, lang) || tr(gallery.description_short, lang));
    html = html.replace('{{GALLERY_DESCRIPTION_BLOCK}}', description.length
        ? `<div class="story-intro">${description.map(p => `<p>${p}</p>`).join('')}</div>`
        : '');

    // Photos, numérotées
    const photosHTML = (gallery.photos || []).map((photo, i) => {
        const caption = tr(photo.caption, lang);
        return `
            <figure class="gallery-image-item" data-reveal>
              <img src="/${photo.image_url}" alt="${attr(caption || title)}" data-caption="${attr(caption)}" loading="lazy">
              <figcaption class="photo-caption"><span class="photo-num">${num(i)}</span>${caption ? `<span>${caption}</span>` : ''}</figcaption>
            </figure>`;
    }).join('');
    html = html.replace('{{GALLERY_PHOTOS}}', photosHTML);

    // Vidéo si présente ET show_video = true
    let videoHTML = '';
    if (gallery.show_video && gallery.video_url) {
        videoHTML = `
        <div class="gallery-extra" data-reveal>
          <p class="label">${t('gallery.documentary', lang)}</p>
          <div class="video-container">
            <iframe src="${attr(embedUrl(gallery.video_url))}" title="${attr(title)}" allowfullscreen loading="lazy"></iframe>
          </div>
        </div>`;
    }
    html = html.replace('{{GALLERY_VIDEO}}', videoHTML);

    // Carte si présente ET show_map = true
    let mapHTML = '';
    if (gallery.show_map && gallery.map_location && gallery.map_location.latitude) {
        const mapUrl = `https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d${gallery.map_location.latitude}!2d${gallery.map_location.longitude}`;
        mapHTML = `
        <div class="gallery-extra" data-reveal>
          <p class="label">${tr(gallery.map_location.place_name, lang) || t('gallery.location', lang)}</p>
          <div class="video-container">
            <iframe src="${mapUrl}" allowfullscreen loading="lazy"></iframe>
          </div>
        </div>`;
    }
    html = html.replace('{{GALLERY_MAP}}', mapHTML);

    // Galerie suivante
    let nextHTML = '';
    if (data.galleries.length > 1) {
        const next = data.galleries[(index + 1) % data.galleries.length];
        const nextCover = galleryCover(next);
        nextHTML = `
  <a href="${slugFor(next, lang)}.html" class="next-gallery">
    <div class="container-custom next-inner">
      <div class="next-text">
        <p class="label">${t('gallery.next', lang)}</p>
        <p class="next-title">${tr(next.title, lang)} <span class="arrow">${arrow(lang)}</span></p>
      </div>
      ${nextCover ? `<div class="next-media"><img src="${assetUrl(nextCover)}" alt="" loading="lazy" ${IMG_FALLBACK}></div>` : ''}
    </div>
  </a>`;
    }
    html = html.replace('{{NEXT_GALLERY}}', nextHTML);

    fs.writeFileSync(path.join(langDir, 'galeries', slugFor(gallery, lang) + '.html'), html);
}

function renderAbout(lang, data, langDir, partials) {
    let html = loadPage('about.html', partials);
    html = replaceLangVars(html, lang, data, 'a-propos');

    const photographer = data.settings.photographer;
    const bio = paragraphs(tr(photographer.bio_long, lang));
    html = html.replace('{{BIO_HTML}}', bio.map((p, i) => `<p${i === 0 ? ' class="lead"' : ''}>${p}</p>`).join('\n'));
    html = html.replace(/\{\{PROFILE_IMAGE\}\}/g, photographer.profile_image);
    html = html.replace(/\{\{INTERVIEW_VIDEO\}\}/g, attr(embedUrl(photographer.interview_video_url)));

    const upcoming = (data.exhibitions_upcoming || []).map(e => cvRow({
        year: e.year, title: tr(e.title, lang), desc: tr(e.description, lang), place: tr(e.location, lang)
    })).join('');
    html = html.replace('{{SECTION_UPCOMING_EXHIBITIONS}}', cvSection(t('about.upcoming_exhibitions', lang), upcoming));

    const past = (data.exhibitions_past || []).map(e => cvRow({
        year: e.year, title: tr(e.title, lang), desc: tr(e.description, lang), place: tr(e.location, lang)
    })).join('');
    html = html.replace('{{SECTION_PAST_EXHIBITIONS}}', cvSection(t('about.past_exhibitions', lang), past));

    const pubs = (data.publications || []).map(p => cvRow({
        year: p.year,
        title: tr(p.title, lang),
        desc: tr(p.description, lang),
        place: p.publisher || '',
        link: p.external_url
            ? `<a href="${attr(p.external_url)}" target="_blank" rel="noopener" class="text-link cv-link">${t('about.view_publication', lang)} <span class="arrow">↗</span></a>`
            : ''
    })).join('');
    html = html.replace('{{SECTION_PUBLICATIONS}}', cvSection(t('about.press_publications', lang), pubs));

    const collabs = (data.collaborations || []).map(c => cvRow({
        title: c.organization, desc: tr(c.description, lang), place: tr(c.role, lang)
    })).join('');
    html = html.replace('{{SECTION_COLLABORATIONS}}', cvSection(t('about.collaborations', lang), collabs));

    fs.writeFileSync(path.join(langDir, 'a-propos.html'), html);
}

function renderContact(lang, data, langDir, partials) {
    let html = loadPage('contact.html', partials);
    html = replaceLangVars(html, lang, data, 'contact');
    html = html.replace(/\{\{FORMSPREE_ENDPOINT\}\}/g, data.settings.contact.formspree_endpoint);
    fs.writeFileSync(path.join(langDir, 'contact.html'), html);
}

/* =====================================================
   VARIABLES COMMUNES
   ===================================================== */

function replaceLangVars(html, lang, data, pageName = 'index', gallery = null, bodyClass = 'page-inner') {
    html = html.replace(/\{\{LANG\}\}/g, lang);
    html = html.replace(/\{\{DIR\}\}/g, lang === 'ar' ? 'rtl' : 'ltr');
    html = html.replace(/\{\{BODY_CLASS\}\}/g, bodyClass);
    html = html.replace(/\{\{ARROW\}\}/g, arrow(lang));
    html = html.replace(/\{\{YEAR\}\}/g, String(new Date().getFullYear()));
    html = html.replace(/\{\{SOCIAL_LINKS\}\}/g, socialLinksHTML(data));

    // Page et langue actives
    const activeSection = { 'galeries': 'GALLERIES', 'gallery-detail': 'GALLERIES', 'a-propos': 'ABOUT', 'contact': 'CONTACT' }[pageName];
    ['GALLERIES', 'ABOUT', 'CONTACT'].forEach(key => {
        html = html.replace(new RegExp(`\\{\\{NAV_ACTIVE_${key}\\}\\}`, 'g'), key === activeSection ? ' active" aria-current="page' : '');
    });
    ['fr', 'en', 'ar'].forEach(l => {
        html = html.replace(new RegExp(`\\{\\{LANG_ACTIVE_${l.toUpperCase()}\\}\\}`, 'g'), l === lang ? 'active" aria-current="true' : '');
    });

    const photographer = data.settings.photographer;
    html = html.replace(/\{\{PHOTOGRAPHER_NAME\}\}/g, photographer.name);
    html = html.replace(/\{\{PHOTOGRAPHER_EMAIL\}\}/g, photographer.email);
    html = html.replace(/\{\{PHOTOGRAPHER_PHONE\}\}/g, photographer.phone);

    html = html.replace('{{SEO_LINKS}}', seoLinks(lang, pageName, gallery));

    // Liens de changement de langue
    const langLinks = getLangLinks(lang, pageName, gallery);
    html = html.replace(/\{\{LANG_LINK_FR\}\}/g, langLinks.fr);
    html = html.replace(/\{\{LANG_LINK_EN\}\}/g, langLinks.en);
    html = html.replace(/\{\{LANG_LINK_AR\}\}/g, langLinks.ar);

    // Traductions UI : {{TRAD_SECTION_KEY}} -> t('section.key')
    html = html.replace(/\{\{TRAD_([A-Z]+)_([A-Z_]+)\}\}/g, (match, section, key) => {
        const aliases = {
            'FOOTER_RIGHTS': 'footer.all_rights_reserved',
            'ABOUT_UPCOMING': 'about.upcoming_exhibitions',
            'ABOUT_PRESS': 'about.press_publications',
            'ABOUT_VIEW_PUB': 'about.view_publication',
            'CONTACT_PROFESSIONAL': 'contact.professional_info',
            'CONTACT_FOLLOW': 'contact.follow_me',
            'FOOTER_FOLLOW': 'footer.follow_me',
            'FOOTER_NAV': 'footer.navigation',
            'HOME_VIEW_ALL': 'home.view_all_galleries',
            'GALLERY_BACK': 'gallery.back_to_galleries',
            'GALLERY_VIEW': 'gallery.view_gallery'
        };
        const fullKey = aliases[`${section}_${key}`] || `${section.toLowerCase()}.${key.toLowerCase()}`;
        return t(fullKey, lang);
    });

    return html;
}

module.exports = { renderTemplates };
