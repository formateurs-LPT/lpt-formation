// Module « Trame d'accueil complète » (Belgique, Journée 3) — contenu des
// slides fourni par Thomas le 01/12 (son artefact « Trame d'accueil complète –
// LPT Formation (v3) »), repris tel quel. Le rendu vit dans
// src/components/modules/TrameCompleteSlides.js.

const C = { cyan: 'var(--cyan)', orange: 'var(--orange)', purple: 'var(--purple)', green: 'var(--green)', red: 'var(--red)' }

export const TC_SECTIONS = ['Ouverture', 'Bloc 1 · La trame', "Bloc 2 · L'offre", 'Bloc 3 · Les objections', 'Bloc 4 · Mises en situation']
export const TC_SECTION_COULEURS = [C.cyan, C.cyan, C.orange, C.purple, C.green]
export const TC_COULEURS = C
/** Les 3 temps de réponse à une objection (titre, couleur). */
export const TC_TEMPS_OBJECTION = [['Je comprends', C.cyan], ['Notre avantage', C.purple], ['Je relance', C.green]]

export const TC_SLIDES = [
  { sec: 0, type: 'cover' },

  // ── Bloc 1 ──
  { sec: 1, type: 'ring', title: "C'est quoi les 4 points de la trame d'accueil ?",
    items: [['Le bienvenue', '« Bonjour et bienvenue chez Lunettes Pour Tous ! »'], ["La question d'accroche", '« Vous connaissez le concept ? »'], ['Le concept', 'Prêtes en 10 minutes, deux paires dès 150 €'], ['La conclusion', '« On commence par un examen de vue gratuit ? »']] },
  { sec: 1, type: 'cards', title: 'La trame est une accroche client', sub: 'Elle doit être :', reveal: true,
    items: [['Pertinente', 'Elle donne au client une vraie raison de rester.', C.cyan], ['Accrocheuse', "Elle donne envie d'en savoir plus.", C.orange], ['Rapide', "Moins d'une minute : le client ne doit pas avoir l'impression d'écouter un discours.", C.green]] },
  { sec: 1, type: 'trame', title: 'La trame de référence',
    lines: [[1, 'Le bienvenue', 'Bonjour et bienvenue chez Lunettes Pour Tous !'], [2, "La question d'accroche", 'Vous connaissez le concept ?'], [3, 'Le concept', "Ici, c'est simple : vos lunettes sont prêtes en 10 minutes, alors qu'ailleurs il faut souvent attendre plusieurs jours. Vous repartez avec deux paires dès 150 €, soit 3 à 4 fois moins cher que la concurrence."], [4, 'La conclusion', 'On commence par un examen de vue gratuit ?']] },

  // ── Bloc 2 ──
  { sec: 2, type: 'divider', n: 2, title: 'Le Pack 2 paires', sub: 'Une opportunité pour le client, sans faire oublier la valeur du produit.' },
  { sec: 2, type: 'chips', title: '« Pack 2 paires »', sub: 'Quand un client entend ça, quels a priori peut-il avoir ?',
    chips: ["« C'est de moins bonne qualité »", '« Il y a forcément un piège »', '« La 2e paire, c\'est du bas de gamme »', '« Les verres sont en supplément »'],
    foot: "Laissez d'abord le groupe répondre, puis révélez les exemples." },
  { sec: 2, type: 'big', html: "On ne vend pas qu'un prix ou une offre.<br>On vend <em>une solution adaptée au client.</em>" },
  { sec: 2, type: 'rows', title: 'Ce que le discours doit valoriser',
    items: [['La qualité', 'des montures et des verres', C.cyan], ["L'accompagnement", "du vendeur, du choix à l'ajustage", C.orange], ['La simplicité', 'et la rapidité du concept : 10 minutes', C.purple], ['Le prix total', '2 paires dès 150 € : il ne dépend que de la finesse du verre', C.green], ['Même en solaire', "l'offre vaut aussi pour les solaires", C.cyan]] },

  // ── Bloc 3 ──
  { sec: 3, type: 'divider', n: 3, title: 'Les objections', sub: 'La concurrence, puis les questions que posent les clients.' },
  { sec: 3, type: 'cards', title: 'Pourquoi parler de la concurrence ?',
    items: [['En Belgique', 'On doit mettre en avant nos avantages face au prix et à la concurrence.', C.purple], ["Dès l'accueil", "La trame le dit déjà : « 3 à 4 fois moins cher que la concurrence ». On n'attend pas que le client pose la question.", C.cyan], ['Pour rassurer', "Le client doit comprendre pourquoi c'est mieux ici, et qu'il a eu raison d'acheter chez nous.", C.green]] },
  { sec: 3, type: 'method', title: 'La méthode pour répondre', sub: 'Les mêmes 3 temps pour chaque objection.',
    items: [['1', "J'écoute et je comprends", '« Je comprends… » On ne contredit jamais le client de front.', C.cyan], ['2', "J'apporte notre avantage", 'Un fait concret et vérifiable sur Lunettes Pour Tous.', C.purple], ['3', 'Je relance', "Une question qui ramène vers les montures ou l'examen de vue.", C.green]] },
  { sec: 3, type: 'objection', n: 1, who: 'Pearle', q: "« Pourquoi je n'irais pas chez Pearle, avec leurs lunettes en abonnement ? »",
    parts: ["Je comprends, l'abonnement peut sembler pratique.", "Chez nous, la paire vous appartient : vous n'avez jamais à la rendre. Et avec LPT Care, pendant 12 mois, casse ou vue qui change : on vous refait la paire pour 30 €.", 'On regarde ensemble les montures qui vous plaisent ?'] },
  { sec: 3, type: 'objection', n: 2, who: 'Polette', q: "« Pourquoi je n'irais pas chez Polette ? »",
    parts: ["Je comprends, commander en ligne, c'est tentant.", 'Chez nous, vos lunettes sont faites en 10 minutes, sur place. Et nos réglages de monture sont gratuits, tous les jours, en magasin.', "Vous voulez essayer quelques montures pendant que je vous inscris pour l'examen de vue ?"] },
  { sec: 3, type: 'objection', n: 3, who: 'Hans Anders', q: '« Les verres de chez Hans Anders sont de meilleure qualité. »',
    parts: ["La qualité des verres, c'est important, vous avez raison.", 'On travaille avec Rodenstock, le leader allemand des verres. Des verres de très bonne qualité, faits en seulement 10 minutes.', "Je vous inscris pour un examen de vue ? C'est gratuit et sans rendez-vous."] },
  { sec: 3, type: 'objection', n: 4, who: 'Progressifs', q: "« J'ai pas confiance dans les progressifs. »",
    parts: ['Je comprends, beaucoup de clients ont eu une mauvaise expérience.', "Chez nous, vous avez jusqu'à 100 jours d'adaptation. Et notre nouvelle gamme de progressifs est fabriquée dans notre laboratoire parisien, livrée en 72h.", 'On commence par un examen de vue gratuit, pour trouver ensemble les verres qui vous conviennent ?'] },
  { sec: 3, type: 'big', html: 'On parle de <em>nos avantages.</em><br>On ne dénigre jamais un concurrent.' },
  { sec: 3, type: 'qa', n: 1, q: '« Pourquoi vos lunettes sont-elles si peu chères ? »', a: 'Nous proposons notre propre marque de montures et travaillons directement avec nos fournisseurs, en grandes quantités. Cela réduit les intermédiaires. Nous travaillons notamment avec un fournisseur allemand pour nos verres.' },
  { sec: 3, type: 'qa', n: 2, q: "« Pourquoi c'est plus cher que le prix en vitrine ? »", a: "Le prix de départ correspond au verre standard (indice 1,50). Votre correction demande un verre plus fin, pour votre confort et l'esthétique : par exemple 180 € les deux paires unifocales en 1,60. Le prix total est annoncé avant de commencer." },
  { sec: 3, type: 'qa', n: 3, q: '« Pourquoi 10 jours et pas 10 minutes ? »', a: 'Le délai dépend du verre nécessaire : un aminci spécifique doit être commandé ; un verre progressif est réalisé sur mesure pour votre besoin visuel. Nous vous précisons le délai correspondant à votre équipement.' },
  { sec: 3, type: 'qa', n: 4, q: "« Qu'est-ce que LPT Care m'apporte en plus ? »", a: "Pendant 12 mois après la remise de vos lunettes, casse ou vue qui change : on vous refait la paire pour 30 €, en rendant l'ancienne. En unifocaux, c'est 75 € de plus que le pack (indice 1,50). La perte n'est pas couverte." },
  { sec: 3, type: 'qa', n: 5, q: "« C'est trop cher d'un coup. »", a: "Avec LPT Care, vous pouvez régler en 3 fois avec Alma, sous réserve d'acceptation : par exemple 3 × 75 € en unifocaux. Si le paiement n'est pas accepté, le règlement comptant reste possible." },
  { sec: 3, type: 'qa', n: 6, q: '« Vos montures viennent-elles de Chine ? »', a: 'Nos montures sont fabriquées en Asie. Nous pouvons regarder ensemble les matériaux et les caractéristiques du modèle qui vous plaît.' },
  { sec: 3, type: 'qa', n: 7, q: '« Un verre moins cher est-il de moins bonne qualité ? »', a: 'Un prix plus bas ne signifie pas automatiquement une qualité inférieure. Notre travail en direct avec les fournisseurs réduit les intermédiaires. Comparons les caractéristiques, les traitements et la technologie du verre proposé.' },
  { sec: 3, type: 'qa', n: 8, q: '« À ce prix-là, y a-t-il une garantie ? »', a: 'Oui, la garantie légale de deux ans : en cas de défaut, le recours est gratuit. LPT Care va plus loin : casse ou vue qui change pendant 12 mois, nouvelle paire pour 30 €.' },

  // ── Bloc 4 ──
  { sec: 4, type: 'steps', title: 'À vous : votre trame, avec vos mots',
    steps: ['Écrivez votre trame d\'accueil avec vos mots', 'Vérifiez que les 4 points y sont', 'Dites-la à voix haute, sans lire'], chips: [['time', "⏱ Objectif : moins d'une minute"]] },
]

/** Nombre de révélations d'une slide (0 = rien à révéler). */
export function tcMaxRevele(s) {
  switch (s?.type) {
    case 'ring': return s.items.length
    case 'cards': return s.reveal ? s.items.length : 0
    case 'trame': return s.lines.length
    case 'chips': return s.chips.length
    case 'rows': return s.items.length
    case 'method': return s.items.length
    case 'objection': return 3
    case 'qa': return 1
    // Trame France (07/12)
    case 'etapes': return s.items.length
    case 'dire': return s.blocs.length + (s.note ? 1 : 0)
    case 'reflexe': return 1 + (s.note ? 1 : 0)
    default: return 0
  }
}

/** Objections et questions clients que le formateur a entièrement affichées
 *  (diapos déjà passées + diapo en cours si tout est révélé), la plus récente
 *  en premier : c'est ce que le téléphone du formé affiche. */
export function tcReponsesAffichees(slide, revele, slides = TC_SLIDES) {
  return slides
    .map((s, i) => ({ ...s, i }))
    .filter(s => (s.type === 'objection' || s.type === 'qa') && (s.i < slide || (s.i === slide && revele >= tcMaxRevele(s))))
    .reverse()
}

/** Un jeu de slides (la Belgique ici, la France dans trameAccueilFranceData.js). */
export const TC_DECK_BELGIQUE = {
  titre: "Trame d'accueil complète",
  jour: 'Journée 3',
  cover: { pill: 'J3 · CVO', sous: "Accrocher le client en moins d'une minute." },
  intro: 'La trame, le Pack 2 paires, les objections et la mise en situation',
  slides: TC_SLIDES,
  sections: TC_SECTIONS,
  couleurs: TC_SECTION_COULEURS,
}

/** Nombre de questions clients et d'objections d'un jeu de slides. */
export const tcNombre = (slides, type) => slides.filter(s => s.type === type).length
