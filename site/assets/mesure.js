/* Statistiques de la boutique : d'où vient le visiteur, s'il a vu la page, s'il a ouvert le paiement.
   Aucune donnée personnelle : le serveur n'additionne que des compteurs par jour, par page et par source. */
(function () {
  'use strict';
  function clean(s) {
    return String(s || '').replace(/\+/g, ' ').replace(/[<>"'`\\{}[\]|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  }
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  // Source nommée (lien de pub) : elle est gardée 7 jours, pour qu'un achat fait le lendemain revienne à la bonne pub.
  var KEEP = 7 * 86400000;
  function findSource() {
    var q = new URLSearchParams(location.search);
    var named = clean(q.get('utm_content') || q.get('utm_campaign') || q.get('depuis') || q.get('utm_source'));
    if (named) { set('dlm_src', JSON.stringify({ s: named, t: Date.now() })); return named; }
    try {
      var old = JSON.parse(get('dlm_src') || 'null');
      if (old && old.s && Date.now() - old.t < KEEP) return clean(old.s);
    } catch (e) {}
    var ref = '';
    try { ref = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) {}
    if (q.get('fbclid') || /facebook\.|instagram\.|fb\.me/.test(ref)) return 'Facebook ou Instagram, sans nom';
    if (/tiktok\./.test(ref)) return 'TikTok';
    if (/google\./.test(ref)) return 'Google';
    if (/whatsapp\.|wa\.me/.test(ref)) return 'WhatsApp';
    return 'Accès direct';
  }
  var SRC = findSource();

  // Une personne compte une seule fois par jour et par page, même si elle recharge.
  function first(type, slug) {
    var k = 'dlm_' + type + '_' + slug, day = new Date().toISOString().slice(0, 10);
    if (get(k) === day) return false;
    set(k, day);
    return true;
  }
  function hit(type, slug) {
    if (!slug || !first(type, slug)) return;
    fetch('/api/hit', {
      method: 'POST', credentials: 'same-origin', keepalive: true,
      headers: { 'Content-Type': 'application/json', 'X-Dilam': '1' },
      body: JSON.stringify({ type: type, slug: slug, src: SRC })
    }).catch(function () {});
  }
  window.DLM = { src: SRC, visite: function (slug) { hit('visite', slug); }, clic: function (slug) { hit('clic', slug); } };
})();
