// Test connaissance retrait (10/12) : la trame d'audit de Kevin pour l'équipe
// retrait de Châtelet (ceux qui remettent les paires aux clients), en 4 blocs.
// Pour chaque point : la question à poser et ce qu'on attend, repris de l'app
// (module Retraits, Ajustages, Trouver la cause avant de recommander, quiz) —
// `source` dit d'où. Quand l'app ne dit rien (statuts, commentaires, délais),
// `attendu` reste vide : Kevin juge avec sa connaissance du terrain.

export const AUDIT_RETRAIT_CLE = 'kevin-audit-retrait-chatelet'
export const AUDIT_RETRAIT_MAGASIN = 'Châtelet'
// Accès (11/12) : Kevin (aussi depuis son espace) et Mateo, même équipe et mêmes tests
export const ACCES_TEST_RETRAIT = ['kevin', 'mateo']

export const NIVEAUX = [
  { id: 'acquis', nom: 'Acquis', court: 'Acquis', points: 2, couleur: '#34c759' },
  { id: 'partiel', nom: 'À consolider', court: 'À consolider', points: 1, couleur: '#ff9f0a' },
  { id: 'non', nom: 'Non acquis', court: 'Non acquis', points: 0, couleur: '#ff3b30' },
]

export const BLOCS = [
  {
    id: 'trame', titre: 'Trame du retrait', sous: 'Rhabillage, quelle vision, ajustage', couleur: '#0a84ff', icone: '👓',
    points: [
      { id: 'trouver', titre: 'Retrouver la paire', question: 'Le client arrive avec son SMS : comment retrouves-tu sa paire ?',
        attendu: ["Entrer le numéro de commande dans l'onglet Commandes du téléphone de vente", 'Le nom et le prénom du client s’affichent', 'Les paires sont rangées par ordre alphabétique (nom de famille) sur les étagères retrait'], source: 'Module Retraits' },
      { id: 'rhabillage', titre: 'Check du rhabillage', question: 'Avant de tendre la paire au client, que vérifies-tu ?',
        attendu: ['Sortir la paire de la boîte, déplier les branches', 'Vérifier que la paire est droite', 'Aucun défaut visible'], source: 'Module Retraits · quiz' },
      { id: 'vision', titre: 'Savoir quelle vision', question: 'Comment sais-tu quel équipement a le client (unifocal de loin, de près, progressif) et qu’est-ce que ça change pour le retrait ?',
        attendu: [], source: null },
      { id: 'ajuster', titre: 'Ajuster la paire', question: 'La paire est mal réglée sur le client : comment l’ajustes-tu ?',
        attendu: ['Acétate : à chaud, chaleur sèche, jamais forcer à froid (risque de casse)', 'Métal : à froid, plaquettes et branches', 'Paire droite, bien serrée sans comprimer, confort confirmé par le client', 'Ajuster avant de faire signer, jamais après'], source: 'Module Ajustages · Retraits' },
      { id: 'adaptation', titre: 'Gêne à l’essayage', question: 'Le client dit que ses nouvelles lunettes lui font bizarre. Que lui réponds-tu ?',
        attendu: ['C’est normal avec une nouvelle correction', 'Le cerveau s’adapte : la gêne s’estompe en portant les lunettes'], source: 'Module Retraits' },
      { id: 'finaliser', titre: 'Finaliser le retrait', question: 'Comment termines-tu le retrait ? Et si le client a 2 paires ?',
        attendu: ['Signature du retrait sur le téléphone de vente : 1 signature par paire', '2 paires = 2 retraits signés', 'Boîte, chiffon', 'Proposer l’avis Google avec le QR code'], source: 'Module Retraits' },
    ],
  },
  {
    id: 'connaissance', titre: 'Connaissances', sous: 'Statuts, commentaires, SMS, délais', couleur: '#5e5ce6', icone: '💡',
    points: [
      { id: 'statuts', titre: 'Interpréter les statuts', question: 'Sur une commande, que veulent dire les différents statuts ? Montre-moi sur un exemple.',
        attendu: [], source: null },
      { id: 'commentaires', titre: 'Lire les commentaires', question: 'Où trouves-tu les commentaires d’une commande et à quoi te servent-ils au retrait ?',
        attendu: [], source: null },
      { id: 'sms-depart', titre: 'D’où sont partis les SMS', question: 'Comment sais-tu si le SMS est parti, et quand ?',
        attendu: ['En magasin, le statut « SMS envoyé » indique que la paire est arrivée (outil Suivi de Paul)'], source: 'Mail de Paul (Suivi)' },
      { id: 'deux-sms', titre: '1 ou 2 SMS : où est la deuxième ?', question: 'Le client a commandé 2 paires mais n’a reçu qu’un SMS. Que fais-tu ?',
        attendu: ['1 SMS par paire : 2 paires = 2 SMS', 'Ne pas dire que la 2ᵉ paire n’est pas prête sans vérifier', 'Vérifier l’état de la 2ᵉ paire dans le Back End sur l’ordinateur'], source: 'Module Retraits' },
      { id: 'delai', titre: 'Donner un délai', question: 'La paire n’est pas encore arrivée : quel délai donnes-tu au client, et comment le trouves-tu ?',
        attendu: [], source: null },
    ],
  },
  {
    id: 'conformite', titre: 'Conformité des corrections', court: 'Corrections', sous: 'Frontofocomètre', couleur: '#30b0c7', icone: '🔬',
    points: [
      { id: 'ordo', titre: 'Ordonnance ↔ back-end', question: 'Comment vérifies-tu que la correction saisie est la bonne ?',
        attendu: ['Comparer l’ordonnance avec le back-end', 'Transposer si la prescription est en négatif : -2.00 (-0.50 × 90) = -2.50 (+0.50 × 180)'], source: 'Trouver la cause avant de recommander' },
      { id: 'fronto', titre: 'Frontofocomètre', question: 'Montre-moi comment tu contrôles les verres au frontofocomètre.',
        attendu: ['Mesurer les deux verres séparément', 'Comparer sphère, cylindre et axe avec le back-end', 'Vérifier en priorité l’inversion OD / OG'], source: 'Trouver la cause avant de recommander' },
      { id: 'centrage', titre: 'Centrage', question: 'Comment vérifies-tu que les verres sont bien centrés ?',
        attendu: ['Unifocal : le centre optique (frontofocomètre) devant la pupille', 'Progressif : gravures → marqueur → ditest ; la croix = vision de loin, devant la pupille'], source: 'Trouver la cause avant de recommander' },
    ],
  },
  {
    id: 'garanties', titre: 'Nos garanties', sous: '30 jours unifocal · 100 jours progressif', couleur: '#34c759', icone: '🛡️',
    points: [
      { id: 'unifocal', titre: 'Garantie unifocal', question: 'Un client en unifocal ne s’adapte pas : quelle garantie a-t-il ?',
        attendu: ['30 jours'], source: 'Trame d’audit' },
      { id: 'progressif', titre: 'Garantie progressif', question: 'Et pour un progressif ?',
        attendu: ['100 jours (Glass protect)', 'Satisfait ou échangé : « Si vous ne vous adaptez pas en 100 jours, on change »'], source: 'Trame d’audit · Quiz Jour 3' },
    ],
  },
]

export const TOUS_LES_POINTS = BLOCS.flatMap(b => b.points.map(p => ({ ...p, bloc: b.id })))

// Score d'un test : Acquis 2, À consolider 1, Non acquis 0, sur les points
// évalués seulement (un point passé ne compte pas)
export function scoreTest(notes = {}, bloc = null) {
  const pts = bloc ? BLOCS.find(b => b.id === bloc).points : TOUS_LES_POINTS
  let total = 0, max = 0
  for (const p of pts) {
    const n = NIVEAUX.find(x => x.id === notes[p.id]?.n)
    if (!n) continue
    total += n.points; max += 2
  }
  return { pc: max ? Math.round(total / max * 100) : null, evalues: max / 2, sur: pts.length }
}
