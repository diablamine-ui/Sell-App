/* Page « merci » : attend la confirmation du paiement Paystack, puis propose le téléchargement. */
(function () {
  'use strict';
  var box = document.getElementById('merci');
  var q = new URLSearchParams(location.search);
  var ref = q.get('reference') || q.get('trxref') || '';
  var WA = '2250546494484';
  var tries = 0;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) { return (parseInt(n, 10) || 0).toLocaleString('fr-FR').replace(/\s/g, ' ') + ' FCFA'; }
  function wa(text) { return 'https://wa.me/' + WA + '?text=' + encodeURIComponent(text); }

  function purchasePixel(d) {
    // Même identifiant que l'événement envoyé par le serveur : Meta ne compte l'achat qu'une fois.
    try {
      var key = 'purchase_' + ref;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch (e) {}
    /* eslint-disable */
    !function (f, b, e, v, n, t, s) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments) }; if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s) }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    /* eslint-enable */
    window.fbq('init', '1671688320192246');
    window.fbq('track', 'Purchase', { value: d.amount, currency: 'XOF', content_ids: [d.slug], content_type: 'product', content_name: d.title }, { eventID: ref });
  }

  function paid(d) {
    box.innerHTML =
      '<h1>Merci, ton paiement est confirmé.</h1>' +
      '<p>' + esc(d.title) + ', ' + money(d.amount) + '.</p>' +
      (d.mailed
        ? '<p>Ton lien de téléchargement vient d’être envoyé à <strong>' + esc(d.email) + '</strong>. Regarde aussi dans les courriers indésirables.</p>'
        : '<p>Ton lien de téléchargement est juste en dessous. Garde cette page ouverte le temps d’enregistrer tes fichiers.</p>') +
      '<a class="btn btn-primary" href="' + esc(d.download) + '">Télécharger mes fichiers</a>' +
      '<p class="dl-tip">Le lien est valable 24 heures et chaque fichier se télécharge une seule fois.</p>' +
      upsell(d.upsell);
    purchasePixel(d);
  }
  // Le livre suivant, proposé une fois le téléchargement en main.
  function upsell(u) {
    if (!u || !/^[a-z0-9-]{1,80}$/.test(u.slug || '')) return '';
    return '<aside class="merci-next"><p class="merci-next-sur">Pour aller plus loin</p>' +
      '<div class="merci-next-in">' + (u.cover ? '<img src="' + esc(u.cover) + '" alt="" width="84" height="119" loading="lazy">' : '') +
      '<div><p class="merci-next-t">' + esc(u.title) + '</p><p class="merci-next-p">' + money(u.price) + ' en PDF</p></div></div>' +
      '<p class="merci-next-x">' + esc(u.text) + '</p>' +
      '<a class="btn btn-secondary" href="/ebook/' + esc(u.slug) + '?depuis=apres-achat">Découvrir le livre</a></aside>';
  }
  function waiting() {
    box.innerHTML =
      '<h1>Paiement en cours de confirmation</h1>' +
      '<p>Ton opérateur n’a pas encore confirmé le paiement. Si tu as bien validé sur ton téléphone, tu recevras ton lien par e-mail dès que c’est fait.</p>' +
      '<a class="btn btn-primary" href="' + esc(wa('Bonjour, j’ai payé mais je n’ai pas encore reçu mes fichiers. Référence : ' + ref)) + '">Écrire sur WhatsApp</a>';
  }
  function failed(msg) {
    box.innerHTML = '<h1>' + esc(msg) + '</h1>' +
      '<p>Si tu as été débité, écris-moi sur WhatsApp avec cette référence : <strong>' + esc(ref || 'inconnue') + '</strong>.</p>' +
      '<a class="btn btn-primary" href="' + esc(wa('Bonjour, j’ai un souci avec mon paiement. Référence : ' + ref)) + '">Écrire sur WhatsApp</a>';
  }

  // Paiement refusé ou interrompu : on dit pourquoi et on propose de réessayer tout de suite.
  var UA = navigator.userAgent || '';
  var IN_APP = /FBAN|FBAV|FB_IAB|Instagram/i.test(UA);
  var NAV = /iPhone|iPad|iPod/i.test(UA) ? 'Safari' : 'Chrome';
  var shown = '';
  function notDone(d) {
    if (shown === d.fail) return;
    shown = d.fail;
    var h, p;
    if (d.fail === 'solde') {
      h = 'Ton paiement n’a pas abouti.';
      p = 'Ton opérateur l’a refusé : solde insuffisant. Recharge ton compte, ou paie avec un autre moyen : Wave, Orange Money, MTN ou carte.';
    } else if (d.fail === 'code') {
      h = 'Ton paiement n’a pas abouti.';
      p = 'Le code Orange Money n’a pas été accepté. Compose d’abord #144*82# pour obtenir ton code de paiement, puis saisis-le sur la page de paiement : ton code secret habituel ne marche pas. Tu peux aussi payer avec Wave, MTN ou carte.';
    } else if (d.fail === 'refuse') {
      h = 'Ton paiement n’a pas abouti.';
      p = 'Ton opérateur n’a pas validé le paiement. Tu peux réessayer avec le même moyen ou un autre : Wave, Orange Money, MTN ou carte.';
    } else {
      h = 'Le paiement n’a pas été terminé.';
      p = 'Tu peux le reprendre maintenant : ton e-mail et ton numéro sont déjà remplis.' +
        (IN_APP ? ' Avec Wave, ouvre d’abord la page dans ' + NAV + '.' : '');
    }
    var retry = d.url ? d.url + (d.url.indexOf('?') >= 0 ? '&' : '?') + 'depuis=reessai&acheter=1' : '/';
    box.innerHTML = '<h1>' + esc(h) + '</h1><p>' + esc(p) + '</p>' +
      '<a class="btn btn-primary btn-block" href="' + esc(retry) + '">Réessayer le paiement</a>' +
      (d.fail === 'interrompu' ? '<p class="dl-tip">Tu as déjà validé sur ton téléphone ? La confirmation peut prendre une minute, cette page se met à jour toute seule.</p>' : '') +
      '<p class="dl-tip"><a href="' + esc(wa('Bonjour, mon paiement n’a pas abouti. Référence : ' + ref)) + '">Besoin d’aide ? Écris-moi sur WhatsApp</a></p>';
  }

  function check() {
    tries++;
    fetch('/api/order?ref=' + encodeURIComponent(ref), { headers: { 'X-Dilam': '1' }, credentials: 'same-origin' })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (res.ok && res.d.status === 'paid') return paid(res.d);
        if (res.ok && res.d.status === 'mismatch') return failed('Ce paiement doit être vérifié.');
        if (!res.ok && res.d && res.d.error === 'not_found') return failed('Commande introuvable.');
        if (res.ok && (res.d.fail === 'solde' || res.d.fail === 'refuse' || res.d.fail === 'code')) return notDone(res.d);
        if (res.ok && res.d.fail === 'interrompu' && tries >= 3) notDone(res.d);
        if (tries < 12) setTimeout(check, tries < 4 ? 2000 : 4000);
        else if (!shown) waiting();
      })
      .catch(function () { if (tries < 12) setTimeout(check, 4000); else waiting(); });
  }

  if (!/^LDL-[A-Z0-9-]{6,40}$/.test(ref)) failed('Ce lien de confirmation n’est pas valide.');
  else check();
})();
