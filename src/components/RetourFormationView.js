'use client'
import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { sbSelect, sbUpsert, getSharedState } from '@/lib/supabase'
import { getLevelInfo } from '@/lib/scoring'
import { classifyMagasin } from '@/lib/formationCategories'
import { MODULE_DATA, moduleDataPour } from '@/lib/modulesData'
import CompteRenduManager from './CompteRenduManager'
import { BilanFormationContent } from '@/app/bilan-formation/page'
import { getManagers, canonicalMagasinLabel } from '@/lib/managersData'
import { DIRECTEURS } from '@/lib/directeursData'
import { PUBLIC_ORIGIN } from '@/lib/sessionCode'
import { themeForAnswer, DIRECT_THEME_MODULES, TRANSVERSAL_MODULE_IDS, longueurQuizAuMoment } from '@/lib/quizThemeMap'
import { LIPTO_J1, LIBELLE_LIPTO_J1, liptoEnQuizJ1, longueursPartiesJ1 } from '@/lib/liptoRapport'
import { extractPrenom } from '@/lib/participantNames'
import { calculerSeries } from '@/lib/quizClassement'
import { readTrainerMode } from '@/lib/trainerMode'

// ── Constantes ────────────────────────────────────────────────────

const THEMES_FRANCE = [
  'entreprise', 'types-verres', 'pdm', 'optique', 'offres',
  'verre-progressif', 'trame-accueil', 'montures',
  'remboursement-france', 'parcours-rembourses', 'lpt-sante',
]
const THEMES_BELGIQUE = [
  'entreprise', 'types-verres', 'pdm', 'optique', 'offres',
  'verre-progressif', 'trame-accueil', 'montures', 'mutuelles-inami',
]

export const CATEGORY_META = {
  paris:    { label: 'Île de France', sub: 'Présentiel Paris',     icon: '🏢', color: '#0089ba', rgb: '0,137,186',   themes: THEMES_FRANCE   },
  province: { label: 'Visio Province', sub: 'Formation à distance', icon: '💻', color: '#7c3aed', rgb: '124,58,237',  themes: THEMES_FRANCE   },
  belgique: { label: 'Belgique',       sub: 'Présentiel Belgique',  icon: '🇧🇪', color: '#db2777', rgb: '219,39,119',  themes: THEMES_BELGIQUE },
}

export const STATUS_OPTIONS = [
  { key: 'maitrise',    label: 'Maîtrisé',        color: '#16a34a', bg: '#dcfce7', border: '#bbf7d0', icon: '✓' },
  { key: 'en-cours',    label: 'En cours',         color: '#d97706', bg: '#fef3c7', border: '#fde68a', icon: '◑' },
  { key: 'notions',     label: 'Quelques notions', color: '#f97316', bg: '#fff7ed', border: '#fed7aa', icon: '◔' },
  { key: 'non-compris', label: 'Pas compris',      color: '#dc2626', bg: '#fee2e2', border: '#fecaca', icon: '✗' },
]

function toStars(v) {
  if (typeof v === 'number') return v
  if (v === 'maitrise')    return 5
  if (v === 'en-cours')    return 3
  if (v === 'notions')     return 2
  if (v === 'non-compris') return 1
  return 0
}

function starsDisplay(v) {
  const n = toStars(v)
  if (!n) return null
  return [1,2,3,4,5].map(s => s <= n ? '⭐' : '☆').join('')
}

/** Extrait le prénom depuis "Prénom NOM" (les mots tout-caps = nom de famille) */
function formatDuration(seconds) {
  const h = Math.floor(seconds / 3600)
  const m = Math.round((seconds % 3600) / 60)
  if (h > 0) return `${h}h${String(m).padStart(2, '0')}`
  return `${m}min`
}

/** Adresse mail LPT : 1ère lettre du prénom + nom de famille, sans accents/espaces */
function buildLptEmail(prenom, nom) {
  const clean = s => (s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '') // retire les accents
    .replace(/[^a-zA-Z-]/g, '').toLowerCase()
  const p = clean(prenom)
  const n = clean(nom)
  if (!p || !n) return ''
  return `${p[0]}${n}@lunettespourtous.com`
}

function effectiveCat(e) {
  return e._forceCat || classifyMagasin(e.magasin) || 'province'
}

function getWeekDate() {
  const d = new Date()
  const day = d.getDay()
  d.setDate(d.getDate() - day + (day === 0 ? -6 : 1))
  return d.toISOString().slice(0, 10)
}

/**
 * Index des salles déjà terminées, tous formateurs confondus. Quand une salle
 * est clôturée (endActiveRoom → archiveAndPurgeRoom), ses données sont copiées
 * dans session_history.quiz_results (JSONB) PUIS supprimées des tables live
 * (participants, quiz_answers, module_results…). Sans cet index, un formé dont
 * la salle a été terminée retombe à 0 point alors que ses résultats existent
 * bel et bien — juste déplacés dans l'archive.
 * On ne filtre volontairement PAS par trainer_name : ce champ est une
 * correspondance exacte et sensible à la casse, et ne reflète pas forcément
 * qui consulte le retour de formation (passage de main Kevin/Quentin en
 * cours de semaine, variante de casse du nom…) — un mauvais match rendait
 * une salle entière invisible. Chaque formé n'y retrouve de toute façon que
 * SES points, filtrés par collaborateur juste en dessous.
 * Par formé, on regroupe les salles archivées à moins de 6 jours de sa salle
 * la plus récente (au lieu de ne garder QUE la plus récente) : le présentiel
 * se joue souvent sur plusieurs jours avec parfois un passage de main
 * formateur en cours de semaine (nouvelle salle recréée) — ne garder que la
 * toute dernière salle perdait les points des jours précédents. Au-delà de
 * cette fenêtre, on ignore : sinon quelqu'un passé par plusieurs salles à
 * plusieurs SEMAINES d'écart verrait ses points s'additionner à tort et
 * grimper artificiellement devant les autres (incident Nadège).
 * Un seul fetch, partagé entre tous les formés (voir appelants).
 */
// Salles archivées où un formé apparaît — filtrées côté serveur (jsonb
// « contient ») et réduites aux 3 champs utiles : avant, tout l'historique
// (11 Mo, ~25 s) était téléchargé à chaque ouverture de fiche (03/12).
// Mis en cache 2 min par formé : la liste puis la fiche ne refont pas l'appel.
const ARCHIVE_CHAMPS = 'select=session_code,session_date,answers:quiz_results->answers,module_results:quiz_results->module_results,active_time:quiz_results->room_state->active_time'
const archiveCache = new Map() // nom → { t, promesse }
function archivesDuFormé(name) {
  const deja = archiveCache.get(name)
  if (deja && Date.now() - deja.t < 120000) return deja.promesse
  const contient = (cle) => encodeURIComponent(JSON.stringify({ [cle]: [{ collaborateur: name }] }))
  const promesse = Promise.all([
    sbSelect('session_history', `${ARCHIVE_CHAMPS}&quiz_results=cs.${contient('answers')}`).catch(() => []),
    sbSelect('session_history', `${ARCHIVE_CHAMPS}&quiz_results=cs.${contient('module_results')}`).catch(() => []),
  ]).then(([a, b]) => [...(a || []), ...(b || [])])
  archiveCache.set(name, { t: Date.now(), promesse })
  return promesse
}

// names : les formés concernés (obligatoire pour rester rapide)
export async function fetchArchiveIndex(names = []) {
  const parSalle = new Map()
  for (const lignes of await Promise.all([...new Set(names.filter(Boolean))].map(archivesDuFormé))) {
    for (const l of lignes) {
      if (parSalle.has(l.session_code)) continue
      parSalle.set(l.session_code, { session_date: l.session_date, quiz_results: { answers: l.answers || [], module_results: l.module_results || [], room_state: { active_time: l.active_time || {} } } })
    }
  }
  const rows = [...parSalle.values()].sort((x, y) => String(y.session_date).localeCompare(String(x.session_date)))
  const roomsByName = {}
  for (const row of rows || []) {
    const qr = row.quiz_results
    if (!qr || typeof qr !== 'object') continue
    const modRows = qr.module_results || []
    const ansRows = qr.answers || []
    const activeTime = qr.room_state?.active_time || {}
    const date = row.session_date ? new Date(row.session_date).getTime() : 0
    const namesInRoom = new Set([
      ...modRows.map(m => m.collaborateur).filter(Boolean),
      ...ansRows.map(a => a.collaborateur).filter(Boolean),
      ...Object.keys(activeTime),
    ])
    for (const n of namesInRoom) {
      ;(roomsByName[n] ||= []).push({
        date,
        moduleRows: modRows.filter(m => m.collaborateur === n),
        answerRows: ansRows.filter(a => a.collaborateur === n),
        activeSeconds: activeTime[n] || 0,
      })
    }
  }

  const WINDOW_MS = 6 * 24 * 60 * 60 * 1000
  const moduleByName = {}
  const answerByName = {}
  const activeSecondsByName = {}
  for (const [name, entries] of Object.entries(roomsByName)) {
    entries.sort((a, b) => b.date - a.date)
    const mostRecent = entries[0].date
    const kept = entries.filter(e => mostRecent - e.date <= WINDOW_MS)
    moduleByName[name] = kept.flatMap(e => e.moduleRows)
    answerByName[name] = kept.flatMap(e => e.answerRows)
    activeSecondsByName[name] = kept.reduce((s, e) => s + (e.activeSeconds || 0), 0)
  }
  return { moduleByName, answerByName, activeSecondsByName }
}

/**
 * Temps d'activité écran (onglet au premier plan) d'un formé, cette semaine —
 * signal RELATIF à comparer à la moyenne du groupe (voir addActiveSeconds).
 * Plus aucun filtre par salle : somme le temps de TOUTES ses salles (live +
 * archive, toujours fusionnées) — même principe que fetchModuleAndQuizRows.
 */
export async function fetchActiveSeconds(name, archiveIndexPromise) {
  const participantRows = await sbSelect(
    'participants',
    `name=eq.${encodeURIComponent(name)}`
  ).catch(() => [])
  const codes = [...new Set((participantRows || []).map(p => p.session_code).filter(Boolean))]

  const [stateRows, archiveIndex] = await Promise.all([
    codes.length
      ? sbSelect('trainer_state', `trainer=in.(${codes.map(c => encodeURIComponent(c)).join(',')})`).catch(() => [])
      : Promise.resolve([]),
    archiveIndexPromise,
  ])
  const liveSeconds = (stateRows || []).reduce((sum, row) => {
    let state = row.state
    if (typeof state === 'string') { try { state = JSON.parse(state) } catch { state = {} } }
    return sum + (state?.active_time?.[name] || 0)
  }, 0)

  return liveSeconds + (archiveIndex?.activeSecondsByName?.[name] || 0)
}

/**
 * Résultats quiz d'un formé — plus aucun filtre par salle : on prend TOUTES
 * ses réponses (live + archive fusionnées), peu importe dans quelle salle
 * elles ont été données. Avant, un scope par session_code (via la table
 * participants) faisait disparaître à tort les réponses données dans une
 * salle recréée après une clôture manuelle (incident IDF du 13/08) — un
 * formé a un compte de points individuel, pas un compte par salle.
 * L'archive (salles déjà closes, cf. fetchArchiveIndex) reste limitée à
 * une fenêtre de 6 jours autour de l'activité la plus récente pour éviter
 * qu'un passage plusieurs SEMAINES plus tôt ne gonfle artificiellement le
 * score (incident Nadège) — mais n'est plus ignorée dès qu'une donnée live
 * existe : les deux sont toujours fusionnées.
 */
export async function fetchModuleAndQuizRows(name, archiveIndexPromise) {
  const [moduleRows, answerRows, archiveIndex] = await Promise.all([
    sbSelect('module_results', `collaborateur=eq.${encodeURIComponent(name)}`),
    sbSelect('quiz_answers',   `collaborateur=eq.${encodeURIComponent(name)}`),
    archiveIndexPromise,
  ])

  // Simulation Lipto de fin de Jour 1 à la place du Quiz Jour 1 quand c'est elle qui a été jouée (23/12)
  const toutes = [...(answerRows || []), ...(archiveIndex?.answerByName?.[name] || [])]
  const longueurs = await longueursPartiesJ1(toutes).catch(() => ({}))
  return {
    moduleRows: [...(moduleRows || []), ...(archiveIndex?.moduleByName?.[name] || [])],
    answerRows: liptoEnQuizJ1(toutes, longueurs),
  }
}

// Même formule que CompteRenduManager.js (le compte rendu réellement envoyé au
// manager) — la barre affichée pendant la saisie doit annoncer le même taux.
// Petite tendance jour par jour du taux de bonnes réponses sur un thème —
// un jour = une barre, plus foncé/vert = meilleur taux ce jour-là. N'est
// affiché que s'il y a au moins 2 jours de données (sinon rien à comparer).
function ThemeTrendSparkline({ byDay }) {
  const days = Object.keys(byDay || {}).sort()
  if (days.length < 2) return null
  const BAR_W = 7
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 20 }} title="Tendance jour par jour">
      {days.map(day => {
        const { correct, total } = byDay[day]
        const rate = total ? correct / total : 0
        const color = rate >= 0.7 ? '#16a34a' : rate >= 0.4 ? '#d97706' : '#dc2626'
        const h = Math.max(3, Math.round(rate * 20))
        const label = new Date(day).toLocaleDateString('fr-FR', { weekday: 'short' })
        return (
          <div
            key={day}
            title={`${label} — ${correct}/${total} (${Math.round(rate * 100)}%)`}
            style={{ width: BAR_W, height: h, borderRadius: 2, background: color }}
          />
        )
      })}
    </div>
  )
}

function computeRate(assessments) {
  const vals = Object.values(assessments || {}).filter(Boolean)
  if (!vals.length) return null
  const score = vals.reduce((s, v) => s + (v === 'maitrise' ? 1 : v === 'en-cours' ? 0.667 : v === 'notions' ? 0.333 : 0), 0)
  return Math.round((score / vals.length) * 100)
}

/** Statut acquis/non-acquis suggéré à partir du taux de bonnes réponses aux quiz du thème */
function suggestStatusFromRate(rate) {
  if (rate >= 85) return 'maitrise'
  if (rate >= 60) return 'en-cours'
  if (rate >= 35) return 'notions'
  return 'non-compris'
}

function joinFr(list) {
  if (list.length === 0) return ''
  if (list.length === 1) return list[0]
  return `${list.slice(0, -1).join(', ')} et ${list[list.length - 1]}`
}

/**
 * Génère un brouillon de "mot du formateur" à partir de ce qui est déjà
 * renseigné dans la fiche (thèmes, attitude/participation/compréhension,
 * appréciation) — aucune IA, juste un assemblage déterministe et gratuit,
 * toujours modifiable ensuite par le formateur.
 */
function buildDraftComment({ prenom, themes, assessments, attitudeStatus, attitudeNote, participationStatus, participationNote, comprehensionStatus, comprehensionNote, appreciation, globalRate, notesSemaine }) {
  const p = prenom || 'Le/La formé(e)'
  const labelsFor = status => themes.filter(t => assessments[t] === status).map(t => MODULE_DATA[t]?.label || t)
  const sentences = []

  const maitrise   = labelsFor('maitrise')
  const enCours    = labelsFor('en-cours')
  const notions    = labelsFor('notions')
  const nonCompris = labelsFor('non-compris')

  if (maitrise.length)   sentences.push(`${p} maîtrise ${joinFr(maitrise)}.`)
  if (enCours.length)    sentences.push(`${p} est encore en cours d'acquisition sur ${joinFr(enCours)}.`)
  if (notions.length)    sentences.push(`${p} a quelques notions sur ${joinFr(notions)}, à consolider.`)
  if (nonCompris.length) sentences.push(`${p} n'a pas encore acquis ${joinFr(nonCompris)}, à retravailler en priorité.`)

  if (globalRate !== null && globalRate !== undefined) {
    sentences.push(`Taux global de bonnes réponses aux quiz : ${globalRate}%.`)
  }

  if (attitudeStatus && attitudeStatus !== 'ras') {
    const label = COMMENTAIRE_OPTS.find(o => o.key === attitudeStatus)?.label?.toLowerCase()
    sentences.push(`Attitude générale jugée « ${label} »${attitudeNote ? ` : ${attitudeNote}` : '.'}`)
  }
  if (participationStatus && participationStatus !== 'ras') {
    const label = COMMENTAIRE_OPTS.find(o => o.key === participationStatus)?.label?.toLowerCase()
    sentences.push(`Participation jugée « ${label} »${participationNote ? ` : ${participationNote}` : '.'}`)
  }
  if (comprehensionStatus && comprehensionStatus !== 'ras') {
    const label = COMMENTAIRE_OPTS.find(o => o.key === comprehensionStatus)?.label?.toLowerCase()
    sentences.push(`Compréhension des contenus jugée « ${label} »${comprehensionNote ? ` : ${comprehensionNote}` : '.'}`)
  }

  const appMeta = APPRECIATIONS.find(o => o.key === appreciation)
  if (appMeta) sentences.push(appMeta.label + '.')

  const draft = sentences.join(' ')
  // Notes prises au fil de la semaine par le formateur : reprises telles
  // quelles (aucune IA), en paragraphe séparé pour rester lisibles même si
  // ce sont des remarques en vrac jour par jour.
  if (notesSemaine && notesSemaine.trim()) {
    return [draft, notesSemaine.trim()].filter(Boolean).join('\n\n')
  }
  return draft
}

function CorrectButton({ onClick, loading }) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      style={{
        padding: '5px 12px', borderRadius: 8, border: '1px solid #e5e7eb',
        background: loading ? '#ffffff' : '#f5f6f8',
        color: loading ? '#4b5563' : '#6366f1',
        fontSize: 11, fontWeight: 700, cursor: loading ? 'default' : 'pointer',
        fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 6,
        transition: 'all .15s',
      }}
    >
      {loading ? '⏳ Correction…' : '✦ Corriger'}
    </button>
  )
}

function RateBar({ rate }) {
  if (rate === null) return (
    <div style={{ fontSize: 13, color: '#6b7280', fontStyle: 'italic' }}>
      Remplissez les thèmes ci-dessus pour calculer le taux d'acquisition
    </div>
  )
  const color = rate >= 75 ? '#16a34a' : rate >= 50 ? '#d97706' : '#dc2626'
  const label = rate >= 75 ? 'Bonne acquisition' : rate >= 50 ? 'Acquisition partielle' : 'À renforcer'
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#14161a' }}>Taux d'acquisition global</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontSize: 28, fontWeight: 800, color }}>{rate}%</span>
          <span style={{ fontSize: 12, fontWeight: 600, color }}>{label}</span>
        </div>
      </div>
      <div style={{ height: 10, background: '#e5e7eb', borderRadius: 99, overflow: 'hidden' }}>
        <div style={{ width: `${rate}%`, height: '100%', background: color, borderRadius: 99, transition: 'width .5s' }} />
      </div>
    </div>
  )
}

// ── Fiche formé ───────────────────────────────────────────────────

const APPRECIATIONS = [
  { key: 'tres-bon',        label: 'Je pense que ça peut être un très bon élément',          solidBg: '#16a34a' },
  { key: 'ca-va-le-faire',  label: 'Je pense que ça va le faire',                            solidBg: '#84cc16' },
  { key: 'accompagnement',  label: "Aura vraiment besoin d'accompagnement mais ça ira !",    solidBg: '#d97706' },
  { key: 'complique',       label: 'Je pense que ça va être très compliqué',                 solidBg: '#dc2626' },
]

const COMMENTAIRE_OPTS = [
  { key: 'ras',            label: 'Rien à signaler', color: '#16a34a', bg: '#dcfce7', border: '#bbf7d0' },
  { key: 'peut-mieux',    label: 'Peut mieux faire', color: '#d97706', bg: '#fef3c7', border: '#fde68a' },
  { key: 'attention',     label: 'Attention',         color: '#dc2626', bg: '#fee2e2', border: '#fecaca' },
]

// ── Nouveau design de l'outil (maquette 2 « liste + fiche », 03/12) ──

const PONCTUALITE_OPTS = [
  { key: 'heure',   label: 'À l’heure', ton: 'v' },
  { key: 'retard',  label: 'Retards',   ton: 'o' },
  { key: 'absence', label: 'Absences',  ton: 'r' },
]
const TON_STATUT = { maitrise: 'v', 'en-cours': 'o', notions: 'o2', 'non-compris': 'r' }
// Couleur du % de quiz d'un thème : mêmes seuils que le niveau posé automatiquement
const TON_PC = { maitrise: 'bon', 'en-cours': 'moyen', notions: 'notions', 'non-compris': 'faible' }
const COULEURS_FORMES = ['#5e5ce6', '#ff9f0a', '#30b0c7', '#34c759', '#ff375f', '#af52de', '#0a84ff', '#a2845e']
const initiales = (nm) => (nm || '').split(/\s+/).filter(Boolean).slice(0, 2).map(m => m[0]).join('').toUpperCase()
const sansAccent = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
// Libellé lisible d'un résultat (les exercices de saisie n'ont pas d'entrée dans MODULE_DATA)
function libelleModule(moduleId, label) {
  const saisie = /^optique-saisie-r(\d+)$/.exec(moduleId || '')
  if (saisie) return `Saisie d’ordonnances · round ${saisie[1]}`
  return label && label !== moduleId ? label : (MODULE_DATA[moduleId]?.label || moduleId)
}

// Quiz du parcours (J1, J2, J3) : base du « XP / max » vu par le formateur et le manager
// J1 : le Quiz Jour 1, ou la Simulation Lipto de fin de Jour 1 jouée à sa place (23/12)
const quizDuParcours = (cat) => ['quiz-j1', LIPTO_J1, 'quiz-j2', cat === 'belgique' ? 'quiz-final-belgique' : 'quiz-final']

// XP gagnés sur les 3 quiz du parcours et maximum possible : 10 XP par bonne
// réponse + bonus de série (5 XP aux 3e et 4e d'affilée, 10 XP à partir de la
// 5e) — soit 20 × questions − 30 pour un sans-faute (J1 570, J2 370, J3 570).
function xpDuParcours(answerRows, categoryKey) {
  const ids = quizDuParcours(categoryKey)
  const lignes = (answerRows || []).filter(r => ids.includes(r.module_id) && (r.question_idx ?? 0) < 100)
  const parQuestion = {}
  for (const r of lignes) parQuestion[`${r.module_id}:${r.question_idx}`] = r
  const bonnes = Object.values(parQuestion).filter(r => r.is_correct).length
  const bonus = Object.values(calculerSeries(lignes)).reduce((t, x) => t + x.bonus, 0)
  const avecLipto = lignes.some(r => r.module_id === LIPTO_J1)
  const max = ids.reduce((t, mid) => {
    if (mid === 'quiz-j1' && avecLipto) return t // la simulation Lipto remplace le Quiz Jour 1
    const prevues = longueurQuizAuMoment(mid, moduleDataPour(mid, categoryKey === 'belgique')?.quiz?.length || 0, lignes)
    const repondues = Object.keys(parQuestion).filter(k => k.startsWith(`${mid}:`)).length // ancien J3 à 32 questions
    const n = Math.max(prevues, repondues)
    return t + (n ? 20 * n - 30 : 0)
  }, 0)
  return { xp: bonnes * 10 + bonus, max }
}

// Chiffres du compte rendu (quiz J1/J2/J3 avec la moyenne du groupe, % par
// thème, XP) recalculés depuis l'archive de la salle — pour les fiches de
// l'historique enregistrées sans `rapport_donnees` (avant le 03/12). Lecture
// seule : rien n'est réécrit dans la fiche (22/12, demande de Kevin).
async function chiffresDepuisArchives(name, weekDate, categoryKey) {
  if (!name || !weekDate) return null
  const debut = new Date(`${weekDate}T00:00:00Z`).getTime()
  const salles = (await archivesDuFormé(name)).filter(s => {
    const t = new Date(s.session_date).getTime()
    return t >= debut - 3 * 86400000 && t <= debut + 28 * 86400000 // salle archivée jusqu'à 4 semaines après
  })
  const parId = new Map()
  for (const s of salles) for (const a of (s.answers || [])) parId.set(a.id ?? `${a.session_code}:${a.collaborateur}:${a.module_id}:${a.question_idx}`, a)
  const lignes = liptoEnQuizJ1([...parId.values()].filter(a => a.collaborateur && (a.question_idx ?? 0) < 100))
  const parFormé = {}
  for (const a of lignes) (parFormé[a.collaborateur] ||= []).push(a)
  const mesLignes = parFormé[name]
  if (!mesLignes?.length) return null

  const belge = categoryKey === 'belgique'
  const scoreQuiz = (rows, mid) => {
    const q = {}
    for (const r of rows) if (r.module_id === mid) q[r.question_idx] = r.is_correct
    const repondues = Object.keys(q).length
    if (!repondues) return null
    const total = Math.max(longueurQuizAuMoment(mid, moduleDataPour(mid, belge)?.quiz?.length || 0, rows), repondues)
    return { score: Object.values(q).filter(Boolean).length, total }
  }
  const parTheme = (rows) => {
    const res = {}
    const ajoute = (t, c, n) => { if (!t || !n) return; (res[t] ||= { c: 0, n: 0 }); res[t].c += c; res[t].n += n }
    const vus = {}
    for (const r of rows) vus[`${r.module_id}:${r.question_idx}`] = r
    for (const r of Object.values(vus)) {
      if (DIRECT_THEME_MODULES.has(r.module_id)) ajoute(r.module_id, r.is_correct ? 1 : 0, 1)
      else if (TRANSVERSAL_MODULE_IDS.has(r.module_id)) ajoute(themeForAnswer(r.module_id, r.question_idx, r.created_at), r.is_correct ? 1 : 0, 1)
    }
    return res
  }
  const moy = (l) => l.length ? Math.round((l.reduce((a, b) => a + b, 0) / l.length) * 100) : null

  const quiz = {}
  for (const mid of [...quizDuParcours(categoryKey), 'simulation-accueil']) {
    const moi = scoreQuiz(mesLignes, mid)
    if (!moi) continue
    const groupe = Object.values(parFormé).map(rows => scoreQuiz(rows, mid)).filter(Boolean).map(s => s.score / s.total)
    quiz[mid] = { ...moi, groupe: moy(groupe) }
  }
  const groupeThemes = {}
  for (const rows of Object.values(parFormé)) {
    for (const [t, v] of Object.entries(parTheme(rows))) { (groupeThemes[t] ||= { c: 0, n: 0 }); groupeThemes[t].c += v.c; groupeThemes[t].n += v.n }
  }
  const themes = {}
  for (const [t, v] of Object.entries(parTheme(mesLignes))) {
    const g = groupeThemes[t]
    themes[t] = { pct: Math.round((v.c / v.n) * 100), groupe: g?.n ? Math.round((g.c / g.n) * 100) : null }
  }
  const { xp, max } = xpDuParcours(mesLignes, categoryKey)
  return { quiz, themes, xp, xp_max: max, source: 'archive' }
}

const RF_CSS = `
.rf-plein { position: fixed; inset: 0; z-index: 300; background: #f5f5f7; overflow-y: auto; overscroll-behavior: contain; }
.rf-plein-barre { position: sticky; top: 0; z-index: 30; height: 52px; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; padding: 0 16px; background: rgba(255,255,255,.85); backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px); border-bottom: .5px solid rgba(0,0,0,.1); font: 600 15px -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif; color: #1d1d1f; }
.rf-quitter { justify-self: start; border: none; background: #f0f0f3; color: #1d1d1f; border-radius: 980px; padding: 7px 14px; font: inherit; font-size: 14px; cursor: pointer; }
.rf-quitter:hover { background: #e5e5ea; }
.rf-split { min-height: calc(100vh - 52px); display: grid; grid-template-columns: 270px minmax(0, 1fr); background: #f5f5f7; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif; -webkit-font-smoothing: antialiased; color: #1d1d1f; letter-spacing: -.01em; }
.rf-split button { font-family: inherit; cursor: pointer; }
.rf-cote { background: #f6f6f8; border-right: .5px solid #d2d2d7; display: flex; flex-direction: column; position: sticky; top: 52px; align-self: start; height: calc(100vh - 52px); }
.rf-cote-haut { padding: 16px 14px 8px; }
.rf-cote-haut h3 { font-size: 21px; font-weight: 700; letter-spacing: -.3px; margin: 6px 0 0; }
.rf-meta { font-size: 13.5px; color: #515154; margin-top: 2px; }
.rf-meta .rf-alerte { color: #d70015; }
.rf-recherche { width: 100%; box-sizing: border-box; margin-top: 12px; background: #e3e3e8; border: none; border-radius: 9px; padding: 7px 10px; font: inherit; font-size: 14px; color: #1d1d1f; outline: none; }
.rf-recherche:focus { box-shadow: 0 0 0 3px rgba(0,113,227,.3); }
.rf-liste { padding: 4px 8px; overflow: auto; flex: 1; display: flex; flex-direction: column; gap: 2px; }
.rf-item { all: unset; box-sizing: border-box; cursor: pointer; display: flex; align-items: center; gap: 10px; padding: 9px 10px; border-radius: 10px; }
.rf-item:hover { background: rgba(0,0,0,.04); }
.rf-item.on { background: #0071e3; color: #fff; }
.rf-item .ini { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; color: #fff; font-size: 12px; font-weight: 700; flex-shrink: 0; }
.rf-item .txt { min-width: 0; flex: 1; display: flex; flex-direction: column; }
.rf-item .n { font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rf-item .s { font-size: 12.5px; color: #515154; font-variant-numeric: tabular-nums; }
.rf-item.on .s { color: rgba(255,255,255,.85); }
.rf-item .etat { font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 20px; white-space: nowrap; }
.etat.afinir { background: #ececf0; color: #6e6e73; } .etat.prete { background: #e9f6ec; color: #248a3d; } .etat.envoyee { background: #e8f1fc; color: #0071e3; }
.rf-item.on .etat { background: rgba(255,255,255,.22); color: #fff; }
.rf-cote-bas { padding: 12px 14px 14px; border-top: .5px solid #d2d2d7; }
.rf-prog { height: 4px; border-radius: 4px; background: #e3e3e8; overflow: hidden; margin-top: 8px; }
.rf-prog i { display: block; height: 100%; background: #34c759; border-radius: 4px; }
.rf-detail { min-width: 0; padding-bottom: 40px; }
.rf-btn { border: none; border-radius: 980px; padding: 8px 16px; font-size: 13.5px; font-weight: 600; white-space: nowrap; transition: filter .15s; }
.rf-btn:hover { filter: brightness(.96); }
.rf-btn.p { background: #0071e3; color: #fff; }
.rf-btn.s { background: #e8e8ed; color: #1d1d1f; }
.rf-btn.ok { background: #e9f6ec; color: #248a3d; }
.rf-btn.off { background: transparent; color: #a1a1a6; border: 1px dashed #d2d2d7; cursor: default; }
.rf-btn.plein { width: 100%; margin-top: 12px; padding: 10px; }
.rf-btn:disabled { opacity: .6; cursor: default; }
.rf-lien { all: unset; cursor: pointer; color: #0071e3; font-size: 13.5px; font-weight: 500; }
.rf-fiche { min-width: 0; }
.rf-chargement { padding: 60px 20px; text-align: center; color: #a1a1a6; font-size: 14px; }
.rf-tete { position: sticky; top: 58px; z-index: 5; background: rgba(245,245,247,.85); backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px); border-bottom: .5px solid rgba(0,0,0,.08); padding: 12px 24px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.rf-tete h2 { font-size: 24px; font-weight: 700; letter-spacing: -.3px; margin: 0; }
.rf-tete-btns { display: flex; gap: 8px; flex-wrap: wrap; }
.rf-corps { max-width: 820px; margin: 0 auto; padding: 18px 24px 0; }
.rf-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; }
.rf-stat { background: #fff; border-radius: 14px; padding: 12px 14px; }
.rf-stat .t { font-size: 13.5px; color: #515154; font-weight: 500; }
.rf-stat .v { font-size: 30px; font-weight: 600; letter-spacing: -.5px; margin-top: 2px; }
.rf-stat .v.bon { color: #248a3d; } .rf-stat .v.moyen { color: #c46b00; } .rf-stat .v.faible { color: #d70015; } .rf-stat .v.vide { color: #c7c7cc; }
.rf-stat .s { font-size: 13px; color: #515154; margin-top: 2px; }
.rf-stat.xp { background: #1d1d1f; color: #fff; }
.rf-stat.xp .t, .rf-stat.xp .s { color: rgba(255,255,255,.85); }
.rf-info { margin-top: 12px; border-radius: 12px; padding: 10px 14px; font-size: 12.5px; line-height: 1.45; }
.rf-info b { display: block; font-size: 13px; }
.rf-info.orange { background: #fdf2e3; color: #8a4b00; }
.rf-seg { display: inline-flex; background: #eeeef0; border-radius: 9px; padding: 2px; gap: 2px; flex-shrink: 0; }
.rf-seg button { border: none; background: transparent; font-size: 13.5px; font-weight: 500; color: #515154; padding: 6px 11px; border-radius: 7px; white-space: nowrap; transition: background .15s, color .15s; }
.rf-seg button:hover:not(.on) { background: rgba(0,0,0,.05); color: #1d1d1f; }
.rf-seg button.on { background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.12), 0 0 0 .5px rgba(0,0,0,.04); font-weight: 600; }
.rf-seg button.on.v { background: #28a745; color: #fff; } .rf-seg button.on.o { background: #f29100; color: #fff; } .rf-seg button.on.o2 { background: #e8590c; color: #fff; } .rf-seg button.on.r { background: #e5262d; color: #fff; }
.rf-seg.large { display: flex; margin-top: 18px; } .rf-seg.large button { flex: 1; padding: 7px 10px; font-size: 13px; }
.rf-titre { font-size: 13px; font-weight: 700; color: #3a3a3c; text-transform: uppercase; letter-spacing: .4px; margin: 24px 14px 8px; display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.rf-titre > span { text-transform: none; letter-spacing: 0; font-weight: 400; color: #515154; display: inline-flex; align-items: center; gap: 6px; }
.rf-titre-btns { gap: 12px !important; }
.rf-point { display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: #0071e3; flex-shrink: 0; }
.rf-groupe { background: #fff; border-radius: 14px; overflow: hidden; }
.rf-groupe.pad { padding: 14px 16px; }
.rf-ligne { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 14px 12px 18px; border-bottom: .5px solid #e5e5ea; }
.rf-ligne:last-child { border-bottom: none; }
.rf-ligne.col { flex-direction: column; align-items: stretch; gap: 8px; }
.rf-ligne-h { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.rf-ligne.bas { background: #fafafc; }
.rf-ligne-t { font-size: 16px; font-weight: 500; display: flex; align-items: center; gap: 8px; min-width: 0; }
.rf-ligne-t .pc { font-size: 12.5px; font-weight: 600; padding: 2px 8px; border-radius: 20px; font-variant-numeric: tabular-nums; background: #eeeef0; color: #515154; }
.rf-ligne-t .pc.bon { background: #e3f5e8; color: #1e7a35; } .rf-ligne-t .pc.moyen { background: #fdf0dc; color: #a35a00; } .rf-ligne-t .pc.faible { background: #fde4e5; color: #c01018; } .rf-ligne-t .pc.notions { background: #fde8d8; color: #b3440a; }
.rf-taux { font-size: 14px; font-weight: 600; white-space: nowrap; font-variant-numeric: tabular-nums; color: #6e6e73; }
.rf-taux.bon { color: #248a3d; } .rf-taux.moyen { color: #c46b00; } .rf-taux.faible { color: #d70015; }
.rf-taux span { color: #6e6e73; font-weight: 400; }
.rf-barre { flex: 1; height: 6px; background: #eeeef0; border-radius: 6px; overflow: hidden; max-width: 260px; }
.rf-barre i { display: block; height: 100%; border-radius: 6px; } .rf-barre i.bon { background: #34c759; } .rf-barre i.moyen { background: #ff9f0a; } .rf-barre i.faible { background: #ff3b30; }
.rf-details { margin-top: 12px; }
.rf-details summary { cursor: pointer; list-style: none; color: #0071e3; font-size: 14.5px; font-weight: 500; padding: 4px 14px 8px; }
.rf-details summary::-webkit-details-marker { display: none; }
.rf-details summary::after { content: ' ›'; } .rf-details[open] summary::after { content: ' ⌄'; }
.rf-details.groupe-faible { margin: 16px auto 0; max-width: 820px; padding: 0 24px; box-sizing: border-box; }
.rf-note { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
.rf-texte { width: 100%; box-sizing: border-box; border: none; background: #f5f5f7; border-radius: 10px; padding: 10px 12px; font: inherit; font-size: 15px; color: #1d1d1f; resize: vertical; outline: none; line-height: 1.5; }
.rf-texte:focus { box-shadow: 0 0 0 3px rgba(0,113,227,.25); background: #fff; }
.rf-texte.nu { background: transparent; padding: 0; } .rf-texte.nu:focus { box-shadow: none; }
.rf-aide { font-size: 13.5px; color: #515154; line-height: 1.5; margin-bottom: 10px; }
.rf-choix { all: unset; box-sizing: border-box; cursor: pointer; display: flex; align-items: center; gap: 12px; width: 100%; padding: 13px 18px; border-bottom: .5px solid #e5e5ea; font-size: 16px; color: #3a3a3c; }
.rf-choix:last-child { border-bottom: none; }
.rf-choix:hover { background: #fafafc; }
.rf-choix i { width: 12px; height: 12px; border-radius: 50%; flex-shrink: 0; opacity: .3; }
.rf-choix.on { font-weight: 700; color: #1d1d1f; background: #f0f6ff; } .rf-choix.on i { opacity: 1; }
.rf-choix b { margin-left: auto; color: #0071e3; }
.rf-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; margin-top: 16px; }
.rf-suivant { max-width: 820px; margin: 22px auto 0; padding: 0 24px; display: flex; justify-content: flex-end; box-sizing: border-box; }
/* ── Fiche en étapes, tuiles de niveaux (maquettes B + C, 03/12) ── */
.rf-corps { max-width: 860px; }
.rf-voile { position: fixed; inset: 0; z-index: 20; }
.rf-tete2 { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; padding-top: 8px; }
.rf-tete2 h2 { font-size: 28px; font-weight: 700; letter-spacing: -.6px; margin: 0; }
.rf-avatar { width: 54px; height: 54px; border-radius: 50%; background: #5e5ce6; color: #fff; display: grid; place-items: center; font-size: 18px; font-weight: 700; flex-shrink: 0; }
.rf-btn.actif { background: #1d1d1f; color: #fff; }
.rf-resume { display: flex; align-items: center; gap: 20px; flex-wrap: wrap; margin-top: 22px; background: #fff; border-radius: 18px; padding: 16px 22px; }
.rf-anneau { width: 72px; height: 72px; border-radius: 50%; display: grid; place-items: center; flex-shrink: 0; }
.rf-anneau b { width: 56px; height: 56px; border-radius: 50%; background: #fff; display: grid; place-items: center; font-size: 19px; font-weight: 700; }
.rf-resume-t .t { font-size: 13px; color: #515154; }
.rf-resume-t .g { font-size: 17px; font-weight: 600; margin-top: 2px; }
.rf-resume-q { margin-left: auto; display: flex; gap: 24px; text-align: right; }
.rf-resume-q b { display: block; font-size: 21px; font-weight: 600; letter-spacing: -.4px; }
.rf-resume-q span { font-size: 12.5px; color: #515154; white-space: nowrap; }
.rf-resume-q { align-items: center; }
.rf-xp { background: #1d1d1f; color: #fff; border-radius: 14px; padding: 10px 16px; text-align: right; }
.rf-xp b { font-size: 22px !important; } .rf-xp small { font-size: 14px; font-weight: 500; opacity: .75; } .rf-xp span { color: rgba(255,255,255,.8) !important; }
.rf-etapes { scroll-margin-top: 64px; display: flex; justify-content: center; align-items: center; gap: 6px; margin: 26px 0 16px; flex-wrap: wrap; }
.rf-etapes > span > i { width: 26px; height: 1px; background: #d1d1d6; }
.rf-etapes button { border: none; background: none; display: flex; align-items: center; gap: 7px; font-size: 14px; font-weight: 500; color: #86868b; padding: 4px 2px; }
.rf-etapes button b { width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; background: #e8e8ed; color: #6e6e73; }
.rf-etapes button.ok b { background: #34c759; color: #fff; }
.rf-etapes button.on { color: #1d1d1f; font-weight: 600; }
.rf-etapes button.on b { background: #0071e3; color: #fff; }
.rf-carte { background: #fff; border-radius: 22px; padding: 22px 24px; box-shadow: 0 1px 3px rgba(0,0,0,.03), 0 10px 30px rgba(0,0,0,.05); margin-bottom: 14px; }
.rf-carte-h { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; flex-wrap: wrap; margin-bottom: 14px; }
.rf-carte-h h3 { font-size: 19px; font-weight: 700; letter-spacing: -.3px; margin: 0; }
.rf-aide-h { font-size: 13px; color: #6e6e73; }
.rf-tuiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 10px; }
.rf-tuile-zone { position: relative; }
.rf-tuile { width: 100%; border: none; border-radius: 14px; padding: 12px 13px; min-height: 84px; display: flex; flex-direction: column; justify-content: space-between; text-align: left; transition: transform .1s, box-shadow .15s; }
.rf-tuile:hover { box-shadow: 0 0 0 2px rgba(0,0,0,.08); }
.rf-tuile:active { transform: scale(.98); }
.rf-tuile .n { font-size: 14.5px; font-weight: 600; line-height: 1.25; color: #1d1d1f; }
.rf-tuile .b { display: flex; justify-content: space-between; gap: 6px; margin-top: 10px; font-size: 13px; font-weight: 600; }
.rf-tuile .b span:last-child { font-weight: 500; opacity: .8; font-variant-numeric: tabular-nums; }
.t-v { background: #e6f6ea; color: #1e7a35; } .t-o { background: #fff2de; color: #a35a00; } .t-o2 { background: #ffe9dc; color: #b3440a; } .t-r { background: #fde6e7; color: #c01018; } .t-g { background: #f2f2f5; color: #86868b; }
.rf-menu { position: absolute; top: calc(100% + 4px); left: 0; z-index: 21; width: 180px; background: rgba(255,255,255,.97); backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px); border-radius: 12px; box-shadow: 0 10px 40px rgba(0,0,0,.16), 0 0 0 .5px rgba(0,0,0,.08); padding: 5px; }
.rf-menu button { width: 100%; border: none; background: none; display: flex; align-items: center; gap: 9px; padding: 8px 10px; border-radius: 8px; font-size: 14.5px; text-align: left; color: #1d1d1f; }
.rf-menu button:hover { background: #f2f2f5; }
.rf-menu button.on { background: #0071e3; color: #fff; }
.rf-menu i, .rf-pastilles i { width: 9px; height: 9px; border-radius: 50%; flex-shrink: 0; }
.p-v { background: #34c759; } .p-o { background: #ff9f0a; } .p-o2 { background: #ff6b1a; } .p-r { background: #ff3b30; }
.rf-liste-res { display: flex; flex-direction: column; margin-top: 4px; }
.rf-liste-res > div { display: flex; justify-content: space-between; gap: 12px; padding: 8px 14px; font-size: 14.5px; border-bottom: .5px solid #f0f0f2; }
.rf-se { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
.rf-se-carte { background: #f5f5f7; border-radius: 16px; padding: 14px; display: flex; flex-direction: column; }
.rf-se-carte .t { font-size: 13px; color: #515154; }
.rf-se-carte .x { font-size: 16.5px; font-weight: 600; margin: 4px 0 12px; color: #a1a1a6; }
.rf-se-carte.c-v .x { color: #1e7a35; } .rf-se-carte.c-o .x { color: #b35f00; } .rf-se-carte.c-r .x { color: #c01018; }
.rf-pastilles { display: flex; flex-direction: column; gap: 5px; margin-top: auto; }
.rf-pastilles button { border: none; background: #fff; border-radius: 9px; padding: 7px 10px; font-size: 13px; text-align: left; color: #3a3a3c; }
.rf-pastilles button:hover:not(.on) { background: #ececf0; }
.rf-pastilles button.on { color: #fff; font-weight: 600; }
.rf-pastilles button.on.p-v { background: #28a745; } .rf-pastilles button.on.p-o { background: #f29100; } .rf-pastilles button.on.p-r { background: #e5262d; }
.rf-note { margin-top: 14px; display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
.rf-note label { align-self: flex-start; font-size: 13px; font-weight: 600; color: #3a3a3c; }
.rf-appr { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 8px; }
.rf-appr button { border: none; display: flex; align-items: center; gap: 9px; padding: 13px 16px; border-radius: 14px; text-align: left; background: #f2f2f5; font-size: 14.5px; color: #3a3a3c; }
.rf-appr button:hover:not(.on) { background: #e8e8ed; }
.rf-appr button i { width: 10px; height: 10px; border-radius: 50%; }
.rf-appr button.on { background: #1d1d1f; color: #fff; font-weight: 600; }
.rf-envoi { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 4px; }
.rf-carte .rf-texte + .rf-envoi { margin-top: 12px; }
.rf-nav { display: flex; justify-content: space-between; margin-top: 22px; }
@media (max-width: 860px) {
  .rf-resume-q { margin-left: 0; width: 100%; justify-content: space-between; text-align: left; }
  .rf-carte { padding: 18px 16px; }
}
@media (max-width: 860px) {
  .rf-split { grid-template-columns: 1fr; }
  .rf-cote { position: static; max-height: none; border-right: none; border-bottom: .5px solid #d2d2d7; }
  .rf-liste { max-height: 240px; }
  .rf-tete { padding: 10px 16px; }
  .rf-corps { padding: 14px 12px 0; }
  .rf-ligne { flex-wrap: wrap; }
  .rf-seg { flex-wrap: wrap; }
}
`

/**
 * Fusionne plusieurs lignes `formation_reports` d'un même formé (fiche partagée
 * entre formateurs, plusieurs lignes possibles si chaque formateur a sauvegardé
 * sous son propre trainer_name avant/pendant la bascule vers la fiche partagée).
 * Les champs simples viennent de la ligne la plus récente, MAIS les acquis/non
 * acquis par thème sont fusionnés thème par thème (le dernier à avoir noté CE
 * thème gagne) plutôt que remplacés en bloc — sinon un formateur qui sauvegarde
 * ne serait-ce qu'une seule case efface silencieusement tous les acquis déjà
 * notés par un collègue sur les autres thèmes (incident du 12/08 : fiches
 * remplies par Quentin vidées par une sauvegarde plus récente mais partielle).
 */
export function mergeFormationReports(rows) {
  if (!rows?.length) return null
  const chronological = [...rows].sort((a, b) => new Date(a.updated_at || 0) - new Date(b.updated_at || 0))
  const latest = rows.reduce((a, b) => new Date(a.updated_at || 0) > new Date(b.updated_at || 0) ? a : b)
  const snapshot = {}
  const themeAssessments = {}
  for (const row of chronological) {
    const snap = row.stats_snapshot || {}
    const { theme_assessments, ...rest } = snap
    Object.assign(snapshot, rest)
    for (const [theme, val] of Object.entries(theme_assessments || {})) {
      if (val != null) themeAssessments[theme] = val
    }
  }
  snapshot.theme_assessments = themeAssessments
  return { snapshot, trainerName: latest.trainer_name, weekDate: latest.week_date, latestRow: latest }
}

function FicheCollab({ entree, categoryKey, trainerName, weekDate, rank, rankOf, pointsRank, totalPoints = 0, pointsRankOf, myActiveSeconds = 0, groupAvgActiveSeconds = 0, moyennesGroupe = {}, rapportDonnees = null, onSaved }) {
  const [quizData, setQuizData]                 = useState([])
  // Taux de compréhension par thème calculé depuis les vraies réponses aux quiz
  // — { theme: { correct, total } } — affiché à côté de l'évaluation manuelle
  // du formateur, jamais à sa place (le formateur reste seul décisionnaire).
  const [themeQuizStats, setThemeQuizStats]     = useState({})
  const [themeQuizByDay, setThemeQuizByDay]     = useState({}) // { theme: { 'YYYY-MM-DD': {correct, total} } } — tendance
  const [assessments, setAssessments]           = useState({})
  // Thèmes dont le statut vient d'être suggéré automatiquement (taux de quiz)
  // et pas encore confirmé/modifié par le formateur — juste pour l'affichage.
  const [autoSuggestedThemes, setAutoSuggestedThemes] = useState(() => new Set())
  const [attitudeStatus, setAttitudeStatus]     = useState(null)
  const [attitudeNote, setAttitudeNote]         = useState('')
  const [participationStatus, setParticipationStatus] = useState(null)
  const [participationNote, setParticipationNote]     = useState('')
  const [comprehensionStatus, setComprehensionStatus] = useState(null)
  const [comprehensionNote, setComprehensionNote]     = useState('')
  const [appreciation, setAppreciation]         = useState(null)
  // Retards / absences, notés par le formateur pour le manager (03/12)
  const [ponctualite, setPonctualite]           = useState(null) // 'heure' | 'retard' | 'absence'
  const [ponctualiteNote, setPonctualiteNote]   = useState('')
  const [commentaireLibre, setCommentaireLibre] = useState('')
  const [autoEval, setAutoEval]                 = useState(null)
  const [saving, setSaving]                     = useState(false)
  const [loading, setLoading]                   = useState(true)
  const [correcting, setCorrecting]             = useState(null) // 'attitude' | 'participation' | 'comprehension' | 'commentaire'
  const [mailSentAt, setMailSentAt]             = useState(null)
  const [messageFormé, setMessageFormé]         = useState('')
  const [mailFormeSentAt, setMailFormeSentAt]   = useState(null)
  const [showFormePreview, setShowFormePreview] = useState(false)
  const [activeTab, setActiveTab]               = useState('retour') // 'retour' | 'notes'
  const [etape, setEtape]                       = useState(1) // 1 Acquis · 2 Savoir-être · 3 Appréciation · 4 Envoi
  const [menuTheme, setMenuTheme]               = useState(null) // tuile dont le menu de niveau est ouvert
  const etapesRef = useRef(null)
  // Chiffres du compte rendu manager déjà enregistrés dans la fiche ; mis à
  // jour (une seule écriture) dès que la fiche est chargée et qu'ils ont changé
  const rapportEnregistre = useRef(null)
  const allerEtape = (n) => {
    setEtape(n)
    const el = etapesRef.current
    if (el && el.getBoundingClientRect().top < 60) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const [notesSemaine, setNotesSemaine]         = useState('')
  const [globalRate, setGlobalRate]             = useState(null)
  const [globalCounts, setGlobalCounts]         = useState({ correct: 0, total: 0 })
  // week_date du dernier enregistrement trouvé — peut différer de weekDate si la session a eu lieu une semaine précédente
  const [saveWeekDate, setSaveWeekDate]         = useState(weekDate)
  // Fiche partagée entre formateurs : trainer_name de la ligne existante (celui qui
  // l'a créée ou modifiée en dernier). On continue d'écrire dessus quel que soit le
  // formateur connecté, plutôt que de forker une ligne par formateur — sinon Kevin
  // et Quentin auraient chacun leur propre fiche invisible l'un de l'autre.
  const [ownerName, setOwnerName]               = useState(trainerName)
  const [lastEditor, setLastEditor]             = useState(null)
  const themes = CATEGORY_META[categoryKey]?.themes || THEMES_FRANCE
  const name = entree.fullName || `${entree.nom} ${entree.prenom}`.trim()

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const archiveIndexPromise = fetchArchiveIndex([name])
      const [{ moduleRows, answerRows }, reportRow, autoEvalRow] = await Promise.all([
        fetchModuleAndQuizRows(name, archiveIndexPromise),
        // Charge les rapports récents de ce formé, tous formateurs confondus
        // (fiche partagée), quelle que soit la semaine — fusionnés ensuite par
        // mergeFormationReports pour ne jamais perdre un thème déjà noté
        sbSelect('formation_reports', `collaborateur=eq.${encodeURIComponent(name)}&trainer_name=neq.__auto_eval__&order=updated_at.desc&limit=30`),
        // Auto-évaluation la plus récente de ce formé (indépendante du formateur)
        sbSelect('formation_reports', `collaborateur=eq.${encodeURIComponent(name)}&trainer_name=eq.__auto_eval__&order=updated_at.desc&limit=1`),
      ])
      const byModule = {}
      for (const r of moduleRows || []) {
        const mid = r.module_id || r.module
        if (!mid) continue
        const sc = r.score ?? 0
        const tot = r.score_total ?? r.total ?? 0
        if (!byModule[mid] || sc > byModule[mid].score) byModule[mid] = { moduleId: mid, label: MODULE_DATA[mid]?.label || (mid === LIPTO_J1 ? LIBELLE_LIPTO_J1 : mid), score: sc, total: tot }
      }
      // Vrai quiz (question_idx < 100 — le "jeu des questions"/entraînement oral
      // réutilise le même module_id mais avec question_idx >= 100, traité séparément
      // juste après) : toujours calculé depuis quiz_answers, jamais ignoré au
      // prétexte qu'un module_results existe déjà — une ancienne ligne (module déjà
      // fait un jour précédent) bloquait sinon les réponses du jour (incident IDF
      // du 13/08). On garde la source la plus complète des deux.
      const qaByModule = {}
      for (const r of answerRows || []) {
        const mid = r.module_id
        if (!mid || (r.question_idx ?? 0) >= 100) continue
        if (!qaByModule[mid]) qaByModule[mid] = {}
        qaByModule[mid][r.question_idx] = r.is_correct // dernière réponse par question gagne
      }
      for (const [mid, qMap] of Object.entries(qaByModule)) {
        const correct = Object.values(qMap).filter(Boolean).length
        const total = Math.max(longueurQuizAuMoment(mid, MODULE_DATA[mid]?.quiz?.length || 0, answerRows), Object.keys(qMap).length) // quiz Jour 3 passé à 32 questions : total 32
        if (total > 0 && (!byModule[mid] || total >= byModule[mid].total)) {
          byModule[mid] = { moduleId: mid, label: MODULE_DATA[mid]?.label || (mid === LIPTO_J1 ? LIBELLE_LIPTO_J1 : mid), score: correct, total }
        }
      }
      // Jeu des questions / entraînement oral (question_idx >= 100) : toujours
      // compté EN PLUS, même quand le vrai quiz du module a déjà un score —
      // sinon ces bonnes réponses, bien réelles, disparaissaient en silence.
      const gameByModule = {}
      for (const r of answerRows || []) {
        const mid = r.module_id
        if (!mid || (r.question_idx ?? 0) < 100) continue
        if (!gameByModule[mid]) gameByModule[mid] = {}
        gameByModule[mid][r.question_idx] = r.is_correct
      }
      for (const [mid, qMap] of Object.entries(gameByModule)) {
        const correct = Object.values(qMap).filter(Boolean).length
        if (correct === 0) continue
        byModule[`${mid}__jeu`] = {
          moduleId: `${mid}__jeu`,
          label: `${MODULE_DATA[mid]?.label || (mid === LIPTO_J1 ? LIBELLE_LIPTO_J1 : mid)} — Jeu des questions`,
          score: correct,
          total: Object.keys(qMap).length,
        }
      }
      setQuizData(Object.values(byModule))

      // Taux global (quiz + jeu des questions confondus) — même calcul que la
      // page /bilan-formation, pour que l'aperçu formateur soit fidèle
      const totalAns = (answerRows || []).length
      const correctAns = (answerRows || []).filter(r => r.is_correct).length
      setGlobalCounts({ correct: correctAns, total: totalAns })
      setGlobalRate(totalAns ? Math.round((correctAns / totalAns) * 100) : null)

      // Taux de compréhension par thème (basé sur les vraies réponses aux quiz)
      const themeStats = {}
      const addToTheme = (theme, correct, total) => {
        if (!theme || !total) return
        if (!themeStats[theme]) themeStats[theme] = { correct: 0, total: 0 }
        themeStats[theme].correct += correct
        themeStats[theme].total += total
      }
      // Modules mono-thème : leur score déjà calculé (byModule) EST le score du thème
      for (const [mid, m] of Object.entries(byModule)) {
        if (DIRECT_THEME_MODULES.has(mid)) addToTheme(mid, m.score, m.total)
      }
      // Quiz transversaux (quiz-j1, quiz-final) : question par question, chacune
      // vers son propre thème — une seule réponse par question (upsert en base)
      const transversalByQuestion = {}
      for (const r of answerRows || []) {
        if (!TRANSVERSAL_MODULE_IDS.has(r.module_id) || (r.question_idx ?? 0) >= 100) continue
        transversalByQuestion[`${r.module_id}:${r.question_idx}`] = r
      }
      for (const r of Object.values(transversalByQuestion)) {
        addToTheme(themeForAnswer(r.module_id, r.question_idx, r.created_at), r.is_correct ? 1 : 0, 1)
      }
      setThemeQuizStats(themeStats)

      // Tendance jour par jour : une seule réponse par question (created_at posé
      // à la 1ère soumission, cf. commentaire schema), donc chaque ligne de
      // quiz_answers date bien le jour où CETTE question a été traitée.
      const themeOf = (mid, qi, date) => DIRECT_THEME_MODULES.has(mid) ? mid : themeForAnswer(mid, qi, date)
      const byDay = {}
      for (const r of answerRows || []) {
        const qi = r.question_idx ?? 0
        if (qi >= 100 || !r.created_at) continue
        const theme = themeOf(r.module_id, qi, r.created_at)
        if (!theme) continue
        const day = r.created_at.slice(0, 10)
        if (!byDay[theme]) byDay[theme] = {}
        if (!byDay[theme][day]) byDay[theme][day] = { correct: 0, total: 0 }
        byDay[theme][day].total += 1
        if (r.is_correct) byDay[theme][day].correct += 1
      }
      setThemeQuizByDay(byDay)

      const found = mergeFormationReports(reportRow)
      if (found) {
        // Conserve la week_date d'origine pour sauvegarder sur le bon enregistrement
        setSaveWeekDate(found.weekDate || weekDate)
      }
      setOwnerName(found?.trainerName || trainerName)
      const snap = found?.snapshot || {}
      setLastEditor(snap.last_editor || found?.trainerName || null)
      const ownerForSave = found?.trainerName || trainerName
      const weekDateForSave = found?.weekDate || weekDate

      // Suggestion automatique et gratuite des acquis/non-acquis à partir du
      // taux de quiz par thème, uniquement pour les thèmes jamais évalués par
      // un formateur (on ne touche jamais à une évaluation déjà posée) et avec
      // au moins 2 réponses (pas de suggestion sur un coup de chance/malchance
      // isolé). Le formateur corrige ensuite d'un clic si besoin.
      // Depuis le 03/12 (demande de Kevin) : un niveau posé automatiquement
      // (theme_auto) SUIT les réponses — il est recalculé à chaque ouverture,
      // jusqu'à ce que le formateur le change à la main (il sort alors de
      // theme_auto et n'est plus jamais modifié par l'app).
      const existingAssessments = snap.theme_assessments || {}
      const autoAvant = new Set(snap.theme_auto || [])
      const suggested = {}
      for (const theme of themes) {
        if (existingAssessments[theme] && !autoAvant.has(theme)) continue // posé à la main
        const qs = themeStats[theme]
        if (!qs || qs.total < 2) continue
        suggested[theme] = suggestStatusFromRate(Math.round((qs.correct / qs.total) * 100))
      }
      const themeAuto = [...new Set([...[...autoAvant].filter(t => existingAssessments[t]), ...Object.keys(suggested)])]
      const nextAssessments = { ...existingAssessments, ...suggested }
      setAssessments(nextAssessments)
      setAutoSuggestedThemes(new Set(themeAuto))
      const aChange = Object.keys(suggested).some(t => existingAssessments[t] !== suggested[t]) || themeAuto.length !== autoAvant.size
      if (aChange) {
        // Écrit directement à partir de `snap` (valeurs fraîchement chargées),
        // jamais via buildSnap()/l'état React ici : au tout premier passage de
        // loadData pour ce formé, attitudeStatus/commentaireLibre/etc. dans le
        // state n'ont pas encore été mis à jour (setState est asynchrone) —
        // passer par buildSnap() aurait écrasé les vraies données déjà en base
        // avec ces valeurs par défaut vides (même classe de bug que l'incident
        // « fiche partagée » du 13/08).
        sbUpsert(
          'formation_reports',
          {
            collaborateur: name,
            trainer_name: ownerForSave,
            week_date: weekDateForSave,
            status: 'draft',
            stats_snapshot: {
              ...snap,
              theme_assessments: nextAssessments,
              theme_auto: themeAuto,
              attitude_status: snap.attitude_status || null,
              attitude_note: snap.attitude_note || '',
              participation_status: snap.participation_status || null,
              participation_note: snap.participation_note || '',
              comprehension_status: snap.comprehension_status || null,
              comprehension_note: snap.comprehension_note || '',
              appreciation: snap.appreciation || null,
              commentaire_libre: snap.commentaire_libre || '',
              magasin: entree.magasin || '',
              mail_sent_at: snap.mail_sent_at || null,
              message_formateur_forme: snap.message_formateur_forme || '',
              mail_forme_sent_at: snap.mail_forme_sent_at || null,
              notes_semaine: snap.notes_semaine || '',
              points_rank: pointsRank ?? null,
              points_rank_of: pointsRankOf ?? null,
              total_points: totalPoints ?? 0,
              last_editor: trainerName,
            },
            updated_at: new Date().toISOString(),
          },
          'collaborateur,week_date,trainer_name'
        ).catch(() => {})
      }
      setAttitudeStatus(snap.attitude_status || null)
      setAttitudeNote(snap.attitude_note || '')
      setParticipationStatus(snap.participation_status || null)
      setParticipationNote(snap.participation_note || '')
      setComprehensionStatus(snap.comprehension_status || null)
      setComprehensionNote(snap.comprehension_note || '')
      setAppreciation(snap.appreciation || null)
      setPonctualite(snap.ponctualite || null)
      setPonctualiteNote(snap.ponctualite_note || '')
      setCommentaireLibre(snap.commentaire_libre || '')
      setMailSentAt(snap.mail_sent_at || null)
      setMessageFormé(snap.message_formateur_forme || '')
      setMailFormeSentAt(snap.mail_forme_sent_at || null)
      setNotesSemaine(snap.notes_semaine || '')
      rapportEnregistre.current = snap.rapport_donnees || null
      setAutoEval(autoEvalRow?.[0]?.stats_snapshot?.auto_eval || null)
    } catch (e) {
      console.error('[RetourFormation] loadData', e)
    } finally {
      setLoading(false)
    }
  }, [name, trainerName, weekDate])

  useEffect(() => { loadData() }, [loadData])

  useEffect(() => {
    if (loading || !rapportDonnees) return
    if (JSON.stringify(rapportDonnees) === JSON.stringify(rapportEnregistre.current)) return
    rapportEnregistre.current = rapportDonnees
    saveSnapshot(buildSnap({ rapport_donnees: rapportDonnees }))
  }, [loading, rapportDonnees]) // eslint-disable-line react-hooks/exhaustive-deps

  const buildSnap = (overrides = {}) => ({
    theme_assessments: assessments,
    theme_auto: [...autoSuggestedThemes],
    attitude_status: attitudeStatus,
    attitude_note: attitudeNote,
    participation_status: participationStatus,
    participation_note: participationNote,
    comprehension_status: comprehensionStatus,
    comprehension_note: comprehensionNote,
    appreciation,
    ponctualite,
    ponctualite_note: ponctualiteNote,
    commentaire_libre: commentaireLibre,
    magasin: entree.magasin || '',
    mail_sent_at: mailSentAt,
    message_formateur_forme: messageFormé,
    mail_forme_sent_at: mailFormeSentAt,
    notes_semaine: notesSemaine,
    rapport_donnees: rapportDonnees || rapportEnregistre.current || null,
    // Classement figé au moment de l'envoi (le stats_snapshot remplace tout à
    // chaque sauvegarde, donc on le reporte par défaut pour ne pas l'écraser
    // après un envoi si le formateur retouche la fiche ensuite)
    points_rank: pointsRank ?? null,
    points_rank_of: pointsRankOf ?? null,
    total_points: totalPoints ?? 0,
    ...overrides,
  })

  const saveSnapshot = async (patch) => {
    setSaving(true)
    try {
      setLastEditor(trainerName)
      await sbUpsert(
        'formation_reports',
        {
          collaborateur: name,
          week_date: saveWeekDate,
          trainer_name: ownerName,
          status: 'draft',
          stats_snapshot: { ...patch, last_editor: trainerName },
          updated_at: new Date().toISOString(),
        },
        'collaborateur,week_date,trainer_name'
      )
      onSaved?.(patch) // tient à jour l'état « À finir / Prête / Envoyée » de la liste
    } catch (e) {
      console.error('[RetourFormation] save', e)
    } finally {
      setSaving(false)
    }
  }

  const setThemeStatus = async (moduleId, status) => {
    const next = { ...assessments, [moduleId]: status === assessments[moduleId] ? null : status }
    setAssessments(next)
    // Changé à la main : le thème ne suit plus les réponses des quiz
    const nextSuggested = new Set(autoSuggestedThemes)
    nextSuggested.delete(moduleId)
    setAutoSuggestedThemes(nextSuggested)
    await saveSnapshot(buildSnap({ theme_assessments: next, theme_auto: [...nextSuggested] }))
  }

  const handleAttitudeStatus = async (key) => {
    const next = attitudeStatus === key ? null : key
    const note = next === 'ras' ? '' : attitudeNote
    setAttitudeStatus(next)
    if (next === 'ras') setAttitudeNote('')
    await saveSnapshot(buildSnap({ attitude_status: next, attitude_note: note }))
  }

  const handleAttitudeNote = async (val) => {
    setAttitudeNote(val)
    await saveSnapshot(buildSnap({ attitude_note: val }))
  }

  const handleParticipationStatus = async (key) => {
    const next = participationStatus === key ? null : key
    const note = next === 'ras' ? '' : participationNote
    setParticipationStatus(next)
    if (next === 'ras') setParticipationNote('')
    await saveSnapshot(buildSnap({ participation_status: next, participation_note: note }))
  }

  const handleParticipationNote = async (val) => {
    setParticipationNote(val)
    await saveSnapshot(buildSnap({ participation_note: val }))
  }

  const handleComprehensionStatus = async (key) => {
    const next = comprehensionStatus === key ? null : key
    const note = next === 'ras' ? '' : comprehensionNote
    setComprehensionStatus(next)
    if (next === 'ras') setComprehensionNote('')
    await saveSnapshot(buildSnap({ comprehension_status: next, comprehension_note: note }))
  }

  const handleComprehensionNote = async (val) => {
    setComprehensionNote(val)
    await saveSnapshot(buildSnap({ comprehension_note: val }))
  }

  const handlePonctualite = async (key) => {
    const next = ponctualite === key ? null : key
    const note = next === 'heure' ? '' : ponctualiteNote
    setPonctualite(next)
    if (next === 'heure') setPonctualiteNote('')
    await saveSnapshot(buildSnap({ ponctualite: next, ponctualite_note: note }))
  }

  const handlePonctualiteNote = async (val) => {
    setPonctualiteNote(val)
    await saveSnapshot(buildSnap({ ponctualite_note: val }))
  }

  const toggleAppreciation = async (key) => {
    const next = appreciation === key ? null : key
    setAppreciation(next)
    await saveSnapshot(buildSnap({ appreciation: next }))
  }

  const rate = computeRate(assessments)
  const [showReport, setShowReport] = useState(false)
  const [downloadingPdf, setDownloadingPdf] = useState(false)
  const reportRef = useRef(null)
  const pendingDownloadRef = useRef(false)

  // Génère un vrai fichier PDF téléchargeable (pas de boîte de dialogue
  // d'impression) à partir du rapport une fois affiché normalement dans la
  // modale — un rendu hors-écran donnait une capture vide avec html2canvas.
  useEffect(() => {
    if (!showReport || !pendingDownloadRef.current) return
    pendingDownloadRef.current = false
    const t = setTimeout(async () => {
      try {
        const html2pdf = (await import('html2pdf.js')).default
        await html2pdf()
          .set({
            filename: `Compte-rendu-${name.replace(/\s+/g, '-')}.pdf`,
            margin: 10,
            image: { type: 'jpeg', quality: 0.95 },
            html2canvas: { scale: 2, backgroundColor: '#ffffff' },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
          })
          .from(reportRef.current)
          .save()
      } catch (e) {
        console.error('Génération PDF échouée', e)
      } finally {
        setDownloadingPdf(false)
        setShowReport(false)
      }
    }, 200)
    return () => clearTimeout(t)
  }, [showReport, name])

  const handleDownloadPdf = () => {
    if (downloadingPdf) return
    setDownloadingPdf(true)
    pendingDownloadRef.current = true
    setShowReport(true)
  }

  const reportData = {
    collaborateur: name,
    trainerName,
    weekDate: saveWeekDate,
    categoryKey,
    assessments,
    attitudeStatus,
    attitudeNote,
    participationStatus,
    participationNote,
    comprehensionStatus,
    comprehensionNote,
    appreciation,
    ponctualite,
    ponctualiteNote,
    magasin: entree.magasin || '',
    rapportDonnees: rapportDonnees || rapportEnregistre.current || null,
    commentaireLibre,
    autoEval,
    pointsRank,
    pointsRankOf,
    totalPoints,
  }

  const reportUrl = typeof window !== 'undefined'
    ? `${PUBLIC_ORIGIN}/rapport/?c=${encodeURIComponent(name)}&w=${saveWeekDate}&t=${encodeURIComponent(ownerName)}&cat=${categoryKey}`
    : ''

  const copyLink = () => {
    if (!reportUrl) return
    navigator.clipboard.writeText(reportUrl).catch(() => {})
  }

  const managers = getManagers(entree.magasin)

  // Retour envoyé au formé lui-même — distinct du compte rendu manager.
  const bilanUrl = typeof window !== 'undefined'
    ? `${PUBLIC_ORIGIN}/bilan-formation/?c=${encodeURIComponent(name)}&w=${saveWeekDate}&t=${encodeURIComponent(ownerName)}&cat=${categoryKey}`
    : ''
  // Collaborateurs belges : la fiche Belgique (demande de Thomas, 11/12)
  const fichePratiqueUrl = `${PUBLIC_ORIGIN}/${categoryKey === 'belgique' ? 'fiche-belgique' : 'fiche-pratique'}/`
  const formeEmail = buildLptEmail(entree.prenom, entree.nom)
  const formePrenom = extractPrenom(entree.prenom || name) || name.split(' ')[0]

  const buildFormeMailto = () => {
    const subject = encodeURIComponent('Ton retour de formation')
    const messageBloc = messageFormé.trim() ? `\n${messageFormé.trim()}\n` : ''
    const body = encodeURIComponent(
      `Salut ${formePrenom},\n\n` +
      `Voici mon retour suite à la formation. Les points non maîtrisés ne sont pas un reproche, c'est simplement des points à travailler, et c'est parfaitement normal en sortie de formation — pas d'inquiétude !\n` +
      `${messageBloc}\n` +
      `Tu trouveras dans ce mail :\n` +
      `- Ta fiche récapitulative de la formation, qui reprend dans les grandes lignes les thèmes abordés : ${bilanUrl}\n` +
      `- La fiche pratique à garder sous la main : ${fichePratiqueUrl}\n\n` +
      `Si tu as des questions, n'hésite pas, tu peux répondre à ce mail pour me demander.\n\n` +
      `Bonnes ventes à toi !\n\n` +
      `${trainerName}\n` +
      `Formateur — Lunettes Pour Tous`
    )
    return `mailto:${formeEmail}?subject=${subject}&body=${body}`
  }

  const handleSendToForme = async () => {
    if (!formeEmail) return
    window.location.href = buildFormeMailto()
    const now = new Date().toISOString()
    setMailFormeSentAt(now)
    await saveSnapshot(buildSnap({ mail_forme_sent_at: now }))
  }

  const correctWithLT = async (text) => {
    const params = new URLSearchParams({ text, language: 'fr' })
    const res = await fetch('https://api.languagetool.org/v2/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    })
    const data = await res.json()
    const matches = (data.matches || []).filter(m => m.replacements?.length)
    if (!matches.length) return null
    const sorted = [...matches].sort((a, b) => b.offset - a.offset)
    let corrected = text
    for (const m of sorted) {
      corrected = corrected.slice(0, m.offset) + m.replacements[0].value + corrected.slice(m.offset + m.length)
    }
    return corrected
  }

  const handleCorrectAttitude = async () => {
    if (!attitudeNote.trim() || correcting) return
    setCorrecting('attitude')
    try {
      const corrected = await correctWithLT(attitudeNote)
      if (corrected) await handleAttitudeNote(corrected)
    } catch (e) { console.error('Correction échouée', e) } finally { setCorrecting(null) }
  }

  const handleCorrectParticipation = async () => {
    if (!participationNote.trim() || correcting) return
    setCorrecting('participation')
    try {
      const corrected = await correctWithLT(participationNote)
      if (corrected) await handleParticipationNote(corrected)
    } catch (e) { console.error('Correction échouée', e) } finally { setCorrecting(null) }
  }

  const handleCorrectComprehension = async () => {
    if (!comprehensionNote.trim() || correcting) return
    setCorrecting('comprehension')
    try {
      const corrected = await correctWithLT(comprehensionNote)
      if (corrected) await handleComprehensionNote(corrected)
    } catch (e) { console.error('Correction échouée', e) } finally { setCorrecting(null) }
  }

  const handleCorrectCommentaire = async () => {
    if (!commentaireLibre.trim() || correcting) return
    setCorrecting('commentaire')
    try {
      const corrected = await correctWithLT(commentaireLibre)
      if (corrected) {
        setCommentaireLibre(corrected)
        await saveSnapshot(buildSnap({ commentaire_libre: corrected }))
      }
    } catch (e) { console.error('Correction échouée', e) } finally { setCorrecting(null) }
  }

  const handlePrefillComment = async () => {
    const draft = buildDraftComment({
      prenom: entree.prenom || name.split(' ')[0],
      themes, assessments,
      attitudeStatus, attitudeNote,
      participationStatus, participationNote,
      comprehensionStatus, comprehensionNote,
      appreciation,
      globalRate,
      notesSemaine,
    })
    if (!draft) return
    if (commentaireLibre.trim() && !window.confirm('Remplacer le texte actuel par un résumé généré à partir de la fiche ?')) return
    setCommentaireLibre(draft)
    await saveSnapshot(buildSnap({ commentaire_libre: draft }))
  }

  const sendToManager = () => {
    if (!managers.length || !reportUrl) return
    const emails  = managers.map(m => m.email).join(',')
    const prenom  = entree.prenom || name.split(' ')[0]
    const greeting = managers.length > 1
      ? managers.map(m => extractPrenom(m.name)).join(' et ')
      : extractPrenom(managers[0].name)
    const isPlural = managers.length > 1
    const subject = encodeURIComponent(`Retour formation ${prenom}`)
    const body = encodeURIComponent(
      `Hello ${greeting},\n\n` +
      `Voici le lien pour accéder au compte rendu de ${prenom} :\n\n` +
      `${reportUrl}\n\n` +
      (isPlural
        ? `Si vous avez des questions ou si vous voulez qu'on échange à son sujet, je suis bien sûr disponible, n'hésitez pas !\n\n` +
          `Bonne journée à vous.\n\n`
        : `Si tu as des questions ou si tu veux qu'on échange à son sujet, je suis bien sûr disponible, n'hésite pas !\n\n` +
          `Bonne journée à toi.\n\n`
      ) +
      `${trainerName}\n` +
      `Formateur — Lunettes Pour Tous`
    )
    window.location.href = `mailto:${emails}?subject=${subject}&body=${body}`
    const now = new Date().toISOString()
    setMailSentAt(now)
    saveSnapshot(buildSnap({ mail_sent_at: now })).catch(() => {})
  }

  if (loading) return (
    <div className="rf-fiche"><div className="rf-chargement">Chargement…</div></div>
  )

  return (
    <>
    {/* Modal compte rendu */}
    {showReport && (
      <div
        onClick={e => { if (e.target === e.currentTarget) setShowReport(false) }}
        style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)',
          overflowY: 'auto', padding: '24px 16px 48px',
        }}
      >
        {/* Barre d'actions */}
        <div style={{
          maxWidth: 780, margin: '0 auto 16px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap',
        }}>
          <button
            onClick={() => setShowReport(false)}
            style={{
              padding: '8px 18px', borderRadius: 20, border: '1px solid rgba(255,255,255,0.3)',
              background: 'rgba(255,255,255,0.12)', color: '#fff',
              fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
            }}
          >
            ← Fermer
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={copyLink}
              style={{
                padding: '8px 18px', borderRadius: 20, border: '1px solid rgba(0,171,233,0.5)',
                background: 'rgba(0,171,233,0.15)', color: '#00abe9',
                fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
              }}
            >
              🔗 Copier le lien manager
            </button>
            <button
              onClick={() => window.print()}
              style={{
                padding: '8px 18px', borderRadius: 20, border: '1px solid rgba(255,255,255,0.2)',
                background: 'rgba(255,255,255,0.1)', color: '#fff',
                fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
              }}
            >
              🖨️ Imprimer
            </button>
          </div>
        </div>
        <div ref={reportRef} className="print-report-area">
          <CompteRenduManager data={reportData} />
        </div>
      </div>
    )}

    {/* Aperçu du bilan envoyé au formé — exactement ce qu'il verra en ouvrant le lien */}
    {showFormePreview && (
      <div
        onClick={e => { if (e.target === e.currentTarget) setShowFormePreview(false) }}
        style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)',
          overflowY: 'auto', padding: '24px 16px 48px',
        }}
      >
        <div style={{ maxWidth: 560, margin: '0 auto 16px' }}>
          <button
            onClick={() => setShowFormePreview(false)}
            style={{
              padding: '8px 18px', borderRadius: 20, border: '1px solid rgba(255,255,255,0.3)',
              background: 'rgba(255,255,255,0.12)', color: '#fff',
              fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
            }}
          >
            ← Fermer
          </button>
        </div>
        <BilanFormationContent
          collaborateur={name}
          categoryKey={categoryKey}
          assessments={assessments}
          message={messageFormé}
          globalRate={globalRate}
          globalCounts={globalCounts}
        />
      </div>
    )}

    <div className="rf-fiche">
      {/* Menu ouvert sur une tuile : un clic à côté le referme */}
      {menuTheme && <div className="rf-voile" onClick={() => setMenuTheme(null)} />}

      <div className="rf-corps">

      {/* En-tête : formé, magasin, rang, XP, état d'enregistrement, actions */}
      <div className="rf-tete2">
        <span className="rf-avatar">{initiales(name)}</span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h2>{name}</h2>
          <div className="rf-meta">
            <span className={entree.magasin ? '' : 'rf-alerte'}>{entree.magasin ? canonicalMagasinLabel(entree.magasin) : 'Magasin non renseigné'}</span>
            {pointsRank && pointsRankOf ? <span> · {pointsRank}{ordFR(pointsRank)} du groupe sur {pointsRankOf}</span> : null}
            <span> · {saving ? 'Enregistrement…' : '✓ enregistré'}</span>
            {lastEditor && lastEditor !== trainerName && <span> · dernière saisie par {lastEditor}</span>}
          </div>
        </div>
        <div className="rf-tete-btns">
          <button className={`rf-btn s${activeTab === 'notes' ? ' actif' : ''}`} onClick={() => setActiveTab(activeTab === 'notes' ? 'retour' : 'notes')}>
            Notes{notesSemaine.trim() ? ' •' : ''}
          </button>
          <button className="rf-btn s" onClick={() => setShowReport(true)}>Aperçu</button>
        </div>
      </div>

      {/* Résumé : anneau d'acquisition + quiz du parcours comparés au groupe */}
      {(() => {
        const parId = Object.fromEntries(quizData.map(q => [q.moduleId, q]))
        const idJ3 = parId['quiz-final-belgique'] ? 'quiz-final-belgique' : 'quiz-final'
        const cartes = [
          parId[LIPTO_J1] && !parId['quiz-j1'] ? [LIPTO_J1, 'J1 · Lipto'] : ['quiz-j1', 'J1'],
          ['quiz-j2', 'J2'],
          [idJ3, 'J3'],
          ...(parId['simulation-accueil'] ? [['simulation-accueil', 'Simulation']] : []),
        ]
        const ton = rate === null ? '#d1d1d6' : rate >= 75 ? '#34c759' : rate >= 50 ? '#ff9f0a' : '#ff3b30'
        return (
          <div className="rf-resume">
            <div className="rf-anneau" style={{ background: `conic-gradient(${ton} 0 ${rate ?? 0}%, #e5e5ea 0)` }}><b>{rate ?? '—'}</b></div>
            <div className="rf-resume-t">
              <div className="t">Acquisition globale</div>
              <div className="g">{rate === null ? 'À évaluer' : rate >= 75 ? 'Bonne acquisition' : rate >= 50 ? 'Acquisition partielle' : 'À renforcer'}</div>
            </div>
            <div className="rf-resume-q">
              {cartes.map(([mid, titre]) => {
                const q = parId[mid]
                const pct = q?.total ? Math.round((q.score / q.total) * 100) : null
                const moy = moyennesGroupe?.[mid]
                return (
                  <div key={mid}>
                    <b>{pct === null ? '—' : `${pct} %`}</b>
                    <span>{titre}{moy != null ? ` · groupe ${moy}` : ''}</span>
                  </div>
                )
              })}
              {/* XP finaux de la semaine, bien visibles (demande de Kevin, 03/12) */}
              <div className="rf-xp" title="XP gagnés sur les quiz Jour 1, Jour 2 et Jour 3, sur le maximum possible (sans faute avec toutes les séries)">
                <b>{rapportDonnees ? <>{rapportDonnees.xp} <small>/ {rapportDonnees.xp_max} XP</small></> : `${totalPoints} XP`}</b>
                <span>{rapportDonnees ? 'Quiz J1 + J2 + J3' : getLevelInfo(totalPoints).levelDef.name}{pointsRank && pointsRankOf ? ` · ${pointsRank}${ordFR(pointsRank)} sur ${pointsRankOf}` : ''}</span>
              </div>
            </div>
          </div>
        )
      })()}

      {/* Alerte activité écran — signal RELATIF au groupe uniquement, jamais
          une preuve absolue de ce que fait le formé (voir échange du 13/08) */}
      {groupAvgActiveSeconds >= 300 && myActiveSeconds > 0 && myActiveSeconds < groupAvgActiveSeconds * 0.6 && (
        <div className="rf-info orange">
          <b>Activité écran nettement en dessous du groupe</b>
          {formatDuration(myActiveSeconds)} sur l'app cette semaine, contre {formatDuration(groupAvgActiveSeconds)} en moyenne dans le groupe.
        </div>
      )}

      {activeTab === 'notes' ? (
        <div className="rf-carte">
          <div className="rf-carte-h"><h3>Notes de la semaine</h3><button className="rf-lien" onClick={() => setActiveTab('retour')}>Fermer</button></div>
          <div className="rf-aide">
            Notes libres à prendre au fil de la semaine sur ce formé (une remarque après un module, un point à ne pas oublier…).
            Visibles seulement par les formateurs, et reprises par « Pré-remplir » dans le mot du formateur.
          </div>
          <textarea
            className="rf-texte"
            value={notesSemaine}
            onChange={e => setNotesSemaine(e.target.value)}
            onBlur={async e => {
              const val = e.target.value
              setNotesSemaine(val)
              await saveSnapshot(buildSnap({ notes_semaine: val }))
            }}
            placeholder="Ex : Lundi — un peu perdu sur les verres progressifs, à revoir. Mercredi — bonne participation à l'oral…"
            rows={10}
          />
        </div>
      ) : (() => {
        const seFait = [attitudeStatus, participationStatus, comprehensionStatus, ponctualite].every(Boolean)
        const etapes = [
          { n: 1, titre: 'Acquis', fait: themes.every(t => !MODULE_DATA[t] || assessments[t]) },
          { n: 2, titre: 'Savoir-être', fait: seFait },
          { n: 3, titre: 'Appréciation', fait: !!appreciation },
          { n: 4, titre: 'Envoi', fait: !!mailSentAt },
        ]
        const nav = (
          <div className="rf-nav">
            {etape > 1 ? <button className="rf-btn s" onClick={() => allerEtape(etape - 1)}>‹ {etapes[etape - 2].titre}</button> : <span />}
            {etape < 4 && <button className="rf-btn p" onClick={() => allerEtape(etape + 1)}>{etapes[etape].titre} ›</button>}
          </div>
        )
        return (
          <>
            <div className="rf-etapes" ref={etapesRef}>
              {etapes.map((e, k) => (
                <span key={e.n} style={{ display: 'contents' }}>
                  {k > 0 && <i />}
                  <button className={`${e.n === etape ? 'on' : ''}${e.fait ? ' ok' : ''}`} onClick={() => allerEtape(e.n)}>
                    <b>{e.fait && e.n !== etape ? '✓' : e.n}</b>{e.titre}
                  </button>
                </span>
              ))}
            </div>

            {etape === 1 && (
              <div className="rf-carte">
                <div className="rf-carte-h">
                  <h3>Acquis par thème</h3>
                  <span className="rf-aide-h">Touche une tuile pour changer le niveau{autoSuggestedThemes.size > 0 ? ' · ● posé d’après les quiz' : ''}</span>
                </div>
                <div className="rf-tuiles">
                  {themes.map(moduleId => {
                    const meta = MODULE_DATA[moduleId]
                    if (!meta) return null
                    const niveau = assessments[moduleId] || null
                    const qStats = themeQuizStats[moduleId]
                    const qRate = qStats?.total ? Math.round((qStats.correct / qStats.total) * 100) : null
                    const opt = STATUS_OPTIONS.find(o => o.key === niveau)
                    return (
                      <div key={moduleId} className="rf-tuile-zone">
                        <button
                          className={`rf-tuile ${niveau ? `t-${TON_STATUT[niveau]}` : 't-g'}`}
                          onClick={() => setMenuTheme(menuTheme === moduleId ? null : moduleId)}
                          title={qStats?.total ? `${qStats.correct} bonne${qStats.correct > 1 ? 's' : ''} réponse${qStats.correct > 1 ? 's' : ''} sur ${qStats.total} aux quiz` : 'Pas de question de quiz sur ce thème'}
                        >
                          <span className="n">{meta.label}</span>
                          <span className="b">
                            <span>{opt ? (opt.key === 'notions' ? 'Notions' : opt.label) : 'À évaluer'}{autoSuggestedThemes.has(moduleId) ? ' ●' : ''}</span>
                            <span>{qRate !== null ? `${qRate} %` : ''}</span>
                          </span>
                        </button>
                        {menuTheme === moduleId && (
                          <div className="rf-menu">
                            {STATUS_OPTIONS.map(o => (
                              <button key={o.key} className={niveau === o.key ? 'on' : ''} onClick={() => { setThemeStatus(moduleId, o.key); setMenuTheme(null) }}>
                                <i className={`p-${TON_STATUT[o.key]}`} />{o.key === 'notions' ? 'Notions' : o.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
                {quizData.length > 0 && (
                  <details className="rf-details">
                    <summary>Tous les résultats ({quizData.length})</summary>
                    <div className="rf-liste-res">
                      {quizData.map(({ moduleId, label, score, total }) => {
                        const pct = total > 0 ? Math.round((score / total) * 100) : null
                        return (
                          <div key={moduleId}>
                            <span>{libelleModule(moduleId, label)}</span>
                            <span className={`rf-taux ${pct === null ? '' : pct >= 70 ? 'bon' : pct >= 50 ? 'moyen' : 'faible'}`}>{score}/{total}{pct !== null ? ` · ${pct} %` : ''}</span>
                          </div>
                        )
                      })}
                    </div>
                  </details>
                )}
                {nav}
              </div>
            )}

            {etape === 2 && (
              <div className="rf-carte">
                <div className="rf-carte-h"><h3>Savoir-être</h3><span className="rf-aide-h">Comment s'est passée la semaine de {formePrenom} ?</span></div>
                <div className="rf-se">
                  {[
                    { cle: 'attitude', titre: 'Attitude', statut: attitudeStatus, onStatut: handleAttitudeStatus, opts: COMMENTAIRE_OPTS.map((o, k) => ({ ...o, ton: ['v', 'o', 'r'][k] })), ok: 'ras' },
                    { cle: 'participation', titre: 'Participation', statut: participationStatus, onStatut: handleParticipationStatus, opts: COMMENTAIRE_OPTS.map((o, k) => ({ ...o, ton: ['v', 'o', 'r'][k] })), ok: 'ras' },
                    { cle: 'comprehension', titre: 'Compréhension', statut: comprehensionStatus, onStatut: handleComprehensionStatus, opts: COMMENTAIRE_OPTS.map((o, k) => ({ ...o, ton: ['v', 'o', 'r'][k] })), ok: 'ras' },
                    { cle: 'ponctualite', titre: 'Ponctualité', statut: ponctualite, onStatut: handlePonctualite, opts: PONCTUALITE_OPTS, ok: 'heure' },
                  ].map(l => {
                    const choisi = l.opts.find(o => o.key === l.statut)
                    return (
                      <div key={l.cle} className={`rf-se-carte${choisi ? ` c-${choisi.ton}` : ''}`}>
                        <div className="t">{l.titre}</div>
                        <div className="x">{choisi ? choisi.label : 'À renseigner'}</div>
                        <div className="rf-pastilles">
                          {l.opts.map(o => (
                            <button key={o.key} className={l.statut === o.key ? `on p-${o.ton}` : ''} onClick={() => l.onStatut(o.key)}>{o.label}</button>
                          ))}
                        </div>
                      </div>
                    )
                  })}
                </div>
                {[
                  { cle: 'attitude', titre: 'Attitude', statut: attitudeStatus, ok: 'ras', note: attitudeNote, setNote: setAttitudeNote, onNote: handleAttitudeNote, onCorriger: handleCorrectAttitude },
                  { cle: 'participation', titre: 'Participation', statut: participationStatus, ok: 'ras', note: participationNote, setNote: setParticipationNote, onNote: handleParticipationNote, onCorriger: handleCorrectParticipation },
                  { cle: 'comprehension', titre: 'Compréhension', statut: comprehensionStatus, ok: 'ras', note: comprehensionNote, setNote: setComprehensionNote, onNote: handleComprehensionNote, onCorriger: handleCorrectComprehension },
                  { cle: 'ponctualite', titre: 'Ponctualité', statut: ponctualite, ok: 'heure', note: ponctualiteNote, setNote: setPonctualiteNote, onNote: handlePonctualiteNote },
                ].filter(l => l.statut && l.statut !== l.ok).map(l => (
                  <div key={l.cle} className="rf-note">
                    <label>{l.titre} — précisez pour le manager</label>
                    <textarea
                      className="rf-texte"
                      value={l.note}
                      onChange={e => l.setNote(e.target.value)}
                      onBlur={e => l.onNote(e.target.value)}
                      placeholder={l.cle === 'ponctualite' ? (ponctualite === 'retard' ? 'Ex : 20 min de retard lundi matin, 10 min mercredi…' : 'Ex : absent mardi après-midi (rendez-vous médical)…') : 'Précisez ce que vous avez observé…'}
                      rows={2}
                    />
                    {l.onCorriger && l.note.trim() && <CorrectButton onClick={l.onCorriger} loading={correcting === l.cle} />}
                  </div>
                ))}
                {nav}
              </div>
            )}

            {etape === 3 && (
              <div className="rf-carte">
                <div className="rf-carte-h"><h3>Appréciation</h3><span className="rf-aide-h">Ton ressenti sur {formePrenom} pour la suite</span></div>
                <div className="rf-appr">
                  {APPRECIATIONS.map(opt => (
                    <button key={opt.key} className={appreciation === opt.key ? 'on' : ''} onClick={() => toggleAppreciation(opt.key)}>
                      <i style={{ background: opt.solidBg }} />{opt.label}
                    </button>
                  ))}
                </div>
                <div className="rf-carte-h" style={{ marginTop: 26 }}>
                  <h3>Mot du formateur</h3>
                  <span className="rf-titre-btns">
                    <button className="rf-lien" onClick={handlePrefillComment} title="Génère un brouillon à partir des thèmes, du savoir-être, de l'appréciation et des notes de la semaine">Pré-remplir</button>
                    {commentaireLibre.trim() && <CorrectButton onClick={handleCorrectCommentaire} loading={correcting === 'commentaire'} />}
                  </span>
                </div>
                <textarea
                  className="rf-texte"
                  value={commentaireLibre}
                  onChange={e => setCommentaireLibre(e.target.value)}
                  onBlur={async e => {
                    const val = e.target.value
                    setCommentaireLibre(val)
                    await saveSnapshot(buildSnap({ commentaire_libre: val }))
                  }}
                  placeholder={`Un mot sur ${formePrenom} — il apparaîtra dans le compte rendu envoyé au manager…`}
                  rows={5}
                />
                {nav}
              </div>
            )}

            {etape === 4 && (
              <>
                <div className="rf-carte">
                  <div className="rf-carte-h"><h3>Compte rendu au manager</h3>{managers.length > 0 && <span className="rf-aide-h">{managers.map(m => m.name).join(' et ')}</span>}</div>
                  <div className="rf-envoi">
                    <button className="rf-btn s" onClick={() => setShowReport(true)}>Aperçu</button>
                    <button className="rf-btn s" onClick={handleDownloadPdf} disabled={downloadingPdf}>{downloadingPdf ? 'Génération…' : 'PDF'}</button>
                    {managers.length === 0 ? (
                      <span className="rf-btn s off">Manager non renseigné</span>
                    ) : (
                      <button className={`rf-btn ${mailSentAt ? 's ok' : 'p'}`} onClick={sendToManager}>
                        {mailSentAt
                          ? `✓ Envoyé le ${new Date(mailSentAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} · Renvoyer`
                          : managers.length > 1 ? 'Envoyer aux managers' : 'Envoyer au manager'}
                      </button>
                    )}
                  </div>
                </div>
                <div className="rf-carte">
                  <div className="rf-carte-h"><h3>Retour à {formePrenom}</h3><span className="rf-aide-h">Mail personnel, distinct du compte rendu manager</span></div>
                  <textarea
                    className="rf-texte"
                    value={messageFormé}
                    onChange={e => setMessageFormé(e.target.value)}
                    onBlur={() => saveSnapshot(buildSnap({ message_formateur_forme: messageFormé }))}
                    placeholder="Un mot pour le rassurer, le conseiller ou l'encourager (optionnel)…"
                    rows={3}
                  />
                  <div className="rf-envoi">
                    <button className="rf-btn s" onClick={() => setShowFormePreview(true)}>Aperçu</button>
                    {!formeEmail ? (
                      <span className="rf-btn s off">Nom ou prénom manquant pour l'adresse mail</span>
                    ) : (
                      <button className={`rf-btn ${mailFormeSentAt ? 's ok' : 'p'}`} onClick={handleSendToForme}>
                        {mailFormeSentAt
                          ? `✓ Envoyé le ${new Date(mailFormeSentAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} · Renvoyer`
                          : `Envoyer à ${formeEmail}`}
                      </button>
                    )}
                  </div>
                  <div className="rf-nav"><button className="rf-btn s" onClick={() => allerEtape(3)}>‹ Appréciation</button><span /></div>
                </div>
              </>
            )}
          </>
        )
      })()}

      </div>
    </div>
    </>
  )
}

// ── Vue liste formés (catégorie choisie) ─────────────────────────

function ordFR(n) { return n === 1 ? 'er' : 'e' }

function CollabListView({ entrees, categoryKey, trainerName, onBack }) {
  const [selected, setSelected]       = useState(null)
  const [showSendAll, setShowSendAll] = useState(false)
  const [sentKeys, setSentKeys]       = useState(new Set())
  const [ranks, setRanks]             = useState({}) // { name: rankNumber }
  const [rankOf, setRankOf]           = useState(0)  // total de formés classés
  const [pointsRanks, setPointsRanks]   = useState({}) // { name: rankNumber } basé sur les points quiz
  const [pointsTotals, setPointsTotals] = useState({}) // { name: totalPoints }
  const [pointsRankOf, setPointsRankOf] = useState(0)
  const [mailSentMap, setMailSentMap] = useState({}) // { name: dateISO }
  const [weekDateMap, setWeekDateMap] = useState({}) // { name: week_date du dernier rapport }
  const [reportSnapMap, setReportSnapMap] = useState({}) // { name: stats_snapshot complet } — pour fusionner sans écraser
  const [reportOwnerMap, setReportOwnerMap] = useState({}) // { name: vrai trainer_name en base de sa fiche partagée }
  const [activeSecondsMap, setActiveSecondsMap] = useState({}) // { name: secondes d'activité écran cette semaine }
  const [activeSecondsAvg, setActiveSecondsAvg] = useState(0) // moyenne du groupe
  const [groupThemeStats, setGroupThemeStats] = useState({}) // { theme: { correct, total } } — agrégé sur tout le groupe
  const [recherche, setRecherche] = useState('')
  const [resumes, setResumes] = useState({}) // { name: { moduleId: % } } — résumé J1 · J2 · J3 de la liste
  const [moyennes, setMoyennes] = useState({}) // { moduleId: % moyen du groupe }
  const [rapportMap, setRapportMap] = useState({}) // { name: chiffres du compte rendu manager (quiz, thèmes, XP) }
  const weekDate = getWeekDate()
  const catMeta  = CATEGORY_META[categoryKey] || {}

  const filtered = entrees.filter(e => effectiveCat(e) === categoryKey)

  useEffect(() => {
    if (filtered.length === 0) return
    const names = filtered.map(e => e.fullName || `${e.nom} ${e.prenom}`.trim())

    const computeRanks = async () => {
      // Charge tous les rapports (fiches partagées entre formateurs), triés du
      // plus récent au plus ancien — un formé peut avoir été rempli par un
      // autre formateur que celui actuellement connecté
      const reportsRows = await sbSelect('formation_reports', `trainer_name=neq.__auto_eval__&order=updated_at.desc`)

      // Regroupe par formé puis fusionne (mergeFormationReports) — jamais un
      // simple "premier rencontré = le bon", sinon une sauvegarde partielle plus
      // récente d'un formateur masque les acquis déjà notés par un collègue
      const rowsByCollab = {}
      for (const r of (reportsRows || [])) {
        (rowsByCollab[r.collaborateur] ||= []).push(r)
      }
      const reportMap = {}
      const sentMap   = {}
      const wdMap     = {}
      const ownerMap  = {}
      for (const [collab, rows] of Object.entries(rowsByCollab)) {
        const merged = mergeFormationReports(rows)
        if (!merged) continue
        reportMap[collab] = merged.snapshot
        wdMap[collab]     = merged.weekDate || weekDate
        ownerMap[collab]  = merged.trainerName
        if (merged.snapshot?.mail_sent_at) sentMap[collab] = merged.snapshot.mail_sent_at
      }
      setMailSentMap(sentMap)
      setWeekDateMap(wdMap)
      setReportOwnerMap(ownerMap)
      setReportSnapMap(reportMap)

      // Résultats quiz — un fetch par formé, résolu sur SES vraies salles jouées
      // (voir fetchModuleAndQuizRows) plutôt que sur la salle active du formateur
      // ou une semaine calendaire devinée — les deux ont fait disparaître à tort
      // des points bien réels. L'index d'archive n'est chargé qu'une fois et
      // partagé entre tous les formés (une seule requête session_history).
      const archiveIndexPromise = fetchArchiveIndex(names)
      const perName = await Promise.all(names.map(n => fetchModuleAndQuizRows(n, archiveIndexPromise)))
      const quizArrays   = perName.map(p => p.moduleRows)
      const answerArrays = perName.map(p => p.answerRows)

      // Temps d'activité écran — signal relatif au groupe (voir addActiveSeconds)
      const activeSecondsArr = await Promise.all(names.map(n => fetchActiveSeconds(n, archiveIndexPromise)))
      const activeMap = {}
      names.forEach((n, i) => { activeMap[n] = activeSecondsArr[i] })
      const activeValues = Object.values(activeMap).filter(v => v > 0)
      setActiveSecondsMap(activeMap)
      setActiveSecondsAvg(activeValues.length ? activeValues.reduce((a, b) => a + b, 0) / activeValues.length : 0)

      // Construit byModule pour un formé en combinant module_results + quiz_answers
      const buildByModule = (modRows, ansRows) => {
        const byModule = {}
        for (const r of (modRows || [])) {
          const mid = r.module_id || r.module
          if (!mid) continue
          const sc = r.score ?? 0
          const tot = r.score_total ?? r.total ?? 0
          if (!byModule[mid] || sc > byModule[mid].score) byModule[mid] = { score: sc, total: tot }
        }
        // Vrai quiz (question_idx < 100 — le "jeu des questions"/entraînement oral
        // réutilise le même module_id mais avec question_idx >= 100, traité
        // séparément ci-dessous) : toujours calculé depuis quiz_answers, jamais
        // ignoré au prétexte qu'un module_results existe déjà (incident IDF du
        // 13/08) — on garde la source la plus complète des deux.
        const qaByModule = {}
        for (const r of (ansRows || [])) {
          const mid = r.module_id
          if (!mid || (r.question_idx ?? 0) >= 100) continue
          if (!qaByModule[mid]) qaByModule[mid] = {}
          qaByModule[mid][r.question_idx] = r.is_correct
        }
        for (const [mid, qMap] of Object.entries(qaByModule)) {
          const correct = Object.values(qMap).filter(Boolean).length
          const total = Math.max(longueurQuizAuMoment(mid, MODULE_DATA[mid]?.quiz?.length || 0, ansRows), Object.keys(qMap).length) // quiz Jour 3 passé à 32 questions : total 32
          if (total > 0 && (!byModule[mid] || total >= byModule[mid].total)) {
            byModule[mid] = { score: correct, total }
          }
        }
        // Jeu des questions / entraînement oral (question_idx >= 100) : toujours
        // compté EN PLUS, même quand le vrai quiz du module a déjà un score —
        // sinon ces bonnes réponses, bien réelles, disparaissaient en silence
        // (et avec elles, les points correspondants — 10 par bonne réponse).
        const gameByModule = {}
        for (const r of (ansRows || [])) {
          const mid = r.module_id
          if (!mid || (r.question_idx ?? 0) < 100) continue
          if (!gameByModule[mid]) gameByModule[mid] = {}
          gameByModule[mid][r.question_idx] = r.is_correct
        }
        for (const [mid, qMap] of Object.entries(gameByModule)) {
          const correct = Object.values(qMap).filter(Boolean).length
          if (correct === 0) continue
          byModule[`${mid}__jeu`] = { score: correct, total: Object.keys(qMap).length }
        }
        return byModule
      }

      // Classement basé sur le TAUX de bonnes réponses (pas le nombre brut de
      // points) — même règle que le classement affiché au formé sur son propre
      // dashboard (voir buildParticipantRanking dans src/lib/scoring.js) : un
      // formé qui a répondu à moins de questions ne doit pas être défavorisé
      // face à un formé qui en a fait plus mais avec un taux plus faible.
      const scores = names.map((name, i) => ({
        name,
        byModule: buildByModule(quizArrays[i], answerArrays[i]),
      }))

      // % par quiz pour chaque formé + moyenne du groupe (cartes de la fiche)
      const resumesMap = {}
      const sommes = {}
      for (const { name, byModule: bm } of scores) {
        resumesMap[name] = {}
        for (const [mid, m] of Object.entries(bm)) {
          if (!m.total) continue
          const pct = Math.round((m.score / m.total) * 100)
          resumesMap[name][mid] = pct
          ;(sommes[mid] ||= []).push(pct)
        }
      }
      setResumes(resumesMap)
      setMoyennes(Object.fromEntries(Object.entries(sommes).map(([mid, l]) => [mid, Math.round(l.reduce((a, b) => a + b, 0) / l.length)])))

      // Points faibles du groupe — agrège le taux de réussite par thème sur
      // TOUS les formés de la catégorie, même calcul que themeQuizStats dans
      // FicheCollab (thèmes mono-module directs + quiz transversaux question
      // par question) mais additionné sur tout le groupe au lieu d'un seul
      // formé, pour repérer en un coup d'œil ce qui mérite d'être repris en
      // clôture de session plutôt que d'avoir à ouvrir chaque fiche.
      const groupThemeTotals = {}
      const addGroupTheme = (theme, correct, total) => {
        if (!theme || !total) return
        if (!groupThemeTotals[theme]) groupThemeTotals[theme] = { correct: 0, total: 0 }
        groupThemeTotals[theme].correct += correct
        groupThemeTotals[theme].total += total
      }
      scores.forEach(({ byModule: bm }, i) => {
        for (const [mid, m] of Object.entries(bm)) {
          if (DIRECT_THEME_MODULES.has(mid)) addGroupTheme(mid, m.score, m.total)
        }
        const transversalByQuestion = {}
        for (const r of (answerArrays[i] || [])) {
          if (!TRANSVERSAL_MODULE_IDS.has(r.module_id) || (r.question_idx ?? 0) >= 100) continue
          transversalByQuestion[`${r.module_id}:${r.question_idx}`] = r
        }
        for (const r of Object.values(transversalByQuestion)) {
          addGroupTheme(themeForAnswer(r.module_id, r.question_idx, r.created_at), r.is_correct ? 1 : 0, 1)
        }
      })
      setGroupThemeStats(groupThemeTotals)

      const rateScores = scores.map(({ name, byModule: bm }, i) => {
        const vals = Object.values(bm)
        const correct = vals.reduce((s, m) => s + (m.score || 0), 0)
        const total = vals.reduce((s, m) => s + (m.total || 0), 0)
        // + bonus de série (bonnes réponses d'affilée dans un même quiz)
        const bonus = Object.values(calculerSeries(answerArrays[i] || [])).reduce((s, x) => s + x.bonus, 0)
        return { name, points: correct * 10 + bonus, total, rate: total ? correct / total : 0 }
      })
      const sortedByRate = [...rateScores].sort((a, b) => b.rate - a.rate || b.total - a.total)
      const ptsRankMap = {}
      const ptsTotMap = {}
      let pr = 1
      for (let i = 0; i < sortedByRate.length; i++) {
        if (i > 0 && sortedByRate[i].rate !== sortedByRate[i - 1].rate) pr = i + 1
        ptsTotMap[sortedByRate[i].name] = sortedByRate[i].points
        if (sortedByRate[i].total > 0) ptsRankMap[sortedByRate[i].name] = pr
      }
      setPointsRanks(ptsRankMap)
      setPointsTotals(ptsTotMap)
      setPointsRankOf(Object.keys(ptsRankMap).length)

      // Chiffres du compte rendu manager, par formé, avec la moyenne du groupe
      // (enregistrés dans la fiche pour que le rapport n'ait rien à recalculer)
      const pctGroupeQuiz = {}
      for (const { byModule: bm } of scores) {
        for (const [mid, m] of Object.entries(bm)) if (m.total) (pctGroupeQuiz[mid] ||= []).push(m.score / m.total)
      }
      const moy = (l) => l?.length ? Math.round((l.reduce((a, b) => a + b, 0) / l.length) * 100) : null
      const themesCat = catMeta.themes || THEMES_FRANCE
      const rapports = {}
      scores.forEach(({ name, byModule: bm }, i) => {
        const quiz = {}
        for (const mid of [...quizDuParcours(categoryKey), 'simulation-accueil']) {
          if (bm[mid]?.total) quiz[mid] = { score: bm[mid].score, total: bm[mid].total, groupe: moy(pctGroupeQuiz[mid]) }
        }
        const parTheme = {}
        const ajoute = (t, c, n) => { if (!t || !n) return; (parTheme[t] ||= { c: 0, n: 0 }); parTheme[t].c += c; parTheme[t].n += n }
        for (const [mid, m] of Object.entries(bm)) if (DIRECT_THEME_MODULES.has(mid)) ajoute(mid, m.score, m.total)
        const transv = {}
        for (const r of (answerArrays[i] || [])) {
          if (!TRANSVERSAL_MODULE_IDS.has(r.module_id) || (r.question_idx ?? 0) >= 100) continue
          transv[`${r.module_id}:${r.question_idx}`] = r
        }
        for (const r of Object.values(transv)) ajoute(themeForAnswer(r.module_id, r.question_idx, r.created_at), r.is_correct ? 1 : 0, 1)
        const themesPct = {}
        for (const t of themesCat) {
          const g = groupThemeTotals[t]
          if (parTheme[t]?.n) themesPct[t] = { pct: Math.round((parTheme[t].c / parTheme[t].n) * 100), groupe: g?.total ? Math.round((g.correct / g.total) * 100) : null }
        }
        const { xp, max } = xpDuParcours(answerArrays[i], categoryKey)
        rapports[name] = { quiz, themes: themesPct, xp, xp_max: max, total_points: ptsTotMap[name] ?? 0, rang: ptsRankMap[name] ?? null, rang_sur: Object.keys(ptsRankMap).length || null }
      })
      setRapportMap(rapports)

      setRanks(ptsRankMap)
      setRankOf(Object.keys(ptsRankMap).length)
    }

    computeRanks()
  }, [filtered.length, weekDate, trainerName])

  // Regroupe les formés par manager (un même manager peut avoir plusieurs formés)
  const sendAllGroups = useMemo(() => {
    const byKey = {}
    for (const entree of filtered) {
      const mgrs = getManagers(entree.magasin)
      if (!mgrs.length) continue
      const emailKey = mgrs.map(m => m.email).sort().join(',')
      if (!byKey[emailKey]) byKey[emailKey] = { managers: mgrs, entrees: [], emailKey }
      byKey[emailKey].entrees.push(entree)
    }
    return Object.values(byKey)
  }, [filtered])

  const noManagerEntrees = useMemo(
    () => filtered.filter(e => !getManagers(e.magasin).length),
    [filtered]
  )

  // Trié du taux le plus faible au plus fort — seuil minimum de réponses pour
  // ne pas remonter un thème sur une poignée de questions non représentative
  // (même logique que la suggestion automatique d'acquis dans FicheCollab).
  const weakThemes = useMemo(() => {
    const relevantThemes = new Set(catMeta.themes || THEMES_FRANCE)
    return Object.entries(groupThemeStats)
      .filter(([theme]) => relevantThemes.has(theme))
      .map(([theme, s]) => ({ theme, correct: s.correct, total: s.total, rate: s.total ? s.correct / s.total : 0 }))
      .filter(t => t.total >= 3)
      .sort((a, b) => a.rate - b.rate)
  }, [groupThemeStats, catMeta.themes])

  const buildGroupMailto = (group) => {
    const emails   = group.managers.map(m => m.email).join(',')
    const getPrenom = e => e.prenom || (e.fullName || `${e.nom} ${e.prenom}`).trim().split(' ')[0]
    const prenoms  = group.entrees.map(getPrenom)
    const subject  = encodeURIComponent(`Retour formation ${prenoms.join(', ')}`)

    const links = group.entrees.map(e => {
      const name = e.fullName || `${e.nom} ${e.prenom}`.trim()
      const wd   = weekDateMap[name] || weekDate
      // Fiche partagée : le lien pointe vers le vrai propriétaire en base de la
      // fiche de CE formé, pas forcément le formateur qui clique sur "Envoyer"
      // — sinon le manager peut recevoir un lien vers une fiche vide.
      const owner = reportOwnerMap[name] || trainerName
      const url  = `${PUBLIC_ORIGIN}/rapport/?c=${encodeURIComponent(name)}&w=${wd}&t=${encodeURIComponent(owner)}&cat=${categoryKey}`
      return prenoms.length === 1 ? url : `${getPrenom(e)} : ${url}`
    }).join('\n')

    const plural = prenoms.length > 1
    const mgrGreeting = group.managers.length > 1
      ? group.managers.map(m => extractPrenom(m.name)).join(' et ')
      : extractPrenom(group.managers[0].name)
    const body = encodeURIComponent(
      `Hello ${mgrGreeting},\n\n` +
      (plural
        ? `Voici les liens pour accéder aux comptes rendus de ${prenoms.join(' et ')} :\n\n`
        : `Voici le lien pour accéder au compte rendu de ${prenoms[0]} :\n\n`) +
      `${links}\n\n` +
      `Si tu as des questions ou si tu veux qu'on échange à ${plural ? 'leur' : 'son'} sujet, je suis bien sûr disponible, n'hésite pas !\n\n` +
      `Bonne journée à toi.\n\n` +
      `${trainerName}\n` +
      `Formateur — Lunettes Pour Tous`
    )
    return `mailto:${emails}?subject=${subject}&body=${body}`
  }

  const handleSendGroup = (group) => {
    window.location.href = buildGroupMailto(group)
    setSentKeys(prev => new Set([...prev, group.emailKey]))
    const now = new Date().toISOString()
    setMailSentMap(prev => {
      const next = { ...prev }
      for (const e of group.entrees) next[e.fullName || `${e.nom} ${e.prenom}`.trim()] = now
      return next
    })
    // Persiste mail_sent_at en base sans écraser le reste du retour déjà enregistré
    // Relit le stats_snapshot juste avant l'envoi (reportSnapMap peut être périmé si le
    // retour a été modifié depuis le chargement de la liste) pour ne pas écraser une saisie récente
    Promise.all(group.entrees.map(async (e) => {
      const nm = e.fullName || `${e.nom} ${e.prenom}`.trim()
      const wd = weekDateMap[nm] || weekDate
      // Fiche partagée : on relit et fusionne les lignes récentes tous formateurs
      // confondus (mergeFormationReports) et on continue d'écrire sur la plus
      // récente, au lieu de forker une ligne sous le nom du formateur qui clique
      // sur "Envoyer" — ou d'écraser les acquis notés par un collègue
      const freshRows = await sbSelect(
        'formation_reports',
        `collaborateur=eq.${encodeURIComponent(nm)}&week_date=eq.${encodeURIComponent(wd)}&trainer_name=neq.__auto_eval__&order=updated_at.desc&limit=30`
      )
      const merged = mergeFormationReports(freshRows)
      const owner = merged?.trainerName || trainerName
      const snap = merged?.snapshot || reportSnapMap[nm] || {}
      return sbUpsert(
        'formation_reports',
        {
          collaborateur: nm,
          week_date: wd,
          trainer_name: owner,
          status: 'draft',
          stats_snapshot: {
            ...snap,
            mail_sent_at: now,
            rapport_donnees: rapportMap[nm] || snap.rapport_donnees || null,
            points_rank: pointsRanks[nm] ?? snap.points_rank ?? null,
            points_rank_of: pointsRankOf || snap.points_rank_of || null,
            total_points: pointsTotals[nm] ?? snap.total_points ?? 0,
          },
          updated_at: now,
        },
        'collaborateur,week_date,trainer_name'
      )
    })).catch(e => console.error('[RetourFormation] handleSendGroup', e))
  }

  useEffect(() => {
    if (filtered.length > 0 && !selected) setSelected(0)
  }, [filtered.length])

  if (filtered.length === 0) return (
    <div style={{ padding: 40, textAlign: 'center' }}>
      <div style={{ fontSize: 40, marginBottom: 12 }}>{catMeta.icon}</div>
      <div style={{ color: '#9aa1ac', fontSize: 14 }}>Aucun formé dans cette catégorie cette semaine.</div>
      <button className="detail-back" style={{ marginTop: 20 }} onClick={onBack}>← Retour</button>
    </div>
  )

  const selEntry = filtered[selected] || filtered[0]
  // État de la fiche dans la liste : envoyée au manager, prête (appréciation posée) ou à finir
  const etatFiche = (nm) => mailSentMap[nm] ? { cle: 'envoyee', label: 'Envoyée' }
    : reportSnapMap[nm]?.appreciation ? { cle: 'prete', label: 'Prête' }
    : { cle: 'afinir', label: 'À finir' }

  return (
    <div className="rf-split">

      {/* Modale "Tout envoyer" */}
      {showSendAll && (
        <div
          onClick={e => { if (e.target === e.currentTarget) setShowSendAll(false) }}
          style={{
            position: 'fixed', inset: 0, zIndex: 9999,
            background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: '24px 16px',
          }}
        >
          <div style={{
            background: '#ffffff', borderRadius: 20, width: '100%', maxWidth: 480,
            boxShadow: '0 24px 64px rgba(0,0,0,0.5)', overflow: 'hidden',
          }}>
            {/* Header modale */}
            <div style={{
              padding: '20px 24px 16px',
              borderBottom: '1px solid #e5e7eb',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 800, color: '#14161a' }}>
                  ✉️ Envoyer tous les comptes rendus
                </div>
                <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>
                  Cliquez sur chaque bouton pour ouvrir le mail pré-rempli
                </div>
              </div>
              <button
                onClick={() => setShowSendAll(false)}
                style={{
                  background: '#e5e7eb', border: 'none', borderRadius: 8,
                  width: 32, height: 32, cursor: 'pointer', fontSize: 16, color: '#9aa1ac',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0,
                }}
              >×</button>
            </div>

            {/* Liste des groupes */}
            <div style={{ padding: '12px 16px', maxHeight: '60vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
              {sendAllGroups.length === 0 && (
                <div style={{ padding: '20px 0', textAlign: 'center', color: '#6b7280', fontSize: 13 }}>
                  Aucun manager renseigné pour les formés de cette session.
                </div>
              )}
              {sendAllGroups.map(group => {
                const sent = sentKeys.has(group.emailKey)
                  || group.entrees.every(e => mailSentMap[e.fullName || `${e.nom} ${e.prenom}`.trim()])
                const getPrenom = e => e.prenom || (e.fullName || `${e.nom} ${e.prenom}`).trim().split(' ')[0]
                const prenoms = group.entrees.map(getPrenom)
                return (
                  <div
                    key={group.emailKey}
                    style={{
                      background: sent ? '#14532d33' : '#f3f4f6',
                      border: `1.5px solid ${sent ? '#16a34a55' : '#e5e7eb'}`,
                      borderRadius: 14, padding: '14px 16px',
                      display: 'flex', alignItems: 'center', gap: 14,
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#14161a', marginBottom: 2 }}>
                        {group.managers.map(m => m.name).join(' & ')}
                      </div>
                      <div style={{ fontSize: 12, color: '#6b7280' }}>
                        {prenoms.join(', ')}
                      </div>
                    </div>
                    <button
                      onClick={() => handleSendGroup(group)}
                      style={{
                        flexShrink: 0, padding: '8px 16px', borderRadius: 10,
                        border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700,
                        fontFamily: 'inherit', transition: 'all .15s',
                        background: sent ? '#16a34a' : '#0089ba',
                        color: '#fff',
                        boxShadow: sent
                          ? '0 2px 8px rgba(22,163,74,0.3)'
                          : '0 2px 8px rgba(0,137,186,0.3)',
                      }}
                    >
                      {sent ? '✓ Ouvert' : '✉️ Envoyer'}
                    </button>
                  </div>
                )
              })}

              {/* Formés sans manager connu */}
              {noManagerEntrees.length > 0 && (
                <div style={{
                  background: '#78350f22', border: '1.5px solid #78350f66',
                  borderRadius: 14, padding: '12px 16px',
                }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#fbbf24', marginBottom: 4 }}>
                    Manager non renseigné
                  </div>
                  <div style={{ fontSize: 12, color: '#d97706' }}>
                    {noManagerEntrees.map(e => e.prenom || (e.fullName || `${e.nom} ${e.prenom}`).trim().split(' ')[0]).join(', ')}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div style={{ padding: '12px 16px 16px', borderTop: '1px solid #e5e7eb' }}>
              <button
                onClick={() => setShowSendAll(false)}
                style={{
                  width: '100%', padding: '12px', borderRadius: 12,
                  background: '#e5e7eb', border: 'none', cursor: 'pointer',
                  fontSize: 13, fontWeight: 600, color: '#9aa1ac', fontFamily: 'inherit',
                }}
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Liste des formés (maquette 2 du 03/12) */}
      <aside className="rf-cote">
        <div className="rf-cote-haut">
          <button className="rf-lien" onClick={onBack}>‹ Groupes</button>
          <h3>{catMeta.label}</h3>
          <div className="rf-meta">{filtered.length} collaborateur{filtered.length > 1 ? 's' : ''} · semaine du {formatDate(weekDate)}</div>
          <input className="rf-recherche" type="search" placeholder="Rechercher un collaborateur" value={recherche} onChange={e => setRecherche(e.target.value)} />
        </div>
        <div className="rf-liste">
          {filtered.map((e, i) => {
            const nm = e.fullName || `${e.nom} ${e.prenom}`.trim()
            if (recherche.trim() && !sansAccent(nm).includes(sansAccent(recherche.trim()))) return null
            const etat = etatFiche(nm)
            const r = resumes[nm] || {}
            const j3 = r['quiz-final'] ?? r['quiz-final-belgique']
            return (
              <button key={i} className={`rf-item${i === selected ? ' on' : ''}`} onClick={() => setSelected(i)}>
                <span className="ini" style={{ background: COULEURS_FORMES[i % COULEURS_FORMES.length] }}>{initiales(nm)}</span>
                <span className="txt">
                  <span className="n">{nm}</span>
                  <span className="s">{[r['quiz-j1'] ?? r[LIPTO_J1], r['quiz-j2'], j3].map(v => v == null ? '—' : `${v} %`).join(' · ')}</span>
                </span>
                <span className={`etat ${etat.cle}`}>{etat.label}</span>
              </button>
            )
          })}
        </div>
        <div className="rf-cote-bas">
          {(() => {
            const prets = filtered.filter(e => etatFiche(e.fullName || `${e.nom} ${e.prenom}`.trim()).cle !== 'afinir').length
            return (
              <>
                <div className="rf-meta">{prets} fiche{prets > 1 ? 's' : ''} sur {filtered.length} prête{prets > 1 ? 's' : ''}</div>
                <div className="rf-prog"><i style={{ width: `${(prets / filtered.length) * 100}%` }} /></div>
              </>
            )
          })()}
          {sendAllGroups.length > 0 && (
            <button className="rf-btn p plein" onClick={() => { setSentKeys(new Set()); setShowSendAll(true) }}>Tout envoyer aux managers</button>
          )}
        </div>
      </aside>

      <main className="rf-detail">
        {/* Points faibles du groupe — agrégé sur tous les formés de la catégorie,
            pour repérer en un coup d'œil ce qui mérite d'être repris en clôture
            de session sans avoir à ouvrir chaque fiche une par une. */}
        {weakThemes.length > 0 && (
          <details className="rf-details groupe-faible">
            <summary>Points faibles du groupe · {weakThemes.length} thème{weakThemes.length > 1 ? 's' : ''}, du plus faible au plus fort</summary>
            <div className="rf-groupe">
              {weakThemes.map(t => {
                const pct = Math.round(t.rate * 100)
                return (
                  <div key={t.theme} className="rf-ligne">
                    <div className="rf-ligne-t">{MODULE_DATA[t.theme]?.label || t.theme}</div>
                    <div className="rf-barre"><i className={pct >= 70 ? 'bon' : pct >= 50 ? 'moyen' : 'faible'} style={{ width: `${pct}%` }} /></div>
                    <div className={`rf-taux ${pct >= 70 ? 'bon' : pct >= 50 ? 'moyen' : 'faible'}`}>{pct} % <span>({t.correct}/{t.total})</span></div>
                  </div>
                )
              })}
            </div>
          </details>
        )}

        {selEntry && (
          <FicheCollab
            key={`${selEntry.fullName || selEntry.nom}-${categoryKey}`}
            entree={selEntry}
            categoryKey={categoryKey}
            trainerName={trainerName}
            weekDate={weekDate}
            rank={ranks[selEntry.fullName || `${selEntry.nom} ${selEntry.prenom}`.trim()]}
            rankOf={rankOf}
            pointsRank={pointsRanks[selEntry.fullName || `${selEntry.nom} ${selEntry.prenom}`.trim()]}
            totalPoints={pointsTotals[selEntry.fullName || `${selEntry.nom} ${selEntry.prenom}`.trim()] ?? 0}
            pointsRankOf={pointsRankOf}
            myActiveSeconds={activeSecondsMap[selEntry.fullName || `${selEntry.nom} ${selEntry.prenom}`.trim()] ?? 0}
            groupAvgActiveSeconds={activeSecondsAvg}
            moyennesGroupe={moyennes}
            rapportDonnees={rapportMap[selEntry.fullName || `${selEntry.nom} ${selEntry.prenom}`.trim()] || null}
            onSaved={(snap) => {
              const nm = selEntry.fullName || `${selEntry.nom} ${selEntry.prenom}`.trim()
              setReportSnapMap(prev => ({ ...prev, [nm]: { ...(prev[nm] || {}), ...snap } }))
              if (snap.mail_sent_at) setMailSentMap(prev => ({ ...prev, [nm]: snap.mail_sent_at }))
            }}
          />
        )}
        {filtered.length > 1 && selected < filtered.length - 1 && (
          <div className="rf-suivant">
            <button className="rf-btn s" onClick={() => { setSelected(selected + 1); document.querySelector('.rf-plein')?.scrollTo({ top: 0, behavior: 'smooth' }) }}>
              {(filtered[selected + 1].prenom || (filtered[selected + 1].fullName || '').split(' ').slice(-1)[0])} →
            </button>
          </div>
        )}
      </main>
    </div>
  )
}

// ── Sélecteur de catégorie ────────────────────────────────────────

function CategorySelector({ entrees, onSelect }) {
  const counts = {}
  for (const e of entrees) {
    const cat = effectiveCat(e)
    counts[cat] = (counts[cat] || 0) + 1
  }

  // Le rapport DR se base sur la liste "Entrées" actuelle (jamais vidée
  // toute seule au changement de semaine calendaire — seulement à la
  // clôture explicite), pas sur une semaine précise : pas de paramètre de
  // date nécessaire, le lien reflète toujours ce qui est dans la liste en ce moment.
  const getDrUrl = (drKey) => {
    if (typeof window === 'undefined') return ''
    return `${PUBLIC_ORIGIN}/rapport-dr/?dr=${drKey}`
  }

  const handleMailDR = (drKey) => {
    const dr = DIRECTEURS[drKey]
    const prenom = dr.name.split(' ')[0]
    const url = getDrUrl(drKey)
    const subject = encodeURIComponent(`Retour formation — semaine en cours`)
    const body = encodeURIComponent(
      `Salut ${prenom} !\n\nVoici le retour global des entrées de la semaine sur ton réseau.\n\n${url}\n\nSi tu as des questions n'hésite pas !\n\nBonne journée à toi.`
    )
    window.location.href = `mailto:${dr.email || ''}?subject=${subject}&body=${body}`
  }

  return (
    <div>
      <div style={{ marginBottom: 20, color: '#6b7280', fontSize: 14 }}>
        Choisissez la catégorie pour accéder aux fiches de retour de formation.
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}>
        {Object.entries(CATEGORY_META).map(([key, meta]) => {
          const count = counts[key] || 0
          return (
            <button
              key={key}
              onClick={() => onSelect(key)}
              style={{
                background: '#ffffff',
                border: '1.5px solid #e5e7eb',
                borderTop: `4px solid ${meta.color}`,
                borderRadius: 14, padding: '24px 18px', cursor: 'pointer',
                textAlign: 'left', transition: 'all .18s',
                display: 'flex', flexDirection: 'column', gap: 6,
                boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
              }}
              onMouseOver={e => { e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,0.3)'; e.currentTarget.style.transform = 'translateY(-2px)' }}
              onMouseOut={e => { e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.2)'; e.currentTarget.style.transform = 'translateY(0)' }}
            >
              <span style={{ fontSize: 28, marginBottom: 2 }}>{meta.icon}</span>
              <span style={{ fontSize: 16, fontWeight: 700, color: '#14161a' }}>{meta.label}</span>
              <span style={{ fontSize: 12, color: '#6b7280' }}>{meta.sub}</span>
              <div style={{ marginTop: 6 }}>
                {count > 0 ? (
                  <span style={{
                    display: 'inline-block', fontSize: 12, fontWeight: 700,
                    color: meta.color, background: `rgba(${meta.rgb},0.15)`,
                    border: `1px solid rgba(${meta.rgb},0.3)`,
                    borderRadius: 20, padding: '3px 10px',
                  }}>
                    {count} formé{count > 1 ? 's' : ''}
                  </span>
                ) : (
                  <span style={{ fontSize: 12, color: '#4b5563' }}>Aucun formé</span>
                )}
              </div>
            </button>
          )
        })}
      </div>

      {/* ── Rapports Directeurs Régionaux ── */}
      <div style={{ marginTop: 32, borderTop: '1px solid #e5e7eb', paddingTop: 24 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: '#4b5563', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 14 }}>
          Rapports Directeurs Régionaux
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {Object.entries(DIRECTEURS).map(([key, dr]) => (
            <div
              key={key}
              style={{
                background: '#ffffff', border: '1px solid #e5e7eb',
                borderLeft: `3px solid ${dr.color}`,
                borderRadius: 12, padding: '12px 16px',
                display: 'flex', alignItems: 'center', gap: 14,
              }}
            >
              <span style={{ fontSize: 20, flexShrink: 0 }}>{dr.icon}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#14161a' }}>{dr.fullName}</div>
                <div style={{ fontSize: 11, color: '#6b7280', marginTop: 1 }}>{dr.territory}</div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                <button
                  onClick={() => window.open(getDrUrl(key), '_blank')}
                  style={{
                    padding: '6px 12px', borderRadius: 8, border: '1px solid #4b5563',
                    background: 'transparent', color: '#9aa1ac',
                    fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
                  }}
                >
                  👁 Voir
                </button>
                <button
                  onClick={() => handleMailDR(key)}
                  style={{
                    padding: '6px 14px', borderRadius: 8, border: 'none',
                    background: dr.color,
                    color: '#fff', fontSize: 12, fontWeight: 700,
                    cursor: 'pointer', fontFamily: 'inherit',
                  }}
                >
                  ✉️ Envoyer au DR
                </button>
              </div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 12, fontSize: 11, color: '#4b5563', lineHeight: 1.6 }}>
          Les rapports DR affichent tous les formés de leur réseau actuellement dans la liste « Entrées »
          (même non encore évalués), avec l&apos;appréciation choisie ci-dessus quand elle existe
          (« très bon élément » à « ça va être compliqué »).
        </div>
      </div>
    </div>
  )
}

function formatDate(dateStr) {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}

// ── Historique : auto-éval (lecture seule) ───────────────────────

const HIST_APPR_META = {
  'tres-bon':       { label: '🌟 Très bon potentiel', color: '#16a34a' },
  'ca-va-le-faire': { label: '👍 Ça va le faire',      color: '#a3e635' },
  'accompagnement': { label: '🤝 Accompagnement',     color: '#fbbf24' },
  'complique':      { label: '⚠️ Compliqué',          color: '#f87171' },
}

export function AutoEvalReadOnly({ snap }) {
  const ae     = snap?.auto_eval || {}
  const themes = ae.themes_list || []
  const asmts  = ae.theme_self_assessments || {}
  const accomp = ae.accompagnement_themes || []

  if (!themes.length && !ae.progres && !ae.rating) {
    return (
      <div style={{ textAlign: 'center', color: '#6b7280', fontSize: 13, padding: '28px 0' }}>
        Aucune auto-évaluation disponible pour ce formé.
      </div>
    )
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {themes.length > 0 && (
        <div>
          <div style={{ fontSize: 11, fontWeight: 800, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: 10 }}>Auto-évaluation des thèmes</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {themes.map(t => {
              const s = asmts[t]
              const stars = starsDisplay(s)
              return (
                <div key={t} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <span style={{ fontSize: 13, color: '#14161a', fontWeight: 500 }}>{MODULE_DATA[t]?.label || t}</span>
                  {stars
                    ? <span style={{ fontSize: 13, letterSpacing: 1 }}>{stars}</span>
                    : <span style={{ fontSize: 11, color: '#4b5563' }}>—</span>}
                </div>
              )
            })}
          </div>
        </div>
      )}
      {accomp.length > 0 && (
        <div>
          <div style={{ fontSize: 11, fontWeight: 800, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: 8 }}>Accompagnement souhaité</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {accomp.map(t => (
              <span key={t} style={{ padding: '5px 12px', borderRadius: 20, fontSize: 12, fontWeight: 600, background: 'rgba(0,171,233,0.12)', color: '#38bdf8', border: '1px solid rgba(0,171,233,0.25)' }}>
                {MODULE_DATA[t]?.label || t}
              </span>
            ))}
          </div>
        </div>
      )}
      {[
        { key: 'progres',               label: 'Progrès perçus' },
        { key: 'appreciation_formation', label: 'Appréciation de la formation' },
        { key: 'suggestions',           label: 'Suggestions' },
      ].map(({ key, label }) => ae[key] ? (
        <div key={key}>
          <div style={{ fontSize: 11, fontWeight: 800, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: 8 }}>{label}</div>
          <div style={{ fontSize: 13, color: '#14161a', lineHeight: 1.7, background: '#f5f6f8', borderRadius: 10, padding: '10px 14px', border: '1px solid #e5e7eb', whiteSpace: 'pre-wrap' }}>{ae[key]}</div>
        </div>
      ) : null)}
      {ae.rating && (
        <div>
          <div style={{ fontSize: 11, fontWeight: 800, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: 8 }}>Avis formation</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 22 }}>{'⭐'.repeat(ae.rating)}</span>
            <span style={{ fontSize: 13, fontWeight: 700, color: ae.rating >= 4 ? '#16a34a' : ae.rating === 3 ? '#fbbf24' : '#f87171' }}>
              {['','Insuffisant','Passable','Bien','Très bien','Excellent !'][ae.rating]}
            </span>
          </div>
          {ae.rating_comment && (
            <div style={{ fontSize: 13, color: '#14161a', lineHeight: 1.7, background: '#f5f6f8', borderRadius: 10, padding: '10px 14px', border: '1px solid #e5e7eb', fontStyle: 'italic', marginTop: 8, whiteSpace: 'pre-wrap' }}>
              « {ae.rating_comment} »
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── Historique : fiche formé (retour + auto-éval) ─────────────────

function HistoriqueFiche({ record, autoEvalSnap, onBack }) {
  const [tab, setTab] = useState('retour')
  const snap     = record.stats_snapshot || {}
  const magasin  = snap.magasin || '—'
  const catKey   = classifyMagasin(magasin) || 'province'
  const hasAE    = !!(autoEvalSnap?.auto_eval)

  // Chiffres des quiz : ceux enregistrés dans la fiche, sinon recalculés
  // depuis l'archive de la salle (fiches d'avant le 03/12)
  const [rdArchive, setRdArchive] = useState(null)
  useEffect(() => {
    if (snap.rapport_donnees) return
    let actif = true
    chiffresDepuisArchives(record.collaborateur, record.week_date, catKey)
      .then(rd => { if (actif) setRdArchive(rd) })
      .catch(() => {})
    return () => { actif = false }
  }, [record.collaborateur, record.week_date, catKey, snap.rapport_donnees])

  const reportData = {
    collaborateur:      record.collaborateur,
    trainerName:        record.trainer_name,
    weekDate:           record.week_date,
    categoryKey:        catKey,
    assessments:        snap.theme_assessments     || {},
    attitudeStatus:     snap.attitude_status       || null,
    attitudeNote:       snap.attitude_note         || '',
    participationStatus: snap.participation_status || null,
    participationNote:  snap.participation_note    || '',
    comprehensionStatus: snap.comprehension_status || null,
    comprehensionNote:  snap.comprehension_note    || '',
    appreciation:       snap.appreciation          || null,
    commentaireLibre:   snap.commentaire_libre     || '',
    rapportDonnees:     snap.rapport_donnees || rdArchive || null,
    ponctualite:        snap.ponctualite           || null,
    ponctualiteNote:    snap.ponctualite_note      || '',
    autoEval:           autoEvalSnap?.auto_eval     || null,
    pointsRank:         snap.points_rank            || null,
    pointsRankOf:       snap.points_rank_of         || null,
    totalPoints:        snap.total_points           || 0,
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
        <button className="detail-back" onClick={onBack}>← Retour</button>
        <div>
          <div style={{ fontSize: 16, fontWeight: 800, color: '#14161a' }}>{record.collaborateur}</div>
          <div style={{ fontSize: 12, color: '#6b7280' }}>{magasin} · Formation du {formatDate(record.week_date)}</div>
        </div>
      </div>

      {hasAE && (
        <div style={{ display: 'flex', gap: 4, marginBottom: 20, background: '#ffffff', borderRadius: 12, padding: 4 }}>
          {[['retour', '📝 Retour formateur'], ['autoval', '🙋 Auto-évaluation']].map(([key, label]) => (
            <button key={key} onClick={() => setTab(key)} style={{
              flex: 1, padding: '9px 16px', borderRadius: 9, border: 'none',
              fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
              background: tab === key ? '#f5f6f8' : 'transparent',
              color: tab === key ? '#14161a' : '#6b7280',
              transition: 'all .15s',
            }}>{label}</button>
          ))}
        </div>
      )}

      {tab === 'retour' ? (
        <CompteRenduManager data={reportData} />
      ) : (
        <div style={{ background: '#ffffff', borderRadius: 16, padding: '20px 22px', border: '1px solid #e5e7eb' }}>
          <AutoEvalReadOnly snap={autoEvalSnap} />
        </div>
      )}
    </div>
  )
}

// ── Historique : liste des formés d'un magasin ───────────────────

function HistoriqueCollabList({ records, magasin, autoEvals, onSelect, onBack }) {
  const sorted = [...records].sort((a, b) => (b.week_date || '').localeCompare(a.week_date || ''))
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
        <button className="detail-back" onClick={onBack}>← Magasins</button>
        <div>
          <div style={{ fontSize: 16, fontWeight: 800, color: '#14161a' }}>{magasin}</div>
          <div style={{ fontSize: 12, color: '#6b7280' }}>{records.length} formé{records.length !== 1 ? 's' : ''}</div>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {sorted.map(r => {
          const appr    = r.stats_snapshot?.appreciation
          const apprMeta = HIST_APPR_META[appr]
          const hasAE   = !!autoEvals[r.collaborateur]?.auto_eval
          return (
            <button key={r.collaborateur + r.week_date} onClick={() => onSelect(r)} style={{
              background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 14,
              padding: '14px 18px', cursor: 'pointer', textAlign: 'left',
              display: 'flex', alignItems: 'center', gap: 14, width: '100%', fontFamily: 'inherit',
            }}
            onMouseEnter={e => e.currentTarget.style.borderColor = '#4b5563'}
            onMouseLeave={e => e.currentTarget.style.borderColor = '#e5e7eb'}>
              <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#f5f6f8', border: '2px solid #e5e7eb', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 800, color: '#9aa1ac', flexShrink: 0 }}>
                {r.collaborateur?.charAt(0)?.toUpperCase()}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#14161a', marginBottom: 2 }}>{r.collaborateur}</div>
                <div style={{ fontSize: 12, color: '#6b7280' }}>Formation du {formatDate(r.week_date)}</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
                {apprMeta && <span style={{ fontSize: 11, fontWeight: 700, color: apprMeta.color }}>{apprMeta.label}</span>}
                {hasAE && <span style={{ fontSize: 10, color: '#9aa1ac', background: '#f5f6f8', borderRadius: 8, padding: '2px 8px' }}>Auto-éval ✓</span>}
              </div>
              <span style={{ color: '#4b5563', fontSize: 18 }}>›</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ── Historique : vue principale ────────────────────────────────────

function HistoriqueView({ trainerName }) {
  const [loading, setLoading]                   = useState(true)
  const [records, setRecords]                   = useState([])   // plus récent par formé
  const [autoEvals, setAutoEvals]               = useState({})   // collab → snap
  const [search, setSearch]                     = useState('')
  const [selectedMagasin, setSelectedMagasin]   = useState(null)
  const [selectedRecord, setSelectedRecord]     = useState(null)

  useEffect(() => {
    const load = async () => {
      try {
        const [recs, evals] = await Promise.all([
          // Historique partagé entre formateurs : plus de filtre sur trainer_name
          sbSelect('formation_reports', `trainer_name=neq.__auto_eval__&order=updated_at.desc`),
          sbSelect('formation_reports', `trainer_name=eq.__auto_eval__&order=updated_at.desc`),
        ])
        // Regroupe par formé puis fusionne (mergeFormationReports) — sinon la
        // ligne la plus récente d'un formateur peut masquer les acquis notés
        // par un collègue sur d'autres thèmes
        const rowsByCollab = {}
        for (const r of (recs || [])) {
          (rowsByCollab[r.collaborateur] ||= []).push(r)
        }
        const mergedRecords = Object.values(rowsByCollab).map(rows => {
          const merged = mergeFormationReports(rows)
          return { ...merged.latestRow, stats_snapshot: merged.snapshot, trainer_name: merged.trainerName, week_date: merged.weekDate }
        })
        setRecords(mergedRecords)
        // Plus récent auto-eval par formé
        const em = {}
        for (const r of (evals || [])) if (!em[r.collaborateur]) em[r.collaborateur] = r.stats_snapshot
        setAutoEvals(em)
      } catch (e) { console.error('[Historique] load', e) }
      finally { setLoading(false) }
    }
    load()
  }, [trainerName])

  const byMagasin = useMemo(() => {
    const map = {}
    for (const r of records) {
      const raw = r.stats_snapshot?.magasin
      const m = raw ? canonicalMagasinLabel(raw) : 'Magasin non renseigné'
      if (!map[m]) map[m] = []
      map[m].push(r)
    }
    return map
  }, [records])

  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return []
    return records.filter(r => r.collaborateur.toLowerCase().includes(q))
  }, [search, records])

  if (loading) return <div style={{ textAlign: 'center', padding: 48, color: '#9aa1ac', fontSize: 14 }}>Chargement de l'historique…</div>

  if (selectedRecord) {
    return <HistoriqueFiche record={selectedRecord} autoEvalSnap={autoEvals[selectedRecord.collaborateur]} onBack={() => setSelectedRecord(null)} />
  }

  if (selectedMagasin && !search) {
    return <HistoriqueCollabList records={byMagasin[selectedMagasin] || []} magasin={selectedMagasin} autoEvals={autoEvals} onSelect={r => setSelectedRecord(r)} onBack={() => setSelectedMagasin(null)} />
  }

  const magasins = Object.entries(byMagasin).sort((a, b) => b[1].length - a[1].length)

  return (
    <div>
      {/* Recherche */}
      <div style={{ marginBottom: 24, position: 'relative' }}>
        <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#6b7280', fontSize: 16, pointerEvents: 'none' }}>🔍</span>
        <input
          type="text" value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Rechercher un formé par nom ou prénom…"
          style={{ width: '100%', boxSizing: 'border-box', background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '12px 42px 12px 42px', fontSize: 14, color: '#14161a', fontFamily: 'inherit', outline: 'none' }}
          onFocus={e => e.target.style.borderColor = '#4b5563'}
          onBlur={e => e.target.style.borderColor = '#e5e7eb'}
        />
        {search && (
          <button onClick={() => setSearch('')} style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#6b7280', fontSize: 20, cursor: 'pointer', lineHeight: 1, padding: 4 }}>×</button>
        )}
      </div>

      {search ? (
        /* Résultats de recherche */
        <div>
          <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 12 }}>
            {searchResults.length} résultat{searchResults.length !== 1 ? 's' : ''} pour « {search} »
          </div>
          {searchResults.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px 0', color: '#4b5563', fontSize: 14 }}>Aucun formé trouvé.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {searchResults.map(r => {
                const apprMeta = HIST_APPR_META[r.stats_snapshot?.appreciation]
                return (
                  <button key={r.collaborateur} onClick={() => setSelectedRecord(r)} style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 14, padding: '14px 18px', cursor: 'pointer', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 14, width: '100%', fontFamily: 'inherit' }}
                    onMouseEnter={e => e.currentTarget.style.borderColor = '#4b5563'}
                    onMouseLeave={e => e.currentTarget.style.borderColor = '#e5e7eb'}>
                    <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#f5f6f8', border: '2px solid #e5e7eb', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 800, color: '#9aa1ac', flexShrink: 0 }}>{r.collaborateur?.charAt(0)?.toUpperCase()}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: '#14161a', marginBottom: 2 }}>{r.collaborateur}</div>
                      <div style={{ fontSize: 12, color: '#6b7280' }}>{r.stats_snapshot?.magasin || '—'} · Formation du {formatDate(r.week_date)}</div>
                    </div>
                    {apprMeta && <span style={{ fontSize: 11, fontWeight: 700, color: apprMeta.color, flexShrink: 0 }}>{apprMeta.label}</span>}
                    <span style={{ color: '#4b5563', fontSize: 18 }}>›</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      ) : (
        /* Grille des magasins */
        magasins.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 0', color: '#4b5563', fontSize: 14 }}>
            <div style={{ fontSize: 36, marginBottom: 12 }}>📂</div>
            <div style={{ fontWeight: 600, color: '#6b7280', marginBottom: 6 }}>Aucun historique disponible</div>
            <div style={{ fontSize: 12 }}>Les retours de formation apparaîtront ici au fil des semaines.</div>
          </div>
        ) : (
          <>
            <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 16 }}>
              {records.length} formé{records.length !== 1 ? 's' : ''} · {magasins.length} magasin{magasins.length !== 1 ? 's' : ''}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
              {magasins.map(([mag, collabs]) => (
                <button key={mag} onClick={() => setSelectedMagasin(mag)} style={{ background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 16, padding: '18px 20px', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit', transition: 'all .15s' }}
                  onMouseEnter={e => { e.currentTarget.style.borderColor = '#4b5563'; e.currentTarget.style.background = '#243249' }}
                  onMouseLeave={e => { e.currentTarget.style.borderColor = '#e5e7eb'; e.currentTarget.style.background = '#ffffff' }}>
                  <div style={{ fontSize: 24, marginBottom: 8 }}>🏪</div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: '#14161a', marginBottom: 4, lineHeight: 1.3 }}>{mag}</div>
                  <div style={{ fontSize: 12, color: '#6b7280' }}>{collabs.length} formé{collabs.length !== 1 ? 's' : ''}</div>
                </button>
              ))}
            </div>
          </>
        )
      )}
    </div>
  )
}

// ── Export principal ──────────────────────────────────────────────

export default function RetourFormationView({ onBack, pName }) {
  const [entrees, setEntrees]   = useState([])
  const [category, setCategory] = useState(null)
  const [loading, setLoading]   = useState(true)
  const [tab, setTab]           = useState('semaine') // 'semaine' | 'historique'
  const trainerName = pName || 'Formateur'

  // Le formateur arrive directement sur son groupe (mode mémorisé : visio →
  // Visio Province, présentiel → Île-de-France, Belgique), « ← Retour »
  // permet toujours de choisir une autre catégorie (03/12)
  useEffect(() => {
    const mode = readTrainerMode()
    if (mode && CATEGORY_META[mode]) setCategory(c => c ?? mode)
  }, [])

  useEffect(() => {
    const load = async () => {
      try {
        const state = await getSharedState()
        const data = state?.entrees_data || JSON.parse(localStorage.getItem('entrees_data') || '[]')
        setEntrees(data)
      } catch {
        const data = JSON.parse(localStorage.getItem('entrees_data') || '[]')
        setEntrees(data)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  const groupeOuvert = tab === 'semaine' && category && !loading
  // Plein écran (03/12) : l'outil recouvre le menu de l'app, « ✕ Quitter » y ramène
  useEffect(() => {
    const avant = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = avant }
  }, [])
  return (
    <div className="rf-plein">
      <style>{RF_CSS}</style>
      <div className="rf-plein-barre">
        <button className="rf-quitter" onClick={onBack}>✕ Quitter</button>
        <span>Retour de formation</span>
        <span />
      </div>
    <div style={groupeOuvert ? {} : { maxWidth: 1100, margin: '24px auto', background: '#fff', border: '1px solid #e5e7eb', borderRadius: 16, overflow: 'clip' }}>
      {/* Header (masqué quand un groupe est ouvert : la fiche prend toute la place) */}
      {!groupeOuvert && <div style={{
        padding: '18px 24px', background: '#ffffff',
        borderBottom: '1px solid #e5e7eb',
        display: 'flex', alignItems: 'center', gap: 14, flexShrink: 0,
      }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 18, fontWeight: 800, color: '#14161a' }}>📝 Retour de formation</div>
          <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>
            {tab === 'semaine' ? `Fiches de suivi · Semaine du ${getWeekDate()}` : 'Historique des formations'}
          </div>
        </div>
      </div>}

      {/* Onglets (masqués eux aussi quand un groupe est ouvert — « ‹ Groupes » y ramène) */}
      {!groupeOuvert && <div style={{ display: 'flex', background: '#ffffff', borderBottom: '1px solid #e5e7eb', flexShrink: 0, padding: '0 24px' }}>
        {[['semaine', '📋 Semaine en cours'], ['historique', '📚 Historique']].map(([key, label]) => (
          <button key={key} onClick={() => { setTab(key); if (key === 'semaine') setCategory(null) }} style={{
            padding: '10px 20px', background: 'none', border: 'none',
            borderBottom: `2px solid ${tab === key ? '#00abe9' : 'transparent'}`,
            color: tab === key ? '#00abe9' : '#6b7280',
            fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
            transition: 'all .15s',
          }}>{label}</button>
        ))}
      </div>}

      <div style={{ padding: groupeOuvert ? 0 : '22px 24px' }}>
        {tab === 'historique' ? (
          <HistoriqueView trainerName={trainerName} />
        ) : loading ? (
          <div style={{ textAlign: 'center', padding: 48, color: '#9aa1ac', fontSize: 14 }}>Chargement…</div>
        ) : category ? (
          <CollabListView entrees={entrees} categoryKey={category} trainerName={trainerName} onBack={() => setCategory(null)} />
        ) : (
          <CategorySelector entrees={entrees} onSelect={setCategory} />
        )}
      </div>
    </div>
    </div>
  )
}
