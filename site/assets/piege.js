/* Test « Quel est ton piège à table ? » : 6 questions, coordonnées, puis résultat calculé par le serveur. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var Q = [], answers = {}, pos = 0, orders = {};
  var params = new URLSearchParams(location.search);
  var source = (params.get('utm_content') || params.get('depuis') || params.get('utm_source') || '').replace(/[^a-z0-9 _-]/gi, '').slice(0, 60);
  var PIXEL = '1671688320192246';
  var BOOK = '/ebook/mon-guide-minceur';
  var COVER = '/public/ebooks/mon-guide-minceur/couverture-v2-s.webp';
  $('year').textContent = new Date().getFullYear();

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function cookie(n) { var m = document.cookie.match(new RegExp('(?:^|; )' + n + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : ''; }
  // Identifiant du clic Meta : le cookie du pixel, sinon le fbclid de l'adresse (gardé pour la page du guide).
  function fbc() {
    var c = cookie('_fbc'); if (c) return c;
    var id = params.get('fbclid'), v = '';
    try { v = localStorage.getItem('dlm_fbc') || ''; } catch (e) {}
    if (id && (!v || v.slice(v.lastIndexOf('.') + 1) !== id)) {
      v = 'fb.1.' + Date.now() + '.' + id;
      try { localStorage.setItem('dlm_fbc', v); } catch (e) {}
      document.cookie = '_fbc=' + encodeURIComponent(v) + '; Max-Age=7776000; Path=/; SameSite=Lax; Secure';
    }
    return v;
  }

  // Pixel Meta : visite, début du test, inscription (le serveur envoie aussi l'inscription, avec le même identifiant).
  function pixel() {
    if (window.fbq) return;
    /* eslint-disable */
    !function (f, b, e, v, n, t, s) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments) }; if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s) }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    /* eslint-enable */
    window.fbq('init', PIXEL);
    window.fbq('track', 'PageView');
  }
  try { fbc(); pixel(); } catch (e) {}

  function show(id) {
    ['stIntro', 'stQuiz', 'stForm', 'stResult'].forEach(function (s) { $(s).hidden = s !== id; });
    window.scrollTo(0, 0);
  }
  // Réponses mélangées à chaque question : la première ne doit pas toujours désigner le même piège.
  function shuffled(n) {
    var a = []; for (var i = 0; i < n; i++) a.push(i);
    for (var j = a.length - 1; j > 0; j--) { var k = Math.floor(Math.random() * (j + 1)); var t = a[j]; a[j] = a[k]; a[k] = t; }
    return a;
  }

  fetch('/api/piege').then(function (r) { return r.json(); }).then(function (d) {
    Q = d.questions || [];
    Q.forEach(function (q) {
      // « Je n'ai jamais vraiment essayé » reste en dernier.
      var o = shuffled(q.o.length);
      if (q.id === 'casse') { o = o.filter(function (i) { return i !== q.o.length - 1; }); o.push(q.o.length - 1); }
      orders[q.id] = o;
    });
    $('goBtn').disabled = false;
  }).catch(function () {
    $('goBtn').textContent = 'Connexion impossible, recharge la page';
  });

  var started = false;
  $('goBtn').addEventListener('click', function () {
    if (!started) { started = true; try { window.fbq && window.fbq('trackCustom', 'TestDebut'); } catch (e) {} }
    pos = 0; show('stQuiz'); ask();
  });

  function ask() {
    var q = Q[pos];
    $('qCount').textContent = 'Question ' + (pos + 1) + ' sur ' + Q.length;
    $('qBar').style.width = Math.round(pos / Q.length * 100) + '%';
    $('qText').textContent = q.t;
    $('qOpts').innerHTML = orders[q.id].map(function (i) {
      return '<button type="button" class="al-opt' + (answers[q.id] === i ? ' on' : '') + '" data-v="' + i + '">' + esc(q.o[i]) + '</button>';
    }).join('');
    $('qBack').hidden = pos === 0;
    $('qText').focus({ preventScroll: true });
  }
  $('qOpts').addEventListener('click', function (e) {
    var b = e.target.closest('[data-v]');
    if (!b) return;
    answers[Q[pos].id] = parseInt(b.getAttribute('data-v'), 10);
    [].forEach.call($('qOpts').children, function (x) { x.classList.toggle('on', x === b); });
    setTimeout(function () {
      if (pos < Q.length - 1) { pos++; ask(); }
      else { $('qBar').style.width = '100%'; show('stForm'); $('formTitle').focus({ preventScroll: true }); }
    }, 220);
  });
  $('qBack').addEventListener('click', function () { if (pos > 0) { pos--; ask(); } });

  $('leadForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, err = $('formErr');
    var prenom = f.prenom.value.trim(), email = f.email.value.trim();
    err.hidden = true;
    if (!prenom) { err.textContent = 'Indique ton prénom.'; err.hidden = false; f.prenom.focus(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) { err.textContent = 'Cette adresse e-mail ne semble pas complète.'; err.hidden = false; f.email.focus(); return; }
    var btn = $('formBtn');
    btn.disabled = true; btn.textContent = 'Calcul de ton résultat…';
    var eventId = 'lead_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    fetch('/api/piege', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Dilam': '1' },
      body: JSON.stringify({ prenom: prenom, email: email, whatsapp: f.whatsapp.value.trim(), answers: answers, source: source, event_id: eventId, fbp: cookie('_fbp'), fbc: fbc() })
    }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, status: r.status, d: d }; }); }).then(function (x) {
      if (!x.ok) {
        err.textContent = x.status === 429 ? 'Trop d’essais depuis ce téléphone. Réessaie dans une heure.' :
          x.d.error === 'email' ? 'Cette adresse e-mail ne semble pas valide.' : 'Une erreur est survenue. Réessaie dans un instant.';
        err.hidden = false; btn.disabled = false; btn.textContent = 'Voir mon résultat';
        return;
      }
      try { window.fbq && window.fbq('track', 'Lead', { content_name: 'Test piège à table', content_category: x.d.view.key }, { eventID: eventId }); } catch (e2) {}
      render(prenom, x.d.view);
    }).catch(function () {
      err.textContent = 'Connexion impossible. Vérifie ta connexion et réessaie.';
      err.hidden = false; btn.disabled = false; btn.textContent = 'Voir mon résultat';
    });
  });

  function render(prenom, v) {
    var share = 'https://wa.me/?text=' + encodeURIComponent('J’ai fait le test «\u00a0Quel est ton piège à table\u00a0?\u00a0» : 6 questions, 1 minute. Fais-le, tu verras ce qui te freine : ' + location.origin + '/test-minceur?depuis=partage');
    $('result').innerHTML =
      '<p class="al-sur">Ton résultat</p>' +
      '<h1>' + esc(prenom) + ', voici ton piège à table.</h1>' +
      '<span class="pg-name">' + esc(v.nom) + '</span>' +
      v.texte.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') +
      '<section class="pg-gestes"><h2>Deux gestes pour cette semaine</h2><ol>' +
        v.conseils.map(function (c) { return '<li><span>' + esc(c) + '</span></li>'; }).join('') + '</ol></section>' +
      (v.second ? '<p class="pg-second">Ton test montre aussi un deuxième piège, «\u00a0' + esc(v.second.charAt(0).toLowerCase() + v.second.slice(1)) + '\u00a0». Commence par le premier\u00a0: un seul changement à la fois tient mieux.</p>' : '') +
      '<div class="pg-book"><div class="pg-book-h"><img src="' + COVER + '" alt="Couverture : Mon guide minceur" width="88" height="156">' +
        '<div><p class="pg-book-t">Mon guide minceur</p><p class="pg-book-m">75 pages au format téléphone\u00a0: 14 plats de chez nous en photos, des menus prêts pour quatre semaines et la liste du marché. 5&nbsp;000&nbsp;F, reçu tout de suite par e-mail.</p></div></div>' +
        '<p>Ces deux gestes t’aident à démarrer. Pour tenir dans la durée, le guide te donne la méthode complète\u00a0: quoi mettre dans l’assiette, combien et à quelle heure, sans abandonner tes plats.</p>' +
        '<p class="pg-page-ref">Pour ton piège, ouvre-le d’abord ici\u00a0: ' + esc(v.page) + '</p>' +
        '<a class="btn" href="' + BOOK + '?depuis=test-resultat">Voir le guide</a></div>' +
      '<div class="al-after"><a class="btn btn-secondary" href="' + esc(share) + '" target="_blank" rel="noopener">Envoyer le test à un proche</a>' +
        '<button class="al-back" type="button" id="again">Refaire le test</button></div>' +
      '<p class="al-small">Ton résultat t’attend aussi dans ta boîte e-mail. Pense à regarder dans «\u00a0Promotions\u00a0» ou «\u00a0Spam\u00a0».</p>';
    show('stResult');
    $('again').addEventListener('click', function () { answers = {}; pos = 0; show('stIntro'); });
  }
})();
