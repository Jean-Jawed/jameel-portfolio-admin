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

const ICONS = {
    instagram: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line></svg>',
    facebook: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"></path></svg>',
    twitter: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"></path></svg>'
};

// N'affiche que les réseaux réellement renseignés
function socialLinksHTML(data) {
    const social = data.settings.photographer.social || {};
    const labels = { instagram: 'Instagram', facebook: 'Facebook', twitter: 'X' };
    return ['instagram', 'facebook', 'twitter']
        .filter(k => social[k] && social[k] !== '#')
        .map(k => `<a href="${social[k]}" target="_blank" rel="noopener" class="social-link" aria-label="${labels[k]}">${ICONS[k]}</a>`)
        .join('\n');
}

// Flèche orientée selon le sens de lecture
function arrow(lang) {
    return lang === 'ar' ? '←' : '→';
}

// Image de couverture, avec repli sur la première photo de la galerie
function galleryCover(gallery) {
    return gallery.cover_image || gallery.photos?.[0]?.image_url || '';
}

// Chemin absolu pour les images locales ("images/x.jpg" depuis /fr/a-propos.html pointait vers /fr/images/x.jpg)
function assetUrl(src) {
    if (!src) return '';
    if (/^(https?:)?\/\//.test(src) || src.startsWith('data:')) return src;
    return '/' + src.replace(/^\/+/, '');
}

// Masque proprement une image qui ne se charge pas
const IMG_FALLBACK = `onerror="this.classList.add('img-broken')"`;

function galleryCardHTML(gallery, lang) {
    const cover = galleryCover(gallery);
    const description = gallery.description_short?.[lang] || '';
    return `
        <a href="galeries/${gallery.slug[lang]}.html" class="gallery-card">
          <div class="gallery-card-image">
            ${cover ? `<img src="/${cover}" alt="${gallery.title[lang]}" loading="lazy" ${IMG_FALLBACK}>` : ''}
          </div>
          <div class="gallery-card-overlay">
            <h3 class="gallery-card-title">${gallery.title[lang]}</h3>
            ${description ? `<p class="gallery-card-description">${description}</p>` : ''}
            <span class="gallery-card-link">${t('gallery.view_gallery', lang)} ${arrow(lang)}</span>
          </div>
        </a>`;
}

function aboutSection(title, inner, gridClass = 'card-grid') {
    if (!inner.trim()) return '';
    return `
      <section class="about-section">
        <h2>${title}</h2>
        <div class="${gridClass}">
          ${inner}
        </div>
      </section>`;
}

function cardImage(src, alt) {
    return src ? `<img src="${assetUrl(src)}" alt="${alt}" class="card-image" loading="lazy" ${IMG_FALLBACK}>` : '';
}

function getLangLinks(currentLang, pageName, gallerySlug = null) {
    const langs = ['fr', 'en', 'ar'];
    const links = {};
    
    if (gallerySlug) {
        // Page détail galerie - utiliser les slugs multilingues
        langs.forEach(lang => {
            links[lang] = `../../${lang}/galeries/${gallerySlug[lang]}.html`;
        });
    } else if (pageName === 'index') {
        // Page d'accueil
        langs.forEach(lang => {
            links[lang] = `../${lang}/`;
        });
    } else {
        // Pages normales
        const pageNames = {
            'galeries': { fr: 'galeries', en: 'galeries', ar: 'galeries' },
            'a-propos': { fr: 'a-propos', en: 'a-propos', ar: 'a-propos' },
            'contact': { fr: 'contact', en: 'contact', ar: 'contact' }
        };
        
        langs.forEach(lang => {
            const page = pageNames[pageName] ? pageNames[pageName][lang] : pageName;
            links[lang] = `../${lang}/${page}.html`;
        });
    }
    
    return links;
}

function renderTemplates(data, distDir) {
    const languages = ['fr', 'en', 'ar'];

    // Charger les partials
    const header = fs.readFileSync(path.join(PARTIALS_DIR, 'header.html'), 'utf8');
    const footer = fs.readFileSync(path.join(PARTIALS_DIR, 'footer.html'), 'utf8');
    const mobileMenu = fs.readFileSync(path.join(PARTIALS_DIR, 'mobile-menu.html'), 'utf8');

    languages.forEach(lang => {
        const langDir = path.join(distDir, lang);
        fs.mkdirSync(langDir, { recursive: true });
        fs.mkdirSync(path.join(langDir, 'galeries'), { recursive: true });

        // Page d'accueil
        renderHome(lang, data, langDir, { header, footer, mobileMenu });

        // Page galeries
        renderGalleries(lang, data, langDir, { header, footer, mobileMenu });

        // Pages détail galeries
        data.galleries.forEach(gallery => {
            renderGalleryDetail(lang, gallery, data, langDir, { header, footer, mobileMenu });
        });

        // Page à propos
        renderAbout(lang, data, langDir, { header, footer, mobileMenu });

        // Page contact
        renderContact(lang, data, langDir, { header, footer, mobileMenu });
    });
}

function renderHome(lang, data, langDir, partials) {
    let html = fs.readFileSync(path.join(TEMPLATES_DIR, 'home.html'), 'utf8');

    // Remplacer les partials
    html = html.replace('{{HEADER}}', partials.header);
    html = html.replace('{{FOOTER}}', partials.footer);
    html = html.replace('{{MOBILE_MENU}}', partials.mobileMenu);

    // Variables globales
    html = replaceLangVars(html, lang, data, 'index');

    // Hero
    html = html.replace(/\{\{HERO_IMAGE\}\}/g, data.settings.homepage.hero_image);
    html = html.replace(/\{\{HERO_TITLE\}\}/g, data.settings.homepage.hero_title[lang]);
    html = html.replace(/\{\{HERO_SUBTITLE\}\}/g, data.settings.homepage.hero_subtitle[lang]);
    html = html.replace(/\{\{HERO_CTA\}\}/g, data.settings.homepage.hero_cta[lang]);

    // Carrousel
    let carouselHTML = '';
    data.settings.homepage.carousel.forEach(item => {
        carouselHTML += `
          <div class="swiper-slide">
            <img src="/${item.image}" alt="${item.caption?.[lang] || ''}" loading="lazy">
          </div>`;
    });
    html = html.replace('{{CAROUSEL_SLIDES}}', carouselHTML);

    // Galeries mises en avant
    let featuredHTML = '';
    const featuredIds = data.settings.homepage.featured_galleries;
    const featuredGalleries = data.galleries.filter(g => featuredIds.includes(g.id));
    
    featuredGalleries.forEach(gallery => {
        featuredHTML += galleryCardHTML(gallery, lang);
    });
    html = html.replace('{{FEATURED_GALLERIES}}', featuredHTML);

    fs.writeFileSync(path.join(langDir, 'index.html'), html);
}

function renderGalleries(lang, data, langDir, partials) {
    let html = fs.readFileSync(path.join(TEMPLATES_DIR, 'galleries.html'), 'utf8');

    html = html.replace('{{HEADER}}', partials.header);
    html = html.replace('{{FOOTER}}', partials.footer);
    html = html.replace('{{MOBILE_MENU}}', partials.mobileMenu);
    html = replaceLangVars(html, lang, data, 'galeries');

    let galleriesHTML = '';
    data.galleries.forEach(gallery => {
        galleriesHTML += galleryCardHTML(gallery, lang);
    });
    html = html.replace('{{GALLERIES_LIST}}', galleriesHTML);

    fs.writeFileSync(path.join(langDir, 'galeries.html'), html);
}

function renderGalleryDetail(lang, gallery, data, langDir, partials) {
    let html = fs.readFileSync(path.join(TEMPLATES_DIR, 'gallery-detail.html'), 'utf8');

    html = html.replace('{{HEADER}}', partials.header);
    html = html.replace('{{FOOTER}}', partials.footer);
    html = html.replace('{{MOBILE_MENU}}', partials.mobileMenu);
    html = replaceLangVars(html, lang, data, 'gallery-detail', gallery.slug);

    html = html.replace(/\{\{GALLERY_TITLE\}\}/g, gallery.title[lang]);
    html = html.replace(/\{\{GALLERY_COVER\}\}/g, galleryCover(gallery));
    html = html.replace(/\{\{GALLERY_DESCRIPTION\}\}/g, gallery.description_long?.[lang] || gallery.description_short[lang]);

    // Photos
    let photosHTML = '';
    if (gallery.photos && gallery.photos.length > 0) {
        gallery.photos.forEach(photo => {
            const caption = (photo.caption?.[lang] || '').trim();
            photosHTML += `
            <figure class="gallery-image-item">
              <img src="/${photo.image_url}" alt="${caption || gallery.title[lang]}" loading="lazy">${caption ? `
              <figcaption class="gallery-image-caption">${caption}</figcaption>` : ''}
            </figure>`;
        });
    }
    html = html.replace('{{GALLERY_PHOTOS}}', photosHTML);

    // Vidéo si présente ET show_video = true
    let videoHTML = '';
    if (gallery.show_video && gallery.video_url) {
        videoHTML = `
        <div class="gallery-extra">
          <h3>${t('gallery.documentary', lang)}</h3>
          <div class="video-container">
            <iframe src="${gallery.video_url}" allowfullscreen></iframe>
          </div>
        </div>`;
    }
    html = html.replace('{{GALLERY_VIDEO}}', videoHTML);

    // Map si présente ET show_map = true
    let mapHTML = '';
    if (gallery.show_map && gallery.map_location && gallery.map_location.latitude) {
        const mapUrl = `https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d${gallery.map_location.latitude}!2d${gallery.map_location.longitude}`;
        mapHTML = `
        <div class="gallery-extra">
          <h3>${gallery.map_location.place_name?.[lang] || t('gallery.location', lang)}</h3>
          <div class="video-container">
            <iframe src="${mapUrl}" allowfullscreen loading="lazy"></iframe>
          </div>
        </div>`;
    }
    html = html.replace('{{GALLERY_MAP}}', mapHTML);

    const filename = gallery.slug[lang] + '.html';
    fs.writeFileSync(path.join(langDir, 'galeries', filename), html);
}

function renderAbout(lang, data, langDir, partials) {
    let html = fs.readFileSync(path.join(TEMPLATES_DIR, 'about.html'), 'utf8');

    html = html.replace('{{HEADER}}', partials.header);
    html = html.replace('{{FOOTER}}', partials.footer);
    html = html.replace('{{MOBILE_MENU}}', partials.mobileMenu);
    html = replaceLangVars(html, lang, data, 'a-propos');

    html = html.replace(/\{\{BIO_LONG\}\}/g, data.settings.photographer.bio_long[lang].replace(/\n/g, '</p><p>'));
    html = html.replace(/\{\{PROFILE_IMAGE\}\}/g, data.settings.photographer.profile_image);
    html = html.replace(/\{\{INTERVIEW_VIDEO\}\}/g, data.settings.photographer.interview_video_url);

    // Expositions passées
    let pastExpoHTML = '';
    data.exhibitions_past.forEach(expo => {
        pastExpoHTML += `
        <div class="card">
          ${cardImage(expo.image, expo.title[lang])}
          <div class="card-content">
            <h3 class="card-title">${expo.title[lang]}</h3>
            <p class="card-meta">${expo.location[lang]} • ${expo.year}</p>
            <p class="card-description">${expo.description[lang]}</p>
          </div>
        </div>`;
    });
    html = html.replace('{{SECTION_PAST_EXHIBITIONS}}', aboutSection(t('about.past_exhibitions', lang), pastExpoHTML));

    // Expositions à venir
    let upcomingExpoHTML = '';
    data.exhibitions_upcoming.forEach(expo => {
        upcomingExpoHTML += `
        <div class="card">
          ${cardImage(expo.image, expo.title[lang])}
          <div class="card-content">
            <span class="card-badge">${expo.year}</span>
            <h3 class="card-title">${expo.title[lang]}</h3>
            <p class="card-meta">${expo.location[lang]}</p>
            <p class="card-description">${expo.description[lang]}</p>
          </div>
        </div>`;
    });
    html = html.replace('{{SECTION_UPCOMING_EXHIBITIONS}}', aboutSection(t('about.upcoming_exhibitions', lang), upcomingExpoHTML));

    // Publications
    let publicationsHTML = '';
    data.publications.forEach(pub => {
        publicationsHTML += `
        <div class="card pub-card${pub.cover_image ? '' : ' pub-card--no-image'}">
          ${pub.cover_image ? `<img src="${assetUrl(pub.cover_image)}" alt="${pub.title[lang]}" class="pub-image" loading="lazy" ${IMG_FALLBACK}>` : ''}
          <div class="pub-content">
            <h3 class="card-title">${pub.title[lang]}</h3>
            <p class="card-meta">${pub.publisher} • ${pub.year}</p>
            <p class="card-description">${pub.description[lang]}</p>
            <a href="${pub.external_url}" target="_blank" rel="noopener" class="card-link">
              ${t('about.view_publication', lang)}
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
            </a>
          </div>
        </div>`;
    });
    html = html.replace('{{SECTION_PUBLICATIONS}}', aboutSection(t('about.press_publications', lang), publicationsHTML, 'pub-list'));

    // Collaborations
    let collabsHTML = '';
    data.collaborations.forEach(collab => {
        collabsHTML += `
        <div class="card">
          ${cardImage(collab.logo_image, collab.organization)}
          <div class="card-content">
            <h3 class="card-title">${collab.organization}</h3>
            <p class="card-meta card-meta--strong">${collab.role[lang]}</p>
            <p class="card-description">${collab.description[lang]}</p>
          </div>
        </div>`;
    });
    html = html.replace('{{SECTION_COLLABORATIONS}}', aboutSection(t('about.collaborations', lang), collabsHTML, 'card-grid card-grid--3'));

    fs.writeFileSync(path.join(langDir, 'a-propos.html'), html);
}

function renderContact(lang, data, langDir, partials) {
    let html = fs.readFileSync(path.join(TEMPLATES_DIR, 'contact.html'), 'utf8');

    html = html.replace('{{HEADER}}', partials.header);
    html = html.replace('{{FOOTER}}', partials.footer);
    html = html.replace('{{MOBILE_MENU}}', partials.mobileMenu);
    html = replaceLangVars(html, lang, data, 'contact');

    html = html.replace(/\{\{CONTACT_INTRO\}\}/g, data.settings.contact.intro_text[lang]);
    html = html.replace(/\{\{FORMSPREE_ENDPOINT\}\}/g, data.settings.contact.formspree_endpoint);

    fs.writeFileSync(path.join(langDir, 'contact.html'), html);
}

function replaceLangVars(html, lang, data, pageName = 'index', gallerySlug = null) {
    // Variables globales
    html = html.replace(/\{\{LANG\}\}/g, lang);
    html = html.replace(/\{\{DIR\}\}/g, lang === 'ar' ? 'rtl' : 'ltr');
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
    html = html.replace(/\{\{PHOTOGRAPHER_NAME\}\}/g, data.settings.photographer.name);
    html = html.replace(/\{\{PHOTOGRAPHER_EMAIL\}\}/g, data.settings.photographer.email);
    html = html.replace(/\{\{PHOTOGRAPHER_PHONE\}\}/g, data.settings.photographer.phone);
    html = html.replace(/\{\{INSTAGRAM_URL\}\}/g, data.settings.photographer.social.instagram);
    html = html.replace(/\{\{FACEBOOK_URL\}\}/g, data.settings.photographer.social.facebook || '#');
    html = html.replace(/\{\{TWITTER_URL\}\}/g, data.settings.photographer.social.twitter || '#');
    
    // Liens de changement de langue
    const langLinks = getLangLinks(lang, pageName, gallerySlug);
    html = html.replace(/\{\{LANG_LINK_FR\}\}/g, langLinks.fr);
    html = html.replace(/\{\{LANG_LINK_EN\}\}/g, langLinks.en);
    html = html.replace(/\{\{LANG_LINK_AR\}\}/g, langLinks.ar);
    
    // Traductions UI
    html = html.replace(/\{\{TRAD_SITE_TAGLINE\}\}/g, t('site.tagline', lang));
    html = html.replace(/\{\{TRAD_SITE_MENU\}\}/g, t('site.menu', lang));
    html = html.replace(/\{\{TRAD_COMMON_CLOSE\}\}/g, t('common.close', lang));
    html = html.replace(/\{\{TRAD_COMMON_PREVIOUS\}\}/g, t('common.previous', lang));
    html = html.replace(/\{\{TRAD_COMMON_NEXT\}\}/g, t('common.next', lang));
    html = html.replace(/\{\{TRAD_NAV_GALLERIES\}\}/g, t('nav.galleries', lang));
    html = html.replace(/\{\{TRAD_NAV_ABOUT\}\}/g, t('nav.about', lang));
    html = html.replace(/\{\{TRAD_NAV_CONTACT\}\}/g, t('nav.contact', lang));
    html = html.replace(/\{\{TRAD_HOME_LATEST_WORK\}\}/g, t('home.latest_work', lang));
    html = html.replace(/\{\{TRAD_HOME_VIEW_ALL\}\}/g, t('home.view_all_galleries', lang));
    html = html.replace(/\{\{TRAD_GALLERY_BACK\}\}/g, t('gallery.back_to_galleries', lang));
    html = html.replace(/\{\{TRAD_GALLERY_VIEW\}\}/g, t('gallery.view_gallery', lang));
    html = html.replace(/\{\{TRAD_GALLERY_DOCUMENTARY\}\}/g, t('gallery.documentary', lang));
    html = html.replace(/\{\{TRAD_GALLERY_LOCATION\}\}/g, t('gallery.location', lang));
    html = html.replace(/\{\{TRAD_ABOUT_TITLE\}\}/g, t('about.title', lang));
    html = html.replace(/\{\{TRAD_ABOUT_BIOGRAPHY\}\}/g, t('about.biography', lang));
    html = html.replace(/\{\{TRAD_ABOUT_INTERVIEW\}\}/g, t('about.interview', lang));
    html = html.replace(/\{\{TRAD_ABOUT_PAST_EXHIBITIONS\}\}/g, t('about.past_exhibitions', lang));
    html = html.replace(/\{\{TRAD_ABOUT_UPCOMING\}\}/g, t('about.upcoming_exhibitions', lang));
    html = html.replace(/\{\{TRAD_ABOUT_PRESS\}\}/g, t('about.press_publications', lang));
    html = html.replace(/\{\{TRAD_ABOUT_COLLABORATIONS\}\}/g, t('about.collaborations', lang));
    html = html.replace(/\{\{TRAD_ABOUT_VIEW_PUB\}\}/g, t('about.view_publication', lang));
    html = html.replace(/\{\{TRAD_CONTACT_TITLE\}\}/g, t('contact.title', lang));
    html = html.replace(/\{\{TRAD_CONTACT_SEND_MESSAGE\}\}/g, t('contact.send_message', lang));
    html = html.replace(/\{\{TRAD_CONTACT_PROFESSIONAL\}\}/g, t('contact.professional_info', lang));
    html = html.replace(/\{\{TRAD_CONTACT_NAME\}\}/g, t('contact.name', lang));
    html = html.replace(/\{\{TRAD_CONTACT_EMAIL\}\}/g, t('contact.email', lang));
    html = html.replace(/\{\{TRAD_CONTACT_SUBJECT\}\}/g, t('contact.subject', lang));
    html = html.replace(/\{\{TRAD_CONTACT_MESSAGE\}\}/g, t('contact.message', lang));
    html = html.replace(/\{\{TRAD_CONTACT_SEND\}\}/g, t('contact.send', lang));
    html = html.replace(/\{\{TRAD_CONTACT_PHONE\}\}/g, t('contact.phone', lang));
    html = html.replace(/\{\{TRAD_CONTACT_FOLLOW\}\}/g, t('contact.follow_me', lang));
    html = html.replace(/\{\{TRAD_CONTACT_SENDING\}\}/g, t('contact.sending', lang));
    html = html.replace(/\{\{TRAD_CONTACT_SUCCESS\}\}/g, t('contact.success', lang));
    html = html.replace(/\{\{TRAD_CONTACT_ERROR\}\}/g, t('contact.error', lang));
    html = html.replace(/\{\{TRAD_FOOTER_RIGHTS\}\}/g, t('footer.all_rights_reserved', lang));
    html = html.replace(/\{\{TRAD_FOOTER_NAV\}\}/g, t('footer.navigation', lang));
    html = html.replace(/\{\{TRAD_FOOTER_FOLLOW\}\}/g, t('footer.follow_me', lang));
    html = html.replace(/\{\{TRAD_FOOTER_HOME\}\}/g, t('footer.home', lang));
    html = html.replace(/\{\{TRAD_FOOTER_COPYRIGHT\}\}/g, t('footer.copyright', lang));
    html = html.replace(/\{\{TRAD_FOOTER_DESIGN_DEV\}\}/g, t('footer.design_dev', lang));
    
    return html;
}

module.exports = { renderTemplates };