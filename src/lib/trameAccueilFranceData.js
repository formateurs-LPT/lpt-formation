// Module « Trame d'accueil » (France, Journée 2) : nouvelle trame d'accueil
// (TRAME_ACCUEIL_V2_2026, reçue le 07/12), les 3 premières pages du document
// en slides, textes repris tels quels ; la page 4 (objections) va dans la
// fiche pratique. Même moteur de slides que la trame complète belge
// (src/components/modules/TrameCompleteSlides.js), mêmes clés partagées
// tc_slide / tc_revele.
import { TC_COULEURS as C } from '@/lib/trameCompleteData'

const SECTIONS = ['Ouverture', '1 · Découvrir le concept', '2 · Connaît déjà le concept', '3 · Les bons réflexes']

const SLIDES = [
  { sec: 0, type: 'cover' },

  // ── 1. Le client découvre le concept ──
  { sec: 1, type: 'cards', title: 'Les points forts du concept', reveal: true,
    items: [['10 min', 'Lunettes de vue, selon correction et stock.', C.cyan], ['Examen de vue', 'Gratuit, sans rendez-vous.', C.green], ['1 + 1', 'Une paire achetée, une paire offerte.', C.orange]] },
  { sec: 1, type: 'trame', title: 'À dire au client',
    lines: [
      [1, "L'accueil", '« Bonjour et bienvenue ! Vous connaissez le concept ? »'],
      [2, 'Le concept', "« Ici, c'est simple : nous travaillons avec ou sans ordonnance, vous pouvez avoir vos lunettes de vue en 10 minutes. Nous pouvons vous accompagner et vous proposer un examen de vue gratuit, sans rendez-vous, puis une télé-expertise si vos droits sont ouverts. »"],
      [3, 'La prochaine étape', '« Je vous inscris pour tester votre vue ? »'],
      [4, "Présenter aussi l'offre", "Une paire achetée = une paire offerte sur l'ensemble du magasin."],
    ] },
  { sec: 1, type: 'dire', title: "Le client n'a pas d'ordonnance",
    blocs: [['Expliquer la solution', '« Pas de souci, nous pouvons vous accompagner. Nous réalisons votre examen de vue en magasin, puis votre dossier est étudié par un professionnel de santé. Après validation, nous pouvons effectuer les démarches de prise en charge auprès de vos organismes, selon vos droits. »', C.green]],
    note: ['À présenter à 100 % des clients', 'Même si le client demande des lunettes à 10 € ou arrive avec une idée précise, il doit connaître les points forts du concept.'] },

  // ── 2. Le client connaît déjà le concept ──
  { sec: 2, type: 'divider', n: 2, title: 'Repartir de son besoin.', sub: "Le client connaît déjà le concept : rappeler l'offre, vérifier sa situation et proposer un accompagnement adapté." },
  { sec: 2, type: 'etapes', title: 'Les 4 étapes',
    items: [
      ['Accueillir et faire le lien.', '« Bonjour et bienvenue ! Vous connaissez déjà le concept ? »'],
      ["Vérifier qu'il connaît l'offre.", "« Connaissez-vous notre offre une paire achetée = une paire offerte, avec la monture et les traitements de votre choix ? » Expliquer l'offre si nécessaire."],
      ['Proposer un examen de vue.', '« Nous pouvons tester votre vue gratuitement et vérifier si votre correction a évolué. Vous souhaitez en profiter ? »'],
      ['Consulter son dossier.', "Rechercher son dossier et vérifier si une ordonnance encore valable a été utilisée lors de sa dernière commande. S'il avait acheté sans remboursement, échanger sur son souhait de prise en charge pour cette nouvelle commande."],
    ] },
  { sec: 2, type: 'cards', title: 'Selon son ordonnance', reveal: true,
    items: [['Ordonnance valable', 'Vérifier les droits du client et lui expliquer la prise en charge possible pour son nouvel équipement.', C.cyan], ['Absente ou expirée', "Proposer l'accompagnement avec un professionnel de santé, puis les démarches auprès des organismes après validation du dossier.", C.green]] },
  { sec: 2, type: 'dire', title: 'Si le client hésite',
    blocs: [
      ['À dire au client', '« Nous vous accompagnons ici, étape par étape : de votre examen de vue à l\'étude de votre dossier par un professionnel de santé, puis à la demande de prise en charge auprès de vos organismes. »', C.cyan],
      ["Pour renforcer l'intérêt", '« Nous vérifions vos droits pour vous proposer la solution la plus adaptée, pouvant aller jusqu\'à deux paires pour 0 € selon votre prise en charge. »', C.orange],
    ] },

  // ── 3. Les bons réflexes ──
  { sec: 3, type: 'divider', n: 3, title: 'Choisir les mots qui ouvrent.', sub: "Présenter le concept et les possibilités avant d'aborder les conditions du dossier." },
  { sec: 3, type: 'reflexe', n: 1, eviter: '« Je peux vous renseigner ? »', privilegier: '« Bonjour et bienvenue ! Vous connaissez le concept ? »',
    explication: 'Si le client répond « non » à une proposition d\'aide, rebondir sur la découverte du concept.' },
  { sec: 3, type: 'reflexe', n: 2, eviter: '« Vous avez une ordonnance ? »', privilegier: '« Nous proposons un examen de vue gratuit, sans rendez-vous. Vous souhaitez en profiter ? »',
    explication: "Ne pas faire de l'ordonnance un frein dès l'accueil. Aborder le dossier et les possibilités de prise en charge dans un second temps." },
  { sec: 3, type: 'reflexe', n: 3, eviter: '« Ici, nous faisons uniquement du 100 % Santé. »', privilegier: '« Nous pouvons vérifier vos droits et vous proposer une prise en charge intégrale selon votre situation. »',
    explication: "Si vous évoquez le 100 % Santé, expliquer concrètement les équipements, les traitements, les options et la seconde paire proposés dans l'offre.",
    note: ['Une prise en charge expliquée clairement', "Parler de « prise en charge intégrale » ou de « 100 % remboursé » lorsque les droits et l'équipement le permettent. Expliquer au client son éventuel reste à charge."] },

]

// Les objections de la trame (page 4 du document) : dans la fiche pratique
// France plutôt que dans les slides, pour garder le module court (07/12).
export const TRAME_FRANCE_OBJECTIONS = [
  { q: '« Pourquoi vos lunettes sont-elles si peu chères ? »', a: 'Nous proposons notre propre marque de montures et travaillons directement avec nos fournisseurs, en grandes quantités. Cela réduit les intermédiaires. Nous travaillons notamment avec un fournisseur allemand pour nos verres.' },
  { q: "« Pourquoi mon équipement n'est-il pas à 10 € ? »", a: "L'offre à partir de 10 € concerne certaines corrections. Votre correction nécessite un verre plus aminci pour améliorer le rendu esthétique et votre confort visuel. Nous vous expliquons le prix de l'équipement adapté à votre besoin." },
  { q: '« Pourquoi 10 jours et pas 10 minutes ? »', a: 'Le délai dépend du verre nécessaire : un aminci spécifique doit être commandé ; un verre progressif est réalisé sur mesure pour votre besoin visuel. Nous vous précisons le délai correspondant à votre équipement.' },
  { q: '« Vos montures viennent-elles de Chine ? »', a: 'Nos montures sont fabriquées en Asie. Nous pouvons regarder ensemble les matériaux et les caractéristiques du modèle qui vous plaît.' },
  { q: '« Un verre moins cher est-il de moins bonne qualité ? »', a: 'Un prix plus bas ne signifie pas automatiquement une qualité inférieure. Notre travail en direct avec les fournisseurs réduit les intermédiaires. Comparons les caractéristiques, les traitements et la technologie du verre proposé.' },
  { q: '« À ce prix-là, y a-t-il une garantie ? »', a: "Nos lunettes sont garanties deux ans en cas d'équipement défectueux. Nous proposons aussi à l'achat une garantie complémentaire d'un an contre la casse de la monture et les rayures des verres, selon ses conditions." },
]

export const TRAME_FRANCE_DECK = {
  titre: "Trame d'accueil",
  jour: 'Journée 2',
  cover: { pill: 'J2 · France', sous: 'Accueillir · Accompagner · Rassurer' },
  intro: 'Découvrir le concept, le client qui le connaît déjà et les bons réflexes',
  slides: SLIDES,
  sections: SECTIONS,
  couleurs: [C.cyan, C.cyan, C.green, C.purple],
}
