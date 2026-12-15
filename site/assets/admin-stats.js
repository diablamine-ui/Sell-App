/* Admin : visites, paiements et ventes, pub par pub. */
(function () {
  'use strict';
  var app = document.getElementById('app');
  var P = { jours: '7', slug: '' };
  var LINK = 'utm_source=meta&utm_campaign={{campaign.name}}&utm_content={{ad.name}}';
  var ETAT = { paye: 'Payé', echoue: 'Échoué', attente: 'En attente', abandonne: 'Abandonné', verifier: 'À vérifier' };
  var CANAL = { mobile_money: 'mobile money', card: 'carte bancaire' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function api(path) { return fetch('/api' + path, { headers: { 'X-Dilam': '1' }, credentials: 'same-origin' }); }
  function num(n) { return (n || 0).toLocaleString('fr-FR'); }
  function pct(a, b) { return b ? (a / b * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' %' : ''; }
  function date(t) { return new Date(t * 1000).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }); }
  // Raisons données par Paystack, en clair.
  function why(w) {
    var s = String(w || '').toLowerCase();
    if (!s) return '';
    if (/insufficient/.test(s)) return 'solde insuffisant';
    if (/not complet|abandon/.test(s)) return 'paiement jamais terminé';
    if (/time.?out|timed|expired/.test(s)) return 'délai dépassé, le client n’a pas validé à temps';
    if (/pin|otp/.test(s)) return 'code incorrect';
    if (/declin|not honou?r|denied|reject/.test(s)) return 'refusé par l’opérateur ou la banque';
    if (/cancel/.test(s)) return 'annulé par le client';
    return w;
  }

  api('/auth/me').then(function (r) { return r.json(); }).then(function (me) {
    if (!me.admin) {
      app.innerHTML = '<h1>Statistiques</h1><p style="margin-top:12px">Connecte-toi d’abord à <a href="/admin">l’administration</a>, puis reviens sur cette page.</p>';
      return;
    }
    load();
  });

  function load() {
    api('/admin/stats?jours=' + P.jours + '&slug=' + encodeURIComponent(P.slug)).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(render)
      .catch(function () { app.innerHTML = '<h1>Statistiques</h1><p style="margin-top:12px">Les chiffres n’ont pas pu être chargés. Vérifie ta connexion, puis recharge la page.</p>'; });
  }

  function empty() { return { visite: 0, clic: 0, paye: 0, echoue: 0, attente: 0, abandonne: 0, verifier: 0, ca: 0 }; }
  function render(d) {
    var T = empty(), S = {};
    function of(s) { return S[s] || (S[s] = empty()); }
    d.hits.forEach(function (h) { of(h.src)[h.type] += h.n; T[h.type] += h.n; });
    d.orders.forEach(function (o) {
      var s = of(o.src || 'Source inconnue');
      s[o.etat]++; T[o.etat]++;
      if (o.etat === 'paye') { s.ca += o.amount; T.ca += o.amount; }
    });
    var names = {};
    d.products.forEach(function (p) { names[p.id] = p.title || p.id; });
    var list = Object.keys(S).sort(function (a, b) { return S[b].ca - S[a].ca || S[b].visite - S[a].visite; });

    app.innerHTML = '<p><a href="/admin">Retour à l’administration</a></p><h1 style="margin-top:10px">Statistiques</h1>' +
      '<div class="seg" role="group" aria-label="Période">' + [['1', 'Aujourd’hui'], ['7', '7 jours'], ['30', '30 jours'], ['0', 'Tout']].map(function (x) {
        return '<button type="button" data-j="' + x[0] + '" aria-pressed="' + (P.jours === x[0]) + '">' + x[1] + '</button>';
      }).join('') + '</div>' +
      '<select id="prod" aria-label="Produit"><option value="">Tous les ebooks et PDF</option>' + d.products.filter(function (p) { return !/^test-/.test(p.id); }).map(function (p) {
        return '<option value="' + esc(p.id) + '"' + (p.id === P.slug ? ' selected' : '') + '>' + esc(p.title || p.id) + '</option>';
      }).join('') + '</select>' +
      '<div class="big">' +
        tile(num(T.visite), 'Visiteurs', 'sur les pages de vente') +
        tile(num(T.clic), 'Ont ouvert le paiement', T.visite ? pct(T.clic, T.visite) + ' des visiteurs' : '') +
        tile(num(T.paye), 'Achats payés', T.visite ? pct(T.paye, T.visite) + ' des visiteurs' : '') +
        tile(num(T.ca) + ' F', 'Encaissés', '') +
      '</div><div class="three">' +
        tile(num(T.echoue), 'Échoués', '') + tile(num(T.attente), 'En attente', '') + tile(num(T.abandonne + T.verifier), 'Abandonnés', '') +
      '</div>' +
      '<h2>Pub par pub</h2><p class="muted">Un achat fait dans les 7 jours revient à la pub qui a amené la personne.</p>' +
      (list.length ? list.map(function (k) { return source(k, S[k]); }).join('') : '<div class="card help"><p class="muted">Aucune visite sur cette période.</p></div>') +
      '<h2>Commandes</h2><div class="card">' + (d.orders.length ? d.orders.slice(0, 100).map(function (o) {
        var w = o.etat === 'echoue' || o.etat === 'abandonne' ? why(o.why) : '';
        var relance = o.phone && o.etat !== 'paye' ? relanceWa(o, names[o.slug] || o.slug, (d.links || {})[o.slug], (d.courts || {})[o.slug]) : '';
        if (o.etat === 'paye' && !o.recu) relance = accesWa(o, names[o.slug] || o.slug);
        return '<div class="ord"><span>' + esc(o.email) + (o.phone ? '<br>+' + esc(o.phone) : '') + '</span><span class="st ' + o.etat + '">' + ETAT[o.etat] + '</span>' +
          '<small>' + esc(names[o.slug] || o.slug) + ', ' + num(o.amount) + ' F' + (o.channel ? ', ' + esc(CANAL[o.channel] || o.channel) : '') + '<br>' +
          esc(date(o.paid_at || o.created_at)) + ', ' + esc(o.src || 'source inconnue') + (w ? '<br>Raison : ' + esc(w) : '') + '</small>' + relance + '</div>';
      }).join('') : '<p class="muted" style="padding:12px 0">Aucune commande sur cette période.</p>') + '</div>' +
      '<h2>Relier une pub Meta</h2><div class="card help"><p class="muted">Sans ce réglage, la visite est comptée mais la pub n’a pas de nom.</p>' +
        '<ol><li>Dans Meta, ouvre la publicité, pas la campagne.</li><li>Descends jusqu’à «&nbsp;Suivi&nbsp;», puis «&nbsp;Paramètres d’URL&nbsp;».</li><li>Colle la ligne ci-dessous sans rien changer. Meta remplace lui-même par le nom de ta pub.</li></ol>' +
        '<code id="lk">' + esc(LINK) + '</code><button class="mini-b" type="button" id="cp">Copier la ligne</button></div>';

    [].forEach.call(app.querySelectorAll('[data-j]'), function (b) { b.onclick = function () { P.jours = b.getAttribute('data-j'); load(); }; });
    document.getElementById('prod').onchange = function () { P.slug = this.value; load(); };
    document.getElementById('cp').onclick = function () { var b = this; navigator.clipboard.writeText(LINK).then(function () { b.textContent = 'Copié'; }); };
  }
  // Relance d'un paiement non abouti : WhatsApp s'ouvre avec le message déjà écrit, il ne reste qu'à l'envoyer.
  // Relance d'un paiement non abouti : texte selon la cause et le téléphone, avec ce qui prouve que le message vient de nous.
  function relanceWa(o, titre, lien, court) {
    // Une seule adresse, courte, à toucher comme à taper.
    var url = court ? 'https://dilamboutique.com/' + court : (lien || 'https://dilamboutique.com');
    var nav = o.dev === 'ios' ? 'Safari' : o.dev === 'android' ? 'Chrome' : 'Chrome (Android) ou Safari (iPhone)';
    var prix = (parseInt(o.amount, 10) || 0).toLocaleString('fr-FR').replace(/\s/g, ' ') + ' FCFA';
    var cause, action;
    if (o.fail === 'solde') {
      cause = 'mais votre opérateur n’a pas pu valider le paiement : le solde était insuffisant.';
      action = 'Vous pouvez le finaliser après avoir rechargé votre compte, ou avec un autre moyen : Wave, Orange Money, MTN ou votre carte :';
    } else if (o.fail === 'code') {
      cause = 'mais le code Orange Money saisi n’a pas été accepté.';
      action = 'Pour payer avec Orange Money, composez d’abord #144*82# pour obtenir un code de paiement temporaire, puis saisissez-le sur la page de paiement : votre code secret habituel ne fonctionne pas à cette étape. Vous pouvez aussi payer avec Wave, MTN ou votre carte :';
    } else if (o.fail === 'refuse') {
      cause = 'mais votre opérateur n’a pas validé le paiement.';
      action = 'Vous pouvez réessayer avec le même moyen ou un autre : Wave, Orange Money, MTN ou votre carte :';
    } else {
      cause = 'mais le paiement n’a pas abouti.';
      action = 'Pour le finaliser, ouvrez notre page dans ' + nav + ', puis choisissez Wave, Orange Money, MTN ou votre carte :';
    }
    var txt = 'Bonjour,\n\nJe suis Jessica, conseillère de la boutique en ligne Dilam B’ (dilamboutique.com).\n\n' +
      'Vous avez commencé l’achat de « ' + titre + ' » (' + prix + '), ' + cause + '\nRéférence de votre commande : ' + o.reference + '\n\n' +
      action + '\n' + url + '\n\n' +
      'Le paiement se fait sur la page sécurisée de Paystack, notre plateforme de paiement. Nous ne vous demanderons jamais votre code secret Mobile Money, ni par message ni par téléphone.' + (court ? ' Si vous préférez ne pas ouvrir de lien, tapez simplement dilamboutique.com/' + court + ' dans votre navigateur.' : '') + '\n\n' +
      'Pour toute question, répondez à ce message.\n\nBien cordialement,\nJessica\nDilam B’';
    return '<a class="mini-b wa" href="https://wa.me/' + encodeURIComponent(o.phone) + '?text=' + encodeURIComponent(txt) + '" target="_blank" rel="noopener">Relancer sur WhatsApp</a>';
  }
  // Vente payée mais fichier pas encore téléchargé (e-mail bloqué ou perdu) : l'accès part sur WhatsApp.
  function accesWa(o, titre) {
    var reste = o.dlfin - Date.now() / 1000;
    if (reste <= 0) return '<p class="muted acces">Pas encore téléchargé, accès expiré : envoie-lui le PDF directement sur WhatsApp.</p>';
    if (!o.phone) return '<p class="muted acces">Pas encore téléchargé, et pas de numéro WhatsApp.</p>';
    var h = Math.floor(reste / 3600);
    var txt = 'Bonjour,\n\nJe suis Jessica, de la boutique Dilam B’. Merci pour votre achat de « ' + titre + ' » (référence : ' + o.reference + ').\n\n' +
      'Votre messagerie a sans doute retenu notre e-mail. Voici votre accès direct :\nhttps://dilamboutique.com/merci?reference=' + o.reference + '\n\n' +
      'Touchez « Télécharger mes fichiers », puis enregistrez le PDF dans votre téléphone. Pensez à le faire ' + (h >= 12 ? 'dès aujourd’hui' : 'dans les prochaines heures') + '.\n\n' +
      'Si le téléchargement ne fonctionne pas, répondez à ce message et je vous envoie le fichier directement ici.\n\nBien cordialement,\nJessica\nDilam B’';
    return '<p class="muted acces">Pas encore téléchargé (accès valable encore ' + h + ' h).</p><a class="mini-b wa" href="https://wa.me/' + encodeURIComponent(o.phone) + '?text=' + encodeURIComponent(txt) + '" target="_blank" rel="noopener">Envoyer l’accès sur WhatsApp</a>';
  }
  function tile(n, l, s) { return '<div class="tile"><b>' + n + '</b><span>' + l + '</span>' + (s ? '<small>' + s + '</small>' : '') + '</div>'; }
  function bar(l, n, max) { return '<div class="bar"><span>' + l + '</span><i style="width:' + (max ? Math.max(0, n / max * 100) : 0) + '%"></i><b>' + num(n) + '</b></div>'; }
  function source(k, s) {
    var max = Math.max(s.visite, s.clic, s.paye, 1), rest = [];
    if (s.echoue) rest.push(num(s.echoue) + ' échoué' + (s.echoue > 1 ? 's' : ''));
    if (s.attente) rest.push(num(s.attente) + ' en attente');
    if (s.abandonne + s.verifier) rest.push(num(s.abandonne + s.verifier) + ' abandonné' + (s.abandonne + s.verifier > 1 ? 's' : ''));
    return '<div class="src"><div class="src-h"><strong>' + esc(k) + '</strong><em>' + num(s.ca) + ' F</em></div>' +
      bar('Visiteurs', s.visite, max) + bar('Paiement ouvert', s.clic, max) + bar('Achats payés', s.paye, max) +
      (rest.length ? '<p class="muted">Non payés : ' + rest.join(', ') + '.</p>' : '') + '</div>';
  }
})();
