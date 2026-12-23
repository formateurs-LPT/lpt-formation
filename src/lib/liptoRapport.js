// Simulation Lipto de fin de Jour 1 dans l'XP et les rapports (Kevin, 23/12 :
// « on fait soit le quiz soit Lipto »).
//
// - Chaque partie Lipto a ses réponses sous `lipto-<tuile>~<partie>` ; une
//   partie en mode libre finit par `~libre` : elle ne compte jamais (ni XP,
//   ni classement, ni rapport), comme annoncé sur le téléphone.
// - Rapport de fin de formation (fiche formateur, compte rendu manager,
//   bilan) : pour un formé qui n'a PAS fait le Quiz Jour 1, sa partie de
//   « Simulation fin de Jour 1 » en mode score prend la place du J1, sous
//   l'identifiant LIPTO_J1 (la plus complète s'il en a joué plusieurs).
//   Elle est notée sur le nombre de questions de la partie (`_n`).
import { sbSelect } from './supabase'

export const LIPTO_J1 = 'lipto-fin-j1'
export const LIBELLE_LIPTO_J1 = 'Simulation fin de Jour 1 (Lipto)'

export const estPartieLipto = mid => typeof mid === 'string' && mid.startsWith('lipto-') && mid.includes('~')
export const estPartieLibre = mid => estPartieLipto(mid) && mid.endsWith('~libre')
const estPartieJ1 = mid => typeof mid === 'string' && mid.startsWith(`${LIPTO_J1}~`) && !mid.endsWith('~libre')

// Nombre de questions de chaque partie J1 présente dans ces réponses (toutes
// les réponses de la partie, tous joueurs confondus) — gardé en mémoire
const cache = new Map()
export async function longueursPartiesJ1(rows) {
  const ids = [...new Set((rows || []).map(r => r.module_id).filter(estPartieJ1))]
  const res = {}
  await Promise.all(ids.map(async id => {
    if (!cache.has(id)) {
      const l = await sbSelect('quiz_answers', `module_id=eq.${encodeURIComponent(id)}&question_idx=lt.100&select=question_idx`).catch(() => null)
      if (!l) return
      cache.set(id, new Set(l.map(x => x.question_idx)).size)
    }
    res[id] = cache.get(id)
  }))
  return res
}

export function liptoEnQuizJ1(rows, longueurs = {}) {
  const parNom = new Map()
  for (const r of rows || []) {
    const k = r?.collaborateur || ''
    if (!parNom.has(k)) parNom.set(k, [])
    parNom.get(k).push(r)
  }
  // Longueur vue dans les réponses fournies (tous joueurs confondus)
  const vues = {}
  for (const r of rows || []) if (estPartieJ1(r?.module_id) && (r.question_idx ?? 0) < 100) (vues[r.module_id] ||= new Set()).add(r.question_idx)
  const sortie = []
  for (const lignes of parNom.values()) {
    const aQuizJ1 = lignes.some(r => r.module_id === 'quiz-j1' && (r.question_idx ?? 0) < 100)
    const parties = {}
    for (const r of lignes) if (estPartieJ1(r.module_id) && (r.question_idx ?? 0) < 100) (parties[r.module_id] ||= new Set()).add(r.question_idx)
    const choisie = aQuizJ1 ? null
      : Object.entries(parties).sort((a, b) => b[1].size - a[1].size || (b[0] > a[0] ? 1 : -1))[0]?.[0] || null
    const n = choisie ? Math.max(longueurs[choisie] || 0, vues[choisie]?.size || 0) : 0
    for (const r of lignes) sortie.push(choisie && r.module_id === choisie && (r.question_idx ?? 0) < 100 ? { ...r, module_id: LIPTO_J1, partie_lipto: choisie, _n: n } : r)
  }
  return sortie
}
