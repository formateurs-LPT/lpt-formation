// Semaine des formateurs (07/12, espace de Kevin) : de quoi faire le compte
// rendu de chaque journée et le récap de la semaine de chaque formateur.
// La semaine va du mardi matin au lundi soir : le lundi, les formateurs
// envoient les rapports de la semaine passée ; le mardi, on repart à zéro.
// Lecture seule. Les salles encore ouvertes sont lues dans les tables en
// direct, les salles fermées dans leur archive (session_history), qui garde
// formés, réponses et journal des modules.
import { sbSelect } from '@/lib/supabase'

const JOUR = 86400000
export const HEURE_COMPTE_RENDU = 19 // compte rendu du jour et récap de la semaine
export const HEURE_RAPPORTS = 17 // le lundi : rapports envoyés ou non
export const QUIZ_JOURS = [
  { cle: 'j1', nom: 'Quiz Jour 1', ids: ['quiz-j1'] },
  { cle: 'j2', nom: 'Quiz Jour 2', ids: ['quiz-j2'] },
  { cle: 'j3', nom: 'Quiz Jour 3', ids: ['quiz-final', 'quiz-final-belgique'] },
]

// Semaines spéciales (21/12, Noël) : formation du lundi au jeudi. La semaine
// commence alors le lundi 0 h, le récap s'ouvre le jeudi à 19 h et les
// rapports sont vérifiés le vendredi à 17 h. Dates = lundis.
export const SEMAINES_SPECIALES = ['2026-12-21', '2026-12-28']
const lundiSpecial = (maintenant) => {
  for (const iso of SEMAINES_SPECIALES) {
    const [y, m, j] = iso.split('-').map(Number)
    const debut = new Date(y, m - 1, j)
    const fin = new Date(y, m - 1, j + 7)
    if (maintenant >= debut && maintenant < fin) return debut
  }
  return null
}
export const semaineSpeciale = (maintenant = new Date()) => !!lundiSpecial(maintenant)

// Mardi 0 h de la semaine en cours (le lundi appartient encore à la semaine passée),
// sauf semaine spéciale (lundi 0 h)
export function debutSemaine(maintenant = new Date()) {
  const special = lundiSpecial(maintenant)
  if (special) return special
  const d = new Date(maintenant); d.setHours(0, 0, 0, 0)
  const recul = (d.getDay() + 5) % 7 // mardi → 0, mercredi → 1, … lundi → 6
  d.setDate(d.getDate() - recul)
  // Lundi qui suit une semaine spéciale : la semaine passée est déjà finie
  const veille = new Date(d); veille.setDate(veille.getDate() - 1)
  const avant = lundiSpecial(veille)
  if (avant) { const fin = new Date(avant); fin.setDate(fin.getDate() + 7); if (fin > d) return fin }
  return d
}
export const debutJour = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }
const isoJour = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
// Le récap de la semaine s'ouvre le vendredi à 19 h (et reste ouvert jusqu'au lundi soir) ;
// semaine spéciale : le jeudi à 19 h
export function recapOuvert(maintenant = new Date()) {
  const j = maintenant.getDay()
  if (semaineSpeciale(maintenant)) return j === 5 || j === 6 || j === 0 || (j === 4 && maintenant.getHours() >= HEURE_COMPTE_RENDU)
  // Lundi qui suit une semaine spéciale : la nouvelle semaine vient de commencer
  if (debutSemaine(maintenant).getDay() === 1) return false
  return j === 6 || j === 0 || j === 1 || (j === 5 && maintenant.getHours() >= HEURE_COMPTE_RENDU)
}
export const jourRecap = (maintenant = new Date()) => semaineSpeciale(maintenant) ? 'jeudi' : 'vendredi'
// Rapports aux managers : vérifiés le lundi à 17 h ; semaine spéciale : le vendredi
// à 17 h (et le week-end). null = rien à afficher ce jour-là, sinon 'attente' ou 'verifie'
export function etatRapports(maintenant = new Date()) {
  const j = maintenant.getDay()
  const special = semaineSpeciale(maintenant)
  const jour = special ? 5 : 1
  if (special && (j === 6 || j === 0)) return 'verifie'
  if (j !== jour) return null
  // Le lundi qui suit une semaine spéciale, ses rapports ont déjà été vérifiés
  if (!special && debutSemaine(maintenant).getDay() === 1) return null
  return maintenant.getHours() >= HEURE_RAPPORTS ? 'verifie' : 'attente'
}
export const jourRapports = (maintenant = new Date()) => semaineSpeciale(maintenant) ? 'vendredi' : 'lundi'
export const rapportsVerifies = (maintenant = new Date()) => etatRapports(maintenant) === 'verifie'
export const compteRenduOuvert = (jour, maintenant = new Date()) =>
  jour < debutJour(maintenant) || maintenant.getHours() >= HEURE_COMPTE_RENDU

export async function chargerSemaine(maintenant = new Date()) {
  const debut = debutSemaine(maintenant).getTime()
  const fin = debut + 7 * JOUR
  // Salles rattachées à un formateur, ouvertes au plus tôt le dimanche d'avant
  // (une salle ouverte le lundi pour préparer la semaine en fait partie)
  const depuis = new Date(debut - 2 * JOUR).toISOString()
  // week_date des rapports de cette semaine (lundi de la semaine où ils sont écrits)
  const lundi = isoJour(new Date(debutSemaine(maintenant).getDay() === 1 ? debut : debut - JOUR))
  const [sessions, archives, rapports] = await Promise.all([
    sbSelect('sessions', `label=not.is.null&room_type=neq.test&created_at=gte.${depuis}&select=code,label,room_type,status,created_at`),
    sbSelect('session_history', `session_date=gte.${depuis}&select=trainer_name,participants,code:quiz_results->>room_code,label:quiz_results->>label,type:quiz_results->>room_type,answers:quiz_results->answers,journal:quiz_results->room_state->journal_modules,active_time:quiz_results->room_state->active_time`),
    sbSelect('formation_reports', `week_date=eq.${lundi}&trainer_name=neq.__auto_eval__&select=trainer_name,collaborateur,mail:stats_snapshot->>mail_sent_at`),
  ])
  const ouvertes = (sessions || []).filter(s => s.status === 'active')
  const codes = ouvertes.map(s => encodeURIComponent(s.code)).join(',')
  const [etats, presents, reponses] = ouvertes.length ? await Promise.all([
    sbSelect('trainer_state', `trainer=in.(${codes})&select=trainer,journal:state->journal_modules,active_time:state->active_time`),
    sbSelect('participants', `session_code=in.(${codes})&select=session_code,name,joined_at`),
    sbSelect('quiz_answers', `session_code=in.(${codes})&created_at=gte.${new Date(debut).toISOString()}&select=session_code,module_id,question_idx,collaborateur,is_correct,created_at`),
  ]) : [[], [], []]

  // Une salle = { code, label, room_type, participants, answers, journal, active_time }
  const salles = []
  for (const s of ouvertes) {
    const etat = (etats || []).find(e => e.trainer === s.code) || {}
    salles.push({
      code: s.code, label: s.label, room_type: s.room_type,
      participants: (presents || []).filter(p => p.session_code === s.code),
      answers: (reponses || []).filter(r => r.session_code === s.code),
      journal: Array.isArray(etat.journal) ? etat.journal : [],
      active_time: etat.active_time || {},
    })
  }
  for (const a of archives || []) {
    if (!a.code || a.type === 'test' || salles.some(s => s.code === a.code)) continue
    salles.push({
      code: a.code, label: a.label || `— ${a.trainer_name}`, room_type: a.type,
      participants: a.participants || [], answers: a.answers || [],
      journal: Array.isArray(a.journal) ? a.journal : [], active_time: a.active_time || {},
    })
  }

  // Regroupées par formateur ; seules les vraies sessions (des formés, et de
  // l'activité dans la semaine) comptent
  const parFormateur = {}
  for (const s of salles) {
    const [mode, prenom] = (s.label || '').split(' — ')
    if (!prenom || !s.participants.length) continue
    const journal = s.journal.filter(e => e.t >= debut && e.t < fin)
    const answers = s.answers.filter(r => { const t = new Date(r.created_at).getTime(); return t >= debut && t < fin })
    if (!journal.length && !answers.length) continue
    const f = parFormateur[prenom] || (parFormateur[prenom] = { prenom, mode, codes: [], formes: new Set(), journal: [], answers: [], active_time: {} })
    f.codes.push(s.code)
    s.participants.forEach(p => p.name && f.formes.add(p.name.trim()))
    f.journal.push(...journal)
    f.answers.push(...answers)
    Object.assign(f.active_time, s.active_time)
  }
  const formateurs = Object.values(parFormateur).map(f => analyser({ ...f, formes: [...f.formes] }, rapports || []))
    .sort((a, b) => a.prenom.localeCompare(b.prenom))
  return { debut, fin, lundi, formateurs }
}

// Temps par module à partir du journal : chaque lancement dure jusqu'à
// l'action suivante de la journée (au plus 4 h)
function analyser(f, rapports) {
  const journal = [...f.journal].sort((a, b) => a.t - b.t)
  const answers = f.answers.map(r => ({ ...r, t: new Date(r.created_at).getTime() }))
  const jours = {}
  const jourDe = (t) => { const k = debutJour(t); return jours[k] || (jours[k] = { jour: k, evenements: [], journal: [], answers: [] }) }
  journal.forEach(e => { const j = jourDe(e.t); j.journal.push(e); j.evenements.push(e.t) })
  answers.forEach(r => { const j = jourDe(r.t); j.answers.push(r); j.evenements.push(r.t) })

  const listeJours = Object.values(jours).sort((a, b) => a.jour - b.jour).map(j => {
    const debut = Math.min(...j.evenements), fin = Math.max(...j.evenements)
    const modules = {}
    const ajouter = (m, t, d) => {
      const x = modules[m] || (modules[m] = { m, debut: t, temps: 0 })
      x.debut = Math.min(x.debut, t); x.temps += d
    }
    let pause = 0
    // Déroulé de la journée : chaque lancement (ou retour à l'accueil) avec son heure de fin
    const deroule = []
    j.journal.forEach((e, k) => {
      const suivant = j.journal[k + 1]?.t ?? Math.max(fin, e.t)
      const d = Math.min(suivant - e.t, 4 * 3600000)
      if (e.m) ajouter(e.m, e.t, d); else pause += d
      if (d > 0 || e.m) deroule.push({ m: e.m || null, debut: e.t, fin: e.t + d })
    })
    // Journées sans journal (avant le 04/12) ou module absent du journal :
    // temps entre la première et la dernière réponse
    const parModule = {}
    j.answers.forEach(r => { const x = parModule[r.module_id] || (parModule[r.module_id] = []); x.push(r.t) })
    for (const [m, ts] of Object.entries(parModule)) {
      if (modules[m]) continue
      ajouter(m, Math.min(...ts), Math.max(...ts) - Math.min(...ts))
      deroule.push({ m, debut: Math.min(...ts), fin: Math.max(...ts) })
    }
    deroule.sort((a, b) => a.debut - b.debut)
    // Lisible : passages de moins d'une minute à l'accueil retirés, morceaux
    // d'un même module qui se suivent regroupés
    const derouleLisible = []
    for (const x of deroule) {
      if (!x.m && x.fin - x.debut < 60000) continue
      const prec = derouleLisible[derouleLisible.length - 1]
      if (prec && prec.m === x.m) prec.fin = Math.max(prec.fin, x.fin)
      else derouleLisible.push({ ...x })
    }
    const quiz = QUIZ_JOURS.filter(q => j.answers.some(r => q.ids.includes(r.module_id))).map(q => resumeQuiz(q, j.answers, f.formes))
    return {
      jour: j.jour, debut, fin, deroule: derouleLisible,
      modules: Object.values(modules).sort((a, b) => a.debut - b.debut),
      tempsModules: Object.values(modules).reduce((s, x) => s + x.temps, 0),
      pause, quiz,
      formesActifs: new Set(j.answers.map(r => r.collaborateur)).size,
    }
  })

  const modulesSemaine = {}
  listeJours.forEach(j => j.modules.forEach(x => {
    const y = modulesSemaine[x.m] || (modulesSemaine[x.m] = { m: x.m, temps: 0, jours: 0 })
    y.temps += x.temps; y.jours += 1
  }))
  const quiz = QUIZ_JOURS.map(q => resumeQuiz(q, answers, f.formes))
  // Rapports aux managers : un par formé de la semaine (qui que soit l'envoyeur)
  const envoyes = f.formes.filter(n => rapports.some(r => r.collaborateur?.trim() === n && r.mail))
  return {
    prenom: f.prenom, mode: f.mode, codes: f.codes, formes: f.formes,
    jours: listeJours, quiz,
    modules: Object.values(modulesSemaine).sort((a, b) => b.temps - a.temps),
    tempsModules: listeJours.reduce((s, j) => s + j.tempsModules, 0),
    connexion: Object.entries(f.active_time || {}).map(([nom, s]) => ({ nom, secondes: Number(s) || 0 })).sort((a, b) => b.secondes - a.secondes),
    rapports: { envoyes, manquants: f.formes.filter(n => !envoyes.includes(n)) },
  }
}

// Un quiz Jour 1/2/3 : fait ou non, quand, par combien de formés, réussite
function resumeQuiz(q, answers, formes) {
  const lignes = answers.filter(r => q.ids.includes(r.module_id))
  if (!lignes.length) return { ...q, fait: false }
  const ts = lignes.map(r => r.t ?? new Date(r.created_at).getTime())
  const qui = new Set(lignes.map(r => r.collaborateur))
  return {
    ...q, fait: true, le: Math.min(...ts), fin: Math.max(...ts),
    formes: qui.size, sur: Math.max(formes.length, qui.size),
    questions: new Set(lignes.map(r => r.question_idx)).size,
    reussite: Math.round((lignes.filter(r => r.is_correct).length / lignes.length) * 100),
  }
}
