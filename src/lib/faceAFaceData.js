// Formation « face à face » Jour 1 (08/12, Quentin avec un manager seul) :
// les slides des modules Entreprise, Optique et Types de verres présentées à
// l'oral, sans téléphone, puis un quiz de fin de journée sur téléphone.
// Les slides n'écrivent rien en base (cf. FaceAFaceView.js) ; seul le quiz
// passe par la salle du formateur, comme le Quiz Jour 1.
import { ENTREPRISE_PAGES, OPTIQUE_PAGES, TYPES_VERRES_PAGES, SAISIE_EXERCISES } from './modulesData'

// Problèmes de vue lus sur une ordonnance (pour la correction orale des cas).
export function problemesDeVue(ex) {
  const yeux = [ex.od, ex.og]
  const res = []
  if (yeux.some(o => o.sphere < 0)) res.push('Myope')
  if (yeux.some(o => o.sphere > 0)) res.push('Hypermétrope')
  if (yeux.some(o => o.cylindre && o.cylindre !== 0)) res.push('Astigmate')
  if (yeux.some(o => o.add)) res.push('Presbyte')
  return res
}

// Chaque slide : { tv: page } = slide du diffuseur (TVContentPage), avec un
// nombre d'étapes à révéler (`etapes`) parcourues par « Suivant » ;
// sinon une slide propre au face à face (`type`).
export const FAF_MODULES = [
  {
    id: 'entreprise',
    titre: "Culture d'entreprise",
    sous: 'Histoire · Promesse · Force de LPT · Laboratoire',
    icone: '🏢',
    couleur: '#00abe9',
    moduleLabel: "Présentation de l'entreprise",
    slides: [
      ...ENTREPRISE_PAGES.filter(p => p.type !== 'quiz-transition').map(p => ({
        tv: p,
        etapes: { prix: 1, 'ventes-opticien': 1, 'labo-progressif': 1, 'force-lpt': p.items?.length + 1 || 0 }[p.type] || 0,
        reponsesOrales: ['freins', 'prix', 'ventes-opticien', 'promesse'].includes(p.type),
      })),
      { type: 'questions', titre: "Des questions sur l'entreprise ?" },
    ],
  },
  {
    id: 'optique',
    titre: 'Les problèmes de vue',
    sous: 'Les 4 troubles · Corrections · Lire une ordonnance',
    icone: '👁️',
    couleur: '#7c3aed',
    moduleLabel: "Les bases de l'optique",
    slides: [
      ...OPTIQUE_PAGES.filter(p => !['saisie-interactive', 'entrainement-oral', 'entrainement-ordo-reel'].includes(p.type) && p.id !== 'entrainement-ordo-reel').map(p => ({
        tv: p,
        etapes: { 'troubles-list': (p.troubles?.length || 0) + 1, ordonnance: 3 }[p.type] || 0,
      })),
      ...SAISIE_EXERCISES.map(ex => ({ type: 'ordo-orale', ex, etapes: 1 })),
      { tv: OPTIQUE_PAGES.find(p => p.id === 'entrainement-ordo-reel'), etapes: 0 },
      { type: 'questions', titre: 'Des questions sur les problèmes de vue ?' },
    ],
  },
  {
    id: 'types-verres',
    titre: 'Les types de verres',
    sous: 'Unifocal · Progressif · Quel verre pour quel client',
    icone: '🔍',
    couleur: '#22c55e',
    moduleLabel: 'Types de verres',
    slides: [
      ...TYPES_VERRES_PAGES.map(p => ({ tv: p, etapes: p.type === 'progressif' ? 3 : 0 })),
      { type: 'comparatif', etapes: 0 },
      ...[
        { client: 'Client de 25 ans, myope', reponse: 'Verre unifocal', pourquoi: "Un seul problème à corriger : une seule correction sur tout le verre. Fabriqué en 10 minutes." },
        { client: 'Cliente de 55 ans, myope et presbyte, qui veut voir net de loin et de près avec une seule paire', reponse: 'Verre progressif', pourquoi: 'Il corrige la vision de loin, intermédiaire et de près avec une seule paire de lunettes.' },
        { client: 'Client de 50 ans, presbyte, qui veut des lunettes seulement pour lire', reponse: 'Verre unifocal (paire de près)', pourquoi: 'Le presbyte peut avoir une paire dédiée à une distance précise : ici, la lecture.' },
        { client: 'Client de 28 ans, myope et astigmate', reponse: 'Verre unifocal', pourquoi: "Il n'est pas presbyte : le progressif ne le concerne pas." },
      ].map(c => ({ type: 'cas-verre', ...c, etapes: 1 })),
      { type: 'questions', titre: 'Des questions sur les verres ?' },
    ],
  },
]
