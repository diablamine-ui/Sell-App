// Test « Quel est ton piège à table ? » : questions, pièges, e-mails.
// Chaque conseil reprend ce qu'enseigne Mon guide minceur (pages citées entre parenthèses dans les commentaires).

export const PG_SLUG = 'mon-guide-minceur';
export const PG_BOOK = '/ebook/mon-guide-minceur';
export const PG_SHORT = 'dilamboutique.com/minceur';

const N = '\u00a0'; // espace insécable

// Typographie française : espace insécable avant ; : ! ? et à l'intérieur des guillemets, apostrophe courbe.
export function fr(s) {
  return String(s)
    .replace(/'/g, '’')
    .replace(/[ \u00a0]*([;!?])/g, N + '$1')
    .replace(/[ \u00a0]+:(?=\s|$)/g, N + ':')
    .replace(/«[ \u00a0]*/g, '«' + N)
    .replace(/[ \u00a0]*»/g, N + '»')
    .replace(/(\d) (\d{3})\b/g, '$1' + N + '$2')
    .replace(/(\d) (F|h)\b/g, '$1' + N + '$2');
}

// p : le piège que la réponse désigne. A grignotage, B grosses parts, C repas sautés, D sucre bu.
export const PG_QUESTIONS = [
  { id: 'matin', t: 'Le matin, avant de commencer ta journée :', o: [
    ['Je ne mange rien, je n\'ai pas le temps', 'C'],
    ['Pain et café ou thé bien sucré', 'D'],
    ['Un plat copieux, je prends des forces', 'B'],
    ['J\'achète un beignet ou un pain en route', 'A'],
  ] },
  { id: 'midi', t: 'À midi, ton assiette ressemble plutôt à :', o: [
    ['Bien remplie, souvent jusqu\'au bord', 'B'],
    ['Je mange peu, ou pas du tout', 'C'],
    ['Une assiette normale, avec un jus ou un soda', 'D'],
    ['Une assiette normale, puis un petit quelque chose après', 'A'],
  ] },
  { id: 'aprem', t: 'Entre 16 h et 19 h :', o: [
    ['Beignets, biscuits, arachides, ce qui passe', 'A'],
    ['J\'ai une faim de loup', 'C'],
    ['Un jus, un soda ou un bissap bien sucré', 'D'],
    ['Rien, je garde ma faim pour le dîner', 'B'],
  ] },
  { id: 'soir', t: 'Le soir :', o: [
    ['Je mange beaucoup, j\'ai faim de toute la journée', 'C'],
    ['Je me ressers souvent', 'B'],
    ['Je continue de grignoter devant la télé', 'A'],
    ['Je termine par un dessert ou une boisson sucrée', 'D'],
  ] },
  { id: 'casse', t: 'La dernière fois que tu as voulu maigrir, qu\'est-ce qui t\'a fait lâcher ?', o: [
    ['La faim, je n\'arrivais pas à tenir', 'C'],
    ['Les envies de grignoter', 'A'],
    ['Les repas en famille, je me resservais', 'B'],
    ['Je n\'arrivais pas à lâcher mes boissons sucrées', 'D'],
    ['Je n\'ai jamais vraiment essayé', ''],
  ] },
  { id: 'envie', t: 'Ce que tu veux le plus :', goal: true, o: [
    ['Remettre mes habits sans gêne', 'habits'],
    ['Manger en paix aux repas de famille', 'famille'],
    ['Avoir plus d\'énergie dans la journée', 'energie'],
    ['Arrêter de dépenser dans les produits minceur', 'argent'],
  ] },
];

const GOALS = {
  habits: 'remettre tes habits sans gêne',
  famille: 'manger en paix aux repas de famille',
  energie: 'avoir plus d\'énergie dans la journée',
  argent: 'arrêter de dépenser dans les produits minceur',
};

export const PIEGES = {
  // p. 10 « La main va toute seule », p. 28 « L'horloge de ta journée »
  A: {
    nom: 'Les petites bouchées',
    texte: [
      'Aux repas, tu manges plutôt correctement. Ce qui pèse, ce sont les bouchées entre deux : un beignet en passant, des arachides au bureau, deux cuillères en cuisinant, le fond de la marmite.',
      'Ces bouchées ne se comptent jamais. Mises ensemble, elles font souvent un quatrième repas. Et tant que tu manges un peu toutes les heures, ton corps n\'a jamais besoin de puiser dans ses réserves.',
    ],
    conseils: [
      'Donne-toi des heures fixes : un petit déjeuner, le grand repas à midi, un repas léger le soir. Quand tu sais que le prochain repas arrive, la main reste tranquille.',
      'Si tu as faim vers 16 h, prends une vraie collation au lieu de picorer : un fruit, un yaourt nature, ou ce qui tient dans le creux de ta main en arachides.',
    ],
    page: '« L\'horloge de ta journée », page 28. Tu y trouves les heures des repas et la collation de 16 h, pour que la main reste tranquille entre deux.',
  },
  // p. 24 « Ton assiette en trois parts », p. 25 « Ta main est ta balance », p. 11 « Le repas qui dépasse »
  B: {
    nom: 'La part trop grande',
    texte: [
      'Tu manges nos plats, et tu peux les garder. Ce qui joue contre toi, c\'est la quantité : le tas de riz qui remplit l\'assiette, la louche de sauce où l\'huile flotte, et le deuxième service.',
      'Une fois, cela se rattrape. Tous les jours, cela finit par se voir sur le ventre. Le corps range tout ce qu\'il ne dépense pas.',
    ],
    conseils: [
      'Sers les légumes en premier : la moitié de l\'assiette. La place qui reste décide du reste.',
      'Prends ta main comme balance : un poing de riz, d\'attiéké ou de foutou le soir, un poing et demi à midi, et un morceau de poisson large et épais comme ta paume.',
    ],
    page: '« Ta main est ta balance », page 25. Tu y trouves la part de chaque aliment mesurée avec ta main, à midi et le soir.',
  },
  // p. 28-29 « L'horloge de ta journée », « Pourquoi maintenant et pas plus tard »
  C: {
    nom: 'La faim qui revient le soir',
    texte: [
      'Tu tiens la journée avec peu de chose, parfois rien jusqu\'à l\'après-midi. Puis la faim arrive d\'un coup, et tu manges en une fois ce que tu n\'as pas mangé de la journée, souvent tard le soir.',
      'Avec une faim de loup, on se sert deux fois. Sauter un repas déplace la faim vers le moment où tu résistes le moins.',
    ],
    conseils: [
      'Mange le matin, même simplement : un œuf, des sardines, des haricots ou des arachides, avec un peu de féculent. Si tu n\'as pas faim au réveil, mange vers 9 ou 10 h, mais évite le beignet acheté en route.',
      'Fais de midi ton plus gros repas, et garde un repas léger le soir, au moins deux heures avant de dormir.',
    ],
    page: '« L\'horloge de ta journée », page 28. Tu y trouves quoi manger à quelle heure, et que faire si tu rentres tard ou si tu travailles la nuit.',
  },
  // p. 13 « Le sucre se boit », p. 31 « L'huile, le sel, les boissons »
  D: {
    nom: 'Le sucre qui se boit',
    texte: [
      'Ce que tu bois compte autant que ce que tu manges. Une petite bouteille de soda contient environ sept morceaux de sucre. Un bissap ou un gnamankoudji bien sucré en contient souvent autant.',
      'Le problème, c\'est qu\'une boisson ne cale pas : tu bois l\'équivalent d\'un petit repas, et tu as encore faim.',
    ],
    conseils: [
      'Mets de l\'eau à table, à la place du jus ou du soda. L\'eau n\'apporte aucune énergie, et elle ne fait pas grossir.',
      'Pour le café, le thé ou le bissap, baisse d\'une cuillère de sucre par semaine. En un mois, la langue s\'habitue, et l\'ancien café te paraîtra trop sucré.',
    ],
    page: '« L\'huile, le sel, les boissons », page 31. Tu y trouves ce que tu peux boire, et comment réduire le sucre sans te priver.',
  },
};
const ORDER = ['C', 'B', 'A', 'D'];

// Le piège qui revient le plus. Égalité : celui qui a fait lâcher la dernière fois, puis celui du soir.
export function scorePiege(answers) {
  const n = { A: 0, B: 0, C: 0, D: 0 };
  let goal = '';
  for (const q of PG_QUESTIONS) {
    const i = answers[q.id];
    if (!Number.isInteger(i) || i < 0 || i >= q.o.length) return null;
    const v = q.o[i][1];
    if (q.goal) goal = v;
    else if (v) n[v]++;
  }
  const pick = (k) => { const i = answers[k]; return PG_QUESTIONS.find((q) => q.id === k).o[i][1]; };
  const max = Math.max(...Object.values(n));
  let tied = ORDER.filter((k) => n[k] === max);
  for (const k of ['casse', 'soir']) {
    if (tied.length > 1 && tied.includes(pick(k))) tied = [pick(k)];
  }
  const piege = tied[0];
  const rest = ORDER.filter((k) => k !== piege && n[k] >= 2).sort((a, b) => n[b] - n[a]);
  return { piege, second: rest[0] || '', goal, n };
}

export function piegeView(r) {
  const p = PIEGES[r.piege];
  return {
    key: r.piege, nom: fr(p.nom), texte: p.texte.map(fr), conseils: p.conseils.map(fr), page: fr(p.page),
    second: r.second ? fr(PIEGES[r.second].nom) : '',
  };
}

export function piegeQuestions() {
  return PG_QUESTIONS.map((q) => ({ id: q.id, t: fr(q.t), o: q.o.map((x) => fr(x[0])) }));
}

const low = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const SIGN = 'Lamine Diabaté';
const stopLine = (links) => fr('Pour ne plus recevoir ces e-mails : ') + links.stop;

// Tout de suite : le résultat, les deux gestes, le guide.
export function pgMail0(lead, r, links) {
  const p = PIEGES[r.piege];
  const body = [
    `Bonjour ${lead.prenom},`,
    fr(`Voici le résultat de ton test : ton piège à table, c'est « ${low(p.nom)} ».`),
    ...p.texte.map(fr),
    fr('Deux choses à essayer dès cette semaine :'),
    fr('1. ' + p.conseils[0]) + '\n' + fr('2. ' + p.conseils[1]),
    r.second ? fr(`Ton test montre aussi un deuxième piège, « ${low(PIEGES[r.second].nom)} ». Commence par le premier : un seul changement à la fois tient mieux que tout à la fois.`) : '',
    fr('Ces deux gestes t\'aident à démarrer. Pour tenir dans la durée, il te faut une méthode complète : quoi mettre dans l\'assiette, combien, à quelle heure, avec les plats de chez nous. C\'est ce que j\'ai mis dans Mon guide minceur : 14 plats en photos, des menus prêts pour quatre semaines et la liste du marché.'),
    fr('Pour ton piège, ouvre-le d\'abord ici : ' + p.page),
    fr('Le guide coûte 5 000 F et tu le reçois tout de suite par e-mail : ') + links.book,
    fr('Demain, je t\'envoie le geste le plus simple pour mesurer tes parts sans balance.'),
    SIGN,
    stopLine(links),
  ].filter(Boolean);
  return { subject: fr(`${lead.prenom}, ton piège à table : ${low(p.nom)}`), text: body.join('\n\n') };
}

// J+1 : la main comme balance (p. 25-27).
export function pgMail1(lead, r, links) {
  const body = [
    `Bonjour ${lead.prenom},`,
    fr('Hier, tu as fait le test. Aujourd\'hui, un geste qui marche quel que soit ton piège : mesurer tes parts sans balance et sans calcul.'),
    fr('Ta main est ta balance. Elle est toujours avec toi, et elle est à ta taille :'),
    fr('- Le poing : riz, attiéké, foutou. Ferme la main, ton tas de riz doit avoir sa grosseur. Un poing et demi à midi, un poing le soir.') + '\n' +
      fr('- La paume : poisson, viande. Ton morceau doit être large et épais comme ta paume, sans les doigts.') + '\n' +
      fr('- Le pouce : pâte d\'arachide ou mayonnaise, la grosseur de ton pouce, une fois par repas.') + '\n' +
      fr('- Les légumes : deux poings au moins.'),
    fr('Compare pendant trois jours. Ensuite, tu connaîtras ta part à l\'œil, et tu pourras te servir à la louche sans y penser.'),
    fr('Dans le guide, tu trouves la part de chaque aliment, de l\'igname au placali, avec trois niveaux selon ta taille et ton activité. Et pour chacun des 14 plats, la photo te montre l\'assiette telle qu\'elle doit être.'),
    fr('Le guide est ici : ') + links.book,
    SIGN,
    stopLine(links),
  ];
  return { subject: fr('Ta main suffit pour mesurer tes parts'), text: body.join('\n\n') };
}

// J+3 : l'addition des tentatives (p. 21 « Ce que fait vraiment un thé détox »).
export function pgMail2(lead, r, links) {
  const body = [
    `Bonjour ${lead.prenom},`,
    fr('Un thé minceur à 5 000 F. Des gélules à 15 000 F. Une ceinture à 10 000 F. Du quinoa à 4 000 F.'),
    fr('Au total, 34 000 F. C\'est l\'addition que beaucoup de gens finissent par payer, un achat après l\'autre. Chaque produit promettait une solution.'),
    fr('Et pourtant, à l\'heure du repas, la marmite pose toujours les mêmes questions : quoi mettre dans l\'assiette ? Combien ? À quelle heure ?'),
    fr('Dans le guide, une page explique ce que fait vraiment un thé détox. Beaucoup de ces thés font surtout perdre de l\'eau : le ventre paraît plus plat quelques jours, puis tout revient.'),
    fr('Mon guide minceur ne te fera rien acheter d\'autre que ce que tu trouves au marché. Il coûte le prix d\'un seul thé minceur, et il ne finira pas au fond d\'un placard : tu le gardes dans ton téléphone et tu l\'ouvres à l\'heure du repas.'),
    fr('Il est ici : ') + links.book,
    SIGN,
    stopLine(links),
  ];
  return { subject: fr('34 000 F pour rien'), text: body.join('\n\n') };
}

// J+5 : l'objection du temps (p. 2 « Tu gardes ta marmite », p. 29, p. 69).
export function pgMail3(lead, r, links) {
  const body = [
    `Bonjour ${lead.prenom},`,
    fr('« Je n\'ai pas le temps de cuisiner à part. » C\'est ce que beaucoup de gens me disent.'),
    fr('Bonne nouvelle : avec le guide, tu ne cuisines rien à part. Tu manges ce que la famille mange, attiéké, riz, foutou, sauce gombo, poisson braisé, et tu changes la place de chaque aliment dans ton assiette, la quantité d\'huile et de sucre, et l\'heure du repas.'),
    fr('Les menus des quatre semaines sont prêts. La liste du marché est faite. Et si ta journée ne ressemble pas à celle des autres, le guide a prévu le cas : tu rentres à 21 h, tu travailles la nuit, tu vends au marché, tu jeûnes, tu manges au maquis.'),
    fr('Tu n\'as pas besoin de plus de temps. Tu as besoin de savoir quoi faire à chaque repas.'),
    fr('Le guide est ici : ') + links.book,
    SIGN,
    stopLine(links),
  ];
  return { subject: fr('Pas le temps de cuisiner à part ?'), text: body.join('\n\n') };
}

// J+7 : on commence (p. 3 « Commence ce soir »).
export function pgMail4(lead, r, links) {
  const p = PIEGES[r.piege];
  const goal = GOALS[r.goal];
  const body = [
    `Bonjour ${lead.prenom},`,
    goal ? fr(`Il y a une semaine, tu m'as dit que ce que tu veux le plus, c'est ${goal}.`) : '',
    fr(`Ton piège, c'est « ${low(p.nom)} ». Tu sais maintenant d'où il vient. Ce qui fait la différence, c'est le jour où tu commences pour de bon.`),
    fr('Pas besoin d\'attendre lundi. Le guide commence par trois gestes pour ce soir :') + '\n' +
      fr('1. Sers les légumes en premier : la moitié de l\'assiette.') + '\n' +
      fr('2. Bois de l\'eau à table.') + '\n' +
      fr('3. Marche dix minutes après le repas.'),
    fr('Ensuite, il te guide semaine après semaine, une nouveauté à la fois, avec les menus, la liste du marché et un tableau pour suivre ton tour de taille.'),
    fr('5 000 F, une seule fois, reçu tout de suite par e-mail : ') + links.book,
    SIGN,
    stopLine(links),
  ].filter(Boolean);
  return { subject: fr(`${lead.prenom}, on commence ce soir ?`), text: body.join('\n\n') };
}

export const PG_MAILS = [pgMail0, pgMail1, pgMail2, pgMail3, pgMail4];
// Jours après le test pour chaque relance (index = étape atteinte).
export const PG_DAYS = [0, 1, 3, 5, 7];
