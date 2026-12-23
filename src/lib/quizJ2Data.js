import { ordrePourSemaine } from './quizOrdreSemaine'
// Types de questions : voir src/lib/quizJ1Data.js pour la légende complète
// (qcm, qcm-ordonnance, text-open, text-open-multi, autoCorrect…)
//
// Champs spécifiques Quiz Jour 2 :
// - tramePoints (Q1 uniquement) : reprend le visuel du module "Trame d'accueil".
//   Un point avec text: null est affiché comme case vierge à compléter par le formé.
// - numeric (text-open) : affiche un pavé numérique sur le téléphone au lieu du clavier texte.
// - ordonnance sur un text-open : affiche la correction (OD/OG) côté TV, réponse libre côté formé.
export const QUIZ_J2_BASE = [
  // Q1 — trame d'accueil, case 3 à compléter (nouvelle trame France du 07/12 ;
  // la Belgique garde la sienne, voir QUIZ_J2_CHANGEMENTS_BELGIQUE)
  {
    type: 'text-open',
    question: "Remplissez le texte manquant pour compléter la trame d'accueil.",
    // 3 minutes (23/12, idée de Valentine) : 2 minutes trop court pour écrire la phrase
    timeLimitSec: 180,
    hint: "Ici, c'est simple : nous travaillons avec ou sans ordonnance, vous pouvez avoir vos lunettes de vue en 10 minutes. Nous pouvons vous accompagner et vous proposer un examen de vue gratuit, sans rendez-vous, puis une télé-expertise si vos droits sont ouverts.",
    tramePoints: [
      { num: 1, text: 'Bonjour et bienvenue !', color: '#00abe9', emoji: '👋' },
      { num: 2, text: 'Vous connaissez le concept ?', color: '#7c3aed', emoji: '💡' },
      { num: 3, text: null, color: '#f59e0b', emoji: '⏱️' },
      { num: 4, text: 'Je vous inscris pour tester votre vue ?', color: '#22c55e', emoji: '✅' },
      { num: 5, text: "Présenter aussi l'offre : une paire achetée = une paire offerte sur l'ensemble du magasin.", color: '#9B3626', emoji: '🎁' },
    ],
  },
  // Q2 — matériaux monture offre 1=1
  {
    type: 'text-open',
    question: "Dans l'offre 1=1, quels matériaux de monture les clients peuvent-ils choisir ?",
    hint: "Toutes les montures du magasin rentrent dans l'offre 1=1",
  },
  // Q3 — 2nde paire offerte 1=1 (vrai/faux)
  {
    question: "Dans l'offre 1=1, la seconde paire est offerte.",
    options: ['Vrai', 'Faux'],
    correct: 0,
  },
  // Q4 — prix moyen équipement progressif 1=1 (pavé numérique)
  {
    type: 'text-open',
    numeric: true,
    question: "Combien coûte en moyenne un équipement progressif dans l'offre 1=1 ?",
    hint: '260 €',
  },
  // Q5 — avantages 2nde paire 1=1 : 2 cases (19/11). L'écran formateur coche
  // les avantages trouvés ; 2 avantages sur 3 suffisent (autoCorrectMin).
  {
    type: 'text-open-multi',
    fields: 2,
    fieldLabels: ['Argument 1', 'Argument 2'],
    question: "Citez les avantages de la seconde paire dans l'offre 1=1. Donnez-en au moins 2.",
    hint: "Même qualité que la première paire · Sur l'intégralité du magasin · Même en solaire",
    elementsAttendus: [
      'Même qualité que la première paire',
      "Sur l'intégralité du magasin",
      'Même en solaire',
    ],
    autoCorrectEach: [
      ['qualit'],
      ['magasin', 'intégralit', 'integralit', 'toutes les montures', 'tout le'],
      ['solaire', 'soleil'],
    ],
    autoCorrectMin: 2,
  },
  // Q6 — délai fabrication progressifs 1=1 (auto, override possible)
  {
    type: 'text-open',
    question: "Dans l'offre 1=1, quel est le délai de fabrication pour des verres progressifs ?",
    hint: '9 jours (9j / neuf jours acceptés)',
    autoCorrect: ['9j', '9 jours', 'neuf jours'],
  },
  // Q7 — délai fabrication unifocaux 1=1 (auto, override possible)
  {
    type: 'text-open',
    question: "Dans l'offre 1=1, quel est le délai de fabrication pour des verres unifocaux ?",
    hint: '10 minutes (10 min / 10m / dix minutes acceptés)',
    autoCorrect: ['10 min', '10 minutes', '10m', 'dix minutes'],
  },
  // Q8 — traitements verre Digital Protect Pro (5 cases)
  {
    type: 'text-open-multi',
    fields: 5,
    question: 'Citez tous les traitements que l\'on peut retrouver dans notre verre Digital Protect Pro.',
    hint: 'Anti-rayures · Anti-reflets · Anti-salissures · Hydrophobe · Anti-lumière bleue',
  },
  // Q9 — 5 arguments de vente verre progressif — 4 minutes (19/11)
  // elementsAttendus : l'écran formateur coche, pour chaque formé, les
  // arguments trouvés (mots-clés de autoCorrectEach, dans n'importe quelle
  // case). Les 5 trouvés = validé automatiquement, le formateur peut corriger.
  {
    type: 'text-open-multi',
    fields: 5,
    question: 'Donnez les 5 arguments de vente du verre progressif.',
    timeLimitSec: 240,
    hint: "Zones d'aberrations réduites · Vision extra-large à 180° · Vision naturelle au quotidien · Adaptation immédiate · 100 jours de garantie satisfait ou échangé",
    elementsAttendus: [
      "Zones d'aberrations réduites",
      'Vision extra-large à 180°',
      'Vision naturelle au quotidien',
      'Adaptation immédiate',
      '100 jours de garantie satisfait ou échangé',
    ],
    autoCorrectEach: [
      ['aberration'],
      ['180', 'extra large', 'extra-large', 'extralarge', 'large'],
      ['naturel'],
      ['immédiat', 'immediat', 'adapt'],
      ['100', 'cent jours', 'garanti', 'satisfait', 'échang', 'echang'],
    ],
  },
  // Q10 — composition paire à 10€
  {
    type: 'text-open',
    question: "De quoi est composée une paire à 10€ ? (Quelle monture et quel traitement de verre ?)",
    hint: 'Une monture en plastique injecté à 5 € + des verres Basic à 2,50 € le verre',
  },
  // Q11 — réduction 2nde paire offre classique
  {
    question: "À combien s'élève la réduction sur la seconde paire sur l'offre classique ?",
    options: ['-50%', '-20%', '-10%', '-5%'],
    correct: 1,
  },
  // Q13 — qu'est-ce que le pack plan
  {
    question: "Qu'est-ce que le pack plan ?",
    options: [
      '2 paires sans correction pour 100€',
      '2 paires avec correction pour 95€',
      '2 paires sans correction pour 95€',
      '2 paires progressives sans correction pour 100€',
    ],
    correct: 2,
  },
  // Q14 — matériau montures 5-15€
  {
    type: 'text-open',
    question: 'Avec quel matériau sont fabriquées les montures comprises entre 5 et 15€ ?',
    hint: 'Plastique injecté',
  },
  // Q15 — correction + matériau monture conseillé (qcm-ordonnance)
  {
    type: 'qcm-ordonnance',
    question: 'Un client arrive avec cette correction. Quel matériau de monture allez-vous privilégier ?',
    ordonnance: {
      od: { sph: '-9,50', cyl: '+0,50', axe: '10', add: null },
      og: { sph: '-9,00', cyl: '+0,25', axe: '85', add: null },
    },
    hideOrdoLabels: true,
    cylInParens: true,
    options: ['Injecté', 'Acétate', 'Métal'],
    correct: 1,
  },
  // Q16 — 3 zones de vision du progressif
  {
    type: 'text-open',
    question: 'Quelles sont les trois zones de vision composant le verre progressif ?',
    hint: 'Loin · Intermédiaire · Près',
  },
  // Q17 — âge examen de vue en magasin
  {
    question: 'À partir de quel âge puis-je faire mon examen de vue en magasin ?',
    options: ['16 ans', '19 ans', '15 ans', '14 ans'],
    correct: 0,
  },
  // Q18 — coût examen de vue
  {
    type: 'text-open',
    question: "Combien coûte l'examen de vue ?",
    hint: 'Gratuit (0€)',
  },
  // Q19 — correction + conseil verre 2nde paire (lecture le soir)
  {
    type: 'text-open',
    question: "Une cliente rentre avec cette correction. Elle vient d'acheter des verres progressifs en 1=1. Elle lit beaucoup le soir : quel type de verre allez-vous lui conseiller en seconde paire ?",
    ordonnance: {
      od: { sph: '+0,25', cyl: '+1,00', axe: '15', add: '+1,50' },
      og: { sph: '+1,00', cyl: '+0,25', axe: '180', add: '+1,50' },
    },
    hideOrdoLabels: true,
    cylInParens: true,
    hint: 'Des verres unifocaux en vision de près : une paire unifocale VP pour la lecture',
  },
  // Q20 — calcul vision de près : le formé saisit uniquement la sphère de
  // près (= sphère + add) pour chaque œil, même mécanique que la saisie de
  // correction (onlyFields réduit le formulaire à la sphère seule,
  // answerOverride fournit la valeur calculée attendue plutôt que la
  // sphère brute de l'ordonnance).
  {
    type: 'ordonnance-fill',
    question: 'Calculez la vision de près de cette correction (indiquez uniquement la sphère).',
    ordonnance: {
      od: { sph: '+0,75', cyl: '+1,00', axe: '85', add: '+2,25' },
      og: { sph: '+0,25', cyl: '+0,25', axe: '125', add: '+2,25' },
    },
    hideOrdoLabels: true,
    cylInParens: true,
    onlyFields: ['sph'],
    answerOverride: {
      od: { sph: '+3,00' },
      og: { sph: '+2,50' },
    },
  },
  // Q20 — les 3 traitements de verres blancs (présentés pendant le 1=1, ajoutée le 18/11)
  {
    type: 'text-open-multi',
    fields: 3,
    question: 'Citez les 3 traitements de verres blancs proposés chez Lunettes Pour Tous.',
    hint: 'Basic · Premium · Digital Protect Pro',
    autoCorrectEach: [['basic'], ['premium'], ['digital', 'protect', 'dpp']],
  },
]

// ── Comme le Quiz Jour 1 (16/11) : chrono 2 minutes, ordre mélangé chaque semaine
export const QUIZ_J2_CHRONO_SEC = 120
// (une question qui avait déjà plus de temps le garde)
for (const q of QUIZ_J2_BASE) q.timeLimitSec = Math.max(q.timeLimitSec || 0, QUIZ_J2_CHRONO_SEC)

export function quizJ2OrdrePour(date = new Date()) {
  return ordrePourSemaine(QUIZ_J2_BASE.length, date, 7)
}

export const QUIZ_J2 = quizJ2OrdrePour().map(i => QUIZ_J2_BASE[i])

// ── Version Belgique (30/11, demandes de Thomas) ─────────────────────
// Le 1=1 n'existe plus en Belgique : il devient le « Pack 2 paires ». Seuls
// l'énoncé et la réponse attendue changent ; type, ordre et index restent
// ceux de QUIZ_J2_BASE, pour que scores et thèmes (quizThemeMap) restent
// comparables d'une salle à l'autre.
const TRAME_POINT_3_BELGIQUE = "Ici, c'est simple : vos lunettes sont prêtes en 10 minutes, alors qu'ailleurs il faut souvent attendre plusieurs jours. Vous repartez avec deux paires dès 150 €, soit 3 à 4 fois moins cher que la concurrence."
const QUIZ_J2_CHANGEMENTS_BELGIQUE = [
  { hint: TRAME_POINT_3_BELGIQUE, tramePoints: [
    { num: 1, text: 'Bonjour et bienvenue chez Lunettes Pour Tous', color: '#00abe9', emoji: '👋' },
    { num: 2, text: 'Connaissez-vous le concept ?', color: '#7c3aed', emoji: '💡' },
    { num: 3, text: null, color: '#f59e0b', emoji: '⏱️' },
    { num: 4, text: "Je vous inscris en examen de vue ? C'est gratuit et sans rendez-vous.", color: '#22c55e', emoji: '✅' },
  ] },
  {
    question: 'Dans le Pack 2 paires, quels matériaux de monture les clients peuvent-ils choisir ?',
    hint: 'Toutes les montures du magasin',
  },
  { question: "Dans l'offre Pack 2 paires, les deux paires sont comprises dans le prix." },
  {
    question: 'À combien démarre un équipement progressif dans le Pack 2 paires ?',
    hint: '250 € (250 / 250€ / 250 euros acceptés)',
    autoCorrect: ['250'],
  },
  {
    question: 'Citez les avantages de la seconde paire dans le Pack 2 paires. Donnez-en au moins 2.',
    hint: "Même qualité pour les deux paires · Sur l'intégralité du magasin · Même en solaire",
    elementsAttendus: [
      'Même qualité pour les deux paires',
      "Sur l'intégralité du magasin",
      'Même en solaire',
    ],
  },
  { question: 'Dans le Pack 2 paires, quel est le délai de fabrication pour des verres progressifs ?' },
  { question: 'Dans le Pack 2 paires, quel est le délai de fabrication pour des verres unifocaux ?' },
]
export const QUIZ_J2_BELGIQUE_BASE = QUIZ_J2_BASE.map((q, i) => ({ ...q, ...(QUIZ_J2_CHANGEMENTS_BELGIQUE[i] || {}) }))
export const QUIZ_J2_BELGIQUE = quizJ2OrdrePour().map(i => QUIZ_J2_BELGIQUE_BASE[i])
