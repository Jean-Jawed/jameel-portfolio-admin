// Menu mobile, en-tête et apparitions au défilement
document.addEventListener('DOMContentLoaded', function() {
  const mobileMenuBtn = document.querySelector('.mobile-menu-btn');
  const mobileMenu = document.querySelector('.mobile-menu');
  const mobileMenuClose = document.querySelector('.mobile-menu-close');

  function openMenu() {
    mobileMenu.classList.add('active');
    document.body.style.overflow = 'hidden';
    if (mobileMenuClose) mobileMenuClose.focus();
  }

  function closeMenu() {
    mobileMenu.classList.remove('active');
    document.body.style.overflow = '';
  }

  if (mobileMenuBtn && mobileMenu) {
    mobileMenuBtn.addEventListener('click', openMenu);
    if (mobileMenuClose) mobileMenuClose.addEventListener('click', closeMenu);
    mobileMenu.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));
    document.addEventListener('keydown', function(e) {
      if (e.key === 'Escape' && mobileMenu.classList.contains('active')) closeMenu();
    });
  }

  // En-tête : transparent sur la photo d'accueil, opaque dès qu'on défile
  const header = document.querySelector('.site-header');
  function updateHeader() {
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 40);
  }
  updateHeader();
  window.addEventListener('scroll', updateHeader, { passive: true });

  // Apparition en fondu des blocs au défilement
  const revealEls = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    revealEls.forEach(el => observer.observe(el));
  } else {
    revealEls.forEach(el => el.classList.add('is-visible'));
  }

  // Bande horizontale de la page d'accueil : flèches précédent / suivant
  const strip = document.querySelector('.strip');
  if (strip) {
    const prev = document.querySelector('.strip-prev');
    const next = document.querySelector('.strip-next');
    const rtl = document.documentElement.dir === 'rtl';
    const updateButtons = () => {
      const pos = Math.abs(strip.scrollLeft);
      const max = strip.scrollWidth - strip.clientWidth;
      if (prev) prev.disabled = pos <= 2;
      if (next) next.disabled = pos >= max - 2;
    };
    const move = dir => {
      strip.scrollBy({ left: dir * strip.clientWidth * 0.75 * (rtl ? -1 : 1), behavior: 'smooth' });
    };
    if (prev) prev.addEventListener('click', () => move(-1));
    if (next) next.addEventListener('click', () => move(1));
    strip.addEventListener('scroll', updateButtons, { passive: true });
    window.addEventListener('resize', updateButtons);
    strip.querySelectorAll('img').forEach(img => img.addEventListener('load', updateButtons));
    updateButtons();
  }

  // Fondu des images une fois chargées
  document.querySelectorAll('main img, .hero img').forEach(img => {
    if (img.complete) {
      img.classList.add('is-loaded');
    } else {
      img.addEventListener('load', () => img.classList.add('is-loaded'), { once: true });
      img.addEventListener('error', () => img.classList.add('is-loaded'), { once: true });
    }
  });
});
