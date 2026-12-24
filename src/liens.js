// Test d'alignement « trois liens » : questions, calcul du résultat, textes affichés et e-mails.
// Un résultat = un lien coupé (frein, masque, course) + ce qui le tient coupé (peur, heritage, regard).
// Les textes suivent l'édition de 95 pages du livre. frTypo() pose la typographie.
import { EXERCISES, frTypo, CHAPTERS } from './alignement.js';

export const LIENS = {
  frein: { nom: 'Le frein', va: 'de la tête au corps', phrase: 'Je sais, mais je ne fais pas.', ch: 2, ex: 'ombres' },
  masque: { nom: 'Le masque', va: 'du cœur à la tête', phrase: "Je ressens, mais ma tête m'interdit de le dire.", ch: 6, ex: 'non' },
  course: { nom: 'La course', va: 'du corps au cœur', phrase: 'Je fais, mais je ne ressens plus.', ch: 3, ex: 'presence' },
};
export const ECHELLE = ['Jamais', 'Parfois', 'Souvent', 'Toujours'];

export const AFFIRMATIONS = [
  { id: 'f1', l: 'frein', t: "Je sais quoi faire. Mais dès que je commence ce qui me ferait avancer, une envie de faire autre chose arrive, et je remets à plus tard." },
  { id: 'f2', l: 'frein', t: "Je prends de bonnes résolutions avec beaucoup d'élan, et quelques jours plus tard, mes vieilles habitudes sont revenues." },
  { id: 'f3', l: 'frein', t: "Au moment d'agir, une lourdeur ou une fatigue soudaine me tombe dessus, alors que j'avais toute mon énergie quelques minutes avant." },
  { id: 'm1', l: 'masque', t: "Je dis oui pour ne pas décevoir, puis je m'en veux de ne pas avoir dit non." },
  { id: 'm2', l: 'masque', t: "Quand on me blesse, je réponds « ce n'est rien ». Puis j'y pense toute la soirée." },
  { id: 'm3', l: 'masque', t: "Annoncer mon prix ou demander ce que je vaux me met mal à l'aise, alors je cède ou je baisse." },
  { id: 'c1', l: 'course', t: "Je cours sans arrêt, et même quand j'obtiens ce que je voulais, je n'arrive pas à en profiter : je pense déjà à la suite." },
  { id: 'c2', l: 'course', t: "Je suis avec ceux que j'aime, mais mon esprit est ailleurs, et je m'en rends compte trop tard." },
  { id: 'c3', l: 'course', t: "Quand on me demande comment je vais, je réponds « ça va » sans même savoir si c'est vrai." },
];
export const CHOIX = [
  { id: 's1', t: "Dimanche soir, tu penses à la semaine qui arrive. Qu'est-ce qui vient en premier ?", o: [['frein', 'La chose importante que je vais encore repousser.'], ['masque', "La personne à qui je n'ai pas osé dire non."], ['course', 'Rien de précis. Dans ma tête, je suis déjà lundi.']] },
  { id: 's2', t: 'Un proche te félicite pour une réussite. Que se passe-t-il en toi ?', o: [['frein', "Je pense à tout ce que je n'ai pas encore fait."], ['masque', 'Je minimise, pour ne gêner personne.'], ['course', 'Je dis merci, et je passe à autre chose.']] },
  { id: 's3', t: 'Si une seule chose pouvait changer dès demain ?', o: [['frein', "Passer enfin à l'acte."], ['masque', 'Dire ce que je pense, sans trembler.'], ['course', 'Être là, dans ce que je vis.']] },
  { id: 'k1', t: 'Au moment où tu pourrais faire autrement, quelle phrase passe dans ta tête ?', o: [['peur', '« Et si ça tournait mal ? »'], ['heritage', '« Chez nous, on ne fait pas comme ça. »'], ['regard', "« Qu'est-ce qu'ils vont penser de moi ? »"]] },
  { id: 'k2', t: 'Dans ton enfance, quelle phrase as-tu le plus entendue ?', o: [['peur', '« Fais attention, tu vas le regretter. »'], ['heritage', '« La vie est dure, il faut se battre. »'], ['regard', '« Que vont dire les gens ? »'], ['aucune', 'Aucune des trois']] },
  { id: 'd', t: 'Depuis combien de temps vis-tu comme ça ?', o: [['semaines', 'Quelques semaines'], ['mois', 'Quelques mois'], ['annees', 'Des années'], ['toujours', 'Aussi loin que je me souvienne']] },
];

export function questionsLiens() {
  return {
    v: 2, echelle: ECHELLE,
    affirmations: AFFIRMATIONS.map((q) => ({ id: q.id, t: frTypo(q.t) })),
    choix: CHOIX.map((q) => ({ id: q.id, t: frTypo(q.t), o: q.o.map(([v, t]) => ({ v, t: frTypo(t) })) })),
  };
}

// Affirmations : 0 à 3 points. Situations : 2 points. À égalité, la dernière situation tranche, puis l'avant-dernière…
export function scoreLiens(a) {
  if (!a || typeof a !== 'object') return null;
  const s = { frein: 0, masque: 0, course: 0 }, rep = {};
  for (const q of AFFIRMATIONS) {
    const v = a[q.id];
    if (!Number.isInteger(v) || v < 0 || v > 3) return null;
    s[q.l] += v; rep[q.id] = v;
  }
  for (const q of CHOIX) {
    if (!q.o.some(([v]) => v === a[q.id])) return null;
    rep[q.id] = a[q.id];
    if (q.id[0] === 's') s[rep[q.id]] += 2;
  }
  const max = Math.max(s.frein, s.masque, s.course);
  const tete = Object.keys(s).filter((k) => s[k] === max);
  const lien = tete.length === 1 ? tete[0] : [rep.s3, rep.s2, rep.s1].find((k) => tete.includes(k)) || tete[0];
  const ok = AFFIRMATIONS.every((q) => rep[q.id] < 2);
  return { scores: s, lien, cause: rep.k1, origine: rep.k2, duree: rep.d, ok, rep, profile: ok ? 'liens-ok' : `${lien}-${rep.k1}` };
}

const TXT = {
  frein: {
    lien: "Tu sais. C'est même ce qui fait le plus mal : tu pourrais expliquer à un ami exactement quoi faire, et ton corps reste assis. Alors tu prépares, tu relis, tu attends lundi. Le soir, la liste est encore là, et tu te reproches ta paresse. La paresse dort tranquille. Toi, tu te bats toute la journée contre toi. Et chaque fois que tu repousses, ça te soulage un instant. C'est ce petit soulagement qui te fait recommencer le lendemain.",
    peur: "Ce qui serre le frein, c'est la peur. Regarde à quel moment tu t'arrêtes. Souvent, c'est juste avant que ça devienne réel : avant d'envoyer, avant d'appeler, avant d'annoncer. Une partie de toi a compris que réussir t'exposerait, et qu'on attendrait davantage de toi. Elle préfère une vie étroite qu'elle connaît à une vie plus grande qu'elle ne connaît pas. Alors elle t'invente une urgence ailleurs, et son excuse est toujours bonne.",
    heritage: "Ce qui serre le frein, c'est ce qu'on t'a transmis. « La vie est dure. » « On n'est pas fait pour ça. » Ces phrases sont arrivées avec amour, de la bouche de gens qui les avaient reçues sans les choisir. Aujourd'hui, quand tu t'approches de ce que personne n'a osé autour de toi, ton corps freine, comme s'il fallait demander la permission. Tu respectes une limite tracée avant ta naissance.",
    regard: "Ce qui serre le frein, c'est le regard des autres. Tant que ton projet reste dans ta tête, personne ne peut en rire. Le jour où tu le montres, on peut le juger, et te juger avec. Alors tu attends qu'il soit prêt, et il ne l'est jamais assez. Tu as arrêté de le préparer pour avancer. Tu le prépares pour que personne n'ait rien à dire.",
    geste: "Prends ce que tu repousses et trouve la plus petite action possible, celle qui tient en deux minutes. Écris : « Demain, juste après [un moment précis], je fais [cette action]. » Un message envoyé, une page ouverte, un numéro composé. Ça suffit pour demain.",
  },
  masque: {
    lien: "Tu ressens tout. Le oui qui était un non, la phrase qui a blessé, la fatigue de tout porter. Ton cœur parle, et ta tête lui répond : « Tais-toi, tu vas créer un problème. » Alors tu souris. Autour de toi, on dit que tu es une personne solide, facile à vivre. Et le soir, dans ton lit, tu refais la conversation que tu n'as pas eue. Personne ne t'aide, parce que personne ne sait.",
    peur: "Ce qui tient le masque, c'est la peur de perdre. Perdre la paix à la maison, perdre un client, perdre la personne. Ta tête a fait le calcul : si je dis la vérité, ça casse. Alors tu achètes le calme, un silence après l'autre, et le prix monte sans te prévenir. Les gens que tu as peur de perdre n'ont encore jamais rencontré la personne que tu caches.",
    heritage: "Ce qui tient le masque, c'est ce qu'on t'a appris. « On ne répond pas aux grands. » « Ça reste entre nous. » « Sois fort. » Très tôt, tu as compris que tes émotions dérangeaient, et que se taire était une preuve de respect. Ta tête applique encore la consigne, des années après, même devant des gens qui aimeraient savoir. Tu peux garder le respect et rendre la consigne.",
    regard: "Ce qui tient le masque, c'est le regard des autres. Tu as appris qu'être aimé se méritait. Alors tu paies, un oui après l'autre. Tu rends service, tu baisses ton prix, tu avales la remarque, et tu attends en silence que quelqu'un s'en aperçoive. Chaque oui que tu regrettes est une preuve que personne ne t'avait demandée. Et plus on aime ton masque, plus tu crains qu'on découvre ton visage.",
    geste: "Écris la phrase que tu as gardée pour toi cette semaine. Commence par : « Ce que j'aurais voulu dire, c'est… » Personne ne la lira. Ton cœur aura parlé une fois sans qu'on lui coupe la parole.",
  },
  course: {
    lien: "Tu avances. Tu règles, tu livres, tu réponds, et à la fin de la journée tu ne sais plus ce que tu as vécu. Une bonne nouvelle te tient dix minutes, puis tu penses à la suite. Les tiens te parlent, tu hoches la tête, et ils ont compris avant toi que tu étais ailleurs. Ton corps fait tout le travail. Ton cœur, lui, n'est plus consulté.",
    peur: "Ce qui te fait courir, c'est la peur de t'arrêter. Dans le silence, des questions remontent : est-ce que je suis au bon endroit ? Est-ce que cette vie me ressemble ? Tant que tu cours, tu ne les entends pas. Ton agenda plein te protège. Il te cache aussi ce que tu cherches, parce que la réponse t'attend justement dans ce silence.",
    heritage: "Ce qui te fait courir, c'est ce qu'on t'a transmis. Tu as peut-être grandi en voyant admirer ceux qui se tuaient à la tâche. Se reposer ressemblait à une faute. Tu as retenu la leçon : ta valeur se mesure à ta fatigue. Alors même quand tu souffles, tu culpabilises. Tu rembourses une dette que personne ne t'a réclamée.",
    regard: "Ce qui te fait courir, c'est le regard des autres. Tu cours vers des preuves : le poste, le chiffre, la maison, la photo qui montre que ça va. Chaque preuve te calme quelques jours, puis il en faut une plus grande. À force de montrer que tu réussis, tu as oublié de te demander si tu voulais cette réussite-là.",
    geste: "Pose ton téléphone dans une autre pièce pendant cinq minutes. Demande-toi : « Qu'est-ce que j'ai ressenti aujourd'hui ? » Si rien ne vient, reste là encore un peu. Ce rien est déjà une réponse.",
  },
};
const DUREE = {
  semaines: 'Ça dure depuis quelques semaines. Vérifie d\'abord si tu manques simplement de repos. Si le repos ne change rien, tu as bien fait de regarder maintenant.',
  mois: 'Ça dure depuis des mois. Assez pour que tes proches le sentent, et pour que tu commences à croire que tu es comme ça.',
  annees: "Ça dure depuis des années. Compte ce que tu as repoussé, caché ou traversé sans le vivre pendant tout ce temps. Voilà ce que ça t'a déjà coûté.",
  toujours: "Tu as fini par croire que c'était ton caractère. C'est une façon de te protéger, apprise très tôt. Et ce qui s'apprend peut se défaire.",
};
// D'où vient la phrase : la réponse sur l'enfance.
const ORIGINE = {
  peur: "Dans ton enfance, tu entendais surtout : « Fais attention, tu vas le regretter. » Cette phrase voulait te protéger. Elle parle encore, bien après le danger.",
  heritage: "Dans ton enfance, tu entendais surtout : « La vie est dure, il faut se battre. » Ceux qui la disaient l'avaient vécu. Et toi, tu te bats encore, même les jours où personne ne t'attaque.",
  regard: "Dans ton enfance, tu entendais surtout : « Que vont dire les gens ? » Les gens ont changé, et tu te poses encore la question.",
  aucune: '',
};
const PRUDENCE = "Si cette fatigue ou cette tristesse est lourde et qu'elle dure, parles-en aussi à un professionnel de santé ou à une personne de confiance.";
const TIENNENT = "Ce que tu penses, ce que tu ressens et ce que tu fais se parlent encore. C'est rare, et ça s'entretient : la pression, un deuil ou un changement de vie peut couper un lien sans bruit. Garde ce test et refais-le dans trois mois, ou le jour où tu ne te reconnaîtras plus.";

// Un deuxième lien est nommé quand son score suit de près et qu'une de ses affirmations est au moins « Souvent ».
const ESPOIR = 'Un lien coupé se renoue. Commence petit, ce soir.';
function deuxieme(r) {
  const k = Object.keys(r.scores).filter((x) => x !== r.lien && AFFIRMATIONS.some((q) => q.l === x && r.rep[q.id] >= 2))
    .sort((x, y) => r.scores[y] - r.scores[x])[0];
  return k && r.scores[k] >= 5 && r.scores[r.lien] - r.scores[k] <= 3
    ? `Un autre lien commence à tirer chez toi : ${LIENS[k].nom.toLowerCase()}. « ${LIENS[k].phrase} » Quand un lien lâche, il tire sur les autres.` : '';
}
// Les deux réponses les plus fortes parmi celles du lien coupé.
function fortes(r) {
  return AFFIRMATIONS.filter((q) => q.l === r.lien && r.rep[q.id] >= 2)
    .sort((x, y) => r.rep[y.id] - r.rep[x.id])
    .slice(0, 2).map((q) => ({ t: q.t, f: ECHELLE[r.rep[q.id]] }));
}
// Les chapitres du livre à lire d'abord, selon le lien coupé.
const PLAN = {
  frein: [[2, "Ce qui retient ton corps au moment d'agir, et comment le rassurer."], [4, 'Faire tenir ensemble ce que tu dis vouloir et ce que tu fais.'], [5, 'Le seuil où tu recules, toujours au même endroit.']],
  masque: [[6, 'Dire non sans te justifier.'], [5, "Annoncer ton prix sans t'excuser."], [2, 'La vieille peur qui parle à ta place.']],
  course: [[3, 'Revenir là où tu es, avec ceux que tu aimes.'], [5, 'Recevoir ce que tu as obtenu avant de courir après la suite.'], [7, 'Vérifier que cette course est bien la tienne.']],
  ok: [[7, 'Mettre cet accord au service de quelque chose de plus grand que toi.'], [8, 'Tenir dans la durée.']],
};
const plan = (k) => PLAN[k].map(([n, t]) => ({ ch: 'Chapitre ' + n, titre: frTypo(CHAPTERS[n]), t: frTypo(t) }));

export function vueLiens(r) {
  const f = (s) => frTypo(s);
  if (r.ok) return { ok: true, titre: 'tes trois liens tiennent', lien: f(TIENNENT), fortes: [], plan: plan('ok'), prudence: f(PRUDENCE) };
  const L = LIENS[r.lien], T = TXT[r.lien];
  return {
    ok: false, cle: r.lien, nom: L.nom, titre: f(`chez toi, le lien coupé va ${L.va}`), phrase: f(L.phrase), lien: f(T.lien),
    fortes: fortes(r).map((x) => ({ t: f(x.t), f: x.f })), cause: f(T[r.cause]), origine: f(ORIGINE[r.origine]), duree: f(DUREE[r.duree]), second: f(deuxieme(r)), espoir: f(ESPOIR), geste: f(T.geste), plan: plan(r.lien), prudence: f(PRUDENCE),
  };
}

// ───────────── E-mails ─────────────
// Tout de suite, puis J+1, J+3, J+5, J+8 (jours de calendrier). Aucun n'annonce le suivant.
export const LIENS_JOURS = [1, 3, 5, 8];
const exTexte = (ex) => ex.blocks.map(([k, t]) => { const s = frTypo(t.replace(/\*\*/g, '')); return k === 'h' ? s.toUpperCase() : k === 'l' ? '- ' + s : s; }).join('\n\n');
const fin = (links) => ['Lamine Diabaté', frTypo('Pour ne plus recevoir mes e-mails :') + ' ' + links.stop];
const mail = (subject, parts, lead, links) => ({ subject: frTypo(subject), text: [`Bonjour ${lead.prenom},`, ...parts.filter(Boolean), ...fin(links)].join('\n\n') });
const lien = (texte, url) => frTypo(texte) + ' ' + url;
const LIVRE = "Le Pouvoir d'un Esprit Aligné";

export function mailResultat(lead, r, links) {
  const v = vueLiens(r);
  if (v.ok) {
    return mail(`${lead.prenom}, tes trois liens tiennent`, [v.lien, frTypo(`Pour les entretenir, voici un exercice de cinq minutes. Il vient de mon livre, ${LIVRE}.`), exTexte(EXERCISES.accord)], lead, links);
  }
  return mail(`${lead.prenom}, ton lien coupé`, [
    frTypo('Je te remets ton résultat ici, pour que tu puisses le relire au calme.'),
    v.nom.toUpperCase() + '\n' + v.phrase, v.lien, v.cause, v.origine, v.duree, v.second, v.espoir,
    frTypo('Ton geste pour ce soir :') + '\n' + v.geste,
    frTypo(`Quand tu auras vingt minutes, fais l'exercice ci-dessous. Il vient de mon livre, ${LIVRE}.`),
    frTypo(EXERCISES[LIENS[r.lien].ex].title).toUpperCase(), exTexte(EXERCISES[LIENS[r.lien].ex]), v.prudence,
  ], lead, links);
}

const IMAGE = {
  frein: ['Le frein à main', [
    "Imagine un homme assis dans une voiture puissante, moteur de course, carburant plein, route dégagée devant lui. Mais il conduit avec le frein à main à moitié serré, juste assez pour que la voiture avance quand même, lentement, en brûlant deux fois plus d'énergie qu'elle ne devrait. Il appuie plus fort sur l'accélérateur, la voiture résiste. Et lui, il se dit que la route est longue, que peut-être il n'est pas fait pour aller vite.",
    "Il n'a jamais pensé à regarder le frein à main."], 'Voilà ton frein à main.',
    "Appuyer plus fort ne servira à rien. Desserre-le d'un cran : fais aujourd'hui les deux premières minutes de ce que tu repousses, puis arrête-toi si tu veux.",
    'Dis-moi en un mot ce que tu repousses depuis le plus longtemps. Je te lis personnellement :', "Bonjour Lamine, j'ai fait le test. Ce que je repousse depuis le plus longtemps : "],
  masque: ['Qui choisit la route ?', [
    "Imagine une femme au volant. Le réservoir est plein, la route est libre. À côté d'elle, quelqu'un dit : « Tourne à gauche. » Derrière, un autre : « Ralentis, qu'est-ce qu'on va penser de nous ? » Un troisième voudrait juste qu'on le dépose. Elle sourit, elle met le clignotant, elle y va.",
    "Le soir, elle a déposé tout le monde. La voiture est vide, le réservoir aussi. Et elle se rappelle que ce matin, elle avait une destination.",
    "Le plus étrange, c'est que ses passagers l'ignorent. Elle ne leur a rien dit."], 'Voilà ton clignotant.',
    "Cette semaine, dis ta destination à un seul passager. Une phrase suffit : « Moi, j'aimerais… »",
    'Et toi, où allais-tu avant de déposer tout le monde ? Je te lis personnellement :', "Bonjour Lamine, j'ai fait le test. Moi, j'aimerais "],
  course: ["Le pied sur l'accélérateur", [
    "Imagine un homme qui roule, le pied bloqué sur l'accélérateur. Il va vite, et tout le monde l'admire. À l'arrière, un enfant montre la mer par la fenêtre : « Regarde ! » Il répond oui sans tourner la tête. Quand il regarde enfin, il n'y a plus que la route.",
    "À chaque étape, on lui tend une récompense. Il la pose sur le siège d'à côté et redémarre. Le soir, le siège déborde, le réservoir est vide, et il serait incapable de raconter le voyage."], "Voilà ton pied sur l'accélérateur.",
    "Cette semaine, lève-le une fois. Un repas sans téléphone, ou une conversation jusqu'au bout.",
    'Quel est le dernier bon moment que tu as vécu sans penser à la suite ? Je te lis personnellement :', "Bonjour Lamine, j'ai fait le test. Le dernier bon moment que j'ai vécu : "],
};
export const messageWa = (r) => IMAGE[r.lien][5];
function mailImage(lead, r, links) {
  const [sujet, corps, voila, geste, question] = IMAGE[r.lien];
  const f = fortes(r)[0];
  return mail(sujet, [...corps.map(frTypo), f ? frTypo(`Dans ton test, tu as reconnu ceci : « ${f.t.replace(/«\s*/g, '“').replace(/\s*»/g, '”')} » ${voila}`) : '', frTypo(geste), lien(question, links.wa)], lead, links);
}
const HISTOIRE = {
  frein: "Il y a eu une période où les commandes de mes livres dépassaient ce que je pouvais gérer le soir après le travail. J'aurais dû m'en réjouir. C'est exactement à ce moment-là que je me suis mis à freiner. J'ai fini par écrire ce que j'ai trouvé derrière.",
  masque: "Quand un proche me disait « fais-moi un prix, on se connaît », je cédais. Ça ressemblait à de la générosité. J'ai fini par regarder ce qu'il y avait derrière, et je l'ai écrit.",
  course: "Un dimanche, à table, mon fils m'a posé une question. J'étais assis en face de lui, et je ne l'ai pas entendue. Ce qui s'est passé ensuite, je ne l'ai jamais oublié. Je l'ai écrit.",
};
function mailExtrait(lead, r, links) {
  return mail('La suite de ton résultat', [
    frTypo(HISTOIRE[r.lien]),
    frTypo(`J'ai mis quelques pages de côté pour toi. Elles parlent de ce que ton test a montré : ${LIENS[r.lien].nom.toLowerCase()}.`),
    lien('Lis-les ce soir :', links.extrait), frTypo("Elles s'arrêtent juste avant la solution. Tu verras où."),
  ], lead, links);
}
const DEMAIN = {
  frein: 'Demain, tu vas penser à ce que tu repousses. Tu vas ouvrir le bon dossier, le bon message, la bonne page. Et une petite urgence arrivera, juste à temps pour te sauver.',
  masque: 'Demain, quelqu\'un va te demander un service. Ton cœur dira non, et ton oui sortira avant lui. Tu souriras. Et tu y penseras encore le soir.',
  course: "Demain, quelqu'un que tu aimes va te raconter sa journée. Tu diras « ah oui ? » au bon moment. Et une heure plus tard, tu ne sauras plus ce qu'il t'a dit.",
};
const PRIX = 'Le livre coûte 5 000 F, en PDF. Tu le télécharges juste après le paiement, par Wave, Orange Money, MTN ou carte :';
function mailLivre(lead, r, links) {
  if (r.ok) {
    return mail('Garder tes trois liens vivants', [
      frTypo("Il y a cinq jours, ton test a montré que tes trois liens tiennent. Beaucoup de gens les perdent sans s'en rendre compte, un jour de pression après l'autre."),
      frTypo(`J'ai écrit ${LIVRE} pour apprendre à y revenir. Les chapitres 7 et 8, sur la mission de vie et le flux, sont faits pour ceux qui veulent aller plus loin.`),
      lien(PRIX, links.book)], lead, links);
  }
  return mail('Demain, ça va recommencer', [
    frTypo(DEMAIN[r.lien]),
    frTypo(`Depuis cinq jours, tu sais ce qui se passe à ce moment-là. Le savoir aide. Pour que le geste change, il faut s'entraîner, et c'est pour ça que j'ai écrit ${LIVRE}.`),
    frTypo(`Commence par le chapitre ${LIENS[r.lien].ch} : c'est le tien. Il y a huit chapitres, et chacun se termine par un exercice à faire le jour même.`),
    lien(PRIX, links.book),
    frTypo("Dans un an, tu te souviendras peut-être de ce test. J'aimerais que tu t'en souviennes comme du jour où tu as commencé."),
  ], lead, links);
}
function mailRappel(lead, r, links) {
  return mail("Qu'est-ce qui a changé ?", [
    frTypo("Ton test date de huit jours. Une seule question : qu'est-ce qui a changé ?"),
    lien('Si tu réponds « un peu », continue. Refais le test dans un mois et compare :', links.test),
    frTypo('Si tu réponds « rien », tu es comme la plupart d\'entre nous. On comprend en une soirée, on change en répétant. Le livre sert à ça : neuf exercices, et une pratique de cinq minutes chaque matin.'),
    lien('Il est ici, à 5 000 F :', links.book), frTypo('Et si tu ne le prends pas, garde ton exercice. Il est à toi.'),
  ], lead, links);
}
// Message de l'étape n (0 à 3), ou null s'il n'y a rien à envoyer pour ce résultat.
export function mailLiens(n, lead, r, links) {
  if (r.ok) return n === 2 ? mailLivre(lead, r, links) : null;
  return [mailImage, mailExtrait, mailLivre, mailRappel][n](lead, r, links);
}
