/* Dilam B' — page de vente d'un ebook : /ebook/<adresse>
   Le contenu vient du document D1 ebooks/<adresse>, injecté par le serveur dans #ebdata. */
(function () {
  'use strict';

  var DEFAULT_WA = '2250546494484';
  var CONFIG = { waNumber: DEFAULT_WA, pixelId: '1671688320192246' };
  var E = null;
  var root = document.getElementById('eb');
  var slug = (location.pathname.split('/')[2] || '').toLowerCase();

  // ───────────── Utilitaires ─────────────
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  // Typographie française : apostrophe courbe, espaces fines insécables avant ; ! ? et dans les guillemets,
  // espace insécable avant les deux-points.
  function fr(s) {
    return esc(String(s == null ? '' : s)
      .replace(/'/g, '’')
      .replace(/(\S)-(ce|je|tu|il|elle|on|nous|vous|ils|elles|t-il|t-elle|t-on)\b/g, '$1\u2011$2')
      .replace(/\s*([;!?])/g, ' $1')
      .replace(/\s*:(?=\s)/g, ' :')
      .replace(/«\s*/g, '« ')
      .replace(/\s*»/g, ' »')
      .replace(/(\d)\s(\d{3})\b/g, '$1 $2')
      .replace(/(\d)\s(FCFA|F|pages|jours|heures|minutes)\b/g, '$1 $2'));
  }
  function money(n) { return (parseInt(n, 10) || 0).toLocaleString('fr-FR').replace(/[\s  ]/g, ' ') + ' FCFA'; }
  function waNumber() { return String(CONFIG.waNumber || DEFAULT_WA).replace(/[^0-9]/g, ''); }
  function waLink(text) { return 'https://wa.me/' + waNumber() + '?text=' + encodeURIComponent(text); }
  function paras(list) { return (list || []).map(function (p) { return '<p>' + fr(p) + '</p>'; }).join(''); }
  var toastTimer;
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2800);
  }
  function api(path, opt) {
    opt = opt || {};
    opt.headers = Object.assign({ 'X-Dilam': '1' }, opt.headers || {});
    opt.credentials = 'same-origin';
    return fetch('/api' + path, opt);
  }

  // ───────────── Mesure Meta ─────────────
  function readCookie(n) { var m = document.cookie.match(new RegExp('(?:^|; )' + n + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : ''; }
  // Identifiant du clic Meta (fbc) : le cookie du pixel s'il existe, sinon le fbclid de l'adresse, gardé pour le paiement.
  function readFbc() {
    var c = readCookie('_fbc'); if (c) return c;
    var id = new URLSearchParams(location.search).get('fbclid'), v = '';
    try { v = localStorage.getItem('dlm_fbc') || ''; } catch (e) {}
    if (id && (!v || v.slice(v.lastIndexOf('.') + 1) !== id)) {
      v = 'fb.1.' + Date.now() + '.' + id;
      try { localStorage.setItem('dlm_fbc', v); } catch (e) {}
      document.cookie = '_fbc=' + encodeURIComponent(v) + '; Max-Age=7776000; Path=/; SameSite=Lax; Secure';
    }
    return v;
  }
  function initPixel() {
    if (!CONFIG.pixelId || window.fbq) return;
    /* eslint-disable */
    !function (f, b, e, v, n, t, s) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments) }; if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s) }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    /* eslint-enable */
    window.fbq('init', CONFIG.pixelId);
  }
  function track(name, data) {
    var id = 'ev_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    try { if (window.fbq) window.fbq('track', name, data || {}, { eventID: id }); } catch (e) {}
    api('/capi', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event_name: name, event_id: id, event_source_url: location.href, custom_data: data || {}, fbp: readCookie('_fbp'), fbc: readFbc() })
    }).catch(function () {});
  }
  function product() { return { content_ids: [E.slug], content_type: 'product', content_name: E.title, value: E.price, currency: 'XOF' }; }

  // ───────────── Rendu ─────────────
  function buyBlock(label, id) {
    return '<div class="eb-buy"' + (id ? ' id="' + id + '"' : '') + '>' +
      '<p class="eb-price"><strong>' + money(E.price) + '</strong>' + fr(E.price_label || 'Paiement unique') + '</p>' +
      '<button class="btn btn-primary" type="button" data-buy>' + fr(label) + '</button>' +
      '</div>';
  }
  function payPills() {
    // Logos officiels quand on les a (assets/pay), sinon le nom seul.
    var PAY = [
      { n: 'Wave', i: 'wave.png' },
      { n: 'Orange Money', i: 'orange.svg' },
      { n: 'MTN MoMo', i: 'mtn.png' },
      { n: 'Visa', i: 'visa.svg', only: true },
      { n: 'Mastercard', i: 'mastercard.svg', only: true }
    ];
    return '<div class="paylogos" aria-label="Moyens de paiement acceptés">' +
      PAY.map(function (p) {
        var img = p.i ? '<img src="/assets/pay/' + p.i + '" alt="' + (p.only ? p.n : '') + '" height="18" loading="lazy" decoding="async">' : '';
        return '<span class="pay' + (p.only ? ' pay-logo' : '') + '">' + img + (p.only ? '' : p.n) + '</span>';
      }).join('') +
      '</div>';
  }
  // Images et vidéos ajoutées depuis l'admin, chacune à un emplacement de la structure.
  var YT_RE = /^[A-Za-z0-9_-]{11}$/;
  function okSrc(u) { return typeof u === 'string' && (/^\/media\/(img|vid)\//.test(u) || /^\/public\//.test(u)); }
  function mediaFor(slot) {
    return (E.media || []).filter(function (m) { return m && m.slot === slot; }).map(function (m) {
      var cap = m.caption ? '<figcaption>' + fr(m.caption) + '</figcaption>' : '';
      var tall = m.w && m.h && m.h > m.w;
      var dims = (m.w && m.h) ? ' width="' + (parseInt(m.w, 10) || '') + '" height="' + (parseInt(m.h, 10) || '') + '"' : '';
      if (m.type === 'image' && okSrc(m.src)) {
        return '<figure class="eb-media' + (tall ? ' tall' : '') + '"><button type="button" class="media-zoom" data-zoom="' + esc(m.src) + '" aria-label="Agrandir l’image' + (m.caption ? ' : ' + esc(m.caption) : '') + '">' +
          '<img src="' + esc(m.src) + '" alt="' + esc(m.caption || '') + '" loading="lazy" decoding="async"' + dims + '></button>' + cap + '</figure>';
      }
      if (m.type === 'video' && okSrc(m.src)) {
        return '<figure class="eb-media' + (tall ? ' tall' : '') + '"><video controls preload="none" playsinline src="' + esc(m.src) + '"' +
          (okSrc(m.poster) ? ' poster="' + esc(m.poster) + '"' : '') + dims + '></video>' + cap + '</figure>';
      }
      if (m.type === 'youtube' && YT_RE.test(m.yt || '')) {
        return '<figure class="eb-media' + (m.vertical ? ' tall' : '') + '"><button type="button" class="yt' + (m.vertical ? ' v' : '') + '" data-yt="' + esc(m.yt) + '" aria-label="Lire la vidéo' + (m.caption ? ' : ' + esc(m.caption) : '') + '">' +
          '<img src="https://i.ytimg.com/vi/' + esc(m.yt) + '/hqdefault.jpg" alt="" loading="lazy" decoding="async"><span class="play" aria-hidden="true"></span></button>' + cap + '</figure>';
      }
      return '';
    }).join('');
  }
  function playYt(btn) {
    var id = btn.getAttribute('data-yt');
    if (!YT_RE.test(id)) return;
    var f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0&playsinline=1';
    f.title = 'Vidéo';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.className = 'yt-frame' + (btn.classList.contains('v') ? ' v' : '');
    btn.replaceWith(f);
  }

  // Accroche : une ligne par retour à la ligne ; un texte long prend une taille plus sobre.
  // headline_accent (facultatif) : la partie du titre mise en couleur.
  function heroTitle(t, accent) {
    var lines = String(t).split(/\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var long = String(t).length > 90;
    var inner = lines.length > 1 ? lines.map(function (l) { return '<span class="l">' + fr(l) + '</span>'; }).join(' ') : fr(lines[0] || '');
    var hl = accent ? fr(accent) : '';
    if (hl) inner = inner.replace(hl, '<span class="hl">' + hl + '</span>');
    return '<h1' + (long ? ' class="long"' : '') + '>' + inner + '</h1>';
  }

  function section(cls, inner) { return '<section class="eb-sec ' + (cls || '') + '"><div class="eb-col">' + inner + '</div></section>'; }

  var PAGES = [];
  // Images de /public/ebooks : version WebP allégée (même nom, .webp) pour les téléphones, l'original en secours.
  function webp(html) {
    return html.replace(/<img([^>]*?)\ssrc="(\/public\/ebooks\/[^"]+?)\.(jpe?g|png)"([^>]*)>/g, function (m, a, base, ext, b) {
      return '<picture><source type="image/webp" srcset="' + base + '.webp"><img' + a + ' src="' + base + '.' + ext + '"' + b + '></picture>';
    });
  }
  // WebP absent ou illisible : on retire la source et l'image d'origine prend le relais.
  document.addEventListener('error', function (e) {
    var t = e.target;
    if (t && t.tagName === 'IMG' && t.parentNode && t.parentNode.tagName === 'PICTURE' && t.parentNode.querySelector('source')) {
      [].forEach.call(t.parentNode.querySelectorAll('source'), function (x) { x.remove(); });
      var u = t.getAttribute('src'); t.removeAttribute('src'); t.setAttribute('src', u);
    }
  }, true);
  function render() {
    var files = (E.files && E.files.items) || [];
    PAGES = [];
    files.forEach(function (f) { (f.previews || []).forEach(function (p) { PAGES.push(p); }); });
    var totalPages = files.reduce(function (s, f) { return s + (parseInt(f.pages, 10) || 0); }, 0);
    var extra = (E.extra_covers || []).slice(0, 2);
    var h = '';

    // Vignettes légères (240 px) pour les images du dépôt ; la page entière reste servie au toucher, et si la vignette manque on revient à l'original.
    function thumb(src) { return /^\/public\/ebooks\/.+\.jpg$/.test(src) && !/-s\.jpg$/.test(src) ? src.replace(/\.jpg$/, '-s.jpg') : src; }
    document.addEventListener('error', function (e) { var t = e.target; if (t && t.tagName === 'IMG' && t.getAttribute('data-full')) { t.src = t.getAttribute('data-full'); t.removeAttribute('data-full'); } }, true);
    // Haut de page
    // Bannière tout en haut, avant les premières lignes ; la couverture reste à sa place dans le haut de page.
    h += '<section class="eb-hero' + (E.banner ? ' has-ban' : '') + '">' +
      // Un appui sur la bannière ouvre la fenêtre d'achat, sauf si banner_static est activé (image simple).
      (E.banner ? '<div class="eb-ban-top">' + (E.banner_static ? '' : '<button type="button" class="eb-ban-btn" data-buy aria-label="Acheter ' + esc(E.title) + '">') + '<img src="' + esc(E.banner) + '" alt="' + esc(E.title) + ' : aperçu du guide" width="1600" height="900" fetchpriority="high">' + (E.banner_static ? '' : '</button>') + '</div>' : '') +
      '<div class="eb-col">' +
      '<div class="eb-hero-txt">' +
        '<p class="eb-sur">' + fr(E.title) + (E.author_name ? ', par ' + fr(E.author_name) : '') + '</p>' +
        heroTitle(E.headline || E.title, E.headline_accent) +
        String(E.subtitle || '').split(/\n\s*\n/).filter(function (p) { return p.trim(); }).map(function (p) { return '<p class="eb-sub">' + fr(p.trim()) + '</p>'; }).join('') +
      '</div>' +
      '<div class="eb-visual">' +
        (extra[0] ? '<img class="fan l" src="' + esc(extra[0]) + '" alt="" loading="lazy">' : '') +
        (extra[1] ? '<img class="fan r" src="' + esc(extra[1]) + '" alt="" loading="lazy">' : '') +
        '<img class="main" src="' + esc(E.cover) + '" alt="Couverture : ' + esc(E.title) + '" width="600" height="800"' + (E.banner ? ' loading="lazy"' : ' fetchpriority="high"') + '>' +
      '</div>' +
      '<div class="eb-buy-wrap">' + buyBlock(E.cta || 'Acheter', 'heroBuy') +
        (PAGES.length ? '<button type="button" class="eb-peek" data-peek>Voir un extrait (' + PAGES.length + ' pages)</button>' : '') +
        // Test gratuit lié au livre (porte d'entrée pour ceux qui hésitent).
        (E.quiz && /^\/[a-z0-9-]+/.test(E.quiz.url || '') ? '<a class="eb-quiz" href="' + esc(E.quiz.url) + '"><strong>' + fr(E.quiz.label || 'Faire le test gratuit') + '</strong>' + (E.quiz.note ? '<span>' + fr(E.quiz.note) + '</span>' : '') + '</a>' : '') +
        payPills() +
        // Les moyens de paiement sont déjà affichés juste au-dessus : on ne les répète pas dans la liste.
        '<ul class="eb-assure">' + (E.reassure || []).filter(function (r) { return !/wave|orange money/i.test(r); }).map(function (r) { return '<li>' + fr(r) + '</li>'; }).join('') + '</ul>' +
      '</div>' +
    '</div></section>';
    var mh = mediaFor('hero');
    if (mh) h += section('media-sec', mh);

    // Message de vente libre (éditeur de l'administration) : il remplace les sections Problème à Auteur.
    // Le haut de page, les fichiers, l'appel à l'action et la FAQ restent automatiques.
    var free = !!(E.body && window.DilamRich && window.DilamRich.hasContent(E.body));
    if (free) h += section('', '<div class="rich">' + window.DilamRich.render(E.body) + '</div>');

    // Problème, agitation, solution
    if (!free && E.problem) h += section('', '<h2>' + fr(E.problem.title) + '</h2>' + paras(E.problem.paragraphs) +
      // Scènes : une carte par situation, celle du résultat du test en premier.
      ((E.problem.items || []).length ? '<div class="scenes">' + E.problem.items.map(function (t) {
        return '<div class="scene' + (t.on ? ' on' : '') + '"><h3>' + fr(t.name) + '</h3>' + (t.line ? '<p class="scene-l">' + fr(t.line) + '</p>' : '') + '<p>' + fr(t.text) + '</p></div>';
      }).join('') + '</div>' : '') + (E.problem.outro ? '<p class="lead-line">' + fr(E.problem.outro) + '</p>' : '') + mediaFor('problem'));
    if (!free && E.agitation) h += section('', '<h2>' + fr(E.agitation.title) + '</h2>' + paras(E.agitation.paragraphs) + mediaFor('agitation'));
    // Pièges cachés (facultatif) : reprend les angles des publicités avant la solution.
    if (!free && E.traps && (E.traps.items || []).length) h += section('', '<h2>' + fr(E.traps.title) + '</h2>' + paras(E.traps.intro ? [E.traps.intro] : []) +
      '<div class="traps">' + E.traps.items.map(function (t) { return '<div class="trap"><h3>' + fr(t.name) + '</h3><p>' + fr(t.text) + '</p></div>'; }).join('') + '</div>' +
      paras(E.traps.outro ? [E.traps.outro] : []));
    if (!free && E.solution) {
      var lad = E.ladder || {};
      var path = lad.layout === 'path';
      h += section('tint',
        '<h2>' + fr(E.solution.title) + '</h2>' + paras(E.solution.paragraphs) +
        (lad.steps ? '<h3>' + fr(lad.title) + '</h3>' + (lad.intro ? '<p>' + fr(lad.intro) + '</p>' : '') +
          '<ol class="ladder' + (path ? ' path' : '') + '" aria-label="Les étapes, de la première à la dernière">' +
          lad.steps.map(function (s, k, all) {
            // Parcours : les étapes se lisent dans l'ordre, de haut en bas, sans escalier.
            if (path) return '<li><span class="st">' + fr(s.name) + '</span><span class="tx">' + fr(s.text) + '</span></li>';
            // Escalier : chaque marche se décale d'un cran, quel que soit le nombre de marches.
            var n = all.length, unit = n > 1 ? 32 / (n - 1) : 0;
            return '<li class="' + (k === n - 1 ? 'top' : '') + '" style="margin-left:' + (k * unit).toFixed(1) + '%;margin-right:' + ((n - 1 - k) * unit).toFixed(1) + '%"><span class="st">' + fr(s.name) + '</span><span class="tx">' + fr(s.text) + '</span></li>';
          }).join('') +
          '</ol>' : '') + mediaFor('solution'));
    }

    // Compétences
    if (!free && E.skills) h += section('', '<h2>' + fr(E.skills.title) + '</h2><ul class="checks">' +
      E.skills.items.map(function (s) { return '<li>' + fr(s) + '</li>'; }).join('') + '</ul>' + mediaFor('skills'));

    // Fichiers
    if (files.length) h += section('', '<h2>' + fr(E.files.title) + '</h2><div class="files">' +
      files.map(function (f) {
        var prev = (f.previews || []).length ? '<div class="file-prev" role="list" aria-label="Pages intérieures : ' + esc(f.name) + '">' + f.previews.map(function (p, k) { return '<button type="button" class="prev-btn" role="listitem" data-zoom="' + esc(p) + '" aria-label="Agrandir la page ' + (k + 1) + ' : ' + esc(f.name) + '"><img src="' + esc(thumb(p)) + '"' + (thumb(p) !== p ? ' data-full="' + esc(p) + '"' : '') + ' alt="" loading="lazy" decoding="async" width="640" height="907"></button>'; }).join('') + '</div>' : '';
        return '<div class="file"><div class="file-head">' +
          (f.cover ? '<img class="file-cv" src="' + esc(thumb(f.cover)) + '"' + (thumb(f.cover) !== f.cover ? ' data-full="' + esc(f.cover) + '"' : '') + ' alt="" loading="lazy" decoding="async">' : '') +
          '<span class="file-name">' + fr(f.name) + '</span>' +
          (f.pages ? '<span class="file-pages">' + f.pages + ' pages</span>' : '') + '</div>' +
          (f.content ? '<p>' + fr(f.content) + '</p>' : '') +
          ((f.points || []).length ? '<ul class="file-pts">' + f.points.map(function (x) { return '<li>' + fr(x) + '</li>'; }).join('') + '</ul>' : '') + prev + '</div>';
      }).join('') + '</div>' +
      (files.some(function (f) { return (f.previews || []).length; }) ? '<p class="prev-hint">Touche une page pour l’agrandir.</p>' : '') +
      (E.files.total_note ? '<p class="files-total">' + fr(E.files.total_note) + '</p>' :
       (files.length > 1 && totalPages ? '<p class="files-total">' + files.length + ' fichiers PDF, ' + totalPages + ' pages au total.</p>' : '')) +
      (E.files.roles ? '<p class="files-roles">' + fr(E.files.roles) + '</p>' : '') +
      mediaFor('files') + buyBlock(E.cta || 'Acheter'));

    // Bloc facultatif après les fichiers : un titre et quelques paragraphes.
    if (!free && E.plus && E.plus.title) h += section('tint', '<h2>' + fr(E.plus.title) + '</h2>' + paras(E.plus.paragraphs));

    // Pour qui : deux listes courtes (un texte simple reste accepté)
    function fitList(v) {
      if (Array.isArray(v)) return '<ul>' + v.map(function (x) { return '<li>' + fr(x) + '</li>'; }).join('') + '</ul>';
      return '<p>' + fr(v) + '</p>';
    }
    if (!free && E.audience) h += section('', '<h2>' + fr(E.audience.title) + '</h2><div class="fit">' +
      '<div class="yes">' + (E.audience.yes_title ? '<p class="fit-t">' + fr(E.audience.yes_title) + '</p>' : '') + fitList(E.audience.yes) + '</div>' +
      '<div class="no">' + (E.audience.no_title ? '<p class="fit-t">' + fr(E.audience.no_title) + '</p>' : '') + fitList(E.audience.no) + '</div></div>' + mediaFor('audience'));

    // Auteur
    if (!free && E.author) h += section('tint', '<h2>' + fr(E.author.title) + '</h2><div class="author">' +
      (E.author.photo ? '<img src="' + esc(E.author.photo) + '" alt="' + esc(E.author_name || '') + '" loading="lazy">' : '') +
      '<div class="author-t">' + paras(String(E.author.text || '').split(/\n\s*\n/)) + '</div></div>' + mediaFor('author'));

    // Action
    var A = E.action || {};
    h += section('', '<h2>' + fr(A.title || 'Commence aujourd’hui.') + '</h2>' +
      (A.price_line ? '<p class="price-big">' + fr(A.price_line) + '</p>' : '') +
      (A.items ? '<ul class="checks">' + A.items.map(function (s) { return '<li>' + fr(s) + '</li>'; }).join('') + '</ul>' : '') +
      (A.value ? '<p class="value-line">' + fr(A.value) + '</p>' : '') +
      (A.payment ? '<p>' + fr(A.payment) + '</p>' : '') + payPills() +
      (A.delivery ? '<p>' + fr(A.delivery) + '</p>' : '') + mediaFor('action') +
      '<div class="cta-block">' + buyBlock(E.cta_final || E.cta || 'Acheter', 'finalBuy') + '</div>');

    // FAQ
    if ((E.faq || []).length) h += section('', '<h2>Questions fréquentes</h2><div class="faq">' +
      E.faq.map(function (f) {
        return '<details><summary>' + fr(f.q) + '</summary><p>' + fr(f.a) +
          (f.whatsapp ? ' <a href="' + esc(waLink('Bonjour, j’ai un souci avec mes fichiers « ' + E.title + ' ». Mon adresse e-mail : ')) + '" target="_blank" rel="noopener" data-lead>Écrire sur WhatsApp</a>' : '') +
          '</p></details>';
      }).join('') + '</div>');

    // Dernier mot
    if (!free && E.final) h += section('tint final', '<p>' + fr(E.final) + '</p>' + mediaFor('final') + buyBlock(E.cta_final || E.cta || 'Acheter'));

    root.innerHTML = webp(h);
    document.getElementById('buybarPrice').textContent = money(E.price);
    setupBuybar();
  }

  // Barre d'achat fixe : visible une fois le bouton du haut dépassé, masquée quand le dernier bouton est à l'écran.
  function setupBuybar() {
    var bar = document.getElementById('buybar');
    var hero = document.getElementById('heroBuy');
    var fin = document.getElementById('finalBuy');
    if (!hero) return;
    var ticking = false;
    function upd() {
      ticking = false;
      var h = hero.getBoundingClientRect();
      var f = fin ? fin.getBoundingClientRect() : null;
      var finVisible = f && f.top < innerHeight && f.bottom > 0;
      var show = h.bottom < 0 && !finVisible;
      if (bar.hidden === show) { bar.hidden = !show; document.body.classList.toggle('has-buybar', show); }
    }
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(upd); } }, { passive: true });
    window.addEventListener('resize', upd);
    upd();
  }

  // ───────────── Achat ─────────────
  var sheet = document.getElementById('buySheet');
  // Navigateur intégré de Facebook ou d'Instagram : Wave s'y ouvre mal, on propose d'abord d'en sortir.
  var UA = navigator.userAgent || '';
  var IN_APP = /FBAN|FBAV|FB_IAB|Instagram/i.test(UA);
  var IOS = /iPhone|iPad|iPod/i.test(UA);
  var ANDROID = /Android/i.test(UA);
  function pageUrl(extra) {
    var u = location.href.replace(/#.*$/, '');
    return u + (u.indexOf('?') >= 0 ? '&' : '?') + extra;
  }
  function chromeIntent() {
    var u = pageUrl('ouvert=chrome&acheter=1');
    return 'intent://' + u.replace(/^https?:\/\//, '') + '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(u) + ';end';
  }
  function appNote() {
    if (IN_APP && ANDROID) return '<div class="inapp"><p><strong>Tu paies avec Wave ?</strong> Dans Facebook et Instagram, Wave s’ouvre mal. Ouvre d’abord cette page dans Chrome.</p>' +
      '<a class="btn btn-secondary btn-block" href="' + esc(chromeIntent()) + '">Ouvrir dans Chrome</a><p class="inapp-sub">C’est la même page, sur dilamboutique.com.</p></div>';
    if (IN_APP && IOS) return '<div class="inapp"><p><strong>Tu paies avec Wave ?</strong> Dans Facebook et Instagram, Wave s’ouvre mal. Touche ••• en haut à droite, puis « Ouvrir dans Safari » ou « Ouvrir dans le navigateur externe ».</p></div>';
    return '';
  }
  var lastFocus = null;
  function openBuy() {
    lastFocus = document.activeElement;
    var saved = '', savedTel = '';
    try { saved = localStorage.getItem('eb_email') || ''; savedTel = localStorage.getItem('eb_tel') || ''; } catch (e) {}
    document.getElementById('buyBody').innerHTML =
      '<p class="buy-sum"><strong>' + fr(E.title) + '</strong><br>' + money(E.price) + '</p>' +
      appNote() +
      '<form id="buyForm" novalidate>' +
        '<div class="field"><label for="buyEmail">Ton adresse e-mail</label>' +
        '<input id="buyEmail" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" required value="' + esc(saved) + '" aria-describedby="buyHelp">' +
        '<p class="field-help" id="buyHelp">Ton lien de téléchargement sera envoyé à cette adresse. Vérifie-la bien.</p></div>' +
        '<div class="field"><label for="buyTel">Ton numéro WhatsApp</label>' +
        '<input id="buyTel" type="tel" inputmode="tel" autocomplete="tel" required value="' + esc(savedTel) + '" placeholder="07 07 07 07 07" aria-describedby="buyTelHelp">' +
        '<p class="field-help" id="buyTelHelp">Pour t’aider sur WhatsApp si le paiement bloque ou si l’e-mail n’arrive pas.</p></div>' +
        bumpBox() +
        '<p class="om-tip"><strong>Tu paies avec Orange Money ?</strong> Compose d’abord #144*82# pour obtenir ton code de paiement, puis saisis-le sur la page suivante. Ton code secret habituel ne marche pas.</p>' +
        '<button class="btn btn-primary btn-block" type="submit" id="buyGo">Payer ' + money(total()) + '</button>' +
        payPills() + '<p class="buy-note">Paiement sécurisé par Paystack. Wave ne s’ouvre pas ? Ouvre cette page dans ' + (IOS ? 'Safari' : 'Chrome') + ', puis relance le paiement.</p>' +
      '</form><div id="buyMsg"></div>';
    sheet.hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(function () { var i = document.getElementById('buyEmail'); if (i) i.focus(); }, 60);
    document.getElementById('buyForm').addEventListener('submit', submitBuy);
    var bc = document.getElementById('buyBump');
    if (bc) bc.addEventListener('change', function () {
      bumpOn = bc.checked;
      bc.closest('.bump').classList.toggle('on', bumpOn);
      document.getElementById('buyGo').textContent = 'Payer ' + money(total());
      track('AddToCart', { content_ids: [E.bump.slug], content_type: 'product', content_name: E.bump.title, value: E.bump.price, currency: 'XOF' });
    });
    track('InitiateCheckout', product());
    if (window.DLM) DLM.clic(E.slug);
  }
  // Offre ajoutée au formulaire : décochée au départ, l'acheteur choisit.
  var bumpOn = false;
  function hasBump() { return !!(E.bump && E.bump.slug && E.bump.price > 0 && !E.gift); }
  function total() { return E.price + (hasBump() && bumpOn ? E.bump.price : 0); }
  function bumpBox() {
    if (!hasBump()) return '';
    var b = E.bump;
    return '<label class="bump' + (bumpOn ? ' on' : '') + '">' +
      (b.cover ? '<img src="' + esc(b.cover) + '" alt="" width="54" height="96">' : '') +
      '<span class="bump-txt"><span class="bump-top"><input type="checkbox" id="buyBump"' + (bumpOn ? ' checked' : '') + '>' +
      '<strong>Ajoute le ' + fr(b.title) + ' : + ' + money(b.price) + '</strong></span>' +
      (b.text ? '<span class="bump-desc">' + fr(b.text) + '</span>' : '') + '</span></label>';
  }
  function closeBuy() {
    sheet.hidden = true;
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  // Numéro WhatsApp : 10 chiffres ivoiriens, ou numéro étranger commençant par + ou 00.
  function telOk(v) {
    var raw = String(v || '').trim(), d = raw.replace(/[^\d]/g, '');
    if (/^00/.test(d)) d = d.slice(2);
    if (/^0\d{9}$/.test(d) && !/^\+/.test(raw)) return true;
    if (/^225\d{10}$/.test(d)) return true;
    return /^(\+|00)/.test(raw) && /^[1-9]\d{7,14}$/.test(d) && !/^225/.test(d);
  }
  function validEmail(v) { return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v); }

  function submitBuy(ev) {
    ev.preventDefault();
    var input = document.getElementById('buyEmail');
    var email = input.value.trim().toLowerCase();
    var help = document.getElementById('buyHelp');
    if (!validEmail(email)) {
      input.setAttribute('aria-invalid', 'true');
      help.textContent = 'Cette adresse ne semble pas complète. Exemple : prenom@gmail.com';
      input.focus();
      return;
    }
    input.removeAttribute('aria-invalid');
    var telIn = document.getElementById('buyTel'), telHelp = document.getElementById('buyTelHelp'), tel = telIn.value.trim();
    if (!telOk(tel)) {
      telIn.setAttribute('aria-invalid', 'true');
      telHelp.textContent = 'Ce numéro ne semble pas complet. Exemple : 07 07 07 07 07. Hors de Côte d’Ivoire, commence par l’indicatif : +33 6 12 34 56 78.';
      telIn.focus();
      return;
    }
    telIn.removeAttribute('aria-invalid');
    try { localStorage.setItem('eb_email', email); localStorage.setItem('eb_tel', tel); } catch (e) {}
    var btn = document.getElementById('buyGo');
    btn.disabled = true; btn.textContent = 'Un instant…';
    api('/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: E.slug, email: email, phone: tel, bump: hasBump() && bumpOn ? true : undefined, fbp: readCookie('_fbp'), fbc: readFbc(), src: window.DLM ? DLM.src : '', gift: E.gift || undefined }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, d: d }; }); })
      .then(function (res) {
        if (res.ok && res.d && res.d.url) { location.href = res.d.url; return; }
        if (res.status === 429) { fail('Trop de tentatives. Réessaie dans quelques minutes.'); return; }
        if (res.status === 400 && res.d && res.d.error === 'bad_phone') { fail('Vérifie ton numéro WhatsApp puis réessaie.'); return; }
        if (res.status === 400) { fail('Vérifie ton adresse e-mail puis réessaie.'); return; }
        if (res.status === 503) { pending(email); return; }
        fail('Le paiement n’a pas pu démarrer. Réessaie dans un instant, ou commande sur WhatsApp.');
        showWa(email);
      })
      .catch(function () { fail('Connexion impossible. Vérifie ton réseau puis réessaie.'); });
    function fail(msg) { btn.disabled = false; btn.textContent = 'Payer ' + money(total()); help.textContent = msg; }
  }
  function showWa(email) {
    var msg = (E.whatsapp_buy || ('Bonjour, je veux acheter « ' + E.title + ' ».')) + (hasBump() && bumpOn ? '\nAvec le ' + E.bump.title + ' (+ ' + money(E.bump.price) + ').' : '') + '\nMon adresse e-mail : ' + email;
    document.getElementById('buyMsg').innerHTML = '<a class="btn btn-secondary btn-block" style="margin-top:12px" href="' + esc(waLink(msg)) + '" target="_blank" rel="noopener" data-lead>Commander sur WhatsApp</a>';
  }
  // Paiement en ligne pas encore ouvert : on bascule sur WhatsApp, avec l'e-mail déjà dans le message.
  function pending(email) {
    var msg = (E.whatsapp_buy || ('Bonjour, je veux acheter « ' + E.title + ' ».')) + '\nMon adresse e-mail : ' + email;
    document.getElementById('buyForm').hidden = true;
    document.getElementById('buyMsg').innerHTML =
      '<div class="pending"><strong>Le paiement en ligne ouvre très bientôt.</strong>' +
      '<p>En attendant, commande sur WhatsApp : ton adresse e-mail est déjà dans le message. Tu reçois les moyens de paiement, puis tes fichiers.</p></div>' +
      '<a class="btn btn-primary btn-block" style="margin-top:14px" href="' + esc(waLink(msg)) + '" target="_blank" rel="noopener" data-lead>Commander sur WhatsApp</a>';
  }

  // Visionneuse : une image, ou plusieurs pages à feuilleter (boutons, flèches du clavier, glisser du doigt).
  var zoom = null, zList = [], zIdx = 0;
  function openZoom(src, list) {
    zList = list && list.length ? list : [src];
    zIdx = Math.max(0, zList.indexOf(src));
    var multi = zList.length > 1;
    zoom = document.createElement('div');
    zoom.className = 'zoom';
    zoom.setAttribute('role', 'dialog');
    zoom.setAttribute('aria-modal', 'true');
    zoom.setAttribute('aria-label', multi ? 'Extrait du guide' : 'Image agrandie');
    zoom.innerHTML = '<button type="button" class="zoom-close" aria-label="Fermer">×</button><img alt="">' +
      (multi ? '<button type="button" class="zoom-nav prev" aria-label="Page précédente">‹</button><button type="button" class="zoom-nav next" aria-label="Page suivante">›</button><p class="zoom-count" aria-live="polite"></p>' : '');
    document.body.appendChild(zoom);
    document.body.style.overflow = 'hidden';
    showZoom();
    var x0 = null;
    zoom.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    zoom.addEventListener('touchend', function (e) {
      if (x0 === null || !multi) return;
      var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 50) { e.preventDefault(); step(dx < 0 ? 1 : -1); }
    });
    zoom.querySelector('.zoom-close').focus();
  }
  function showZoom() {
    zoom.querySelector('img').src = zList[zIdx];
    var c = zoom.querySelector('.zoom-count');
    if (c) c.textContent = 'Page ' + (zIdx + 1) + ' sur ' + zList.length;
  }
  function step(d) { zIdx = (zIdx + d + zList.length) % zList.length; showZoom(); }
  function closeZoom() {
    if (!zoom) return;
    zoom.remove(); zoom = null;
    if (sheet.hidden) document.body.style.overflow = '';
  }

  document.addEventListener('click', function (e) {
    var y = e.target.closest('[data-yt]');
    if (y) { playYt(y); return; }
    if (e.target.closest('[data-peek]')) { openZoom(PAGES[0], PAGES); return; }
    var z = e.target.closest('[data-zoom]');
    if (z) {
      var src = z.getAttribute('data-zoom');
      openZoom(src, PAGES.indexOf(src) > -1 ? PAGES : null);
      return;
    }
    var nav = e.target.closest('.zoom-nav');
    if (zoom && nav) { step(nav.classList.contains('next') ? 1 : -1); return; }
    if (zoom && e.target.closest('.zoom')) { closeZoom(); return; }
    if (e.target.closest('[data-buy]')) { e.preventDefault(); openBuy(); return; }
    if (e.target.closest('[data-close]')) { closeBuy(); return; }
    if (e.target.closest('[data-lead]')) track('Lead', product());
  });
  // Une seule vidéo à la fois.
  document.addEventListener('play', function (e) {
    [].forEach.call(document.querySelectorAll('video'), function (v) { if (v !== e.target) v.pause(); });
  }, true);
  document.addEventListener('keydown', function (e) {
    if (zoom && zList.length > 1 && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { step(e.key === 'ArrowRight' ? 1 : -1); return; }
    if (e.key !== 'Escape') return;
    if (zoom) closeZoom(); else if (!sheet.hidden) closeBuy();
  });

  // ───────────── Démarrage ─────────────
  function start(data) {
    E = data;
    if (!E || E.active === false) { root.innerHTML = '<div class="loading">Cette page n’est plus en ligne.</div>'; return; }
    E.slug = E.slug || slug;
    // Page rouverte dans Chrome depuis Facebook : la visite est déjà comptée.
    if (window.DLM && !/[?&]ouvert=chrome/.test(location.search)) DLM.visite(E.slug);
    // Arrivée depuis un lien cadeau (kit offert) : prix réduit tant que le lien est valable.
    var gt = (location.search.match(/[?&]cadeau=([0-9a-f]{24})/) || [])[1];
    if (!gt) { render(); autoBuy(); return; }
    api('/gift?t=' + gt).then(function (r) { return r.json(); }).catch(function () { return {}; }).then(function (o) {
      if (o && o.ok && o.slug === E.slug && o.price < E.price) {
        var full = E.price;
        E.gift = gt; E.price = o.price;
        E.price_label = 'Au lieu de ' + money(full) + ', jusqu’au ' + o.until;
        if (E.action && E.action.price_line) E.action.price_line = E.title + ' : ' + money(o.price) + ' au lieu de ' + money(full) + ', jusqu’au ' + o.until + '.';
      }
      render(); autoBuy();
    });
  }
  // Lien « Réessayer » ou page rouverte dans Chrome : le formulaire s'ouvre directement.
  function autoBuy() {
    if (/[?&]acheter=1/.test(location.search) && E && E.active !== false) setTimeout(openBuy, 300);
  }
  document.getElementById('year').textContent = new Date().getFullYear();

  var cfgP = api('/db/shop_config').then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; })
    .then(function (docs) {
      (docs || []).forEach(function (d) { if (d._id === 'sell_config' && d.value) Object.assign(CONFIG, d.value); });
      initPixel();
    });

  var inline = document.getElementById('ebdata');
  var data = null;
  if (inline) { try { data = JSON.parse(inline.textContent); } catch (e) {} }
  var dataP = data ? Promise.resolve(data)
    : api('/db/ebooks/' + encodeURIComponent(slug)).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  dataP.then(start);
  Promise.all([dataP, cfgP]).then(function () { if (E && E.title) track('ViewContent', product()); });
})();
