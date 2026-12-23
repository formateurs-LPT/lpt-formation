import { getSessionCode } from './env'
import { resolveSessionCode, resolveRoomStateCode, getLegacySessionCode } from './sessionCode'
import { enqueueWrite, startWriteQueueLoop } from './writeQueue'
import { estFauxCandidat } from './fauxCandidats'

// Lu au build / au démarrage de `next dev` depuis .env.local (NEXT_PUBLIC_*)
const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
const SB_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ''

export const SESSION_CODE = process.env.NEXT_PUBLIC_SESSION_CODE ?? ''

/** Clé trainer_state pour la liste RH globale */
export const TRAINER_STATE_WEEKLY_KEY = '__weekly__'

/** Champs stockés sur __weekly__ (pas par salle) */
const WEEKLY_STATE_KEYS = new Set(['entrees_data', 'ob_data', 'ob_date', 'ob_day', 'lpt_idees', 'kformation_password', 'kformation_password_updated_at'])

/** Filtre PostgREST pour valeurs avec espaces / accents */
export function pgEq(column, value) {
  // Les guillemets et espaces dans l'URL doivent être encodés pour iOS Safari
  // Pas de guillemets autour de la valeur (23/12) : avec eq., PostgREST les
  // prend au pied de la lettre et le filtre ne trouvait aucune ligne — le
  // signal de présence (last_seen_at), le départ (left_at) et le renommage
  // n'étaient jamais enregistrés. L'encodage URL suffit pour iOS Safari.
  return `${column}=eq.${encodeURIComponent(String(value ?? ''))}`
}

/** Liste de valeurs pour un filtre PostgREST `in.()`, même échappement que pgEq */
export function pgInList(values) {
  return values
    .map(v => encodeURIComponent('"' + String(v).replace(/"/g, '""') + '"'))
    .join(',')
}

/**
 * Code session effectif : salle active (localStorage) puis fallback .env / LPT2026.
 * @param {'any'|'trainer'|'participant'} role
 */
export function getRuntimeSessionCode(role = 'any') {
  const resolved = resolveSessionCode(role)
  if (resolved) return resolved

  const raw = process.env.NEXT_PUBLIC_SESSION_CODE ?? ''
  const trimmed = String(raw).trim().replace(/^['"]|['"]$/g, '')
  if (trimmed) return trimmed
  try {
    return getSessionCode()
  } catch {
    return getLegacySessionCode()
  }
}

/** Code session formateur / modules / TV (salle active ou legacy) */
export function getActiveSessionCode() {
  return getRuntimeSessionCode('trainer') || SESSION_CODE || getLegacySessionCode()
}

/** Code session participant (QR ou liste salles) */
export function getParticipantSessionCode() {
  return getRuntimeSessionCode('participant') || getActiveSessionCode()
}

function assertSupabaseConfigured() {
  if (!SB_URL || !SB_KEY) {
    throw new Error(
      'Supabase non configuré : créez .env.local (npm run setup), puis redémarrez complètement npm run dev.'
    )
  }
}

function sbHeaders() {
  assertSupabaseConfigured()
  return {
    apikey: SB_KEY,
    Authorization: 'Bearer ' + SB_KEY,
    'Content-Type': 'application/json',
  }
}

// Ne retente que les échecs plausiblement transitoires (réseau/panne serveur) —
// jamais les erreurs 4xx (données invalides, contrainte violée…) qui
// échoueraient identiquement à chaque tentative et ne feraient que
// s'accumuler indéfiniment dans la file.
function isRetriableStatus(status) {
  return status === 0 || status >= 500
}

async function rawWrite(item) {
  try {
    if (item.kind === 'insert') {
      const r = await fetch(`${SB_URL}/rest/v1/${item.table}`, {
        method: 'POST',
        headers: { ...sbHeaders(), Prefer: 'return=minimal' },
        body: JSON.stringify(item.data),
      })
      return r.ok
    }
    if (item.kind === 'upsert') {
      let url = `${SB_URL}/rest/v1/${item.table}`
      if (item.onConflict) url += '?on_conflict=' + item.onConflict
      const r = await fetch(url, {
        method: 'POST',
        headers: { ...sbHeaders(), Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(item.data),
      })
      return r.ok
    }
    if (item.kind === 'update') {
      const r = await fetch(`${SB_URL}/rest/v1/${item.table}?${item.filter}`, {
        method: 'PATCH',
        headers: { ...sbHeaders(), Prefer: 'return=minimal' },
        body: JSON.stringify(item.data),
      })
      return r.ok
    }
  } catch {
    return false
  }
  return false
}

if (typeof window !== 'undefined') startWriteQueueLoop(rawWrite)

export async function sbSelect(table, filter = null) {
  // Si le filtre précise déjà select=..., ne pas préfixer select=* devant :
  // PostgREST garde le premier `select=` rencontré, donc un select=* en tête
  // rendait muet tout select=colonnes passé par l'appelant (ex: optimisation
  // de charge sur une grosse table) — silencieux car la lecture du JSON
  // restait correcte, juste beaucoup plus lourde que prévu.
  const hasSelect = typeof filter === 'string' && /(^|&)select=/.test(filter)
  let url = `${SB_URL}/rest/v1/${table}?${hasSelect ? '' : 'select=*'}`
  if (filter) url += (hasSelect ? '' : '&') + filter
  const r = await fetch(url, { headers: sbHeaders() })
  if (!r.ok) {
    const err = await r.json().catch(() => ({}))
    const msg = String(err?.message || err?.hint || '')
    const missingTable = r.status === 404 && /could not find the table/i.test(msg)
    if (missingTable) {
      console.warn('[sbSelect] table absente:', table)
      return []
    }
    console.error('[sbSelect]', table, r.status, err?.message || err?.code || err)
    return []
  }
  return await r.json()
}

/** false si la table n'existe pas (404 schema cache) */
export async function isSupabaseTableAvailable(table) {
  const r = await fetch(`${SB_URL}/rest/v1/${table}?select=*&limit=0`, { headers: sbHeaders() })
  if (r.ok) return true
  const err = await r.json().catch(() => ({}))
  return !(r.status === 404 && /could not find the table/i.test(String(err?.message || '')))
}

// Faux candidats de la salle test : leurs résultats ne doivent jamais entrer
// dans les tables durables (statistiques direction, bilans). Les tables de la
// salle (réponses, participants…) restent normales : purgées à sa fermeture.
const TABLES_DURABLES = new Set(['module_results', 'formation_reports'])
function ecritureFauxCandidat(table, data) {
  if (!TABLES_DURABLES.has(table)) return false
  const lignes = Array.isArray(data) ? data : [data]
  return lignes.some(l => estFauxCandidat(l?.collaborateur))
}

export async function sbUpsert(table, data, onConflict) {
  if (ecritureFauxCandidat(table, data)) return Array.isArray(data) ? data : [data]
  let url = `${SB_URL}/rest/v1/${table}`
  if (onConflict) url += '?on_conflict=' + onConflict
  const headers = { ...sbHeaders(), Prefer: 'resolution=merge-duplicates,return=representation' }
  const dedupKey = onConflict
    ? `upsert:${table}:${onConflict}:${onConflict.split(',').map(c => data[c.trim()]).join('|')}`
    : null
  try {
    const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(data) })
    if (!r.ok) {
      const err = await r.json().catch(() => ({}))
      const msg = err?.message || err?.hint || err?.details || err?.code || JSON.stringify(err)
      console.error('sbUpsert error', table, r.status, msg)
      if (isRetriableStatus(r.status)) enqueueWrite({ kind: 'upsert', table, data, onConflict, dedupKey })
      return null
    }
    return await r.json()
  } catch (e) {
    console.error('sbUpsert network error', table, e)
    enqueueWrite({ kind: 'upsert', table, data, onConflict, dedupKey })
    return null
  }
}

export async function sbUpsertOrThrow(table, data, onConflict) {
  if (ecritureFauxCandidat(table, data)) return Array.isArray(data) ? data : [data]
  let url = `${SB_URL}/rest/v1/${table}`
  if (onConflict) url += '?on_conflict=' + onConflict
  const headers = { ...sbHeaders(), Prefer: 'resolution=merge-duplicates,return=representation' }
  const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(data) })
  if (!r.ok) {
    const err = await r.json().catch(() => ({}))
    const msg = err?.message || err?.hint || err?.details || err?.code || `HTTP ${r.status}`
    console.error('sbUpsertOrThrow error', table, r.status, msg)
    throw new Error(msg)
  }
  return await r.json()
}

export async function sbInsert(table, data) {
  if (ecritureFauxCandidat(table, data)) return true
  try {
    const r = await fetch(`${SB_URL}/rest/v1/${table}`, {
      method: 'POST',
      headers: { ...sbHeaders(), Prefer: 'return=minimal' },
      body: JSON.stringify(data),
    })
    if (!r.ok) {
      const err = await r.json().catch(() => ({}))
      console.error('sbInsert error', table, r.status, err?.message || err?.hint || err?.details || err)
      if (isRetriableStatus(r.status)) enqueueWrite({ kind: 'insert', table, data })
    }
    return r.ok
  } catch (e) {
    console.error('sbInsert network error', table, e)
    enqueueWrite({ kind: 'insert', table, data })
    return false
  }
}

function parseJsonField(value, fallback) {
  if (value == null) return fallback
  if (typeof value === 'object') return value
  try {
    return JSON.parse(value)
  } catch {
    return fallback
  }
}

/** Schéma prod session_history : session_code, session_date, trainer_name, participants/quiz_results/scenario_responses (jsonb) */
export async function insertSessionHistory({
  sessionCode,
  sessionDate,
  trainerName,
  participants = [],
  quizResults = [],
  scenarioResponses = [],
}) {
  const row = {
    session_code: sessionCode,
    session_date: String(sessionDate || '').slice(0, 10),
    participants,
    quiz_results: quizResults,
    scenario_responses: scenarioResponses,
  }
  if (trainerName) row.trainer_name = trainerName
  return sbInsert('session_history', row)
}

export function parseSessionHistorySummary(row) {
  const quizResults = parseJsonField(row?.quiz_results, [])
  const participants = parseJsonField(row?.participants, [])
  if (quizResults?.type === 'onboarding_week') {
    return {
      notes: quizResults.notes || '—',
      count: quizResults.participant_count ?? 0,
    }
  }

  if (quizResults?.type === 'room_archive') {
    const count = Array.isArray(participants) ? participants.length : 0
    const label = quizResults.label || quizResults.room_code || 'Salle'
    return {
      notes: `${label}${count ? ` · ${count} participant${count > 1 ? 's' : ''}` : ''}`,
      count,
    }
  }

  const count = Array.isArray(participants) ? participants.length : 0
  const trainer = row?.trainer_name?.trim()
  return {
    notes: trainer
      ? `Session — ${trainer}${count ? ` · ${count} participant${count > 1 ? 's' : ''}` : ''}`
      : count
        ? `Session — ${count} participant${count > 1 ? 's' : ''}`
        : '—',
    count,
  }
}

/** Garantit une ligne sessions (FK participants / quiz_answers) */
export async function ensureSession(sessionCode) {
  const code = (sessionCode || getRuntimeSessionCode()).trim()
  if (!code) {
    console.error('[ensureSession] code session manquant')
    return false
  }
  const result = await sbUpsert(
    'sessions',
    { code, current_step: -1, active_scenario: 0, status: 'active' },
    'code'
  )
  return result != null
}

export async function sbUpdate(table, data, filter) {
  try {
    const r = await fetch(`${SB_URL}/rest/v1/${table}?${filter}`, {
      method: 'PATCH',
      headers: { ...sbHeaders(), Prefer: 'return=minimal' },
      body: JSON.stringify(data),
    })
    if (!r.ok) {
      const err = await r.json().catch(() => ({}))
      console.error('[sbUpdate]', table, r.status, err?.message || err?.code || err)
      if (isRetriableStatus(r.status)) enqueueWrite({ kind: 'update', table, data, filter, dedupKey: `update:${table}:${filter}` })
    }
    return r.ok
  } catch (e) {
    console.error('[sbUpdate] network error', table, e)
    enqueueWrite({ kind: 'update', table, data, filter, dedupKey: `update:${table}:${filter}` })
    return false
  }
}

/** PATCH conditionnel : retourne true seulement si au moins une ligne correspondait au filtre
 *  (sert de verrou optimiste — si personne n'a écrit entre-temps sur la même ligne) */
export async function sbUpdateIfMatch(table, data, filter) {
  const r = await fetch(`${SB_URL}/rest/v1/${table}?${filter}`, {
    method: 'PATCH',
    headers: { ...sbHeaders(), Prefer: 'return=representation' },
    body: JSON.stringify(data),
  })
  if (!r.ok) {
    const err = await r.json().catch(() => ({}))
    console.error('[sbUpdateIfMatch]', table, r.status, err?.message || err?.code || err)
    return false
  }
  const rows = await r.json().catch(() => [])
  return Array.isArray(rows) && rows.length > 0
}

export async function sbDelete(table, filter) {
  const r = await fetch(`${SB_URL}/rest/v1/${table}?${filter}`, {
    method: 'DELETE',
    headers: sbHeaders(),
  })
  if (!r.ok) console.error(`sbDelete ${table} failed:`, r.status)
  return r.ok
}

// ── Trainer auth depuis la table Supabase ─────────────────────────
export async function getTrainerFromDB(login) {
  try {
    const rows = await sbSelect('trainers', `login=eq.${encodeURIComponent(login)}&active=eq.true`)
    return rows?.[0] || null
  } catch { return null }
}

// ── RH auth (rh_accounts) ──────────────────────────────────────────────────
export async function getRhAccountFromDB(login, code) {
  try {
    const rows = await sbSelect(
      'rh_accounts',
      `login=eq.${encodeURIComponent(login)}&code=eq.${encodeURIComponent(code)}&active=eq.true`
    )
    return rows?.[0] || null
  } catch { return null }
}

// ── Insert avec retour de la ligne créée ──────────────────────────────────
export async function sbInsertReturn(table, data) {
  try {
    const r = await fetch(`${SB_URL}/rest/v1/${table}`, {
      method: 'POST',
      headers: { ...sbHeaders(), Prefer: 'return=representation' },
      body: JSON.stringify(data),
    })
    if (!r.ok) {
      const err = await r.json().catch(() => ({}))
      console.error('[sbInsertReturn]', table, r.status, err?.message)
      return null
    }
    const rows = await r.json()
    return Array.isArray(rows) ? rows[0] ?? null : rows ?? null
  } catch (e) {
    console.error('[sbInsertReturn] network error', table, e)
    return null
  }
}

// ── RH — entrées hebdomadaires ─────────────────────────────────────────────
export async function getEntreesRhByWeek(semaineLundi) {
  try {
    return await sbSelect('entrees_rh', `semaine_lundi=eq.${semaineLundi}&order=created_at.asc`) || []
  } catch { return [] }
}

export async function addEntreeRh(data) {
  return sbInsertReturn('entrees_rh', data)
}

export async function updateEntreeRh(id, data) {
  try {
    await sbUpdate('entrees_rh', { ...data, updated_at: new Date().toISOString() }, `id=eq.${id}`)
    return true
  } catch { return false }
}

export async function deleteEntreeRh(id) {
  try {
    await sbDelete('entrees_rh', `id=eq.${id}`)
    return true
  } catch { return false }
}

// ── RH — documents ─────────────────────────────────────────────────────────
export async function getDossiersEntree(entreeId) {
  try {
    return await sbSelect('dossiers_documents_entrant', `entree_id=eq.${entreeId}`) || []
  } catch { return [] }
}

export async function upsertDocument(entreeId, typeDocument, rempli) {
  try {
    await sbUpsert(
      'dossiers_documents_entrant',
      { entree_id: entreeId, type_document: typeDocument, rempli, updated_at: new Date().toISOString() },
      'entree_id,type_document'
    )
    return true
  } catch { return false }
}

// ── Manager auth (store_managers) — le code est comparé côté Postgrest,
// jamais reçu/comparé côté client (contrairement aux PIN formateurs). ──
export async function getManagerFromDB(login, code) {
  try {
    const rows = await sbSelect(
      'store_managers',
      `login=eq.${encodeURIComponent(login)}&code=eq.${encodeURIComponent(code)}&active=eq.true`
    )
    return rows?.[0] || null
  } catch { return null }
}

function parseTrainerStateRow(row) {
  let state = row?.state ?? {}
  if (typeof state === 'string') {
    try {
      state = JSON.parse(state)
    } catch {
      state = {}
    }
  }
  return state && typeof state === 'object' ? state : {}
}

function pickWeeklyFields(state) {
  const out = {}
  for (const key of WEEKLY_STATE_KEYS) {
    if (state?.[key] !== undefined) out[key] = state[key]
  }
  return out
}

async function fetchTrainerStateByKey(trainerKey) {
  if (!trainerKey) return {}
  const rows = await sbSelect('trainer_state', `trainer=eq.${encodeURIComponent(trainerKey)}`)
  if (!rows?.length) return {}
  return parseTrainerStateRow(rows[0])
}

async function upsertTrainerStateByKey(trainerKey, patch) {
  if (!trainerKey) return null
  const current = await fetchTrainerStateByKey(trainerKey)
  const merged = { ...current, ...patch }
  return sbUpsert(
    'trainer_state',
    {
      trainer: trainerKey,
      state: merged,
      updated_at: new Date().toISOString(),
    },
    'trainer'
  )
}

/** Liste RH + onboarding (clé __weekly__, repli LPT2026 pour champs manquants) */
export async function getWeeklySharedState() {
  const weeklyRaw = await fetchTrainerStateByKey(TRAINER_STATE_WEEKLY_KEY)
  const weekly = pickWeeklyFields(weeklyRaw)

  const legacyCode = getLegacySessionCode()
  if (!legacyCode || legacyCode === TRAINER_STATE_WEEKLY_KEY) {
    return weekly
  }

  const legacy = pickWeeklyFields(await fetchTrainerStateByKey(legacyCode))
  const merged = { ...legacy, ...weekly }
  for (const key of WEEKLY_STATE_KEYS) {
    const wVal = weekly[key]
    const lVal = legacy[key]
    const weeklyEmpty =
      wVal == null ||
      (key === 'entrees_data' && (!Array.isArray(wVal) || wVal.length === 0)) ||
      (key === 'ob_data' && (typeof wVal !== 'object' || !Object.keys(wVal).length))
    if (weeklyEmpty && lVal != null) merged[key] = lVal
  }
  return pickWeeklyFields(merged)
}

/** TV, modules, quiz sync — état par salle */
export async function getRoomSharedState(roomCode) {
  const code = (roomCode || resolveRoomStateCode()).trim()
  if (!code) return {}
  return fetchTrainerStateByKey(code)
}

/** Fusion room + RH (compatibilité app existante) */
export async function getSharedState(roomCode) {
  const code = (roomCode || resolveRoomStateCode()).trim()
  const [weekly, room] = await Promise.all([
    getWeeklySharedState(),
    getRoomSharedState(code),
  ])
  return { ...room, ...weekly }
}

export async function setWeeklySharedState(patch) {
  if (!patch || typeof patch !== 'object') return null
  console.log('[setWeeklySharedState] ✏️', patch)
  const result = await upsertTrainerStateByKey(TRAINER_STATE_WEEKLY_KEY, patch)
  if (!result) console.error('[setWeeklySharedState] ❌ échec __weekly__')
  return result
}

// Verrou optimiste (mutateRoomState) plutôt qu'un simple lire-modifier-écrire :
// pendant un quiz en direct, plusieurs appareils (formés + formateur) écrivent
// le même état de salle à quelques centaines de ms d'intervalle — un
// lire-modifier-écrire naïf peut perdre silencieusement l'un des deux (ex :
// le clic "Voir la correction" du formateur écrasé par une écriture concurrente,
// le diffuseur restant alors bloqué sur la question — incident du 15/09).
export async function setRoomSharedState(patch, roomCode) {
  if (!patch || typeof patch !== 'object') return null
  const code = (roomCode || resolveRoomStateCode()).trim()
  if (!code) {
    console.error('[setRoomSharedState] code salle manquant')
    return null
  }
  console.log('[setRoomSharedState] ✏️', code, patch)
  const result = await mutateRoomState(code, () => patch)
  if (!result) console.error('[setRoomSharedState] ❌ échec', code)
  return result
}

/**
 * Mutation d'un état de salle avec verrou optimiste (CAS sur updated_at).
 * À utiliser quand plusieurs personnes peuvent écrire la même clé en même temps
 * (ex: questions FAQ soumises par plusieurs formés) : un simple lire-modifier-écrire
 * perdrait silencieusement une écriture concurrente.
 * `mutateFn(state)` doit renvoyer un patch (objet) à fusionner dans le state courant.
 */
export async function mutateRoomState(roomCode, mutateFn) {
  const code = (roomCode || resolveRoomStateCode()).trim()
  if (!code) {
    console.error('[mutateRoomState] code salle manquant')
    return null
  }
  const MAX_ATTEMPTS = 6
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const rows = await sbSelect('trainer_state', `trainer=eq.${encodeURIComponent(code)}`)
    const row = rows?.[0]
    const state = parseTrainerStateRow(row)
    const updatedAt = row?.updated_at || null
    const patch = mutateFn(state) || {}
    // Rien à changer : pas d'écriture (évite qu'une salle de 15 téléphones
    // réécrive 15 fois le même état, et les collisions qui vont avec)
    if (updatedAt && !Object.keys(patch).length) return row
    const nextState = { ...state, ...patch }
    const now = new Date().toISOString()

    if (!updatedAt) {
      // Pas encore de ligne pour cette salle — création, pas de concurrence possible ici
      return sbUpsert('trainer_state', { trainer: code, state: nextState, updated_at: now }, 'trainer')
    }

    const wrote = await sbUpdateIfMatch(
      'trainer_state',
      { state: nextState, updated_at: now },
      `trainer=eq.${encodeURIComponent(code)}&updated_at=eq.${encodeURIComponent(updatedAt)}`
    )
    if (wrote) return wrote
    // Quelqu'un d'autre a écrit entre la lecture et l'écriture → on relit et on réessaie
  }
  console.error('[mutateRoomState] échec après plusieurs tentatives (collisions répétées)', code)
  return null
}

/**
 * Pose (une seule fois, premier arrivé gagne) l'horodatage de démarrage
 * d'une question de quiz — clé partagée entre TOUS les clients (formés +
 * diffuseur), pour que le compte à rebours ne dépende plus du moment où
 * CHAQUE appareil a lui-même monté son composant. Ça règle à la fois la
 * désynchro formé/diffuseur et le "reset gratuit" du timer par simple
 * rafraîchissement (le formé relit ce même horodatage au lieu d'en repartir
 * un nouveau à chaque montage).
 */
export async function ensureQuestionStartTimestamp(roomCode, qKey) {
  if (!qKey) return null
  // Une seule lecture quand l'horodatage existe déjà (cas normal : posé par
  // le formateur en passant à la question, cf. passerAQuestion)
  let ts = null
  const ok = await mutateRoomState(roomCode, (state) => {
    ts = state?.quiz_starts?.[qKey] || null
    if (ts) return {} // déjà posé — rien à changer
    ts = Date.now()
    return { quiz_starts: { ...(state.quiz_starts || {}), [qKey]: ts } }
  })
  return ok ? ts : null
}

/**
 * Journal de la journée d'une salle (suivi en direct des formateurs, 03/12) :
 * une ligne { m: module (null = accueil), t: heure } à chaque lancement de
 * module, écrite dans la MÊME mutation que `patch` (aucun appel en plus).
 * Archivé avec la salle à sa fermeture : sert aux points sur la gestion du temps.
 */
export async function noterDansJournal(roomCode, moduleId, patch = {}) {
  return mutateRoomState(roomCode, (state) => {
    const journal = Array.isArray(state?.journal_modules) ? state.journal_modules : []
    const dernier = journal[journal.length - 1]
    if (dernier && dernier.m === (moduleId ?? null)) return { ...patch } // même module relancé : pas de nouvelle ligne
    return { ...patch, journal_modules: [...journal.slice(-150), { m: moduleId ?? null, t: Date.now() }] }
  })
}

/**
 * Le formateur passe à une question : en UNE écriture, applique `patch`
 * (correction masquée…) et pose l'horodatage de départ de la question, en
 * remplaçant toute heure plus ancienne (deuxième écran formateur resté sur
 * une autre question, relance…) — sinon le chrono serait déjà fini à
 * l'arrivée de la question et les téléphones la fermeraient aussitôt.
 * reinitialiser : efface d'abord les horodatages du module (lancement).
 */
export async function passerAQuestion(roomCode, moduleId, qIdx, patch = {}, { reinitialiser = false } = {}) {
  const prefix = `${moduleId}:`
  return mutateRoomState(roomCode, (state) => {
    const starts = Object.fromEntries(Object.entries(state?.quiz_starts || {}).filter(([k]) => !reinitialiser || !k.startsWith(prefix)))
    return { ...patch, quiz_starts: { ...starts, [`${prefix}${qIdx}`]: Date.now() } }
  })
}

/**
 * Purge les horodatages `quiz_starts` d'un module (préfixe `${moduleId}:`).
 * À appeler à chaque (re)lancement d'un quiz : sans ça, relancer un module déjà
 * joué dans la même salle (retour en arrière du formateur, reprise après
 * coupure...) réutilise l'horodatage périmé de la 1ère fois → le compte à
 * rebours affiche 0 et déclenche un timeout instantané pour tout le monde,
 * formé comme diffuseur.
 */
export async function clearQuizStarts(roomCode, moduleId) {
  if (!moduleId) return null
  const prefix = `${moduleId}:`
  return mutateRoomState(roomCode, (state) => {
    const starts = state?.quiz_starts
    if (!starts) return {}
    const kept = Object.fromEntries(Object.entries(starts).filter(([k]) => !k.startsWith(prefix)))
    return { quiz_starts: kept }
  })
}

/**
 * Réponses laissées dans cette salle par un passage PRÉCÉDENT du quiz (test,
 * répétition, quiz relancé...). Relancer un quiz ne les efface pas : un formé
 * qui garde le même nom tombe alors directement sur l'écran résultat, et la
 * correction s'affiche toute seule (« tout le monde a répondu ») — incident
 * du 16/11. Le formateur choisit au lancement de les effacer ou non (jamais
 * d'effacement automatique : un quiz relancé après une coupure ne doit pas
 * perdre les réponses déjà données).
 */
export async function compterReponsesPrecedentes(roomCode, moduleId) {
  const code = encodeURIComponent(roomCode)
  const lignes = await sbSelect('quiz_answers', `session_code=eq.${code}&module_id=eq.${encodeURIComponent(moduleId)}&question_idx=lt.100&select=collaborateur`)
  return { reponses: (lignes || []).length, formes: new Set((lignes || []).map(r => r.collaborateur)).size }
}

// Réponse d'un téléphone pendant un jeu Lipto (retour de Thomas, 18/12 :
// « Envoi impossible » au hasard). La salle existe déjà (le formateur l'a
// ouverte) : une seule requête, au lieu de deux (session + réponse). Sur un
// réseau de magasin instable, jusqu'à 4 essais, 8 s maximum chacun. Si
// l'upsert est refusé (contrainte absente…), repli : effacer puis insérer.
// Renvoie { ok, code } : code = statut HTTP, 0 = pas de réseau.
export async function envoyerReponseJeu(payload) {
  const cle = `session_code=eq.${encodeURIComponent(payload.session_code)}&module_id=eq.${encodeURIComponent(payload.module_id)}&question_idx=eq.${payload.question_idx}&collaborateur=eq.${encodeURIComponent(payload.collaborateur)}`
  const url = `${SB_URL}/rest/v1/quiz_answers?on_conflict=session_code,module_id,question_idx,collaborateur`
  let code = 0
  for (let essai = 0; essai < 4; essai++) {
    if (essai) await new Promise(r => setTimeout(r, 800 * essai))
    const ctrl = new AbortController()
    const minuteur = setTimeout(() => ctrl.abort(), 8000)
    try {
      const r = await fetch(url, { method: 'POST', headers: { ...sbHeaders(), Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(payload), signal: ctrl.signal })
      if (r.ok) return { ok: true, code: r.status }
      code = r.status
      const err = await r.json().catch(() => ({}))
      console.error('[envoyerReponseJeu]', code, err?.message || err?.code || err)
      if (code >= 500 || code === 429 || code === 408) continue
      // Refus définitif de l'upsert : repli effacer + insérer
      await fetch(`${SB_URL}/rest/v1/quiz_answers?${cle}`, { method: 'DELETE', headers: sbHeaders() }).catch(() => null)
      const r2 = await fetch(`${SB_URL}/rest/v1/quiz_answers`, { method: 'POST', headers: { ...sbHeaders(), Prefer: 'return=minimal' }, body: JSON.stringify(payload) }).catch(() => null)
      if (r2?.ok) return { ok: true, code: r2.status }
      return { ok: false, code: r2?.status ?? code }
    } catch (e) {
      code = 0
      console.error('[envoyerReponseJeu] réseau', e?.name || e)
    } finally {
      clearTimeout(minuteur)
    }
  }
  return { ok: false, code }
}

export async function effacerReponsesPrecedentes(roomCode, moduleId) {
  const code = encodeURIComponent(roomCode)
  await Promise.all([
    sbDelete('quiz_answers', `session_code=eq.${code}&module_id=eq.${encodeURIComponent(moduleId)}&question_idx=lt.100`),
    sbDelete('open_answers', `session_code=eq.${code}&page_id=like.${encodeURIComponent(`${moduleId}:`)}*`),
  ])
}

// ── Réponses libres aux questions ouvertes ────────────────────────
export async function insertOpenAnswer({
  sessionCode,
  pageId,
  participantName,
  answer,
  moduleId = null,
  questionIdx = null,
  questionPrompt = null,
}) {
  return sbInsert('open_answers', {
    session_code: sessionCode,
    page_id: pageId,
    participant_name: participantName || 'Anonyme',
    answer: (answer ?? '').trim(),
    module_id: moduleId,
    question_idx: questionIdx,
    question_prompt: questionPrompt,
  })
}

export async function updateOpenAnswer({ sessionCode, pageId, participantName, answer }) {
  return sbUpdate(
    'open_answers',
    { answer: answer.trim() },
    `session_code=eq.${encodeURIComponent(sessionCode)}&page_id=eq.${encodeURIComponent(pageId)}&participant_name=eq.${encodeURIComponent(participantName)}`
  )
}

export async function fetchOpenAnswers(sessionCode, pageId) {
  const rows = await sbSelect(
    'open_answers',
    `session_code=eq.${encodeURIComponent(sessionCode)}&page_id=eq.${encodeURIComponent(pageId)}&order=created_at.asc&limit=50`
  )
  return rows || []
}

export async function fetchOpenAnswersForSession(sessionCode) {
  const rows = await sbSelect(
    'open_answers',
    `session_code=eq.${encodeURIComponent(sessionCode)}&order=created_at.asc`
  )
  return rows || []
}

/** Notation formateur : juste / faux (+ commentaire optionnel) */
export async function gradeOpenAnswer(id, { isCorrect, gradedBy, trainerComment = null }) {
  if (!id) return null
  return sbUpdate(
    'open_answers',
    {
      is_correct: !!isCorrect,
      graded_by: gradedBy || null,
      graded_at: new Date().toISOString(),
      trainer_comment: trainerComment,
    },
    `id=eq.${id}`
  )
}

export async function clearOpenAnswers(sessionCode, pageId) {
  await sbDelete(
    'open_answers',
    `session_code=eq.${encodeURIComponent(sessionCode)}&page_id=eq.${encodeURIComponent(pageId)}`
  )
}

// ── Stats collab + fiches fin de formation ────────────────────────
export async function upsertCollaboratorStats(row) {
  if (!row?.collaborateur || !row?.week_date) return null
  return sbUpsert(
    'collaborator_stats',
    { ...row, updated_at: new Date().toISOString() },
    'collaborateur,week_date'
  )
}

export async function fetchCollaboratorStats(collaborateur, weekDate) {
  const name = encodeURIComponent(collaborateur)
  const week = encodeURIComponent(weekDate)
  const rows = await sbSelect(
    'collaborator_stats',
    `collaborateur=eq.${name}&week_date=eq.${week}&limit=1`
  )
  return rows?.[0] || null
}

export async function upsertFormationReport(row) {
  if (!row?.collaborateur || !row?.week_date || !row?.trainer_name) return null
  return sbUpsert(
    'formation_reports',
    { ...row, updated_at: new Date().toISOString() },
    'collaborateur,week_date,trainer_name'
  )
}

export async function fetchFormationReport(collaborateur, weekDate, trainerName) {
  let filter = `collaborateur=eq.${encodeURIComponent(collaborateur)}&week_date=eq.${encodeURIComponent(weekDate)}`
  if (trainerName) filter += `&trainer_name=eq.${encodeURIComponent(trainerName)}`
  const rows = await sbSelect('formation_reports', `${filter}&limit=1`)
  return rows?.[0] || null
}

export async function deleteTrainerStateByKey(trainerKey) {
  const key = (trainerKey || '').trim()
  if (!key) return false
  await sbDelete('trainer_state', `trainer=eq.${encodeURIComponent(key)}`)
  return true
}

export async function setSharedState(patch) {
  if (!patch || typeof patch !== 'object') return null

  const weeklyPatch = {}
  const roomPatch = {}
  for (const [key, value] of Object.entries(patch)) {
    if (WEEKLY_STATE_KEYS.has(key)) weeklyPatch[key] = value
    else roomPatch[key] = value
  }

  let lastResult = null
  if (Object.keys(weeklyPatch).length) {
    lastResult = await setWeeklySharedState(weeklyPatch)
  }
  if (Object.keys(roomPatch).length) {
    lastResult = await setRoomSharedState(roomPatch)
  }
  return lastResult
}

/** Écrit la page courante d'un formé sans écraser celles des autres. */
export async function setParticipantPage(sessionCode, participantName, pageData) {
  const code = (sessionCode || resolveRoomStateCode()).trim()
  if (!code || !participantName) return
  const current = await fetchTrainerStateByKey(code)
  const pages = { ...(current?.participant_pages || {}), [participantName]: pageData }
  return sbUpsert(
    'trainer_state',
    { trainer: code, state: { ...current, participant_pages: pages }, updated_at: new Date().toISOString() },
    'trainer'
  )
}
