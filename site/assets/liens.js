/* Test d'alignement « trois liens » : 9 affirmations, 6 choix, coordonnées, puis résultat calculé par le serveur. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var Q = [], answers = {}, pos = 0;
  var ESSAI = /alignement-essai/.test(location.pathname);
  var source = ESSAI ? 'essai' : (new URLSearchParams(location.search).get('depuis') || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 40);
  var PIXEL = '1671688320192246';
  $('year').textContent = new Date().getFullYear();
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function cookie(n) { var m = document.cookie.match(new RegExp('(?:^|; )' + n + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : ''; }
  function pixel() {
    if (ESSAI || window.fbq) return;
    /* eslint-disable */
    !function (f, b, e, v, n, t, s) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments) }; if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s) }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    /* eslint-enable */
    window.fbq('init', PIXEL); window.fbq('track', 'PageView');
  }
  try { pixel(); } catch (e) {}
  var vues = {};
  function etape(n) {
    if (vues[n]) return; vues[n] = 1;
    try { fetch('/api/quiz/etape', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', 'X-Dilam': '1' }, body: JSON.stringify({ etape: n, src: source }) }).catch(function () {}); } catch (e) {}
  }
  function show(id) { ['stIntro', 'stQuiz', 'stForm', 'stResult'].forEach(function (s) { $(s).hidden = s !== id; }); window.scrollTo(0, 0); }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  fetch('/api/quiz?v=2').then(function (r) { return r.json(); }).then(function (d) {
    var ech = d.echelle.map(function (t, v) { return { v: v, t: t }; });
    Q = shuffle(d.affirmations.map(function (q) { return { id: q.id, t: q.t, o: ech }; }))
      .concat(d.choix.map(function (q) { return { id: q.id, t: q.t, o: q.id === 'd' ? q.o : shuffle(q.o.filter(function (o) { return o.v !== 'aucune'; })).concat(q.o.filter(function (o) { return o.v === 'aucune'; })) }; }));
    $('goBtn').disabled = false; etape('test-vue');
  }).catch(function () { $('goBtn').textContent = 'Connexion impossible, recharge la page'; });

  $('goBtn').addEventListener('click', function () { pos = 0; etape('test-debut'); show('stQuiz'); ask(); });
  function ask() {
    var q = Q[pos];
    $('qCount').textContent = 'Question ' + (pos + 1) + ' sur ' + Q.length;
    $('qBar').style.width = Math.round(pos / Q.length * 100) + '%';
    $('qText').innerHTML = esc(q.t).replace(/[^\s]+-[^\s]+/g, '<span class="li-nb">$&</span>');
    $('qOpts').innerHTML = q.o.map(function (o, i) { return '<button type="button" class="al-opt' + (answers[q.id] === o.v ? ' on' : '') + '" data-i="' + i + '">' + esc(o.t) + '</button>'; }).join('');
    $('qBack').hidden = pos === 0;
    $('qText').focus({ preventScroll: true });
  }
  var attente = false;
  $('qOpts').addEventListener('click', function (e) {
    var b = e.target.closest('[data-i]');
    if (!b || attente) return;
    var q = Q[pos]; answers[q.id] = q.o[+b.getAttribute('data-i')].v;
    [].forEach.call($('qOpts').children, function (x) { x.classList.toggle('on', x === b); });
    attente = true;
    setTimeout(function () {
      attente = false;
      if (pos < Q.length - 1) { pos++; ask(); }
      else { etape('test-fin'); show('stForm'); $('formTitle').focus({ preventScroll: true }); }
    }, 220);
  });
  $('qBack').addEventListener('click', function () { if (pos > 0) { pos--; ask(); } });

  $('leadForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, err = $('formErr'), prenom = f.prenom.value.trim(), email = f.email.value.trim();
    function stop(m, c) { err.textContent = m; err.hidden = false; if (c) c.focus(); }
    err.hidden = true;
    if (!prenom) return stop('Indique ton prénom.', f.prenom);
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) return stop('Cette adresse e-mail ne semble pas complète.', f.email);
    var btn = $('formBtn'), id = 'lead_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    function libre() { btn.disabled = false; btn.textContent = 'Voir mon résultat'; }
    btn.disabled = true; btn.textContent = 'Un instant…';
    fetch('/api/quiz', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Dilam': '1' },
      body: JSON.stringify({ v: 2, prenom: prenom, email: email, whatsapp: f.whatsapp.value.trim(), answers: answers, source: source, event_id: id, fbp: cookie('_fbp'), fbc: cookie('_fbc') })
    }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, status: r.status, d: d }; }); }).then(function (x) {
      if (!x.ok) { stop(x.status === 429 ? 'Trop d’essais depuis ce téléphone. Réessaie dans une heure.' : x.d.error === 'email' ? 'Cette adresse e-mail ne semble pas valide.' : 'Une erreur est survenue. Réessaie dans un instant.'); return libre(); }
      try { if (!ESSAI && window.fbq) window.fbq('track', 'Lead', { content_name: 'Test d\'alignement' }, { eventID: id }); } catch (e2) {}
      libre(); render(prenom, x.d.view);
    }).catch(function () { stop('Connexion impossible. Vérifie ta connexion et réessaie.'); libre(); });
  });

  // Triangle des trois centres, avec le lien coupé en rouge.
  function triangle(cle) {
    var L = { masque: 'M160 46 54 190', course: 'M54 190h212', frein: 'M160 46l106 144' };
    return '<div class="li-tri" role="img" aria-label="Tête, cœur et corps reliés">' + '<svg viewBox="0 0 320 236">' +
      Object.keys(L).map(function (k) { return '<path class="lk' + (k === cle ? ' cut' : '') + '" d="' + L[k] + '"/>'; }).join('') +
      '<circle cx="160" cy="46" r="38"/><circle cx="54" cy="190" r="38"/><circle cx="266" cy="190" r="38"/><text x="160" y="52">Tête</text><text x="54" y="196">Cœur</text><text x="266" y="196">Corps</text></svg></div>';
  }
  function render(prenom, v) {
    var p = function (t, c) { return t ? '<p' + (c ? ' class="' + c + '"' : '') + '>' + esc(t) + '</p>' : ''; };
    var share = 'https://wa.me/?text=' + encodeURIComponent('Tu penses une chose, tu en ressens une autre, et tu en fais une troisième ? Fais ce test, c’est 3 minutes : ' + location.origin + '/alignement?depuis=partage');
    var deux = v.fortes.length ? '<div class="li-deux">' + v.fortes.map(function (x) { return '<p><strong>Tu as répondu «&nbsp;' + esc(x.f) + '&nbsp;» à&nbsp;:</strong>' + esc(x.t) + '</p>'; }).join('') +
      (v.fortes.length > 1 ? '<p>Mets ces deux phrases côte à côte. C’est toi qui les as choisies.</p>' : '') + '</div>' : '';
    $('result').innerHTML = '<h1>' + esc(prenom) + ', ' + esc(v.titre) + '.</h1>' + triangle(v.cle) +
      (v.ok ? '' : '<p class="li-nom">' + esc(v.nom) + '</p>' + p(v.phrase, 'li-phrase')) +
      p(v.lien) + deux + p(v.cause, 'li-cause') + p(v.origine) + p(v.duree) + p(v.second) + p(v.espoir, 'li-espoir') +
      (v.geste ? '<div class="li-geste"><h2>Ton geste pour ce soir</h2>' + p(v.geste) + '</div>' : '') +
      p(v.prudence, 'al-note') +
      '<div class="al-book"><div class="al-book-h"><img src="/public/ebooks/esprit-aligne/couverture.jpg" alt="Couverture du livre Le Pouvoir d’un Esprit Aligné" width="96" height="136">' +
        '<div><p class="al-book-t">Le Pouvoir d’un Esprit Aligné</p><p class="al-book-m">Le livre d’où vient ce test. 8 chapitres, 9 exercices.</p></div></div>' +
        '<p class="al-plan-sub">Pour toi, commence par ces chapitres&nbsp;:</p><ol class="al-plan">' +
        v.plan.map(function (x) { return '<li><strong>' + esc(x.ch) + ', ' + esc(x.titre) + '</strong><span>' + esc(x.t) + '</span></li>'; }).join('') + '</ol>' +
        '<a class="btn btn-primary" href="/ebook/esprit-aligne?depuis=test-resultat' + (v.cle ? '&amp;lien=' + esc(v.cle) : '') + '">Découvrir le livre</a></div>' +
      '<div class="al-after"><a class="btn btn-secondary" href="' + esc(share) + '" target="_blank" rel="noopener">Envoyer le test à un proche</a><button class="al-back" type="button" id="again">Refaire le test</button></div>';
    show('stResult');
    $('again').addEventListener('click', function () { answers = {}; pos = 0; show('stIntro'); });
  }
})();
