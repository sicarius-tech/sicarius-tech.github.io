// Header state, mobile nav, scroll reveals, draft markers.
(() => {
  const header = document.querySelector('.site-header');
  const onScroll = () => header.classList.toggle('is-scrolled', scrollY > 24);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const toggle = document.querySelector('.nav-toggle');
  const setOpen = (open) => {
    header.classList.toggle('nav-open', open);
    toggle.setAttribute('aria-expanded', open);
  };
  toggle.addEventListener('click', () => setOpen(!header.classList.contains('nav-open')));
  document.querySelectorAll('.nav a').forEach((a) => a.addEventListener('click', () => setOpen(false)));

  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

  // Very slight hero parallax: the photo drifts down at ~10% of scroll speed.
  const hero = document.querySelector('.hero');
  if (hero && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let ticking = false;
    const update = () => {
      ticking = false;
      const y = Math.min(scrollY, hero.offsetHeight);
      hero.style.setProperty('--hero-py', `${(y * 0.1).toFixed(1)}px`);
    };
    addEventListener('scroll', () => {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }

  // Lazy-load the heavy WebGL scenes (three.js + models) only when they near the viewport.
  const lazy = (selector, load) => {
    const els = document.querySelectorAll(selector);
    if (!els.length) return;
    const lio = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        lio.unobserve(e.target);
        load(e.target);
      });
    }, { rootMargin: '600px 0px' });
    els.forEach((el) => lio.observe(el));
  };
  lazy('.viewer[data-model]', (el) => import('./viewer.js').then((m) => new m.ProductViewer(el)));
  lazy('#mesh-scene', () => import('./mesh-scene.js'));
  lazy('[data-pelican-scene]', () => import('./pelican-scene.js'));

  // ?draft highlights placeholder copy that still needs replacing
  if (new URLSearchParams(location.search).has('draft')) document.body.classList.add('show-todo');
})();
