// Test « Indice d'Alignement » : questions, calcul du profil, résultats, exercices offerts et e-mails.
// Les exercices et les mécanismes viennent du livre « Le Pouvoir d'un Esprit Aligné » (Lamine Diabaté).
// Les textes sont écrits avec des espaces simples : frTypo() pose la typographie française à l'affichage.

export const BOOK_URL = '/ebook/esprit-aligne';

// Chapitres du livre cités dans le plan de lecture.
export const CHAPTERS = {
  1: 'Les trois centres du pouvoir intérieur',
  2: 'Les forces invisibles du désalignement',
  3: "L'art de la présence consciente",
  4: 'La foi, la vibration et la manifestation',
  5: "L'esprit aligné et la richesse",
  6: "L'esprit aligné et les relations",
  7: "L'esprit aligné et la mission de vie",
  8: "L'expansion : vivre dans le flux",
  10: 'Conclusion : ta pratique au-delà de la lecture',
};

// 15 affirmations, 5 par centre. Pour chacune : ce que la personne reconnaît (name),
// le mécanisme caché tiré du livre (mech), le sujet pour le plan de lecture (topic)
// et les chapitres qui y répondent (ch, le principal en premier).
// L'ordre d'affichage est mélangé côté navigateur.
export const QUESTIONS = [
  { id: 'm1', topic: "ta voix du « plus tard »", c: 'mental', t: "Je sais quoi faire. Mais dès que je commence quelque chose qui me ferait avancer, une envie de faire autre chose arrive, et je remets à plus tard. Et plus tard devient jamais.",
    name: "Tu remets à plus tard ce qui te ferait avancer",
    mech: "C'est l'autosabotage : une partie de toi associe le changement à un danger, même quand c'est ce que tu désires, et elle invente une urgence ailleurs dès que tu approches du seuil.",
    ch: [2] },
  { id: 'm2', topic: "tes résolutions qui retombent", c: 'mental', t: "Je prends de bonnes résolutions avec beaucoup d'élan, et quelques jours plus tard, mes vieilles habitudes sont revenues.",
    name: 'Tes résolutions retombent au bout de quelques jours',
    mech: "Une résolution prise par la tête seule ne tient pas : ton cœur et ton corps n'ont rien signé. Au premier jour difficile, ils reprennent les commandes, et la vieille habitude revient. Le changement se produit dans les petits choix répétés.",
    ch: [1, 10] },
  { id: 'm3', topic: "ta foi qui n'ose pas encore agir", c: 'mental', t: "Je prie pour que ma vie change, mais j'agis comme si rien ne pouvait vraiment changer.",
    name: "Ta foi n'ose pas encore passer à l'acte",
    mech: "Ta bouche dit « ça va changer » pendant que le reste de ton être n'en est pas encore sûr. Or la foi, c'est la cohérence entre ce que tu penses, ce que tu ressens et ce que tu fais.",
    ch: [4] },
  { id: 'm4', topic: "la petite voix du « pas fait pour moi »", c: 'mental', t: "Face à ce que je veux vraiment construire, une petite voix me dit : « Ce n'est peut-être pas fait pour moi. »",
    name: "Une petite voix te dit que ce n'est pas fait pour toi",
    mech: "Cette voix parle avec ta propre voix, alors tu la crois. Pourtant, c'est le bruit de peurs anciennes, qui confond le « pas encore » avec le « jamais ».",
    ch: [7, 8] },
  { id: 'm5', topic: "ta croyance que l'argent finira par manquer", c: 'mental', t: "Je me surprends à penser que l'argent finira toujours par manquer, comme on me l'a appris.",
    name: "Tu penses que l'argent finira toujours par manquer",
    mech: "« L'argent ne tombe pas du ciel », « la vie est dure » : ces phrases te sont arrivées habillées en évidences, transmises avec amour par des gens qui les avaient reçues sans les choisir. Tu en vis les conséquences, année après année, sans voir la croyance elle-même.",
    ch: [5, 2] },
  { id: 'c1', topic: "tes oui qui voulaient dire non", c: 'coeur', t: "Je dis oui pour ne pas décevoir, puis je m'en veux de ne pas avoir dit non.",
    name: 'Tu dis oui quand tout en toi voulait dire non',
    mech: "Derrière ce oui, il y a souvent la peur du conflit et le besoin d'être apprécié. Chaque oui de trop te coûte un peu d'énergie, et un peu du respect que tu te dois.",
    ch: [6] },
  { id: 'c2', topic: "les déceptions qui se répètent", c: 'coeur', t: "Je revis les mêmes déceptions avec des personnes différentes, comme si l'histoire se répétait.",
    name: 'Les mêmes déceptions reviennent avec d\'autres visages',
    mech: "Les personnes qui entrent dans ta vie arrivent à l'intersection de ce que tu portes. Tant qu'une blessure n'est pas regardée en face, elle rejoue la même scène avec d'autres acteurs.",
    ch: [6] },
  { id: 'c3', topic: "le besoin de prouver ta valeur", c: 'coeur', t: "J'ai l'impression de devoir prouver ma valeur pour mériter l'amour ou le respect.",
    name: 'Tu crois devoir prouver ta valeur pour être aimé',
    mech: "C'est l'amour qu'on apprend quand l'affection était conditionnelle : être aimé dépendait de ce qu'on faisait plutôt que de ce qu'on était. Cet amour-là s'épuise à être ce que l'autre voudrait.",
    ch: [6] },
  { id: 'c4', topic: "ta gêne à demander ce que tu vaux", c: 'coeur', t: "Annoncer mon prix ou demander ce que je vaux me met mal à l'aise, alors je cède ou je baisse.",
    name: 'Tu as du mal à demander ce que tu vaux',
    mech: "Derrière la gêne se cache souvent une vieille croyance : demander davantage, ce serait passer pour quelqu'un qui se croit supérieur. Ta valeur finit alors par dépendre de l'approbation des autres.",
    ch: [5] },
  { id: 'c5', topic: "l'argent qui repart dès qu'il arrive", c: 'coeur', t: "Quand je gagne un peu plus que d'habitude, l'argent repart presque aussitôt : une dépense, un imprévu, quelqu'un qui en a besoin.",
    name: "L'argent repart dès qu'il arrive",
    mech: "Tu avances jusqu'à un certain seuil, toujours le même, puis tu recules : c'est le même frein qui s'active au même endroit. Une partie de toi ne se sent pas encore digne de recevoir, alors elle laisse partir ce qui arrive.",
    ch: [5, 2] },
  { id: 'k1', topic: "la lourdeur au moment d'agir", c: 'corps', t: "Au moment d'agir, une lourdeur ou une fatigue soudaine me tombe dessus, alors que j'étais motivé quelques minutes avant.",
    name: "Une lourdeur te tombe dessus au moment d'agir",
    mech: "Ton corps exécute l'ordre de prudence que lui envoie la partie de toi qui a peur. La force brute ne ferait qu'augmenter la résistance : il faut la rassurer, pas à pas, jusqu'à ce que le seuil recule.",
    ch: [2] },
  { id: 'k2', topic: "ta course sans fin", c: 'corps', t: "Je cours sans arrêt, et même quand j'obtiens quelque chose, je n'arrive pas à en profiter : je pense déjà à la suite.",
    name: "Tu cours sans jamais profiter de ce que tu obtiens",
    mech: "C'est la posture du chasseur : il attrape, mais il ne se repose jamais, parce qu'il court déjà après la proie suivante. L'abondance est dans la direction du regard.",
    ch: [5] },
  { id: 'k3', topic: "ton esprit ailleurs quand tu es avec les tiens", c: 'corps', t: "Je suis assis avec ceux que j'aime, mais mon esprit est ailleurs, et je m'en rends compte trop tard.",
    name: 'Ton esprit est ailleurs quand tu es avec les tiens',
    mech: "Tu es là sans être là. Et pendant que ton esprit court devant, les moments qui comptent passent sans que tu les habites.",
    ch: [3] },
  { id: 'k4', topic: "tes tensions dans le corps", c: 'corps', t: "Je porte des tensions dans le corps sans jamais me demander ce qu'elles essaient de me dire.",
    name: 'Tes tensions parlent et personne ne les écoute',
    mech: "Le corps signale ce que la tête refuse d'entendre. Une épaule crispée ou une gorge serrée est une information à écouter.",
    ch: [1] },
  { id: 'k5', topic: "ton réflexe du téléphone", c: 'corps', t: "Même seul et au calme, j'ai du mal à rester quelques minutes sans prendre mon téléphone.",
    name: "Tu n'arrives plus à rester sans ton téléphone",
    mech: "Un esprit constamment sollicité n'a jamais l'espace de se déposer, ni d'entendre l'essentiel.",
    ch: [3, 2] },
];
export const SCALE = ['Jamais', 'Parfois', 'Souvent', 'Toujours'];
export const CENTRES = { mental: 'Mental', coeur: 'Cœur', corps: 'Corps' };
const MAX = 15; // 5 affirmations de 0 à 3 par centre

// Profil : le centre au score le plus haut ; mixte si les deux premiers sont presque égaux ;
// aligné si toutes les réponses restent basses.
export function scoreAnswers(answers) {
  const s = { mental: 0, coeur: 0, corps: 0 };
  for (const q of QUESTIONS) {
    const v = answers[q.id];
    if (!Number.isInteger(v) || v < 0 || v > 3) return null;
    s[q.c] += v;
  }
  const order = Object.keys(s).sort((a, b) => s[b] - s[a]);
  const [a, b] = order;
  let profile;
  if (s[a] <= 5) profile = 'aligne';
  else if (s[a] - s[b] <= 1) profile = 'mixte';
  else profile = a;
  return { scores: s, profile, top: [a, b], max: MAX };
}

// Exercices offerts : texte intégral du livre, découpé en blocs (p : paragraphe, h : intertitre, q : citation, l : point de liste).
export const EXERCISES = {
  accord: {
    title: "L'accord intérieur",
    chapter: "Chapitre 1",
    blocks: [
      ["p", "Aujourd'hui même, trouve cinq minutes de silence complet."],
      ["p", "Assieds-toi, pose tes deux mains à plat sur tes genoux et ferme les yeux."],
      ["p", "Prends trois grandes respirations lentes et complètes : inspire par le nez jusqu'à ce que ton ventre se soulève, puis expire par la bouche jusqu'à ce qu'il n'y ait plus rien à expirer."],
      ["p", "Puis pose-toi ces trois questions, une par une, et accueille la première réponse vraie qui vient."],
      ["l", "**Mental** : quelle est la pensée qui tourne en boucle dans ma tête en ce moment ? Depuis combien de temps est-elle là ? Est-ce qu'elle m'aide à avancer, ou est-ce qu'elle me retient là où je suis ?"],
      ["l", "**Cœur** : si j'enlève la réponse que je suis censé donner, qu'est-ce que je ressens vraiment, là, dans ma poitrine ?"],
      ["l", "**Corps** : où est la tension dans mon corps en ce moment précis ? Dans les épaules, la gorge, le bas du dos, le ventre ? Cette tension essaie de me dire quelque chose : quoi ?"],
      ["p", "Note ce que tu trouves, simplement pour le voir."],
      ["p", "Car on ne peut pas aligner ce qu'on n'a pas encore reconnu. Et ce qu'on reconnaît clairement commence déjà à se transformer."],
      ["p", "Ce simple regard est déjà le premier acte de ta symphonie intérieure."],
    ],
  },
  ombres: {
    title: "L'inventaire des ombres",
    chapter: "Chapitre 2",
    blocks: [
      ["p", "Cet exercice n'a qu'une règle : l'honnêteté totale, la version vraie plutôt que la version polie."],
      ["p", "Munis-toi d'un carnet et d'un stylo, accorde-toi vingt minutes de silence complet, puis réponds à ces questions sans te censurer :"],
      ["l", "Complète cette phrase : « Dans ma famille, on m'a appris que pour réussir, il fallait… » Puis demande-toi : est-ce que je choisis vraiment de croire ça aujourd'hui, ou est-ce que je l'ai hérité sans jamais l'examiner ?"],
      ["l", "Pense à un projet, une ambition, un désir que tu repousses depuis longtemps. Qu'est-ce qui se passerait de si terrible si tu allais jusqu'au bout ? Nomme la peur précisément."],
      ["l", "Quand as-tu ri aux éclats pour la dernière fois, d'un vrai rire ? Quand as-tu chanté, dansé, couru, ou fait quelque chose uniquement parce que ça te faisait du bien ? Si tu dois chercher longtemps, c'est un signal."],
      ["l", "Choisis la croyance ou la peur qui t'a le plus frappé, puis un seul petit acte qui la contredit, à poser cette semaine : annoncer ton prix sans t'excuser, rendre le dossier, envoyer le message que tu repousses. Avant d'agir, écris ce que ta peur prédit. Après, écris ce qui s'est vraiment passé. Compare les deux."],
      ["l", "Prépare le moment où tu vas bloquer. Écris une phrase qui commence par « Si » et qui se termine par un geste précis, puis lis-la à voix haute chaque matin jusqu'au jour venu. Par exemple : « Si j'ai envie de remettre cet appel à demain, alors je compose le numéro avant de m'asseoir. »"],
      ["p", "Pour les trois premières questions, contente-toi de nommer ce que tu trouves : ce que tu peux nommer, tu peux le traverser. Avec les deux dernières, chaque démenti de ta peur creuse un peu plus le nouveau chemin."],
    ],
  },
  presence: {
    title: "Cinq minutes de vraie présence",
    chapter: "Chapitre 3",
    blocks: [
      ["p", "Cinq minutes par jour font plus, avec le temps, qu'une séance isolée de deux heures. Ici, seule la régularité compte."],
      ["h", "L'espace"],
      ["p", "Trouve un endroit où tu ne seras pas interrompu. Assieds-toi, dos droit, sans rigidité. Pose tes mains sur tes genoux, paumes ouvertes vers le ciel. Une main fermée retient, une main ouverte reçoit."],
      ["h", "La respiration"],
      ["p", "Inspire lentement par le nez en comptant jusqu'à quatre, en laissant le ventre se soulever avant la poitrine, retiens une seconde, puis expire par la bouche en comptant jusqu'à huit, jusqu'au bout du souffle. Fais-le trois fois, puis laisse ta respiration trouver son propre rythme."],
      ["h", "L'observation"],
      ["p", "Quand une pensée arrive, et elle arrivera, ne la combats pas et ne la poursuis pas. Vois-la comme un nuage qui traverse le ciel de ton esprit, laisse-la passer, puis reviens à ta respiration, comme on revient chez soi après une courte promenade."],
      ["p", "Chaque retour est une victoire."],
      ["h", "La question finale"],
      ["p", "Trente secondes avant d'ouvrir les yeux, pose-toi cette question depuis le calme que tu viens de créer, depuis ta poitrine plutôt que depuis ta tête :"],
      ["q", "« Si je ne devais faire qu'une seule chose aujourd'hui qui soit vraiment alignée avec qui je suis et ce que je construis, quelle serait-elle ? »"],
      ["p", "Laisse la réponse venir d'elle-même. Une part de toi la connaît depuis longtemps ; c'est le silence qui te manquait pour l'entendre."],
      ["p", "Puis ouvre les yeux et fais cette chose aujourd'hui."],
      ["p", "C'est dans l'acte qui suit que la présence se prouve : dans la façon dont tu portes ce calme dans ton premier geste, ta première conversation, ta première décision."],
    ],
  },
  non: {
    title: "Le premier vrai non",
    chapter: "Chapitre 6",
    blocks: [
      ["p", "Garde les conversations difficiles pour plus tard : on s'entraîne avec des poids légers. Et si refuser quelque chose à quelqu'un te met en danger, cherche d'abord un abri et une personne de confiance."],
      ["p", "Il te faut une semaine, un carnet et une demande sans grand enjeu."],
      ["l", "**Choisis la demande.** Dans les jours qui viennent, on va te demander un service, un peu de ton temps, une sortie dont tu n'as pas envie. Repère la première demande à laquelle tu allais répondre oui par réflexe."],
      ["l", "**Prépare ta phrase.** Courte, chaleureuse, sans longue explication : « Merci d'avoir pensé à moi. Cette fois, je ne peux pas. » Plus tu te justifies, plus tu ouvres la négociation."],
      ["l", "**Note la prédiction.** Que dit ta peur ? « Il va se fâcher. » « Elle ne m'appellera plus. » Écris-le, avec une note de zéro à dix pour dire à quel point tu y crois."],
      ["l", "**Dis ta phrase, puis tais-toi.** Le silence qui suit va te sembler long. Respire et laisse-le passer, sans ajouter : « Mais bon, si vraiment tu insistes… »"],
      ["l", "**Reviens à ton carnet le lendemain.** Que s'est-il passé ? Compare avec la prédiction. Note aussi ce que ton corps a senti dans l'heure qui a suivi : de la culpabilité sans doute et, en dessous, un peu d'air."],
      ["p", "La culpabilité des premiers jours est normale : le masque tire encore sur ses élastiques. Elle s'use à chaque essai. La semaine suivante, choisis une demande un peu plus lourde."],
      ["q", "« Chaque vrai non rend sa valeur à tous tes oui. »"],
    ],
  },
  miroir: {
    title: "Le miroir honnête",
    chapter: "Chapitre 6",
    blocks: [
      ["p", "Cet exercice ne fonctionne que si tu refuses de te donner le beau rôle. Il concerne les relations difficiles du quotidien : si quelqu'un te menace ou te fait du mal, mets-toi d'abord en sécurité, l'exercice viendra après."],
      ["h", "Version immédiate (3 minutes)"],
      ["p", "Pense à une personne qui t'irrite en ce moment. Pose-toi cette seule question : « Est-ce que ce qui me dérange chez elle existe, sous une forme différente, en moi ? » Cherche la réponse la plus honnête."],
      ["h", "Version approfondie (20 minutes)"],
      ["p", "**Choisir le miroir.** Pense à une personne qui t'irrite, te blesse ou te pose problème en ce moment. Note précisément ce qui te dérange chez elle : quel comportement, quelle attitude ?"],
      ["p", "**Regarder le reflet.** Pose-toi ces questions sans te défendre :"],
      ["l", "« Est-ce que ce comportement existe, sous une forme différente, en moi ? »"],
      ["l", "« Est-ce qu'il touche une blessure ancienne (un abandon, une trahison, un manque de reconnaissance) qui n'a rien à voir avec cette personne ? »"],
      ["l", "« Qu'est-ce que cette irritation me dit sur ce dont j'ai encore besoin pour grandir ? »"],
      ["p", "**L'acte de libération.** Ferme les yeux et respire profondément. Visualise cette personne devant toi telle qu'elle est : un être humain imparfait, portant ses propres blessures, faisant de son mieux avec ce qu'elle a. Depuis cet endroit, pour toi-même, prononce intérieurement ces mots :"],
      ["q", "« Je reconnais ce que cette relation m'a révélé. Je choisis de libérer ce que je portais. Je reprends mon énergie. Je reprends mon pouvoir. »"],
      ["p", "Puis ouvre les yeux."],
    ],
  },
  finance: {
    title: "Le miroir financier",
    chapter: "Chapitre 5",
    blocks: [
      ["h", "Première partie : le diagnostic"],
      ["p", "Réponds honnêtement à ces questions, sans te juger. Prends le temps qu'il faut."],
      ["l", "« Dans ma famille, l'argent était associé à quoi ? À la dignité ? À la honte ? À la lutte ? À la peur ? À la liberté ? »"],
      ["l", "« Quand je parle de mes prix ou de mes tarifs, qu'est-ce que je ressens dans mon corps ? De la confiance ? De la gêne ? De la peur du jugement ? »"],
      ["l", "« La dernière fois qu'une belle opportunité financière s'est présentée, qu'est-ce qui s'est passé en moi ? Ai-je sauté dessus, ou ai-je trouvé des raisons de douter ? »"],
      ["l", "« Est-ce que je reçois facilement les compliments, l'argent, l'aide, la reconnaissance, ou est-ce qu'une part de moi minimise, refuse ou se sent immédiatement redevable ? »"],
      ["h", "Deuxième partie : la réécriture"],
      ["p", "Pour chaque croyance que tu as identifiée, écris la phrase opposée. Écris-la comme une vérité que tu choisis de porter à partir d'aujourd'hui."],
      ["p", "Par exemple : si tu as identifié « je ne mérite pas de demander plus », écris quelque chose comme « ma valeur ne dépend pas de l'approbation des autres, parce que… », et complète avec ce qui est vrai pour toi. C'est dans ce « parce que » que la nouvelle croyance prend racine."],
      ["h", "Troisième partie : l'acte"],
      ["p", "Identifie une décision financière que tu repousses depuis trop longtemps. Elle ressemble peut-être à l'une de celles-ci : augmenter tes tarifs ou ton prix de vente ; lancer un produit ou un service que tu as préparé mais jamais encore proposé ; demander une augmentation que tu sais mériter ; investir dans une formation ou un outil qui changerait la qualité de ton travail ; refuser une mission sous-payée parce qu'elle ne correspond plus à ce que tu vaux."],
      ["p", "Tu sais laquelle c'est pour toi. Tu la reconnais au léger malaise qu'elle crée quand tu la lis."],
      ["p", "Prends cette décision aujourd'hui."],
    ],
  },
};

// Résultats. « mixte » reçoit les noms des deux centres en tête.
export const PROFILES = {
  mental: {
    title: 'Ton mental tient le volant',
    text: [
      "Ta tête sait. Elle sait ce qu'il faudrait changer, elle prend même les bonnes résolutions. Mais au moment de passer à l'acte, une autre partie de toi freine : une envie de faire autre chose, un « plus tard », une petite voix qui doute. Derrière ce frein, il y a des croyances que tu n'as jamais choisies, héritées de ta famille ou d'une vieille déception, qui protègent ce que tu connais déjà.",
      "Ce que ça produit : des projets qui restent dans ta tête, un nouveau départ chaque lundi, et cette fatigue particulière de celui qui sait beaucoup et avance peu.",
    ],
    exercise: 'ombres',
  },
  coeur: {
    title: 'Ton cœur porte ce que tu ne dis pas',
    text: [
      "Tu donnes beaucoup. Tu fais attention aux autres, tu évites de décevoir, tu gardes pour toi ce qui pourrait déranger. De l'extérieur, tout va bien. À l'intérieur, il y a des oui qui étaient des non, des déceptions qui se répètent, et ce besoin discret de prouver ta valeur pour mériter ta place.",
      "Ce que ça produit : une fatigue que personne ne voit, des relations où tu reçois moins que tu ne donnes, et souvent un rapport difficile à l'argent : tu n'oses pas demander ce que tu vaux, et ce qui arrive repart vite, comme si une partie de toi ne se sentait pas le droit de le garder.",
    ],
    exercise: 'miroir',
  },
  corps: {
    title: "Ton corps parle, et tu ne l'écoutes pas",
    text: [
      "Tu avances vite. Ton agenda est plein, ton téléphone jamais loin, et ton corps suit comme il peut. Il te prévient pourtant : une épaule qui se crispe, une fatigue qui ne part plus, une lourdeur qui tombe au moment précis où tu allais agir. Et quand tu es enfin avec ceux que tu aimes, ton esprit est encore ailleurs.",
      "Ce que ça produit : des journées pleines dont il ne reste rien, des victoires dont tu ne profites pas, et une énergie qui s'épuise avant d'arriver à ce qui compte vraiment.",
    ],
    exercise: 'presence',
    note: "Si une douleur ou une fatigue dure, parles-en aussi à un professionnel de santé.",
  },
  mixte: {
    title: 'Deux centres tirent en même temps',
    text: [
      "Chez toi, deux centres sont en désaccord presque à égalité : {A} et {B}. C'est le signe que le tiraillement ne vient pas d'un seul endroit. Ce que tu penses et ce que tu ressens, ou ce que tu ressens et ce que tu fais, ne vont pas dans la même direction.",
      "Ce que ça produit : l'impression d'avancer avec le frein à main serré. Assez pour bouger, jamais assez pour aller où tu veux, et une énergie qui part dans la résistance plutôt que dans le mouvement.",
    ],
    exercise: 'accord',
  },
  aligne: {
    title: 'Tes trois centres se parlent',
    text: [
      "Bonne nouvelle : tes réponses montrent peu de désaccord entre ce que tu penses, ce que tu ressens et ce que tu fais. Tu sais revenir à ton centre, et ça se voit.",
      "Garde simplement en tête que l'alignement est un retour qu'on pratique. Les jours de pression, c'est la pratique qui fait la différence.",
    ],
    exercise: 'accord',
    further: "Les chapitres 7 et 8, sur la mission de vie et le flux, sont écrits pour ceux qui sont déjà centrés et veulent aller plus loin.",
  },
};

// Analyse personnelle : ce que la personne a reconnu (Souvent ou Toujours), le mécanisme
// derrière chaque réponse, et les chapitres qui y répondent, regroupés en plan de lecture.
export function profileView(p, top, answers) {
  const P = PROFILES[p];
  const fill = (s) => s.replace('{A}', CENTRES[top[0]].toLowerCase()).replace('{B}', CENTRES[top[1]].toLowerCase());
  const strong = QUESTIONS.filter((q) => (answers[q.id] || 0) >= 2)
    .sort((a, b) => answers[b.id] - answers[a.id]);
  const recognized = strong.slice(0, 6).map((q) => ({ id: q.id, name: q.name, mech: q.mech, always: answers[q.id] === 3 }));
  const byCh = {};
  // Chaque réponse forte renvoie à son chapitre principal.
  strong.forEach((q) => { const n = q.ch[0]; (byCh[n] = byCh[n] || []).push(q.topic); });
  const plan = Object.keys(byCh).map(Number).sort((a, b) => a - b)
    .map((n) => ({ ch: n === 10 ? 'Conclusion' : 'Chapitre ' + n, title: n === 10 ? 'Ta pratique au-delà de la lecture' : CHAPTERS[n], items: byCh[n] }));
  // Exercice : le miroir financier quand l'argent pèse plus que les relations dans les réponses du cœur.
  let exercise = P.exercise;
  if ((p === 'coeur' || (p === 'mixte' && top.includes('coeur'))) && (answers.c4 || 0) + (answers.c5 || 0) >= ((answers.c1 || 0) + (answers.c2 || 0) + (answers.c3 || 0)) * 2 / 3) exercise = 'finance';
  return {
    key: p, title: P.title, text: P.text.map(fill), note: P.note || '',
    recognized, plan, further: P.further || '',
    exercise: EXERCISES[exercise],
  };
}

// Typographie française : apostrophe courbe, espaces insécables avant : ; ? ! et dans les guillemets.
export function frTypo(s) {
  return String(s)
    .replace(/'/g, '’')
    .replace(/\s*([;!?])/g, ' $1')
    .replace(/\s+:(?=\s|$)/g, ' :')
    .replace(/«\s*/g, '« ')
    .replace(/\s*»/g, ' »');
}

function exerciseText(ex) {
  return ex.blocks.map(([k, t]) => {
    const s = frTypo(t.replace(/\*\*/g, ''));
    if (k === 'h') return s.toUpperCase();
    if (k === 'l') return '- ' + s;
    return s;
  }).join('\n\n');
}
function planText(view) {
  if (!view.plan.length) return frTypo(view.further);
  return view.plan.map((x) => frTypo(`${x.ch}, ${x.title} : ${x.items.join(', ')}.`)).join('\n');
}

// ───────────── E-mails ─────────────
// J0 : résultat, analyse et exercice. J1 : une image du livre (mailJ2). J3 : la proposition du livre (mailJ5).
export function mailJ0(lead, view, links) {
  const body = [
    `Bonjour ${lead.prenom},`,
    frTypo(`Voici le résultat de ton test d'alignement : ${view.title}.`),
    ...view.text.map(frTypo),
    view.recognized.length ? frTypo('Ce que tu as reconnu toi-même, et ce qui se passe vraiment :') : '',
    ...view.recognized.map((r) => frTypo(`- ${r.name}. ${r.mech}`)),
    frTypo(`Comme promis, voici ton exercice, tiré du livre (${view.exercise.chapter}) : ${view.exercise.title}.`),
    exerciseText(view.exercise),
    frTypo("Fais-le aujourd'hui. C'est là que tout commence."),
    view.note ? frTypo(view.note) : '',
    frTypo(view.plan.length ? 'Ton plan de lecture dans Le Pouvoir d\'un Esprit Aligné :' : 'Pour aller plus loin :'),
    planText(view),
    frTypo('Le livre est ici :') + ' ' + links.book,
    'Lamine Diabaté',
    frTypo('Pour ne plus recevoir mes e-mails :') + ' ' + links.stop,
  ].filter(Boolean);
  return { subject: frTypo(`Ton résultat : ${view.title}`), text: body.join('\n\n') };
}

export function mailJ2(lead, view, links) {
  const first = view.recognized[0];
  const body = [
    `Bonjour ${lead.prenom},`,
    frTypo("Je veux te montrer une image. C'est celle qui ouvre le premier chapitre de mon livre."),
    frTypo("Imagine un homme assis dans une voiture puissante, moteur de course, carburant plein, route dégagée devant lui. Mais il conduit avec le frein à main à moitié serré, juste assez pour que la voiture avance quand même, lentement, difficilement, en brûlant deux fois plus d'énergie qu'il ne devrait. Il appuie plus fort sur l'accélérateur, la voiture résiste. Il appuie encore, elle résiste encore. Et lui, il se dit que la vie est dure, que la route est longue, que peut-être il n'est pas fait pour aller vite."),
    frTypo("Il n'a jamais pensé à regarder le frein à main."),
    frTypo("Cette image, c'est la vie de la plupart d'entre nous. Nous avons la puissance et la volonté, et pourtant nous avançons avec quelque chose de serré en nous, que nous n'avons jamais appris à voir et qui consume chaque jour une force considérable."),
    first
      ? frTypo(`Dans ton test, tu as reconnu ceci : ${first.name.charAt(0).toLowerCase() + first.name.slice(1)}. C'est peut-être ton frein à main en ce moment. As-tu fait l'exercice que je t'ai envoyé ? Si ce n'est pas encore fait, ce soir suffit. Quelques minutes, un carnet, et de l'honnêteté.`)
      : frTypo("Ton test montre que ton frein à main est plutôt desserré en ce moment. Garde le réflexe de vérifier, surtout les jours de pression : c'est à ça que sert l'exercice que je t'ai envoyé."),
    frTypo("Une question, et j'aimerais vraiment ta réponse : la dernière fois que tu t'es fixé des objectifs, tu les as tenus ? Réponds-moi en un mot sur WhatsApp, je te lis personnellement :") + ' ' + links.wa,
    frTypo('Le livre complet est ici, si tu veux aller plus loin :') + ' ' + links.book,
    'Lamine Diabaté',
    frTypo('Pour ne plus recevoir mes e-mails :') + ' ' + links.stop,
  ];
  return { subject: 'Le frein à main', text: body.join('\n\n') };
}

export function mailJ5(lead, view, links) {
  const body = [
    `Bonjour ${lead.prenom},`,
    frTypo("Il y a quelques jours, tu as fait le test d'alignement. Je t'écris une dernière fois pour te parler du livre d'où viennent ce test et ton exercice : Le Pouvoir d'un Esprit Aligné."),
    frTypo("Je l'ai écrit pour une raison simple : on peut savoir exactement ce qu'il faut faire, et ne pas le faire. La raison : la tête, le cœur et le corps tirent dans trois directions différentes. Le livre t'aide à les remettre d'accord, un centre après l'autre."),
    frTypo("Ce que tu y trouves : huit chapitres, chacun suivi d'un exercice à faire le jour même, comme celui que tu as reçu. Mes histoires vraies, aussi : l'embouteillage du jeudi, la question de mon fils restée sans réponse au déjeuner du dimanche, le prix de mes livres que je n'osais pas annoncer."),
    view.plan.length ? frTypo("D'après tes réponses, voici par où commencer :") : '',
    view.plan.length ? planText(view) : '',
    frTypo('Il coûte 5 000 F, en PDF, et tu le télécharges juste après le paiement (Wave, Orange Money, MTN ou carte) :') + ' ' + links.book,
    frTypo("Si ce n'est pas le moment, garde simplement ton exercice. Il t'appartient, et il fera son travail."),
    'Lamine Diabaté',
    frTypo('Pour ne plus recevoir mes e-mails :') + ' ' + links.stop,
  ].filter(Boolean);
  return { subject: frTypo(`${lead.prenom}, la suite de ton test`), text: body.join('\n\n') };
}
