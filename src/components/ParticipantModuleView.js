'use client'
import { useState, useEffect, useRef, createContext, useContext } from 'react'
import Image from 'next/image'
import LPTSaleApp from '@/components/LPTSaleApp'
import QuestionBubble from '@/components/QuestionBubble'
import { useModuleSync } from '@/lib/useModuleSync'
import { MODULE_DATA, moduleDataPour, ORD_COLS, ORD_EXAMPLE, SAISIE_EXERCISES, SAISIE_ROUNDS, ENTRAINEMENT_QUESTIONS, ENTRAINEMENT_QUESTIONS_J2 } from '@/lib/modulesData'
import { PLANNING_JOURS } from '@/lib/planningData'
import { sbUpsert, sbSelect, sbDelete, getParticipantSessionCode, ensureSession, getSharedState, setSharedState, getRoomSharedState, setRoomSharedState, mutateRoomState, insertOpenAnswer, updateOpenAnswer, setParticipantPage, ensureQuestionStartTimestamp } from '@/lib/supabase'
import { PeerQuizParticipant } from '@/components/PeerQuizGame'
import { FreeQuizParticipant } from '@/components/FreeQuizGame'
import AutoEvalParticipant from '@/components/AutoEvalParticipant'
import { useParticipantPresence } from '@/lib/useParticipantPresence'
import { saveModuleQuizAnswer } from '@/lib/formationSave'
import LiptoJeuTel from '@/components/apprendre/LiptoJeuTel'
import { generatePin } from '@/lib/pin'
import { resolveParticipantName, normalizeNameKey, loadEntreesList, entreeDisplayName, extractPrenom } from '@/lib/participantNames'
import { mergeRoomSharedField } from '@/lib/roomSharedState'
import { getLevelInfo, getRankMessage, fetchParticipantRanking, fetchWeeklyGlobalRanking } from '@/lib/scoring'
import { canParticipantJoinSession, getCategoryJoinDeniedMessage, mapPosteLabel } from '@/lib/formationCategories'
import { themeForAnswer, DIRECT_THEME_MODULES, FAMILLE_LABELS } from '@/lib/quizThemeMap'
import { useThemeTel, basculerThemeTel, THEMES_TEL } from '@/lib/themeTelephone'
import Lipto from '@/components/lipto/Lipto'
import { LIPTO_REACTIONS, liptoFinDeQuiz, liptoPourNiveau } from '@/lib/lipto'
import { resolveParticipantSessionCode, participantJoinBlockedMessage } from '@/lib/participantSession'
import { QuestionsGameParticipantView } from '@/components/QuestionsGamePanel'
import { ModuleApresFormationParticipant } from '@/components/modules/ModuleApresFormationSession'
import { moduleDeSession } from '@/lib/modulesApresFormation'
import { tcReponsesAffichees, tcNombre, TC_TEMPS_OBJECTION, TC_DECK_BELGIQUE } from '@/lib/trameCompleteData'
import { TRAME_FRANCE_DECK } from '@/lib/trameAccueilFranceData'
import { chargerChronoQuiz, classerQuiz, calculerSeries, bonusSerie } from '@/lib/quizClassement'

const OPTION_COLORS = ['#ef4444', '#3b82f6', '#f59e0b', '#22c55e']

const STYLES = `
  @keyframes chipIn {
    from { opacity: 0; transform: translateX(-4px); }
    to   { opacity: 1; transform: translateX(0); }
  }
  .frise-chips { -ms-overflow-style: none; scrollbar-width: none; }
  .frise-chips::-webkit-scrollbar { display: none; }
  @keyframes verreFloat {
    0%, 100% { transform: translateY(0px) scale(1); }
    50% { transform: translateY(-18px) scale(1.05); }
  }
  @keyframes haloBreath {
    0%, 100% { opacity: 0.3; transform: scale(1); }
    50% { opacity: 0.7; transform: scale(1.2); }
  }
  @keyframes avatarGlow {
    0%, 100% { box-shadow: 0 0 0 3px rgba(0,171,233,0.2), 0 4px 20px rgba(0,171,233,0.3); }
    50% { box-shadow: 0 0 0 4px rgba(0,171,233,0.4), 0 4px 32px rgba(0,171,233,0.6); }
  }
  @keyframes waitDot {
    0%, 100% { opacity: 0.2; }
    50% { opacity: 1; }
  }
  @keyframes fadeSlideUp {
    from { opacity: 0; transform: translateY(12px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes quizScreenIn {
    from { opacity: 0; transform: translateY(8px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  /* Retour au toucher sur tous les boutons côté formé — sans ça, rien ne
     bouge visuellement au tap et l'app donne une impression de prototype
     figé plutôt que d'une vraie app. Les styles inline existants (couleur,
     fond...) restent prioritaires, seul transform/transition est ajouté. */
  button {
    -webkit-tap-highlight-color: transparent;
    transition: transform .12s ease;
  }
  button:not(:disabled):active {
    transform: scale(0.96);
  }
`

// ══ Écrans hors quiz du téléphone — même DA que les quiz (19/11) ══════════
// Fond uni, typo fine, mode clair par défaut (bouton ☀️/🌙), cf. themeTelephone.js
function PageTel({ t, centre = false, children }) {
  return (
    <div style={{ minHeight: '100dvh', background: t.fond, color: t.texte, display: 'flex', flexDirection: 'column', animation: 'quizScreenIn .3s ease' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'max(16px, env(safe-area-inset-top)) 22px 0' }}>
        <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={80} height={22} style={{ objectFit: 'contain', height: 22, width: 'auto', filter: t.mode === 'clair' ? 'invert(1)' : 'none' }} />
        <BoutonThemeTel t={t} />
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '0 24px max(28px, env(safe-area-inset-bottom))', ...(centre ? { justifyContent: 'center', alignItems: 'center', textAlign: 'center' } : {}) }}>
        {children}
      </div>
    </div>
  )
}

function PointAttente({ t, children }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 28 }}>
      <div style={{ width: 8, height: 8, borderRadius: '50%', background: t.accent, animation: 'waitDot 1.4s ease-in-out infinite' }} />
      <span style={{ fontSize: 14, color: t.doux }}>{children}</span>
    </div>
  )
}

function TitreTel({ t, children, style }) {
  return <div style={{ fontSize: 26, fontWeight: t.titreSerif ? 600 : 800, fontFamily: t.titreSerif ? 'Georgia, serif' : 'inherit', lineHeight: 1.2, ...style }}>{children}</div>
}

function SessionEndedScreen() {
  const t = useThemeTel()
  return (
    <PageTel t={t} centre>
      <div style={{ fontSize: 11, letterSpacing: 4, textTransform: 'uppercase', color: t.vert, fontWeight: 700 }}>✓ Session terminée</div>
      <TitreTel t={t} style={{ marginTop: 12 }}>Merci pour ta participation !</TitreTel>
      <p style={{ fontSize: 15, color: t.doux, marginTop: 12, lineHeight: 1.6 }}>Tu peux fermer cet onglet.</p>
    </PageTel>
  )
}

function WaitingScreen() {
  const t = useThemeTel()
  return (
    <PageTel t={t} centre>
      <Lipto pose="bienvenue" anim="apparition" taille={140} t={t} />
      <PointAttente t={t}>La formation va commencer…</PointAttente>
    </PageTel>
  )
}

function WelcomeScreenFirst({ pName }) {
  const t = useThemeTel()
  const firstName = extractPrenom(pName) || 'toi'
  return (
    <PageTel t={t} centre>
      <Lipto pose="bienvenue" anim="apparition" taille={150} t={t} />
      <TitreTel t={t} style={{ marginTop: 22 }}>Bonjour, {firstName} !</TitreTel>
      <p style={{ fontSize: 15, color: t.doux, lineHeight: 1.6, maxWidth: 300, margin: '12px auto 0' }}>
        Bienvenue chez <b style={{ color: t.texte }}>Lunettes Pour Tous</b>.<br />Ta formation commence maintenant.
      </p>
      <div style={{ marginTop: 26, padding: '14px 26px', borderRadius: 14, background: t.carte, boxShadow: t.ombre, border: t.mode === 'clair' ? 'none' : `1px solid ${t.trait}` }}>
        <div style={{ fontSize: 10, letterSpacing: 2, textTransform: 'uppercase', color: t.doux }}>Niveau de départ</div>
        <div style={{ fontSize: 17, fontWeight: 700, marginTop: 6 }}>🌱 Débutant</div>
      </div>
      <PointAttente t={t}>En attente du formateur…</PointAttente>
    </PageTel>
  )
}

// Badges calculés à partir des réponses de la semaine — purement informatif,
// aucune persistance nécessaire (recalculé à chaque affichage).
function computeBadges({ quizRows, quizHistory }) {
  const badges = []
  const rows = [...(quizRows || [])]
    .filter(r => (r.question_idx ?? 0) < 100 && r.created_at)
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))

  let streak = 0, bestStreak = 0
  for (const r of rows) {
    streak = r.is_correct ? streak + 1 : 0
    bestStreak = Math.max(bestStreak, streak)
  }
  if (bestStreak >= 10) badges.push({ icon: '🔥', label: '10 bonnes réponses d\'affilée' })

  const totalCorrect = rows.filter(r => r.is_correct).length
  if (totalCorrect >= 30) badges.push({ icon: '💪', label: 'Increvable — 30 bonnes réponses' })

  const themeStats = {}
  for (const r of rows) {
    const theme = DIRECT_THEME_MODULES.has(r.module_id) ? r.module_id : themeForAnswer(r.module_id, r.question_idx, r.created_at)
    if (!theme) continue
    if (!themeStats[theme]) themeStats[theme] = { correct: 0, total: 0 }
    themeStats[theme].total++
    if (r.is_correct) themeStats[theme].correct++
  }
  for (const [theme, s] of Object.entries(themeStats)) {
    if (s.total >= 5 && s.correct === s.total) {
      badges.push({ icon: '🎯', label: `Expert ${MODULE_DATA[theme]?.label || theme}` })
    }
  }

  for (const h of (quizHistory || [])) {
    if (h.total >= 5 && h.pct === 100) {
      badges.push({ icon: '🏆', label: `Sans-faute — ${h.label}` })
    }
  }

  return badges
}

function SousTitreTel({ t, children }) {
  return <div style={{ fontSize: 10, letterSpacing: 2, textTransform: 'uppercase', color: t.doux, paddingBottom: 8, borderBottom: t.mode === 'clair' ? 'none' : `1px solid ${t.trait}`, marginTop: 24 }}>{children}</div>
}

// Bloc de lignes : cartes blanches en clair, simples lignes en sombre
function ListeTel({ t, children }) {
  return <div style={t.mode === 'clair' ? { marginTop: 6, background: t.carte, borderRadius: 14, boxShadow: t.ombre, overflow: 'hidden' } : {}}>{children}</div>
}

function ParticipantBadges({ badges, t }) {
  if (!badges?.length) return null
  return (
    <>
      <SousTitreTel t={t}>Badges débloqués</SousTitreTel>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
        {badges.map((b, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, borderRadius: 999, padding: '6px 12px', border: `1px solid ${t.accent}`, background: t.mode === 'clair' ? '#fff' : 'transparent' }}>
            <span style={{ fontSize: 15 }}>{b.icon}</span>
            <span style={{ fontSize: 12, fontWeight: 700, color: t.accent }}>{b.label}</span>
          </div>
        ))}
      </div>
    </>
  )
}

function ParticipantProfileCard({ pName, myProfile, t }) {
  if (!myProfile) return null
  return (
    <div style={{ marginTop: 6, fontSize: 13, color: t.doux, display: 'flex', gap: 14, flexWrap: 'wrap' }}>
      {myProfile.magasin && <span>🏬 {myProfile.magasin}</span>}
      {myProfile.poste && <span>💼 {myProfile.poste}</span>}
    </div>
  )
}

// Classement "pour le fun", toutes salles de formation confondues, sur la
// semaine en cours — voir fetchWeeklyGlobalRanking (scoring.js). Distinct du
// classement de la salle affiché dans l'onglet "Mon profil".
function NationalRankingTab({ pName, t }) {
  const [ranking, setRanking] = useState(null) // null = en cours de chargement
  const MEDALS = ['🥇', '🥈', '🥉']

  useEffect(() => {
    let cancelled = false
    const load = () => {
      fetchWeeklyGlobalRanking(10)
        .then(r => { if (!cancelled) setRanking(r) })
        .catch(() => { if (!cancelled) setRanking([]) })
    }
    load()
    const timer = setInterval(load, 30000)
    return () => { cancelled = true; clearInterval(timer) }
  }, [])

  const myKey = normalizeNameKey(pName || '')

  return (
    <div>
      <div style={{ fontSize: 13, color: t.doux, lineHeight: 1.5, marginTop: 4 }}>
        🌍 Meilleurs taux de bonnes réponses de la semaine, toutes salles confondues. Pour le fun : ça ne change rien à ton classement de la salle.
      </div>
      {ranking === null ? (
        <div style={{ fontSize: 13, color: t.doux, padding: '32px 0', textAlign: 'center' }}>Chargement…</div>
      ) : ranking.length === 0 ? (
        <div style={{ fontSize: 13, color: t.doux, padding: '32px 0', textAlign: 'center' }}>Pas encore assez de réponses cette semaine pour établir un classement.</div>
      ) : (
        <>
          <SousTitreTel t={t}>Top 10 de la semaine</SousTitreTel>
          <ListeTel t={t}>
            {ranking.map((r, i) => {
              const mine = normalizeNameKey(r.name) === myKey
              return (
                <div key={r.name} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '13px 14px', borderTop: i ? `1px solid ${t.trait}` : 'none', borderLeft: `3px solid ${mine ? t.accent : 'transparent'}` }}>
                  <span style={{ width: 26, textAlign: 'center', fontSize: r.rank <= 3 ? 18 : 14, color: r.rank <= 3 ? t.texte : t.doux }}>{r.rank <= 3 ? MEDALS[r.rank - 1] : r.rank}</span>
                  <span style={{ flex: 1, fontSize: 14, fontWeight: mine ? 800 : 500, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{mine ? 'Toi' : r.name}</span>
                  <span style={{ fontSize: 16, fontWeight: 300, fontVariantNumeric: 'tabular-nums' }}>{Math.round(r.rate * 100)} %</span>
                </div>
              )
            })}
          </ListeTel>
        </>
      )}
    </div>
  )
}

// Regroupement "Mes quiz" par journée — même découpage que les parcours
// Onboarding France/Belgique (OnboardingView.js / OnboardingViewBelgique.js).
const QUIZ_DAY_GROUPS = [
  { label: 'Journée 1', badge: '1', moduleIds: ['entreprise', 'optique', 'types-verres', 'montures', 'quiz-j1'] },
  { label: 'Journée 2', badge: '2', moduleIds: ['trame-accueil', 'offres', 'quiz-j2'] },
  { label: 'Journée 3', badge: '3', moduleIds: ['pdm', 'parcours-rembourses', 'remboursement-france', 'lpt-sante', 'mutuelles-inami'] },
  { label: 'Journée 4', badge: '4', moduleIds: ['retraits', 'ajustages', 'raz', 'montage', 'montures-outlet'] },
]

function groupQuizHistoryByDay(quizHistory) {
  const byModuleId = {}
  for (const h of quizHistory || []) byModuleId[h.moduleId] = h
  const used = new Set()
  const groups = []
  for (const { label, badge, moduleIds } of QUIZ_DAY_GROUPS) {
    const items = moduleIds.map(id => byModuleId[id]).filter(Boolean)
    items.forEach(h => used.add(h.moduleId))
    if (items.length) groups.push({ label, badge, items })
  }
  const rest = (quizHistory || []).filter(h => !used.has(h.moduleId))
  if (rest.length) groups.push({ label: 'Autres', badge: '•', items: rest })
  return groups
}

function DashboardScreen({ pName, myEntry, ranking, myProfile, quizHistory, badges }) {
  const t = useThemeTel()
  const clair = t.mode === 'clair'
  const [tab, setTab] = useState('profil') // profil | historique | national
  const firstName = extractPrenom(pName) || 'toi'
  const points = myEntry?.points ?? 0
  const rank = myEntry?.rank
  const levelInfo = getLevelInfo(points)
  const msg = rank ? getRankMessage(rank) : null
  const MEDALS = ['🥇', '🥈', '🥉']
  return (
    <PageTel t={t}>
      <TitreTel t={t} style={{ marginTop: 22 }}>Bonjour, {firstName} 👋</TitreTel>
      <ParticipantProfileCard pName={pName} myProfile={myProfile} t={t} />

      {/* Onglets : soulignés, comme le reste de la DA */}
      <div style={{ display: 'flex', gap: 22, marginTop: 22, borderBottom: `1px solid ${t.trait}` }}>
        {[['profil', 'Mon profil'], ['historique', 'Mes quiz'], ['national', 'National']].map(([key, label]) => (
          <button key={key} onClick={() => setTab(key)} style={{
            background: 'none', border: 'none', padding: '0 0 10px', marginBottom: -1, cursor: 'pointer', fontFamily: 'inherit',
            fontSize: 14, fontWeight: tab === key ? 800 : 500, color: tab === key ? t.texte : t.doux,
            borderBottom: `2px solid ${tab === key ? t.accent : 'transparent'}`,
          }}>{label}</button>
        ))}
      </div>

      <div key={tab} style={{ animation: 'dashTabIn .25s ease', paddingTop: 18 }}>
      {tab === 'national' ? (
        <NationalRankingTab pName={pName} t={t} />
      ) : tab === 'profil' ? (
        <>
          {/* Niveau + points */}
          <div style={{ fontSize: 11, letterSpacing: 4, textTransform: 'uppercase', color: t.accent, fontWeight: 700 }}>{levelInfo.levelDef.icon} {levelInfo.levelDef.name}</div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, marginTop: 8 }}>
            <span style={{ fontSize: 64, fontWeight: 300, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{points}</span>
            <span style={{ fontSize: 18, color: t.doux, marginBottom: 6 }}>XP</span>
            {/* Lipto discret à côté des XP, humeur selon le niveau */}
            <span style={{ marginLeft: 2, marginBottom: -2 }}><Lipto pose={liptoPourNiveau(levelInfo.level)} anim="apparition" taille={54} t={t} /></span>
          </div>
          {!levelInfo.isMaxLevel ? (
            <>
              <div style={{ height: 3, background: t.trait, marginTop: 14 }}>
                <div style={{ width: `${levelInfo.progressPct}%`, height: '100%', background: t.accent, transition: 'width 0.6s' }} />
              </div>
              <div style={{ fontSize: 13, color: t.doux, marginTop: 8 }}>Encore {levelInfo.ptsToNext} XP pour le niveau suivant</div>
            </>
          ) : (
            <div style={{ fontSize: 13, color: t.accent, fontWeight: 700, marginTop: 10 }}>Niveau maximum atteint !</div>
          )}

          {/* Ma position */}
          {rank != null && ranking.length > 0 && (
            <>
              <SousTitreTel t={t}>Ta position cette semaine</SousTitreTel>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 12 }}>
                <span style={{ fontSize: 44, fontWeight: 300, lineHeight: 1 }}>{rank}</span>
                <span style={{ fontSize: 18, color: t.doux }}>{rank === 1 ? 'er' : 'e'} / {ranking.length}</span>
                {rank <= 3 && <span style={{ fontSize: 30, marginLeft: 'auto' }}>{MEDALS[rank - 1]}</span>}
              </div>
              {msg && <div style={{ fontSize: 14, color: t.doux, marginTop: 8, lineHeight: 1.5 }}>{msg.text}</div>}
              {myEntry?.total > 0 && (
                <div style={{ fontSize: 12, color: t.tresDoux, marginTop: 6 }}>Classement basé sur ton taux de bonnes réponses : {Math.round((myEntry.rate || 0) * 100)} %</div>
              )}
            </>
          )}

          <ParticipantBadges badges={badges} t={t} />
        </>
      ) : (
        <div>
          {!quizHistory?.length ? (
            <div style={{ fontSize: 14, color: t.doux, padding: '32px 0', textAlign: 'center' }}>Aucun quiz fait pour l&apos;instant.</div>
          ) : groupQuizHistoryByDay(quizHistory).map((group, gi) => (
            <div key={group.label}>
              <div style={{ fontSize: 10, letterSpacing: 2, textTransform: 'uppercase', color: t.accent, fontWeight: 700, paddingBottom: 8, borderBottom: clair ? 'none' : `1px solid ${t.trait}`, marginTop: gi ? 24 : 0 }}>{group.label}</div>
              <ListeTel t={t}>
                {group.items.map((h, i) => {
                  const color = h.pct >= 70 ? t.vert : h.pct >= 40 ? t.orange : t.rouge
                  return (
                    <div key={h.moduleId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '13px 14px', borderTop: i ? `1px solid ${t.trait}` : 'none' }}>
                      <span style={{ fontSize: 14, fontWeight: 600 }}>{h.label}</span>
                      <span style={{ fontSize: 14, fontWeight: 700, color, fontVariantNumeric: 'tabular-nums' }}>{h.correct}/{h.total} · {h.pct} %</span>
                    </div>
                  )
                })}
              </ListeTel>
            </div>
          ))}
        </div>
      )}
      </div>
      <style>{`@keyframes dashTabIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }`}</style>
    </PageTel>
  )
}

/**
 * Charge le classement complet (quiz + hors quiz, voir buildParticipantRanking),
 * le profil RH (magasin/poste), l'historique par quiz et les badges — utilisé
 * uniquement quand aucun module/quiz/jeu n'est en cours (écran d'accueil formé),
 * jamais pendant un contenu actif, pour ne pas détourner l'attention du formé.
 */
function useParticipantRanking(pName, sessionCode, { pollMs = 12000 } = {}) {
  const [loadState, setLoadState] = useState('loading')
  const [ranking, setRanking] = useState([])
  const [myProfile, setMyProfile] = useState(null)
  const [quizHistory, setQuizHistory] = useState([])
  const [badges, setBadges] = useState([])

  useEffect(() => {
    if (!pName || !sessionCode) return
    let cancelled = false
    const load = async () => {
      try {
        const nameFilter = `session_code=eq.${encodeURIComponent(sessionCode)}&collaborateur=eq.${encodeURIComponent(pName)}`
        const nameFilterOA = `session_code=eq.${encodeURIComponent(sessionCode)}&participant_name=eq.${encodeURIComponent(pName)}&limit=1`
        const [quizRows, moduleRows, openRows, withRanks, entrees] = await Promise.all([
          sbSelect('quiz_answers', nameFilter),
          sbSelect('module_results', nameFilter),
          sbSelect('open_answers', nameFilterOA),
          fetchParticipantRanking(sessionCode),
          loadEntreesList(),
        ])
        if (cancelled) return
        const hasAnyActivity = (quizRows?.length || 0) + (moduleRows?.length || 0) + (openRows?.length || 0) > 0
        const final = withRanks.find(r => r.name === pName)
          ? withRanks
          : [...withRanks, { name: pName, correct: 0, points: 0, rank: withRanks.length + 1 }]
        setRanking(final)
        setLoadState(hasAnyActivity ? 'dashboard' : 'welcome')

        const myKey = normalizeNameKey(pName)
        const entry = (entrees || []).find(e => normalizeNameKey(entreeDisplayName(e)) === myKey)
        setMyProfile(entry ? { magasin: entry.magasin || '', poste: mapPosteLabel(entry.poste) } : null)

        const byModule = {}
        for (const r of quizRows || []) {
          if ((r.question_idx ?? 0) >= 100 || !r.module_id) continue
          if (!byModule[r.module_id]) byModule[r.module_id] = { correct: 0, total: 0 }
          byModule[r.module_id].total++
          if (r.is_correct) byModule[r.module_id].correct++
        }
        // Total = nombre de questions du quiz (19/11) : une question manquée
        // compte comme non réussie au lieu de disparaître (« 25/29 » → « 25/30 »)
        const history = Object.entries(byModule)
          .map(([mid, s]) => {
            const total = Math.max(s.total, MODULE_DATA[mid]?.quiz?.length || 0)
            return {
              moduleId: mid,
              label: MODULE_DATA[mid]?.label || mid,
              correct: s.correct,
              total,
              pct: total ? Math.round((s.correct / total) * 100) : 0,
            }
          })
          .sort((a, b) => a.label.localeCompare(b.label))
        setQuizHistory(history)
        setBadges(computeBadges({ quizRows, quizHistory: history }))
      } catch {
        if (!cancelled) setLoadState('welcome')
      }
    }
    load()
    const t = setInterval(load, pollMs)
    return () => { cancelled = true; clearInterval(t) }
  }, [pName, sessionCode, pollMs])

  const myEntry = ranking.find(r => r.name === pName)
  return { loadState, ranking, myEntry, myProfile, quizHistory, badges }
}

export function ParticipantDashboard({ pName, sessionCode }) {
  const { loadState, ranking, myEntry, myProfile, quizHistory, badges } = useParticipantRanking(pName, sessionCode)

  if (loadState === 'loading') return <WaitingScreen />
  if (loadState === 'welcome') return <WelcomeScreenFirst pName={pName} myProfile={myProfile} />
  return <DashboardScreen pName={pName} myEntry={myEntry} ranking={ranking} myProfile={myProfile} quizHistory={quizHistory} badges={badges} />
}

function ParticipantModuleLobby({ moduleLabel, moduleSub }) {
  const t = useThemeTel()
  return (
    <PageTel t={t} centre>
      <div style={{ fontSize: 11, letterSpacing: 4, textTransform: 'uppercase', color: t.accent, fontWeight: 700 }}>Prochain module</div>
      <TitreTel t={t} style={{ marginTop: 12 }}>{moduleLabel}</TitreTel>
      {moduleSub && <p style={{ fontSize: 14, color: t.doux, marginTop: 10, lineHeight: 1.5 }}>{moduleSub}</p>}
      <PointAttente t={t}>Le formateur va lancer le module…</PointAttente>
    </PageTel>
  )
}

// Classement en temps réel affiché au participant pendant la correction
function ParticipantQuizRanking({ pName, moduleId, qIdx }) {
  const [ranking, setRanking] = useState([])
  const [myScore, setMyScore] = useState(null)
  const [myRank, setMyRank] = useState(null)

  const refresh = async () => {
    let rows, chrono
    try {
      const code = getParticipantSessionCode()
      ;[rows, chrono] = await Promise.all([
        sbSelect('quiz_answers', `session_code=eq.${code}&module_id=eq.${moduleId}`),
        chargerChronoQuiz(code, moduleId),
      ])
    } catch { return }
    if (!rows) return
    // Score = bonnes réponses jusqu'à la question actuelle incluse, puis
    // rapidité moyenne à score égal (cf. quizClassement.js)
    const sorted = classerQuiz(rows.filter(r => r.question_idx <= qIdx), { moduleId, chrono })
    setRanking(sorted)
    const idx = sorted.findIndex(p => p.name === pName)
    if (idx !== -1) {
      setMyScore(sorted[idx].score)
      setMyRank(idx + 1)
    }
  }

  useEffect(() => {
    refresh()
    const t = setInterval(refresh, 2500)
    return () => clearInterval(t)
  }, [pName, moduleId, qIdx])

  const total = qIdx + 1
  const t = useThemeTel()
  const clair = t.mode === 'clair'
  const MEDAILLES = ['🥇', '🥈', '🥉']
  const suffixe = (r) => (r === 1 ? 'er' : 'e')

  // Même DA que les écrans quiz du téléphone (19/11) : fond uni, typo fine,
  // lignes en mode sombre, cartes blanches en mode clair
  return (
    <div style={{ minHeight: '100dvh', background: t.fond, color: t.texte, display: 'flex', flexDirection: 'column', animation: 'quizScreenIn .3s ease' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 'max(16px, env(safe-area-inset-top)) 22px 0' }}>
        <span style={{ flex: 1, fontSize: 11, letterSpacing: 3, textTransform: 'uppercase', color: t.doux }}>Classement · après la question {total}</span>
        <BoutonThemeTel t={t} />
      </div>

      <div style={{ padding: '30px 26px 0' }}>
        <div style={{ fontSize: 11, letterSpacing: 4, textTransform: 'uppercase', color: t.accent, fontWeight: 700 }}>Ton classement</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 10 }}>
          <span style={{ fontSize: 64, fontWeight: 300, lineHeight: 1 }}>{myRank ?? '…'}</span>
          {myRank != null && <span style={{ fontSize: clair ? 22 : 20, color: t.doux }}>{suffixe(myRank)} / {ranking.length}</span>}
          {myRank != null && myRank <= 3 && <span style={{ fontSize: 34, marginLeft: 'auto' }}>{MEDAILLES[myRank - 1]}</span>}
        </div>
        {myScore != null && (
          <div style={{ fontSize: 15, color: t.doux, marginTop: 10 }}>
            <b style={{ color: t.texte }}>{myScore} bonne{myScore > 1 ? 's' : ''} réponse{myScore > 1 ? 's' : ''}</b> sur {total} question{total > 1 ? 's' : ''}
          </div>
        )}
      </div>

      <div style={{ padding: '26px 22px 14px', flex: 1 }}>
        <div style={{ fontSize: 10, letterSpacing: 2, textTransform: 'uppercase', color: t.doux, paddingBottom: 8, borderBottom: clair ? 'none' : `1px solid ${t.trait}` }}>Le groupe</div>
        <div style={clair ? { marginTop: 6, background: t.carte, borderRadius: 14, boxShadow: t.ombre, overflow: 'hidden' } : {}}>
          {ranking.map((p, i) => {
            const moi = p.name === pName
            const pct = total > 0 ? (p.score / total) * 100 : 0
            return (
              <div key={p.name} style={{
                padding: '13px 14px', borderTop: i ? `1px solid ${t.trait}` : 'none',
                borderLeft: `3px solid ${moi ? t.accent : 'transparent'}`,
                background: moi ? (clair ? 'rgba(168,134,26,0.08)' : 'rgba(201,162,39,0.08)') : 'transparent',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span style={{ width: 26, textAlign: 'center', fontSize: i < 3 ? 18 : 14, color: i < 3 ? t.texte : t.doux, fontVariantNumeric: 'tabular-nums' }}>{i < 3 ? MEDAILLES[i] : i + 1}</span>
                  <span style={{ flex: 1, fontSize: 15, fontWeight: moi ? 800 : 500, color: t.texte, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {moi ? 'Toi' : p.name}
                  </span>
                  <span style={{ fontSize: 18, fontWeight: 300, fontVariantNumeric: 'tabular-nums' }}>{p.score}<span style={{ fontSize: 12, color: t.tresDoux, marginLeft: 3 }}>/ {total}</span></span>
                </div>
                <div style={{ marginLeft: 38, marginTop: 8, height: 2, background: t.trait }}>
                  <div style={{ width: `${pct}%`, height: '100%', background: moi ? t.accent : t.doux, transition: 'width .5s ease' }} />
                </div>
              </div>
            )
          })}
        </div>
      </div>
      <div style={{ padding: '0 22px max(22px, env(safe-area-inset-bottom))', textAlign: 'center', fontSize: 13, color: t.doux }}>En attente de la prochaine question…</div>
    </div>
  )
}

// ── Minuteur de question — 1min30 max, au-delà les traîneurs se
// consultaient/cherchaient la réponse au lieu de répondre seuls ───────
// Exporté pour être réutilisé tel quel côté diffuseur (TVView.js), afin que
// l'écran partagé affiche le même compte à rebours que le téléphone du formé.
export const QUIZ_TIME_LIMIT_SEC = 90

/**
 * Compte à rebours d'une question de quiz, ancré sur un horodatage PARTAGÉ
 * (trainer_state.quiz_starts[`${moduleId}:${qIdx}`], voir
 * ensureQuestionStartTimestamp dans supabase.js) plutôt que sur le moment où
 * CE composant a été monté. Deux effets recherchés :
 * - le formé et le diffuseur, qui lisent le même horodatage, décomptent
 *   exactement pareil (plus de dérive entre les deux écrans) ;
 * - un rafraîchissement du téléphone du formé ne redonne plus un temps
 *   plein : il relit le même horodatage déjà posé et reprend le décompte là
 *   où il en était réellement (incident du 17/08).
 * moduleId/qIdx manquants → comportement dégradé (temps plein affiché sans
 * décompter) plutôt que de planter ; toujours les fournir en pratique.
 */
export function useQuizCountdown({ seconds = QUIZ_TIME_LIMIT_SEC, onExpire, enabled, moduleId, qIdx, sessionCode }) {
  const [remaining, setRemaining] = useState(seconds)
  const [startedAt, setStartedAt] = useState(null)
  // Ref plutôt que dépendance d'effet : onExpire capture souvent des états
  // qui changent à chaque frappe (texte, sélection...) — on veut toujours
  // appeler la version la plus récente sans redémarrer le minuteur.
  const onExpireRef = useRef(onExpire)
  onExpireRef.current = onExpire

  const qKey = (moduleId != null && qIdx != null) ? `${moduleId}:${qIdx}` : null

  useEffect(() => {
    setStartedAt(null)
    if (!enabled || !qKey) return
    let cancelled = false
    const code = sessionCode || getParticipantSessionCode()
    ensureQuestionStartTimestamp(code, qKey).then(ts => {
      if (!cancelled && ts) setStartedAt(ts)
    }).catch(() => {})
    return () => { cancelled = true }
  }, [enabled, qKey, sessionCode])

  useEffect(() => {
    if (!enabled || !startedAt) { setRemaining(seconds); return }
    let fired = false
    const tick = () => {
      const left = Math.max(0, seconds - Math.floor((Date.now() - startedAt) / 1000))
      setRemaining(left)
      if (left <= 0 && !fired) {
        fired = true
        onExpireRef.current?.()
      }
    }
    tick()
    const t = setInterval(tick, 250)
    return () => clearInterval(t)
  }, [enabled, seconds, startedAt])

  return remaining
}

// Même badge partout où un compte à rebours de quiz est affiché côté formé
// (texte libre, QCM, sélection multiple, pavé numérique ordonnance/puissance) —
// avant, les questions "pavé numérique" utilisaient un style et un emplacement
// différents (QuizHeaderTimer, dans une barre fixe), ce qui donnait
// l'impression que le chrono "sautait" d'un endroit à l'autre selon la
// question. `compact` retire juste la marge basse pour s'insérer dans une
// barre d'en-tête au lieu du flux de contenu — le style reste identique.
function QuizCountdownBadge({ remaining, compact = false }) {
  const urgent = remaining <= 15
  const mm = Math.floor(remaining / 60)
  const ss = String(remaining % 60).padStart(2, '0')
  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      background: urgent ? 'rgba(239,68,68,0.18)' : 'rgba(255,255,255,0.08)',
      border: `1px solid ${urgent ? 'rgba(239,68,68,0.5)' : 'rgba(255,255,255,0.15)'}`,
      borderRadius: 20, padding: '5px 12px', marginBottom: compact ? 0 : 14,
      fontSize: 13, fontWeight: 800, color: urgent ? '#f87171' : 'rgba(255,255,255,0.7)',
      fontVariantNumeric: 'tabular-nums', animation: urgent ? 'quizTimerPulse 1s ease-in-out infinite' : 'none',
      flexShrink: 0,
    }}>
      ⏱ {mm}:{ss}
      <style>{`@keyframes quizTimerPulse { 0%,100% { opacity: 1; } 50% { opacity: .5; } }`}</style>
    </div>
  )
}

// ══ Écrans quiz du téléphone — style épuré (18/11) ══════════════════════
// Même univers que la TV : mode sombre (comme la TV) ou mode clair (lisible
// en pleine lumière), au choix du formé via ☀️/🌙 (cf. lib/themeTelephone.js).
// La question est aussi écrite sur le téléphone (pratique en visio).
function BoutonThemeTel({ t }) {
  return (
    <button type="button" onClick={basculerThemeTel} aria-label={t.mode === 'clair' ? 'Passer en mode sombre' : 'Passer en mode clair'} style={{
      width: 34, height: 34, borderRadius: 999, border: `1px solid ${t.trait}`, background: t.champ,
      fontSize: 16, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
      WebkitTapHighlightColor: 'transparent',
    }}>{t.mode === 'clair' ? '🌙' : '☀️'}</button>
  )
}

function familleQuestion(moduleId, qIdx) {
  return FAMILLE_LABELS[themeForAnswer(moduleId, qIdx)] || MODULE_DATA[moduleId]?.label || ''
}

// Cadre commun : en-tête (numéro, chrono, ☀️/🌙), question, corps, pied (bouton)
function CadreQuizTel({ t, q, qIdx, total, moduleId, remaining, consigne, pied, children }) {
  return (
    <div style={{ minHeight: '100dvh', background: t.fond, color: t.texte, display: 'flex', flexDirection: 'column', animation: 'quizScreenIn .3s ease' }}>
      <CadreEnteteTel t={t} q={q} qIdx={qIdx} total={total} moduleId={moduleId} remaining={remaining} />
      <div style={{ flex: 1, padding: '20px 22px 0', display: 'flex', flexDirection: 'column' }}>
        {consigne && <div style={{ fontSize: 10, letterSpacing: 2, textTransform: 'uppercase', color: t.doux, paddingBottom: 8, borderBottom: t.mode === 'sombre' ? `1px solid ${t.trait}` : 'none', marginBottom: t.mode === 'sombre' ? 0 : 6 }}>{consigne}</div>}
        {children}
      </div>
      {pied && <div style={{ padding: '16px 22px max(22px, env(safe-area-inset-bottom))' }}>{pied}</div>}
    </div>
  )
}

function CadreEnteteTel({ t, q, qIdx, total, moduleId, remaining }) {
  const secondes = q?.timeLimitSec || QUIZ_TIME_LIMIT_SEC
  const urgent = remaining != null && remaining <= 15
  const famille = familleQuestion(moduleId, qIdx)
  return (
    <>
      <div style={{ padding: 'max(16px, env(safe-area-inset-top)) 22px 0' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ flex: 1, fontSize: 11, letterSpacing: 3, textTransform: 'uppercase', color: t.doux }}>Question {qIdx + 1}{total ? ` / ${total}` : ''}</span>
          {remaining != null && (
            <span style={{ fontVariantNumeric: 'tabular-nums', fontSize: 15, fontWeight: 700, color: urgent ? t.rouge : t.texte, animation: urgent ? 'quizTimerPulse 1s ease-in-out infinite' : 'none' }}>
              {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}
            </span>
          )}
          <BoutonThemeTel t={t} />
        </div>
        {remaining != null && (
          <div style={{ height: 2, background: t.trait, marginTop: 10 }}>
            <div style={{ width: `${Math.max(0, Math.min(1, remaining / secondes)) * 100}%`, height: '100%', background: urgent ? t.rouge : t.texte, transition: 'width .25s linear' }} />
          </div>
        )}
        <style>{`@keyframes quizTimerPulse { 0%,100% { opacity: 1; } 50% { opacity: .5; } }`}</style>
      </div>
      {q?.question && (
        <div style={{ margin: '20px 22px 0', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <div style={{ flex: 1, minWidth: 0, borderLeft: `2px solid ${t.accent}`, paddingLeft: 14 }}>
            {famille && <div style={{ fontSize: 10, letterSpacing: 3, textTransform: 'uppercase', color: t.accent, fontWeight: 700 }}>{famille}</div>}
            <div style={{ fontSize: q.question.length > 90 ? 18 : 20, fontWeight: t.titreSerif ? 600 : 700, fontFamily: t.titreSerif ? 'Georgia, serif' : 'inherit', lineHeight: 1.25, marginTop: 6 }}>{q.question}</div>
            {q.ordonnance && q.type !== 'ordonnance-fill' && <OrdonnanceTel t={t} q={q} />}
          </div>
          {/* Lipto réfléchit avec le formé — réapparaît à chaque question */}
          <Lipto key={qIdx} {...LIPTO_REACTIONS.question} taille={72} t={t} />
        </div>
      )}
    </>
  )
}

// Ordonnance de la question, en petit sous l'énoncé (même présentation que la TV)
function OrdonnanceTel({ t, q }) {
  const { od, og } = q.ordonnance
  const aCyl = !!(od.cyl || og.cyl), aAdd = !!(od.add || og.add)
  const cellules = (d) => [
    d.sph || '—',
    ...(aCyl ? (q.cylInParens ? [d.cyl ? `(${d.cyl}) ${d.axe}°` : ''] : [d.cyl || '', d.axe ? `${d.axe}°` : '']) : []),
    ...(aAdd ? [d.add ? `Add ${d.add}` : ''] : []),
  ]
  return (
    <div style={{ marginTop: 12 }}>
      {q.ordoLabel && <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>👓 {q.ordoLabel}</div>}
      {[['OD', od], ['OG', og]].map(([oeil, d]) => (
        <div key={oeil} style={{ display: 'flex', gap: 14, alignItems: 'baseline', padding: '6px 0', borderBottom: `1px solid ${t.trait}`, fontVariantNumeric: 'tabular-nums' }}>
          <span style={{ fontSize: 10, letterSpacing: 2, color: t.doux, width: 22 }}>{oeil}</span>
          {cellules(d).map((v, i) => <span key={i} style={{ fontSize: 16, whiteSpace: 'nowrap' }}>{v}</span>)}
        </div>
      ))}
    </div>
  )
}

function BoutonTel({ t, actif = true, onClick, children }) {
  return (
    <button onClick={onClick} disabled={!actif} style={{
      width: '100%', padding: 16, borderRadius: t.mode === 'clair' ? 12 : 10, border: 'none',
      background: actif ? t.bouton : t.boutonOff, color: actif ? t.boutonTexte : t.boutonOffTexte,
      fontSize: 16, fontWeight: 800, fontFamily: 'inherit', cursor: actif ? 'pointer' : 'default',
    }}>{children}</button>
  )
}

const champTel = (t, extra = {}) => ({
  width: '100%', padding: '14px 16px', borderRadius: 12, border: `1px solid ${t.champBord}`,
  background: t.champ, color: t.texte, fontSize: 16, fontFamily: 'inherit', outline: 'none',
  boxSizing: 'border-box', boxShadow: t.ombre, ...extra,
})

// Ligne de réponse (QCM) : lettre colorée + texte. Sombre : lignes ; clair : cartes.
function ReponseTel({ t, i, texte, choisie, carre, onClick }) {
  const c = OPTION_COLORS[i] || '#94a3b8'
  const clair = t.mode === 'clair'
  return (
    <button onClick={onClick} style={{
      display: 'flex', alignItems: 'center', gap: 14, width: '100%', textAlign: 'left', fontFamily: 'inherit', cursor: 'pointer',
      color: t.texte, WebkitTapHighlightColor: 'transparent',
      ...(clair
        ? { background: t.carte, border: `1.5px solid ${choisie ? t.texte : 'transparent'}`, borderRadius: 12, padding: '14px 16px', marginTop: 10, boxShadow: t.ombre }
        : { background: choisie ? `${c}22` : 'transparent', border: 'none', borderBottom: `1px solid ${t.trait}`, padding: '15px 4px' }),
    }}>
      <span style={{
        width: 34, height: 34, borderRadius: carre ? 7 : clair ? '50%' : 7, flexShrink: 0,
        border: `2px solid ${choisie && clair ? t.texte : c}`, background: choisie ? (clair ? t.texte : c) : 'transparent',
        color: choisie ? (clair ? t.fond : '#fff') : c, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 15,
      }}>{choisie ? '✓' : 'ABCDEFGH'[i]}</span>
      <span style={{ fontSize: 17, fontWeight: choisie ? 700 : 500 }}>{texte}</span>
    </button>
  )
}


/**
 * Brouillon de réponse texte survivant à un rafraîchissement accidentel de
 * la page — sessionStorage (par onglet, effacé à la fermeture) plutôt que
 * localStorage : on ne veut pas qu'un vieux brouillon resurgisse des jours
 * plus tard sur le même téléphone partagé. Nettoyé dès que la réponse est
 * effectivement envoyée (clearDraft), pour ne jamais préremplir la question
 * suivante avec un texte périmé.
 */
function useDraftText(key) {
  const [text, setTextState] = useState(() => {
    if (typeof window === 'undefined') return ''
    try { return sessionStorage.getItem(key) || '' } catch { return '' }
  })
  const setText = (v) => {
    setTextState(v)
    try { sessionStorage.setItem(key, v) } catch {}
  }
  const clearDraft = () => {
    try { sessionStorage.removeItem(key) } catch {}
  }
  return [text, setText, clearDraft]
}

// Même principe que useDraftText, pour un brouillon en forme de tableau
// (text-open-multi / text-open-pairs), sérialisé en JSON.
function useDraftArray(key, initial) {
  const [val, setValState] = useState(() => {
    if (typeof window === 'undefined') return initial
    try {
      const raw = sessionStorage.getItem(key)
      return raw ? JSON.parse(raw) : initial
    } catch { return initial }
  })
  const setVal = (updater) => {
    setValState(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      try { sessionStorage.setItem(key, JSON.stringify(next)) } catch {}
      return next
    })
  }
  const clearDraft = () => {
    try { sessionStorage.removeItem(key) } catch {}
  }
  return [val, setVal, clearDraft]
}

// ── Anti re-réponse après rafraîchissement ─────────────────────────
// Sans ce contrôle au montage, un formé qui recharge la page pendant une
// question retombe sur un écran vierge et peut répondre une deuxième fois
// (voire changer sa réponse) après avoir déjà vu le résultat. On revérifie
// donc toujours en base avant d'afficher la question.
function QuizChecking() {
  const t = useThemeTel()
  return (
    <div style={{
      minHeight: '100dvh', background: t.fond,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <div style={{ width: 32, height: 32, border: `3px solid ${t.trait}`, borderTop: `3px solid ${t.accent}`, borderRadius: '50%', animation: 'quizSpin 1s linear infinite' }} />
      <style>{`@keyframes quizSpin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}

// Questions à réponse directe (QCM, multi-sélection, ordonnance, puissances) :
// une seule ligne quiz_answers par (session, module, question, formé).
function useExistingQuizAnswer({ moduleId, qIdx, pName }) {
  const [checking, setChecking] = useState(true)
  const [existing, setExisting] = useState(null)
  useEffect(() => {
    let cancelled = false
    const name = (pName || '').trim()
    if (!name) { setChecking(false); return }
    ;(async () => {
      try {
        const rows = await sbSelect(
          'quiz_answers',
          `session_code=eq.${getParticipantSessionCode()}&module_id=eq.${encodeURIComponent(moduleId)}&question_idx=eq.${qIdx}&collaborateur=eq.${encodeURIComponent(name)}`
        )
        if (!cancelled && rows && rows.length > 0) setExisting(rows[0])
      } catch { /* best-effort */ } finally {
        if (!cancelled) setChecking(false)
      }
    })()
    return () => { cancelled = true }
  }, [moduleId, qIdx, pName])
  return { checking, existing }
}

// Questions texte libre : la réponse part dans open_answers en attendant la
// validation manuelle du formateur, qui écrit ensuite dans quiz_answers.
function useExistingOpenAnswer({ moduleId, qIdx, pName }) {
  const [checking, setChecking] = useState(true)
  const [validated, setValidated] = useState(null)
  const [wasSubmitted, setWasSubmitted] = useState(false)
  useEffect(() => {
    let cancelled = false
    const name = (pName || '').trim()
    if (!name) { setChecking(false); return }
    ;(async () => {
      try {
        const [qRows, oRows] = await Promise.all([
          sbSelect('quiz_answers', `session_code=eq.${getParticipantSessionCode()}&module_id=eq.${encodeURIComponent(moduleId)}&question_idx=eq.${qIdx}&collaborateur=eq.${encodeURIComponent(name)}`),
          sbSelect('open_answers', `session_code=eq.${getParticipantSessionCode()}&page_id=eq.${encodeURIComponent(`${moduleId}:${qIdx}`)}&participant_name=eq.${encodeURIComponent(name)}`),
        ])
        if (cancelled) return
        if (qRows && qRows.length > 0) setValidated(qRows[0].is_correct)
        else if (oRows && oRows.length > 0) setWasSubmitted(true)
      } catch { /* best-effort */ } finally {
        if (!cancelled) setChecking(false)
      }
    })()
    return () => { cancelled = true }
  }, [moduleId, qIdx, pName])
  return { checking, validated, wasSubmitted }
}

// ── Réponse résultat partagé ──────────────────────────────────────
// Podium interstitiel toutes les 5 questions supprimé (bugs) — à la place,
// chaque formé voit ici, uniquement sur son propre téléphone, son classement
// en temps réel sur ce quiz (classement final toujours affiché à tous en fin
// de module, cf. TVQuizFinalPodium).
function QuizResultScreen({ isCorrect, pName, moduleId, timedOut }) {
  const [rankInfo, setRankInfo] = useState(null) // { rank, total }
  const [serie, setSerie] = useState(null) // { longueur, bonus, cassee, xpSemaine }

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const code = getParticipantSessionCode()
        const [rows, chrono] = await Promise.all([
          sbSelect('quiz_answers', `session_code=eq.${encodeURIComponent(code)}&module_id=eq.${encodeURIComponent(moduleId)}`),
          chargerChronoQuiz(code, moduleId),
        ])
        // Score, puis rapidité moyenne à score égal (cf. quizClassement.js) —
        // même rang seulement si score ET temps moyen sont identiques.
        const sorted = classerQuiz(rows || [], { moduleId, chrono })
        let rk = 1
        for (let i = 0; i < sorted.length; i++) {
          const prev = sorted[i - 1]
          if (i > 0 && (sorted[i].score !== prev.score || sorted[i].tempsMoyen !== prev.tempsMoyen)) rk = i + 1
          sorted[i].rank = rk
        }
        const moi = sorted.findIndex(r => normalizeNameKey(r.name) === normalizeNameKey(pName || ''))
        const me = sorted[moi]
        // Clin d'œil quand la rapidité fait la différence : même score que le
        // voisin de classement, mais un temps moyen différent.
        const prenom = (n) => String(n || '').trim().split(' ').pop()
        const memeScorePlusRapide = (a, b) => a && b && a.score === b.score && a.tempsMoyen != null && b.tempsMoyen != null && a.tempsMoyen < b.tempsMoyen
        const devant = sorted[moi - 1], derriere = sorted[moi + 1]
        const rapidite = memeScorePlusRapide(devant, me)
          ? { texte: `${prenom(devant.name)} a été plus rapide que toi !`, emoji: '🏃‍♂️💨', gagne: false }
          : memeScorePlusRapide(me, derriere)
            ? { texte: `Tu as devancé ${prenom(derriere.name)} grâce à ta rapidité !`, emoji: '⚡', gagne: true }
            : null
        if (!cancelled) setRankInfo(me ? { rank: me.rank, total: sorted.length, rapidite } : null)
        // Bonus de série (bonnes réponses d'affilée dans ce quiz) + XP de la semaine
        const moiNom = me?.name || pName.trim()
        const s = calculerSeries((rows || []).filter(r => normalizeNameKey(r.collaborateur) === normalizeNameKey(moiNom)))
        const quizMoi = Object.values(s)[0]?.parQuiz?.[moduleId]
        let xpSemaine = null
        try {
          const classement = await fetchParticipantRanking(code)
          xpSemaine = (classement || []).find(r => normalizeNameKey(r.name) === normalizeNameKey(moiNom))?.points ?? null
        } catch { /* best-effort */ }
        if (!cancelled && quizMoi) setSerie({ longueur: quizMoi.serie, bonus: bonusSerie(quizMoi.serie), cassee: isCorrect ? 0 : quizMoi.avant, xpSemaine })
      } catch { /* ignore */ }
    }
    load()
    return () => { cancelled = true }
  }, [isCorrect, pName, moduleId])

  return <EcranResultatQuizVue isCorrect={isCorrect} timedOut={timedOut} rankInfo={rankInfo} serie={serie} />
}

// L'écran résultat signale quand il s'affiche : le téléphone le garde alors
// quelques secondes avant de passer au classement (19/11 — le dernier à
// répondre déclenchait la correction et ne voyait son résultat qu'1 seconde).
const ResultatAfficheCtx = createContext(null)
const DUREE_MIN_RESULTAT_MS = 4000

// Affichage de l'écran résultat (sans accès aux données) — séparé pour pouvoir
// le prévisualiser avec des données de test.
export function EcranResultatQuizVue({ isCorrect, timedOut, rankInfo, serie }) {
  const signalerResultat = useContext(ResultatAfficheCtx)
  useEffect(() => { signalerResultat?.() }, [signalerResultat])
  const t = useThemeTel()
  const clair = t.mode === 'clair'
  const couleur = timedOut ? t.orange : isCorrect ? t.vert : t.rouge
  const titre = timedOut ? 'Temps écoulé' : isCorrect ? 'Bonne réponse' : 'Mauvaise réponse'
  const enSerie = serie && isCorrect && serie.longueur >= 3
  const chiffres = [
    rankInfo && { libelle: 'classement', valeur: <>{rankInfo.rank}<span style={{ fontSize: clair ? '0.8em' : '0.42em', color: t.doux }}>{rankInfo.rank === 1 ? 'er' : 'e'} / {rankInfo.total}</span></> },
    serie?.xpSemaine != null && { libelle: 'XP de la semaine', valeur: serie.xpSemaine },
  ].filter(Boolean)
  return (
    <div style={{ minHeight: '100dvh', background: t.fond, color: t.texte, display: 'flex', flexDirection: 'column', animation: 'quizScreenIn .3s ease', overflowX: 'hidden' }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end', padding: 'max(16px, env(safe-area-inset-top)) 22px 0' }}><BoutonThemeTel t={t} /></div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 26px' }}>
        <div style={{ alignSelf: 'flex-start', marginBottom: 20 }}>
          {isCorrect && !timedOut
            ? <Lipto {...LIPTO_REACTIONS.juste} message={null} taille={150} t={t} />
            : <Lipto {...LIPTO_REACTIONS.faux} message={timedOut ? 'Le temps file vite ! Tu feras mieux à la prochaine.' : LIPTO_REACTIONS.faux.message} taille={150} bulle="droite" t={t} />}
        </div>
        {clair
          ? <div style={{ width: 54, height: 54, borderRadius: '50%', background: couleur, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, fontWeight: 800 }}>{timedOut ? '⏱' : isCorrect ? '✓' : '✗'}</div>
          : <div style={{ fontSize: 11, letterSpacing: 4, textTransform: 'uppercase', color: couleur, fontWeight: 700 }}>{timedOut ? '⏱' : isCorrect ? '✓' : '✗'} {titre}</div>}
        <div style={{ fontSize: clair ? 32 : 34, fontWeight: clair ? 600 : 800, fontFamily: clair ? 'Georgia, serif' : 'inherit', lineHeight: 1.1, marginTop: clair ? 16 : 10 }}>
          {clair ? titre : timedOut ? 'Pas de réponse à temps' : isCorrect ? 'Bien joué !' : 'Pas cette fois'}
        </div>

        {chiffres.length > 0 && (clair ? (
          <div style={{ marginTop: 24, background: t.carte, borderRadius: 14, boxShadow: t.ombre }}>
            {chiffres.map((c, i) => (
              <div key={c.libelle} style={{ display: 'flex', justifyContent: 'space-between', padding: '14px 16px', borderTop: i ? `1px solid ${t.trait}` : 'none', fontSize: 15 }}>
                <span style={{ color: t.doux }}>{c.libelle.charAt(0).toUpperCase() + c.libelle.slice(1)}</span><b>{c.valeur}</b>
              </div>
            ))}
            {enSerie && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '14px 16px', borderTop: `1px solid ${t.trait}`, fontSize: 15 }}>
                <span style={{ color: t.doux }}>🔥 Série de {serie.longueur}</span><b style={{ color: t.orange }}>+{serie.bonus} XP bonus</b>
              </div>
            )}
          </div>
        ) : (
          <>
            <div style={{ height: 1, background: t.trait, margin: '26px 0' }} />
            <div style={{ display: 'flex', gap: 30 }}>
              {chiffres.map(c => (
                <div key={c.libelle}><div style={{ fontSize: 44, fontWeight: 300, lineHeight: 1 }}>{c.valeur}</div><div style={{ fontSize: 11, color: t.doux, marginTop: 6, letterSpacing: 1 }}>{c.libelle}</div></div>
              ))}
            </div>
            {enSerie && (
              <div style={{ marginTop: 26, borderLeft: `2px solid ${t.orange}`, paddingLeft: 14 }}>
                <div style={{ fontSize: 11, letterSpacing: 3, textTransform: 'uppercase', color: t.orange }}>{'🔥'.repeat(Math.min(serie.longueur, 6))} Série de {serie.longueur}</div>
                <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>+{serie.bonus} XP bonus</div>
              </div>
            )}
          </>
        ))}

        {serie && !isCorrect && serie.cassee >= 3 && (
          <div style={{ marginTop: 18, fontSize: 15, color: t.doux }}>Ta série de {serie.cassee} s&apos;arrête là… on repart ! 💪</div>
        )}
        {rankInfo?.rapidite && (
          <div style={{ marginTop: 16, fontSize: 15, fontWeight: 600, color: rankInfo.rapidite.gagne ? t.accent : (clair ? '#7c3aed' : '#c4b5fd'), fontStyle: clair ? 'normal' : 'italic' }}>
            {rankInfo.rapidite.emoji} {rankInfo.rapidite.texte}
          </div>
        )}
      </div>
      <div style={{ padding: '22px 22px max(26px, env(safe-area-inset-bottom))', textAlign: 'center', fontSize: 13, color: t.doux }}>En attente de la prochaine question…</div>
    </div>
  )
}

/**
 * Suit le score personnel du formé sur ce module (quiz_answers déjà validées
 * — donc jusqu'à la question précédente, celle en cours n'étant pas encore
 * corrigée) — strictement individuel, ne révèle jamais rien sur les autres.
 */
function useOwnScoreProgress({ moduleId, pName }) {
  const [correct, setCorrect] = useState(0)
  const [total, setTotal] = useState(0)

  useEffect(() => {
    let cancelled = false
    const name = (pName || '').trim()
    if (!moduleId || !name) return
    const poll = async () => {
      try {
        const rows = await sbSelect(
          'quiz_answers',
          `session_code=eq.${getParticipantSessionCode()}&module_id=eq.${encodeURIComponent(moduleId)}&collaborateur=eq.${encodeURIComponent(name)}`
        )
        if (cancelled) return
        const validated = rows || []
        setTotal(validated.length)
        setCorrect(validated.filter(r => r.is_correct).length)
      } catch { /* best-effort */ }
    }
    poll()
    const t = setInterval(poll, 2000)
    return () => { cancelled = true; clearInterval(t) }
  }, [moduleId, pName])

  return { correct, total }
}

// Anneau de score animé — se remplit en douceur à chaque mise à jour du score.
function ScoreRing({ correct, total }) {
  const size = 104
  const strokeWidth = 9
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const pct = total > 0 ? correct / total : 0
  const offset = circumference * (1 - pct)
  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth={strokeWidth} />
        <circle
          cx={size / 2} cy={size / 2} r={radius} fill="none"
          stroke="#4ade80" strokeWidth={strokeWidth} strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset .6s ease' }}
        />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ fontSize: 20, fontWeight: 800, color: '#fff', fontVariantNumeric: 'tabular-nums' }}>{correct}/{total}</div>
      </div>
    </div>
  )
}

// Écran "réponse envoyée" partagé par les 3 types de question texte libre —
// affiche en plus le score personnel du formé, strictement individuel.
function QuizSubmittedWaiting({ moduleId, qIdx, pName, timedOut }) {
  const t = useThemeTel()
  const { correct, total } = useOwnScoreProgress({ moduleId, pName })
  return (
    <div style={{ minHeight: '100dvh', background: t.fond, color: t.texte, display: 'flex', flexDirection: 'column', animation: 'quizScreenIn .3s ease' }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end', padding: 'max(16px, env(safe-area-inset-top)) 22px 0' }}><BoutonThemeTel t={t} /></div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 26px' }}>
        <div style={{ alignSelf: 'flex-start', marginBottom: 22 }}>
          <Lipto {...LIPTO_REACTIONS.attente} taille={104} bulle="droite" t={t} />
        </div>
        <div style={{ fontSize: 11, letterSpacing: 4, textTransform: 'uppercase', color: t.accent, fontWeight: 700 }}>{timedOut ? '⏱ Temps écoulé' : '✍️ Réponse envoyée'}</div>
        <div style={{ fontSize: 28, fontWeight: t.titreSerif ? 600 : 800, fontFamily: t.titreSerif ? 'Georgia, serif' : 'inherit', lineHeight: 1.15, marginTop: 10 }}>En attente de la validation du formateur…</div>
        {total > 0 ? (
          <div style={{ marginTop: 28, borderTop: `1px solid ${t.trait}`, paddingTop: 22 }}>
            {/* Score sur tout le quiz (questions déjà corrigées), pas sur la question
                en cours — « 3/4 » se lisait « 3 zones sur 4 » (test du 17/11). */}
            <div style={{ fontSize: 44, fontWeight: 300, lineHeight: 1 }}>{correct}<span style={{ fontSize: 18, color: t.doux }}> / {total}</span></div>
            <div style={{ fontSize: 14, color: t.doux, marginTop: 8, lineHeight: 1.5 }}>
              Ton score sur le quiz : <b style={{ color: t.texte }}>{correct} bonne{correct > 1 ? 's' : ''} réponse{correct > 1 ? 's' : ''}</b> sur {total} question{total > 1 ? 's' : ''}
            </div>
            <div style={{ fontSize: 12, color: t.tresDoux, marginTop: 4 }}>Cette question comptera après la validation du formateur</div>
          </div>
        ) : (
          <div style={{ marginTop: 26, width: 32, height: 32, border: `3px solid ${t.trait}`, borderTop: `3px solid ${t.accent}`, borderRadius: '50%', animation: 'quizSpin 1s linear infinite' }} />
        )}
      </div>
      <style>{`@keyframes quizSpin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}

// ── Quiz texte libre ──────────────────────────────────────────────
function QuizTextOpen({ pName, q, qIdx, moduleId, total }) {
  const { checking, validated: existingValidated, wasSubmitted } = useExistingOpenAnswer({ moduleId, qIdx, pName })
  const [text, setText, clearDraft] = useDraftText(`quiz_draft_${moduleId}_${qIdx}`)
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [validated, setValidated] = useState(null) // null | true | false
  const [timedOut, setTimedOut] = useState(false)
  const effectiveSubmitted = submitted || wasSubmitted
  const effectiveValidated = validated !== null ? validated : existingValidated

  useEffect(() => {
    if (!effectiveSubmitted) return
    const poll = async () => {
      const rows = await sbSelect(
        'quiz_answers',
        `session_code=eq.${getParticipantSessionCode()}&module_id=eq.${encodeURIComponent(moduleId)}&question_idx=eq.${qIdx}&collaborateur=eq.${encodeURIComponent(pName.trim())}`
      )
      if (rows && rows.length > 0) setValidated(rows[0].is_correct)
    }
    poll()
    const t = setInterval(poll, 2000)
    return () => clearInterval(t)
  }, [effectiveSubmitted, qIdx, moduleId, pName])

  const handleSubmit = async (force = false) => {
    if ((!text.trim() && !force) || saving || submitted) return
    if (force) setTimedOut(true)
    setSaving(true)
    try {
      await insertOpenAnswer({
        sessionCode: getParticipantSessionCode(),
        pageId: `${moduleId}:${qIdx}`,
        participantName: pName.trim(),
        answer: text.trim(),
      })
      setSubmitted(true)
      clearDraft()
    } catch { /* best-effort */ } finally {
      setSaving(false)
    }
  }

  const remaining = useQuizCountdown({ onExpire: () => handleSubmit(true), enabled: !checking && effectiveValidated === null && !effectiveSubmitted, moduleId, qIdx, seconds: q.timeLimitSec || QUIZ_TIME_LIMIT_SEC })
  const t = useThemeTel()

  if (checking) return <QuizChecking />
  if (effectiveValidated !== null) return <QuizResultScreen isCorrect={effectiveValidated} pName={pName} moduleId={moduleId} timedOut={timedOut} />

  if (effectiveSubmitted) {
    return <QuizSubmittedWaiting moduleId={moduleId} qIdx={qIdx} pName={pName} timedOut={timedOut} />
  }

  return (
    <CadreQuizTel t={t} q={q} qIdx={qIdx} total={total} moduleId={moduleId} remaining={remaining} consigne="Ta réponse"
      pied={<BoutonTel t={t} actif={!!text.trim() && !saving} onClick={() => handleSubmit()}>{saving ? 'Envoi…' : 'Envoyer'}</BoutonTel>}>
      {q.numeric ? (
        <input type="tel" inputMode="numeric" pattern="[0-9]*" value={text}
          onChange={e => setText(e.target.value.replace(/[^0-9]/g, ''))}
          placeholder="Votre réponse…"
          style={champTel(t, { marginTop: 12, fontSize: 26, fontWeight: 700, textAlign: 'center' })} />
      ) : (
        <textarea value={text} onChange={e => setText(e.target.value)} placeholder="Votre réponse…" rows={4}
          style={champTel(t, { marginTop: 12, resize: 'none' })} />
      )}
    </CadreQuizTel>
  )
}

// ── Quiz texte libre à plusieurs cases (ex: "citez les 5 éléments") ──
function QuizTextOpenMulti({ pName, q, qIdx, moduleId, total }) {
  const fieldsCount = q.fields || 5
  const { checking, validated: existingValidated, wasSubmitted } = useExistingOpenAnswer({ moduleId, qIdx, pName })
  const [values, setValues, clearDraft] = useDraftArray(`quiz_draft_${moduleId}_${qIdx}`, Array(fieldsCount).fill(''))
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [validated, setValidated] = useState(null) // null | true | false
  const [timedOut, setTimedOut] = useState(false)
  const effectiveSubmitted = submitted || wasSubmitted
  const effectiveValidated = validated !== null ? validated : existingValidated

  useEffect(() => {
    if (!effectiveSubmitted) return
    const poll = async () => {
      const rows = await sbSelect(
        'quiz_answers',
        `session_code=eq.${getParticipantSessionCode()}&module_id=eq.${encodeURIComponent(moduleId)}&question_idx=eq.${qIdx}&collaborateur=eq.${encodeURIComponent(pName.trim())}`
      )
      if (rows && rows.length > 0) setValidated(rows[0].is_correct)
    }
    poll()
    const t = setInterval(poll, 2000)
    return () => clearInterval(t)
  }, [effectiveSubmitted, qIdx, moduleId, pName])

  const setField = (i, val) => setValues(vs => vs.map((v, idx) => idx === i ? val : v))
  const allFilled = values.every(v => v.trim())

  const handleSubmit = async (force = false) => {
    if ((!allFilled && !force) || saving || submitted) return
    if (force) setTimedOut(true)
    setSaving(true)
    try {
      await insertOpenAnswer({
        sessionCode: getParticipantSessionCode(),
        pageId: `${moduleId}:${qIdx}`,
        participantName: pName.trim(),
        answer: values.map(v => v.trim()).join('||'),
      })
      setSubmitted(true)
      clearDraft()
    } catch { /* best-effort */ } finally {
      setSaving(false)
    }
  }

  const remaining = useQuizCountdown({ onExpire: () => handleSubmit(true), enabled: !checking && effectiveValidated === null && !effectiveSubmitted, moduleId, qIdx, seconds: q.timeLimitSec || QUIZ_TIME_LIMIT_SEC })
  const t = useThemeTel()

  if (checking) return <QuizChecking />
  if (effectiveValidated !== null) return <QuizResultScreen isCorrect={effectiveValidated} pName={pName} moduleId={moduleId} timedOut={timedOut} />

  if (effectiveSubmitted) {
    return <QuizSubmittedWaiting moduleId={moduleId} qIdx={qIdx} pName={pName} timedOut={timedOut} />
  }

  return (
    <CadreQuizTel t={t} q={q} qIdx={qIdx} total={total} moduleId={moduleId} remaining={remaining}
      consigne={q.schemaVerre ? 'Touche chaque zone du verre pour écrire son nom' : `Remplis les ${fieldsCount} cases`}
      pied={<BoutonTel t={t} actif={allFilled && !saving} onClick={() => handleSubmit()}>{saving ? 'Envoi…' : 'Envoyer'}</BoutonTel>}>
      {q.schemaVerre ? (
        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'center' }}>
          <SchemaVerreProgressif values={values} onChange={setField} labels={q.fieldLabels} t={t} />
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
          {values.map((val, i) => (
            <div key={i}>
              {q.fieldLabels?.[i] && <div style={{ fontSize: 12, fontWeight: 600, color: t.doux, marginBottom: 6 }}>{q.fieldLabels[i]}</div>}
              <input value={val} onChange={e => setField(i, e.target.value)}
                placeholder={q.fieldLabels?.[i] || `Élément ${i + 1}`} style={champTel(t)} />
            </div>
          ))}
        </div>
      )}
    </CadreQuizTel>
  )
}

// ── Schéma de verre progressif vide (question « zones du progressif ») ──
// Le formé touche une zone (haut / milieu / bas) et écrit son nom. Les
// réponses gardent l'ordre haut → milieu → bas (values[0..2]), ce qui permet
// une correction qui tient compte de l'emplacement (autoCorrectOrdered).
const ZONES_VERRE = [
  { style: { top: 0, left: 0, width: '100%', height: '46%' } },
  { style: { top: '46%', left: '36%', width: '28%', height: '22%' } },
  { style: { top: '68%', left: '24%', width: '52%', height: '32%' } },
]

export function SchemaVerreProgressif({ values, onChange, labels, t = THEMES_TEL.sombre }) {
  const [active, setActive] = useState(null)
  const clair = t.mode === 'clair'
  return (
    <div style={{ width: '100%', maxWidth: 400, marginBottom: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <div style={{
        position: 'relative', width: 300, maxWidth: '100%', aspectRatio: '300 / 230',
        borderRadius: '50% / 46%', overflow: 'hidden',
        border: `3px solid ${clair ? 'rgba(3,17,42,0.35)' : 'rgba(255,255,255,0.35)'}`,
        background: clair ? 'repeating-linear-gradient(135deg, #fff 0 6px, rgba(3,17,42,0.04) 6px 12px)' : 'repeating-linear-gradient(135deg, rgba(255,255,255,0.05) 0 6px, rgba(255,255,255,0.1) 6px 12px)',
      }}>
        {ZONES_VERRE.map((z, i) => {
          const isActive = active === i
          const filled = values[i]?.trim()
          return (
            <button key={i} type="button" onClick={() => setActive(i)} style={{
              position: 'absolute', ...z.style, boxSizing: 'border-box',
              border: `2px ${isActive ? 'solid' : 'dashed'} ${isActive ? t.accent : (clair ? 'rgba(3,17,42,0.3)' : 'rgba(255,255,255,0.35)')}`,
              borderRadius: i === 0 ? '0 0 40% 40% / 0 0 30% 30%' : i === 1 ? 10 : '40% 40% 0 0 / 30% 30% 0 0',
              background: isActive ? `${t.accent}55` : filled ? 'rgba(34,197,94,0.22)' : 'rgba(0,171,233,0.18)',
              color: t.texte, fontFamily: 'inherit', fontSize: 13, fontWeight: 700, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 4, textAlign: 'center',
              WebkitTapHighlightColor: 'transparent',
            }}>
              {filled || <span style={{ fontSize: 22, opacity: 0.8 }}>?</span>}
            </button>
          )
        })}
      </div>
      {active !== null ? (
        <div style={{ width: '100%' }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: t.accent, marginBottom: 6 }}>{labels?.[active] || `Zone ${active + 1}`}</div>
          <input
            key={active}
            autoFocus
            value={values[active]}
            onChange={e => onChange(active, e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') setActive(values.findIndex((v, i) => i !== active && !v.trim()) >= 0 ? values.findIndex((v, i) => i !== active && !v.trim()) : null) }}
            placeholder="Nom de cette zone"
            style={{
              width: '100%', padding: '14px 16px', borderRadius: 14,
              border: `1px solid ${t.accent}`, background: t.champ,
              color: t.texte, fontSize: 16, fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box',
            }}
          />
        </div>
      ) : (
        <div style={{ fontSize: 13, color: t.doux }}>Touchez une zone pour la nommer</div>
      )}
    </div>
  )
}

// ── Quiz texte libre — paires (problème / définition) ─────────────
function QuizTextOpenPairs({ pName, q, qIdx, moduleId, total }) {
  const pairsCount = q.pairs || 4
  const [labelLeft, labelRight] = q.pairLabels || ['Élément', 'Détail']
  const { checking, validated: existingValidated, wasSubmitted } = useExistingOpenAnswer({ moduleId, qIdx, pName })
  const [rows, setRows, clearDraft] = useDraftArray(`quiz_draft_${moduleId}_${qIdx}`, Array.from({ length: pairsCount }, () => ['', '']))
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [validated, setValidated] = useState(null)
  const [timedOut, setTimedOut] = useState(false)
  const effectiveSubmitted = submitted || wasSubmitted
  const effectiveValidated = validated !== null ? validated : existingValidated

  useEffect(() => {
    if (!effectiveSubmitted) return
    const poll = async () => {
      const rows = await sbSelect(
        'quiz_answers',
        `session_code=eq.${getParticipantSessionCode()}&module_id=eq.${encodeURIComponent(moduleId)}&question_idx=eq.${qIdx}&collaborateur=eq.${encodeURIComponent(pName.trim())}`
      )
      if (rows && rows.length > 0) setValidated(rows[0].is_correct)
    }
    poll()
    const t = setInterval(poll, 2000)
    return () => clearInterval(t)
  }, [effectiveSubmitted, qIdx, moduleId, pName])

  const setCell = (rowIdx, colIdx, val) => setRows(rs => rs.map((r, i) => i === rowIdx ? (colIdx === 0 ? [val, r[1]] : [r[0], val]) : r))
  const allFilled = rows.every(r => r[0].trim() && r[1].trim())

  const handleSubmit = async (force = false) => {
    if ((!allFilled && !force) || saving || submitted) return
    if (force) setTimedOut(true)
    setSaving(true)
    try {
      await insertOpenAnswer({
        sessionCode: getParticipantSessionCode(),
        pageId: `${moduleId}:${qIdx}`,
        participantName: pName.trim(),
        answer: rows.flatMap(r => [r[0].trim(), r[1].trim()]).join('||'),
      })
      setSubmitted(true)
      clearDraft()
    } catch { /* best-effort */ } finally {
      setSaving(false)
    }
  }

  const remaining = useQuizCountdown({ onExpire: () => handleSubmit(true), enabled: !checking && effectiveValidated === null && !effectiveSubmitted, moduleId, qIdx, seconds: q.timeLimitSec || QUIZ_TIME_LIMIT_SEC })
  const t = useThemeTel()

  if (checking) return <QuizChecking />
  if (effectiveValidated !== null) return <QuizResultScreen isCorrect={effectiveValidated} pName={pName} moduleId={moduleId} timedOut={timedOut} />

  if (effectiveSubmitted) {
    return <QuizSubmittedWaiting moduleId={moduleId} qIdx={qIdx} pName={pName} timedOut={timedOut} />
  }

  return (
    <CadreQuizTel t={t} q={q} qIdx={qIdx} total={total} moduleId={moduleId} remaining={remaining} consigne={`Remplis les ${pairsCount} lignes`}
      pied={<BoutonTel t={t} actif={allFilled && !saving} onClick={() => handleSubmit()}>{saving ? 'Envoi…' : 'Envoyer'}</BoutonTel>}>
      <div style={{ display: 'flex', gap: 8, marginTop: 12, marginBottom: 6 }}>
        <div style={{ flex: 1, fontSize: 11, fontWeight: 700, color: t.doux, textTransform: 'uppercase', letterSpacing: 0.5 }}>{labelLeft}</div>
        <div style={{ flex: 1, fontSize: 11, fontWeight: 700, color: t.doux, textTransform: 'uppercase', letterSpacing: 0.5 }}>{labelRight}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {rows.map((r, i) => (
          <div key={i} style={{ display: 'flex', gap: 8 }}>
            <input value={r[0]} onChange={e => setCell(i, 0, e.target.value)} placeholder={`${labelLeft} ${i + 1}`}
              style={champTel(t, { flex: 1, minWidth: 0, fontSize: 14, padding: '13px 14px' })} />
            <input value={r[1]} onChange={e => setCell(i, 1, e.target.value)} placeholder={`${labelRight} ${i + 1}`}
              style={champTel(t, { flex: 1, minWidth: 0, fontSize: 14, padding: '13px 14px' })} />
          </div>
        ))}
      </div>
    </CadreQuizTel>
  )
}

// ── Quiz multi-sélection ──────────────────────────────────────────
function QuizMultiSelect({ pName, q, qIdx, moduleId, total }) {
  const { checking, existing } = useExistingQuizAnswer({ moduleId, qIdx, pName })
  const [selected, setSelected] = useState([])
  const [answered, setAnswered] = useState(false)
  const [isCorrect, setIsCorrect] = useState(null)
  const [timedOut, setTimedOut] = useState(false)
  const [saving, setSaving] = useState(false)

  const requiredCount = q?.correct?.length || 2
  const readyToSubmit = selected.length === requiredCount

  const toggle = (i) => {
    if (answered) return
    setSelected(s => s.includes(i) ? s.filter(x => x !== i) : [...s, i])
  }

  const handleSubmit = async (force = false) => {
    if ((!readyToSubmit && !force) || saving || answered) return
    if (!q?.correct) return
    if (force) setTimedOut(true)
    setSaving(true)
    try {
      const correctArr = [...q.correct].sort()
      const selectedSorted = [...selected].sort()
      const ok = JSON.stringify(correctArr) === JSON.stringify(selectedSorted)
      // Bitmask (bit i = option i cochée) plutôt que le seul premier index
      // sélectionné — sinon le graphique de répartition des votes côté
      // formateur/diffuseur ne comptait que le 1er choix de chaque participant.
      const answerIdx = selected.reduce((mask, i) => mask | (1 << i), 0)
      await saveModuleQuizAnswer({
        sessionCode: getParticipantSessionCode(),
        moduleId, questionIdx: qIdx,
        collaborateur: pName.trim(),
        answerIdx, isCorrect: ok,
      })
      setIsCorrect(ok)
      setAnswered(true)
    } catch (e) {
      console.error('QuizMultiSelect save error', e)
    } finally {
      setSaving(false)
    }
  }

  const remaining = useQuizCountdown({ onExpire: () => handleSubmit(true), enabled: !checking && !existing && !answered, moduleId, qIdx, seconds: q.timeLimitSec || QUIZ_TIME_LIMIT_SEC })
  const t = useThemeTel()

  if (checking) return <QuizChecking />
  if (existing) return <QuizResultScreen isCorrect={existing.is_correct} pName={pName} moduleId={moduleId} />
  if (answered && isCorrect !== null) return <QuizResultScreen isCorrect={isCorrect} pName={pName} moduleId={moduleId} timedOut={timedOut} />

  return (
    <CadreQuizTel t={t} q={q} qIdx={qIdx} total={total} moduleId={moduleId} remaining={remaining} consigne={q.instruction || `Choisis ${requiredCount} réponses`}
      pied={<>
        {!readyToSubmit && <div style={{ fontSize: 13, color: t.doux, marginBottom: 10, textAlign: 'center' }}>{selected.length} / {requiredCount} sélectionnée{selected.length > 1 ? 's' : ''}</div>}
        <BoutonTel t={t} actif={readyToSubmit && !saving} onClick={() => handleSubmit()}>{saving ? 'Envoi…' : 'Valider ma sélection'}</BoutonTel>
      </>}>
      {(q?.options || []).map((opt, i) => (
        <ReponseTel key={i} t={t} i={i} texte={opt} carre choisie={selected.includes(i)} onClick={() => toggle(i)} />
      ))}
    </CadreQuizTel>
  )
}

// ── Quiz remplir ordonnance (pavé numérique, même design que la saisie interactive) ──
function parseOrdoVal(str) {
  if (!str) return null
  return parseFloat(str.replace(',', '.'))
}

// Même design/système de saisie que la saisie interactive (Bases de l'optique) :
// pavé numérique tap-to-type au lieu de la molette (ValueBox/ValueNumpad,
// définis plus bas dans ce fichier, avant le composant SaisieInteractiveMobile).
function QuizOrdonnanceFill({ pName, q, qIdx, moduleId, total }) {
  const { checking, existing } = useExistingQuizAnswer({ moduleId, qIdx, pName })
  if (!q?.ordonnance?.od || !q?.ordonnance?.og) return null

  const initVals = () => ({
    od: { sph: 0, cyl: 0, axe: 0, add: 0 },
    og: { sph: 0, cyl: 0, axe: 0, add: 0 },
  })

  const [vals, setVals] = useState(initVals)
  const [showResult, setShowResult] = useState(false)
  const [results, setResults] = useState(null)
  const [saving, setSaving] = useState(false)
  const [answered, setAnswered] = useState(false)
  const [isCorrect, setIsCorrect] = useState(null)
  const [timedOut, setTimedOut] = useState(false)
  const [activeField, setActiveField] = useState(null) // null | { eye:'od'|'og', field:'sph'|'cyl'|'axe'|'add' }
  // Le bouton "✓" du pavé numérique se trouve pile à l'endroit où apparaît
  // le bouton "Valider" une fois le pavé refermé — un tap un peu long sur le
  // "✓" du pavé pouvait donc valider la réponse par erreur, avec une seule
  // valeur remplie. On ignore les taps sur "Valider" juste après la
  // fermeture du pavé, le temps que l'utilisateur relâche vraiment.
  const numpadClosedAtRef = useRef(0)

  const setField = (eye, field, val) => {
    if (showResult) return
    setVals(prev => ({ ...prev, [eye]: { ...prev[eye], [field]: val } }))
  }

  const near = (a, b) => Math.abs(a - b) < 0.001

  // La valeur attendue est normalement celle de l'ordonnance affichée, mais
  // une question peut demander un CALCUL (ex: vision de près = sphère + add)
  // au lieu d'une simple recopie — q.answerOverride fournit alors la bonne
  // réponse à la place de la valeur brute de l'ordonnance, champ par champ.
  const expectedVal = (eye, field) => {
    const override = q.answerOverride?.[eye]?.[field]
    const raw = override !== undefined ? override : q.ordonnance[eye][field]
    return field === 'axe' ? (parseInt(raw) || 0) : (parseOrdoVal(raw) ?? 0)
  }
  const visibleFields = q.onlyFields || ['sph', 'cyl', 'axe', 'add']

  const verify = async (force = false) => {
    if (saving) return
    if (!force && Date.now() - numpadClosedAtRef.current < 500) return
    if (force) setTimedOut(true)
    // Pas de "!hasCyl ||" ici : quand la vraie ordonnance n'a pas de cylindre/axe
    // (valeur null), parseOrdoVal/parseInt renvoient 0 — le formé doit donc
    // explicitement laisser le champ à 0 pour valider, comme demandé (l'écran
    // de saisie affiche toujours les mêmes champs, identique sur chaque
    // question — sauf onlyFields, qui réduit volontairement le formulaire).
    const r = {
      od: {
        sph: near(vals.od.sph, expectedVal('od', 'sph')),
        cyl: near(vals.od.cyl, expectedVal('od', 'cyl')),
        axe: Math.round(vals.od.axe) === expectedVal('od', 'axe'),
        add: near(vals.od.add, expectedVal('od', 'add')),
      },
      og: {
        sph: near(vals.og.sph, expectedVal('og', 'sph')),
        cyl: near(vals.og.cyl, expectedVal('og', 'cyl')),
        axe: Math.round(vals.og.axe) === expectedVal('og', 'axe'),
        add: near(vals.og.add, expectedVal('og', 'add')),
      },
    }
    setResults(r)
    setShowResult(true)
    const fields = visibleFields.flatMap(f => [r.od[f], r.og[f]])
    const perfect = fields.every(Boolean)
    setSaving(true)
    try {
      await saveModuleQuizAnswer({
        sessionCode: getParticipantSessionCode(),
        moduleId, questionIdx: qIdx,
        collaborateur: pName.trim(),
        answerIdx: 0, isCorrect: perfect,
        // Valeurs saisies, pour que le formateur voie où le formé s'est trompé
        answer: JSON.stringify({ od: vals.od, og: vals.og, champs: visibleFields }),
      })
      setIsCorrect(perfect)
      setAnswered(true)
    } catch { /* best-effort */ } finally {
      setSaving(false)
    }
  }

  const remaining = useQuizCountdown({ onExpire: () => verify(true), enabled: !checking && !existing && !answered, moduleId, qIdx, seconds: q.timeLimitSec || QUIZ_TIME_LIMIT_SEC })
  const t = useThemeTel()

  if (checking) return <QuizChecking />
  if (existing) return <QuizResultScreen isCorrect={existing.is_correct} pName={pName} moduleId={moduleId} />
  if (answered && isCorrect !== null) return <QuizResultScreen isCorrect={isCorrect} pName={pName} moduleId={moduleId} timedOut={timedOut} />

  const corrLabel = {
    od: {
      sph: fmtDiop(expectedVal('od', 'sph')),
      cyl: fmtDiop(expectedVal('od', 'cyl')),
      axe: fmtAxe(expectedVal('od', 'axe')),
      add: fmtAdd(expectedVal('od', 'add')),
    },
    og: {
      sph: fmtDiop(expectedVal('og', 'sph')),
      cyl: fmtDiop(expectedVal('og', 'cyl')),
      axe: fmtAxe(expectedVal('og', 'axe')),
      add: fmtAdd(expectedVal('og', 'add')),
    },
  }

  const openNumpad = (eye, field) => {
    if (showResult) return
    setActiveField({ eye, field })
  }
  const activeValue = !activeField ? 0 : vals[activeField.eye][activeField.field]
  const eyeLabel = (eye) => eye === 'od' ? 'Œil droit' : 'Œil gauche'
  const numpadConfig = !activeField ? null
    : activeField.field === 'axe' ? { title: `Axe — ${eyeLabel(activeField.eye)} (0° – 180°)`, mode: 'degrees', max: 180 }
    : activeField.field === 'add' ? { title: `Add — ${eyeLabel(activeField.eye)}`, mode: 'diopter-positive', max: 4 }
    : { title: `${activeField.field === 'sph' ? 'Sphère' : 'Cylindre'} — ${eyeLabel(activeField.eye)}`, mode: 'diopter-signed', max: 8 }

  // Toujours les 4 lignes par défaut, écran de saisie identique sur chaque
  // question — quand la vraie ordonnance n'a pas de cylindre/axe, le formé
  // doit laisser 0. q.onlyFields réduit exceptionnellement le formulaire
  // (ex: Q20 quiz J2 — juste la sphère, pour un calcul de vision de près).
  const rows = [
    { key: 'sph', label: 'Sphère',   mode: 'diopter-signed' },
    { key: 'cyl', label: 'Cylindre', mode: 'diopter-signed' },
    { key: 'axe', label: 'Axe',      mode: 'degrees' },
    { key: 'add', label: 'Add',      mode: 'diopter-positive' },
  ].filter(r => visibleFields.includes(r.key))

  return (
    <div style={{ height: '100dvh', overflow: 'hidden', background: t.fond, color: t.texte, display: 'flex', flexDirection: 'column', fontFamily: 'inherit', animation: 'quizScreenIn .3s ease' }}>
      <div style={{ flexShrink: 0, paddingBottom: 12 }}>
        <CadreEnteteTel t={t} q={q} qIdx={qIdx} total={total} moduleId={moduleId} remaining={remaining} />
      </div>

      {/* Corps scrollable */}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '16px 16px 8px' }}>
        <div style={{ fontSize: 12, color: t.doux, fontWeight: 600, textAlign: 'center', marginBottom: 16 }}>
          {q.answerOverride
            ? <>Regardez l&apos;ordonnance sur l&apos;écran et saisissez le résultat de votre calcul</>
            : <>Regardez l&apos;ordonnance sur l&apos;écran et saisissez les valeurs</>}
        </div>

        {/* En-têtes colonnes */}
        <div style={{ display: 'grid', gridTemplateColumns: '72px 1fr 1fr', gap: 10, marginBottom: 8 }}>
          <div />
          <div style={{ textAlign: 'center', fontSize: 12, fontWeight: 600, color: t.doux, fontStyle: 'italic' }}>Œil droit</div>
          <div style={{ textAlign: 'center', fontSize: 12, fontWeight: 600, color: t.doux, fontStyle: 'italic' }}>Œil gauche</div>
        </div>

        {rows.map(row => (
          <div key={row.key} style={{ display: 'grid', gridTemplateColumns: '72px 1fr 1fr', gap: 10, marginBottom: 14, alignItems: 'center' }}>
            <div style={{ fontSize: 13, fontWeight: 500, color: t.doux }}>{row.label}</div>
            <ValueBox value={vals.od[row.key]} mode={row.mode} locked={showResult} isCorrect={results?.od?.[row.key]} showResult={showResult} correctLabel={corrLabel.od[row.key]} onClick={() => openNumpad('od', row.key)} />
            <ValueBox value={vals.og[row.key]} mode={row.mode} locked={showResult} isCorrect={results?.og?.[row.key]} showResult={showResult} correctLabel={corrLabel.og[row.key]} onClick={() => openNumpad('og', row.key)} />
          </div>
        ))}
      </div>

      {/* Footer — bouton bien séparé de la grille et du pavé numérique (au-dessus,
          en position fixe) pour qu'un tap sur "✓" du pavé ne valide pas par erreur */}
      <div style={{ padding: '40px 14px 36px', background: t.fond, flexShrink: 0, borderTop: `1px solid ${t.trait}` }}>
        <button
          onClick={() => verify()}
          disabled={saving}
          style={{
            width: '100%', padding: '16px', borderRadius: 14,
            background: saving ? t.boutonOff : t.bouton,
            border: 'none', color: saving ? t.boutonOffTexte : t.boutonTexte,
            fontSize: 16, fontWeight: 800, cursor: saving ? 'default' : 'pointer',
            fontFamily: 'inherit', letterSpacing: 0.5,
          }}
        >
          {saving ? 'Enregistrement…' : '✓ Valider'}
        </button>
      </div>

      {/* Pavé numérique — saisie manuelle du champ actif */}
      {activeField && numpadConfig && (
        <ValueNumpad
          title={numpadConfig.title}
          mode={numpadConfig.mode}
          max={numpadConfig.max}
          currentValue={activeValue}
          onConfirm={v => { setField(activeField.eye, activeField.field, v); setActiveField(null); numpadClosedAtRef.current = Date.now() }}
          onClose={() => { setActiveField(null); numpadClosedAtRef.current = Date.now() }}
        />
      )}
    </div>
  )
}

// ── Quiz sélecteur de puissances (roulettes, comme la saisie d'ordonnance) ──
// Va jusqu'à ±30 (au lieu de ±8) : la vraie limite (7,25 / −8,00) doit être
// trouvée par le formé au milieu d'une plage bien plus large, pas devinée
// parce que la roulette s'arrête pile à la bonne valeur.
// Sens inversé (demande du 17/08) : l'index 0 est maintenant l'extrémité de
// la plage (±30,00) et 0,00 se trouve au dernier index — WHEEL_ZERO_IDX est
// donc la position de départ des roulettes (au lieu de l'index 0 avant).
const WHEEL_LEN = 121
const WHEEL_ZERO_IDX = WHEEL_LEN - 1
const SPH_POS_MAX_VALS = Array.from({ length: WHEEL_LEN }, (_, i) => {
  const v = parseFloat(((WHEEL_ZERO_IDX - i) * 0.25).toFixed(3))
  return { val: v, label: v > 0.001 ? `+${v.toFixed(2).replace('.', ',')}` : '0,00' }
})
const SPH_NEG_MAX_VALS = Array.from({ length: WHEEL_LEN }, (_, i) => {
  const v = parseFloat((-(WHEEL_ZERO_IDX - i) * 0.25).toFixed(3))
  return { val: v, label: v < -0.001 ? `−${Math.abs(v).toFixed(2).replace('.', ',')}` : '0,00' }
})

function QuizPowerSelector({ pName, q, qIdx, moduleId, total }) {
  const { checking, existing } = useExistingQuizAnswer({ moduleId, qIdx, pName })
  const [posIdx, setPosIdx] = useState(WHEEL_ZERO_IDX)
  const [negIdx, setNegIdx] = useState(WHEEL_ZERO_IDX)
  const [answered, setAnswered] = useState(false)
  const [isCorrect, setIsCorrect] = useState(null)
  const [timedOut, setTimedOut] = useState(false)
  const [saving, setSaving] = useState(false)

  const near = (a, b) => Math.abs(a - b) < 0.001

  const handleSubmit = async () => {
    if (saving) return
    setSaving(true)
    const ok = near(SPH_POS_MAX_VALS[posIdx].val, q.correctPosVal) && near(SPH_NEG_MAX_VALS[negIdx].val, q.correctNegVal)
    try {
      await saveModuleQuizAnswer({
        sessionCode: getParticipantSessionCode(),
        moduleId, questionIdx: qIdx,
        collaborateur: pName.trim(),
        answerIdx: 0, isCorrect: ok,
        // Valeurs choisies sur les roulettes, pour l'écran formateur
        answer: JSON.stringify({ pos: SPH_POS_MAX_VALS[posIdx].val, neg: SPH_NEG_MAX_VALS[negIdx].val }),
      })
      setIsCorrect(ok)
      setAnswered(true)
    } catch { /* best-effort */ } finally {
      setSaving(false)
    }
  }

  const remaining = useQuizCountdown({ onExpire: () => { setTimedOut(true); handleSubmit() }, enabled: !checking && !existing && !answered, moduleId, qIdx, seconds: q.timeLimitSec || QUIZ_TIME_LIMIT_SEC })
  const t = useThemeTel()

  if (checking) return <QuizChecking />
  if (existing) return <QuizResultScreen isCorrect={existing.is_correct} pName={pName} moduleId={moduleId} />
  if (answered && isCorrect !== null) return <QuizResultScreen isCorrect={isCorrect} pName={pName} moduleId={moduleId} timedOut={timedOut} />

  return (
    <div style={{ height: '100dvh', overflow: 'hidden', background: t.fond, color: t.texte, display: 'flex', flexDirection: 'column', fontFamily: 'inherit', animation: 'quizScreenIn .3s ease' }}>
      <div style={{ flexShrink: 0, paddingBottom: 12 }}>
        <CadreEnteteTel t={t} q={q} qIdx={qIdx} total={total} moduleId={moduleId} remaining={remaining} />
      </div>

      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '28px 20px 8px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ fontSize: 12, color: t.doux, fontWeight: 600, textAlign: 'center', marginBottom: 28 }}>
          Regardez la question sur l&apos;écran<br />et faites défiler les roulettes
        </div>

        <div style={{ display: 'flex', gap: 16, width: '100%', maxWidth: 360 }}>
          <div style={{ flex: 1, textAlign: 'center' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#16a34a', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>Positif max</div>
            <div style={{ background: '#fff', borderRadius: 10, border: `1.5px solid ${APP_GOLD}88`, overflow: 'hidden' }}>
              <WheelPicker values={SPH_POS_MAX_VALS} selectedIdx={posIdx} onChange={setPosIdx} showResult={false} />
            </div>
          </div>
          <div style={{ flex: 1, textAlign: 'center' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#dc2626', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>Négatif max</div>
            <div style={{ background: '#fff', borderRadius: 10, border: `1.5px solid ${APP_GOLD}88`, overflow: 'hidden' }}>
              <WheelPicker values={SPH_NEG_MAX_VALS} selectedIdx={negIdx} onChange={setNegIdx} showResult={false} />
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div style={{ padding: '12px 14px 36px', background: t.fond, flexShrink: 0, borderTop: `1px solid ${t.trait}` }}>
        <button
          onClick={handleSubmit}
          disabled={saving}
          style={{
            width: '100%', padding: '16px', borderRadius: 14,
            background: saving ? t.boutonOff : t.bouton,
            border: 'none', color: saving ? t.boutonOffTexte : t.boutonTexte,
            fontSize: 16, fontWeight: 800, cursor: saving ? 'default' : 'pointer',
            fontFamily: 'inherit', letterSpacing: 0.5,
          }}
        >
          {saving ? 'Enregistrement…' : '✓ Valider'}
        </button>
      </div>
    </div>
  )
}

// Écran réponse pour UNE question — s'affiche sur le téléphone
// La question est sur la TV, le participant répond ici
// QCM standard (ordonnance sur TV comptent aussi comme qcm-ordonnance)
function QuizQCMAnswer({ pName, q, qIdx, quiz, moduleId }) {
  const { checking, existing } = useExistingQuizAnswer({ moduleId, qIdx, pName })
  const [answered, setAnswered] = useState(false)
  const [chosenIdx, setChosenIdx] = useState(null)
  const [lastIsCorrect, setLastIsCorrect] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const [timedOut, setTimedOut] = useState(false)

  const handleAnswer = async (optIdx) => {
    if (answered || saving) return
    if (!pName?.trim()) { setSaveError(true); return }
    if (optIdx === -1) setTimedOut(true)
    setSaving(true)
    setSaveError(false)
    // Plusieurs bonnes réponses acceptées (une seule à choisir) : ex. simulation finale, scénario 2
    const isCorrect = Array.isArray(q.correct) ? q.correct.includes(optIdx) : optIdx === q.correct
    try {
      const saved = await saveModuleQuizAnswer({
        sessionCode: getParticipantSessionCode(),
        moduleId, questionIdx: qIdx,
        collaborateur: pName.trim(),
        answerIdx: optIdx, isCorrect,
      })
      if (!saved) { setSaveError(true); setSaving(false); return }
      setLastIsCorrect(isCorrect)
      setAnswered(true)
      setChosenIdx(optIdx)
    } catch (e) { console.error(e); setSaveError(true) }
    setSaving(false)
  }

  const remaining = useQuizCountdown({ onExpire: () => handleAnswer(-1), enabled: !checking && !existing && !answered, moduleId, qIdx, seconds: q.timeLimitSec || QUIZ_TIME_LIMIT_SEC })
  const t = useThemeTel()

  if (checking) return <QuizChecking />
  if (existing) return <QuizResultScreen isCorrect={existing.is_correct} pName={pName} moduleId={moduleId} />
  if (answered) return <QuizResultScreen isCorrect={lastIsCorrect} pName={pName} moduleId={moduleId} timedOut={timedOut} />

  return (
    <CadreQuizTel t={t} q={q} qIdx={qIdx} total={quiz.length} moduleId={moduleId} remaining={remaining} consigne="Touche ta réponse">
      {saveError && (
        <div style={{ border: `1px solid ${t.rouge}`, borderRadius: 12, padding: '12px 16px', margin: '12px 0', fontSize: 14, color: t.rouge, textAlign: 'center' }}>
          Enregistrement impossible. Rechargez la page ou prévenez le formateur.
        </div>
      )}
      {(q?.options || []).map((opt, i) => (
        <ReponseTel key={i} t={t} i={i} texte={opt} choisie={saving && chosenIdx === i} onClick={() => { setChosenIdx(i); handleAnswer(i) }} />
      ))}
      <div style={{ height: 24 }} />
    </CadreQuizTel>
  )
}

function QuizAnswerScreen({ pName, qIdx, quiz, moduleId }) {
  const q = quiz[qIdx]
  const type = q?.type || 'qcm'
  // Simulation finale : scène où Lipto parle, sans question à répondre
  if (type === 'scene') return <WatchDiffuserMobile moduleLabel={MODULE_DATA[moduleId]?.label} titre={`Lipto : « ${q.simulation?.bulle || ''} »`} />
  if (type === 'text-open') return <QuizTextOpen pName={pName} q={q} qIdx={qIdx} moduleId={moduleId} total={quiz.length} />
  if (type === 'text-open-multi') return <QuizTextOpenMulti pName={pName} q={q} qIdx={qIdx} moduleId={moduleId} total={quiz.length} />
  if (type === 'text-open-pairs') return <QuizTextOpenPairs pName={pName} q={q} qIdx={qIdx} moduleId={moduleId} total={quiz.length} />
  if (type === 'qcm-multi') return <QuizMultiSelect pName={pName} q={q} qIdx={qIdx} moduleId={moduleId} total={quiz.length} />
  if (type === 'ordonnance-fill') return <QuizOrdonnanceFill pName={pName} q={q} qIdx={qIdx} moduleId={moduleId} total={quiz.length} />
  if (type === 'power-selector') return <QuizPowerSelector pName={pName} q={q} qIdx={qIdx} moduleId={moduleId} total={quiz.length} />
  return <QuizQCMAnswer pName={pName} q={q} qIdx={qIdx} quiz={quiz} moduleId={moduleId} />
}

function PersonalResultsScreen({ pName, quiz, moduleId }) {
  const [answers, setAnswers] = useState([])
  const [loading, setLoading] = useState(true)
  const [displayedScore, setDisplayedScore] = useState(0)
  const [displayedXP, setDisplayedXP] = useState(0)
  const [cardsVisible, setCardsVisible] = useState(false)
  // Réponses libres envoyées mais pas encore validées par le formateur :
  // tant qu'il en reste, Lipto ne réagit pas au score (score provisoire)
  const [enAttente, setEnAttente] = useState(0)

  useEffect(() => {
    const name = pName || 'Anonyme'
    let lastCorrect = -1

    // Certaines questions (texte libre) ne sont validées par le formateur qu'après coup —
    // on re-sync tant que l'écran est ouvert pour que le score converge vers le vrai total.
    const sync = async () => {
      let data = []
      try {
        const rows = await sbSelect('quiz_answers', `session_code=eq.${getParticipantSessionCode()}&module_id=eq.${moduleId}&collaborateur=eq.${encodeURIComponent(name)}`)
        data = rows || []
        setAnswers(data)
        const libres = await sbSelect('open_answers', `session_code=eq.${encodeURIComponent(getParticipantSessionCode())}&participant_name=eq.${encodeURIComponent(name.trim())}&page_id=like.${encodeURIComponent(moduleId)}:*`)
        const corrigees = new Set(data.map(r => r.question_idx))
        const envoyees = new Set((libres || []).map(r => Number(String(r.page_id).split(':').pop())).filter(i => Number.isInteger(i)))
        setEnAttente([...envoyees].filter(i => !corrigees.has(i)).length)
      } catch { /* best-effort */ } finally {
        setLoading(false)
      }

      const totalCorrect = data.filter(r => r.is_correct).length
      if (totalCorrect === lastCorrect) return
      lastCorrect = totalCorrect

      // Sauvegarde module_results avec le score total réel (upsert pour éviter les doublons)
      // Règle unique de scoring : 10 points par bonne réponse (quiz ou hors quiz)
      const totalQ = quiz.length
      const earnedXP = totalCorrect * 10
      try {
        await sbUpsert('module_results', {
          collaborateur: name,
          pin: generatePin(name),
          week_date: new Date().toISOString().slice(0, 10),
          module_id: moduleId,
          score: totalCorrect,
          score_total: totalQ,
          xp: earnedXP,
          completed_at: new Date().toISOString(),
        }, 'collaborateur,module_id,week_date')
      } catch (e) { console.error(e) }
    }
    sync()
    const t = setInterval(sync, 3000)
    return () => clearInterval(t)
  }, [pName, moduleId, quiz.length])

  const answerMap = {}
  answers.forEach(row => { answerMap[row.question_idx] = row })
  // Simulation finale : seules les scènes jouées comptent (un seul scénario
  // est joué, et les scènes « Lipto répond » n'ont pas de question)
  const simulation = quiz.some(q => q.simulation)
  const total = simulation ? answers.length : quiz.length
  const correct = answers.filter(r => r.is_correct).length
  const xp = correct * 10

  // Animate score
  useEffect(() => {
    if (loading) return
    setDisplayedScore(0)
    const delay = setTimeout(() => {
      let current = 0
      const timer = setInterval(() => {
        current += 1
        setDisplayedScore(current)
        if (current >= correct) clearInterval(timer)
      }, 300)
      return () => clearInterval(timer)
    }, 600)
    return () => clearTimeout(delay)
  }, [loading, correct])

  // Animate XP
  useEffect(() => {
    if (loading) return
    setDisplayedXP(0)
    const delay = setTimeout(() => {
      let current = 0
      const timer = setInterval(() => {
        current = Math.min(current + 5, xp)
        setDisplayedXP(current)
        if (current >= xp) clearInterval(timer)
      }, 20)
      return () => clearInterval(timer)
    }, 800)
    return () => clearTimeout(delay)
  }, [loading, xp])

  // Staggered cards reveal
  useEffect(() => {
    if (loading) return
    const delay = setTimeout(() => setCardsVisible(true), 400)
    return () => clearTimeout(delay)
  }, [loading])

  const t = useThemeTel()
  const clair = t.mode === 'clair'
  const pct = total > 0 ? Math.round((correct / total) * 100) : 0

  // Même DA que les écrans quiz du téléphone (19/11)
  return (
    <div style={{ minHeight: '100dvh', background: t.fond, color: t.texte, overflowX: 'hidden', display: 'flex', flexDirection: 'column', animation: 'quizScreenIn .3s ease' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 'max(16px, env(safe-area-inset-top)) 22px 0' }}>
        <span style={{ flex: 1, fontSize: 11, letterSpacing: 3, textTransform: 'uppercase', color: t.doux }}>Résultats du quiz</span>
        <BoutonThemeTel t={t} />
      </div>

      {/* Lipto réagit au score final, seulement une fois tout corrigé */}
      {!loading && total > 0 && (
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 26 }}>
          {enAttente > 0
            ? <Lipto {...LIPTO_REACTIONS.finEnAttente} taille={150} t={t} />
            : <Lipto key={`fin-${correct}`} {...liptoFinDeQuiz(pct)} taille={160} t={t} />}
        </div>
      )}

      {/* Score */}
      <div style={{ textAlign: 'center', marginTop: 26 }}>
        <div style={{ fontSize: 72, fontWeight: 300, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>
          {displayedScore}<span style={{ fontSize: 26, color: t.doux }}> / {total}</span>
        </div>
        <div style={{ fontSize: 14, color: t.doux, marginTop: 8 }}>bonne{correct !== 1 ? 's' : ''} réponse{correct !== 1 ? 's' : ''}</div>
        {total > 0 && (enAttente > 0 ? (
          <div style={{ fontSize: 14, fontWeight: 600, color: t.doux, marginTop: 10 }}>
            Score provisoire · {enAttente} réponse{enAttente > 1 ? 's' : ''} en cours de correction
          </div>
        ) : (
          <div style={{ fontSize: 15, fontWeight: 700, color: t.texte, marginTop: 10 }}>{pct} % de bonnes réponses</div>
        ))}
        <div style={{ display: 'inline-block', marginTop: 16, padding: '7px 18px', borderRadius: 999, border: `1px solid ${t.accent}`, color: t.accent, fontSize: 16, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
          +{displayedXP} XP
        </div>
      </div>

      {/* Détail question par question */}
      <div style={{ padding: '30px 22px max(30px, env(safe-area-inset-bottom))' }}>
        <div style={{ fontSize: 10, letterSpacing: 2, textTransform: 'uppercase', color: t.doux, paddingBottom: 8, borderBottom: clair ? 'none' : `1px solid ${t.trait}` }}>Tes réponses</div>
        <div style={clair ? { marginTop: 6, background: t.carte, borderRadius: 14, boxShadow: t.ombre, overflow: 'hidden' } : {}}>
          {quiz.map((q, idx) => {
            if (simulation && !answerMap[idx]) return null
            const row = answerMap[idx]
            const isCorrect = row ? row.is_correct : null
            const chosenIdx = row ? row.answer_idx : null
            const chosenText = (chosenIdx != null && q.options) ? q.options[chosenIdx] : null
            const correctText = q.options
              ? (Array.isArray(q.correct) ? q.correct.map(i => q.options[i]).filter(Boolean).join(' + ') : q.options[q.correct])
              : (q.hint || null)
            const couleur = isCorrect ? t.vert : isCorrect === false ? t.rouge : t.tresDoux
            return (
              <div key={idx} style={{
                display: 'grid', gridTemplateColumns: '34px 1fr', gap: 10, padding: '14px 14px',
                borderTop: idx ? `1px solid ${t.trait}` : 'none', borderLeft: `3px solid ${couleur}`,
                opacity: cardsVisible ? 1 : 0, animation: cardsVisible ? `fadeSlideUp .4s ease ${Math.min(idx, 12) * 0.06}s both` : 'none',
              }}>
                <span style={{ fontSize: 11, letterSpacing: 1, color: t.doux, paddingTop: 2 }}>Q{idx + 1}</span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.35 }}>{q.question}</div>
                  <div style={{ fontSize: 13, marginTop: 5, color: couleur, fontWeight: 600 }}>
                    {!row ? '— Sans réponse'
                      : chosenText ? `${isCorrect ? '✓' : '✗'} ${chosenText}`
                        : isCorrect ? '✓ Bonne réponse' : isCorrect === false ? '✗ À retravailler' : '…'}
                  </div>
                  {isCorrect === false && correctText && (
                    <div style={{ fontSize: 13, marginTop: 4, color: t.doux }}>Bonne réponse : <b style={{ color: t.texte }}>{correctText}</b></div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ── Correction scale — vue téléphone — frise ──────────────────────
const MOB_NEG   = Array.from({ length: 32 }, (_, i) => (i + 1) * 0.25) // −0,25 → −8,00
const MOB_POS   = Array.from({ length: 29 }, (_, i) => (i + 1) * 0.25) // +0,25 → +7,25
const mobFmt    = (v) => v.toFixed(2).replace('.', ',')
const MOB_PLAN_W = 68 // colonne Plan fixe
const MOB_ROW_H  = 40 // hauteur rangée chips

function CorrectionScaleMobile({ page, pageIndex, total }) {
  const [step, setStep] = useState(0)

  useEffect(() => {
    setStep(0)
    let s = 0; let tid
    const next = () => {
      s++
      if (s > MOB_NEG.length) return
      setStep(s)
      tid = setTimeout(next, 90)
    }
    tid = setTimeout(next, 500)
    return () => clearTimeout(tid)
  }, [page.id])

  const negVisible = MOB_NEG.slice(0, step)
  const posVisible = MOB_POS.slice(0, step)
  const mobChip = {
    padding: '7px 11px', borderRadius: 8, flexShrink: 0,
    background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.12)',
    animation: 'chipIn 0.2s ease',
    fontSize: 13, fontWeight: 500, color: 'rgba(255,255,255,0.85)',
    fontVariantNumeric: 'tabular-nums',
  }

  return (
    <div style={{ minHeight: '100dvh', background: 'linear-gradient(160deg, #03112a 0%, #0a2a5c 65%, #0d3b7a 100%)', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{ padding: '20px 20px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={64} height={24} style={{ objectFit: 'contain', opacity: 0.7 }} />
        <div style={{ display: 'flex', gap: 5 }}>
          {Array(total).fill(0).map((_, i) => (
            <div key={i} style={{ height: 4, borderRadius: 2, width: i === pageIndex ? 18 : 4, background: i === pageIndex ? '#00abe9' : 'rgba(255,255,255,0.2)', transition: 'all .4s' }} />
          ))}
        </div>
      </div>

      {/* Titre */}
      <div style={{ padding: '14px 20px 10px' }}>
        <div style={{ fontSize: 16, fontWeight: 800, color: '#fff', lineHeight: 1.2 }}>{page.titre}</div>
        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', marginTop: 3 }}>{page.sousTitre}</div>
      </div>

      {/* Frise */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 16px 32px' }}>

        {/* Négatifs */}
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 10 }}>
          <div style={{ width: MOB_PLAN_W, flexShrink: 0 }} />
          <div className="frise-chips" style={{ flex: 1, minWidth: 0, overflowX: 'scroll', touchAction: 'pan-x' }}>
            <div style={{ display: 'flex', flexWrap: 'nowrap', gap: 4, padding: '3px 0', width: 'max-content' }}>
              {negVisible.map((v, i) => <div key={i} style={mobChip}>−{mobFmt(v)}</div>)}
            </div>
          </div>
        </div>

        {/* Axe Plan */}
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <div style={{ width: MOB_PLAN_W, flexShrink: 0, paddingRight: 14 }}>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#00abe9', lineHeight: 1 }}>Plan</div>
            <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.35)', marginTop: 3, fontVariantNumeric: 'tabular-nums' }}>0,00</div>
          </div>
          <div style={{ flex: 1, height: 2, background: 'rgba(255,255,255,0.22)', borderRadius: 1 }} />
        </div>

        {/* Positifs */}
        <div style={{ display: 'flex', alignItems: 'center', marginTop: 10 }}>
          <div style={{ width: MOB_PLAN_W, flexShrink: 0 }} />
          <div className="frise-chips" style={{ flex: 1, minWidth: 0, overflowX: 'scroll', touchAction: 'pan-x' }}>
            <div style={{ display: 'flex', flexWrap: 'nowrap', gap: 4, padding: '3px 0', width: 'max-content' }}>
              {posVisible.map((v, i) => <div key={i} style={mobChip}>+{mobFmt(v)}</div>)}
            </div>
          </div>
        </div>

        {/* Encart clé */}
        <div style={{
          margin: '28px 20px 20px',
          padding: '20px 24px',
          borderRadius: 16,
          background: 'rgba(0,171,233,0.07)',
          border: '1px solid rgba(0,171,233,0.22)',
          display: 'flex', alignItems: 'center', gap: 16,
        }}>
          <span style={{ fontSize: 28, lineHeight: 1, flexShrink: 0 }}>⚡</span>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, color: '#00abe9', textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 4 }}>À retenir</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: '#fff', lineHeight: 1.2 }}>
              Fabrication en 10 minutes
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Ordonnance — vue téléphone ────────────────────────────────────
function OrdonnanceMobile({ page, pageIndex, total, ordoRevealStep }) {
  // Synchronisé avec le diffuseur : 0=tableau vide (juste les titres), 1=+sphère, 2=+cylindre+axe, 3=+addition
  const revealStep = ordoRevealStep ?? 0
  const showCard = (i) => i === 0 ? revealStep >= 1 : revealStep >= 2
  const cellVis = (row, col) => col === 0 ? revealStep >= 1 : revealStep >= 2
  const showAdd = revealStep >= 3

  return (
    <div style={{ minHeight: '100dvh', background: 'linear-gradient(160deg, #03112a 0%, #0a2a5c 65%, #0d3b7a 100%)', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{ padding: '20px 20px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={64} height={24} style={{ objectFit: 'contain', opacity: 0.7 }} />
        <div style={{ display: 'flex', gap: 5 }}>
          {Array(total).fill(0).map((_, i) => (
            <div key={i} style={{ height: 4, borderRadius: 2, width: i === pageIndex ? 18 : 4, background: i === pageIndex ? '#00abe9' : 'rgba(255,255,255,0.2)', transition: 'all .4s' }} />
          ))}
        </div>
      </div>

      {/* Titre */}
      <div style={{ padding: '14px 20px 0' }}>
        <div style={{ fontSize: 18, fontWeight: 800, color: '#fff', lineHeight: 1.2 }}>{page.titre}</div>
        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', marginTop: 3 }}>{page.sousTitre}</div>
      </div>

      {/* Contenu */}
      <div style={{ flex: 1, padding: '16px 16px 32px', display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto' }}>

        {/* Phase 1 — 3 cartes empilées */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {ORD_COLS.map((col, i) => (
            <div key={col.key} style={{
              display: 'flex', alignItems: 'center', gap: 14,
              background: `${col.color}0d`, border: `1px solid ${col.color}25`,
              borderLeft: `4px solid ${col.color}`, borderRadius: 14,
              padding: '14px 16px',
              opacity: showCard(i) ? 1 : 0,
              transform: showCard(i) ? 'translateY(0)' : 'translateY(12px)',
              transition: 'all 0.5s cubic-bezier(0.22, 1, 0.36, 1)',
            }}>
              <div style={{ minWidth: 64, flexShrink: 0, fontSize: 10, fontWeight: 800, color: col.color, textTransform: 'uppercase', letterSpacing: 1 }}>
                {col.label}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#fff' }}>{col.desc}</div>
                {col.sub && <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)', marginTop: 2 }}>{col.sub}</div>}
              </div>
            </div>
          ))}
        </div>

        {/* Phase 2 — Table (les titres de colonnes sont toujours visibles, seules les valeurs se dévoilent) */}
        <div style={{ marginTop: 8 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 10 }}>
            Exemple d&apos;ordonnance
          </div>

          <div style={{ borderRadius: 14, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.1)' }}>
            {/* En-têtes */}
            <div style={{ display: 'grid', gridTemplateColumns: '44px repeat(3, 1fr)', background: 'rgba(255,255,255,0.04)' }}>
              <div />
              {ORD_COLS.map(col => (
                <div key={col.key} style={{ padding: '8px 10px', fontSize: 10, fontWeight: 800, color: col.color, textTransform: 'uppercase', letterSpacing: 0.5, borderLeft: '1px solid rgba(255,255,255,0.07)' }}>
                  {col.label}
                </div>
              ))}
            </div>

            {/* OD */}
            <div style={{ display: 'grid', gridTemplateColumns: '44px repeat(3, 1fr)', borderTop: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.02)' }}>
              <div style={{ padding: '12px 10px', fontSize: 12, fontWeight: 800, color: 'rgba(255,255,255,0.45)', display: 'flex', alignItems: 'center' }}>OD</div>
              {ORD_COLS.map((col, ci) => (
                <div key={col.key} style={{
                  padding: '12px 10px', borderLeft: '1px solid rgba(255,255,255,0.07)', display: 'flex', alignItems: 'center',
                  opacity: cellVis(0, ci) ? 1 : 0, transform: cellVis(0, ci) ? 'translateX(0)' : 'translateX(-8px)', transition: 'all 0.35s ease',
                }}>
                  <span style={{ fontSize: 15, fontWeight: 700, color: col.color, fontVariantNumeric: 'tabular-nums' }}>{ORD_EXAMPLE.od[col.key]}</span>
                </div>
              ))}
            </div>

            {/* OG */}
            <div style={{ display: 'grid', gridTemplateColumns: '44px repeat(3, 1fr)', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
              <div style={{ padding: '12px 10px', fontSize: 12, fontWeight: 800, color: 'rgba(255,255,255,0.45)', display: 'flex', alignItems: 'center' }}>OG</div>
              {ORD_COLS.map((col, ci) => (
                <div key={col.key} style={{
                  padding: '12px 10px', borderLeft: '1px solid rgba(255,255,255,0.07)', display: 'flex', alignItems: 'center',
                  opacity: cellVis(1, ci) ? 1 : 0, transform: cellVis(1, ci) ? 'translateX(0)' : 'translateX(-8px)', transition: 'all 0.35s ease',
                }}>
                  <span style={{ fontSize: 15, fontWeight: 700, color: col.color, fontVariantNumeric: 'tabular-nums' }}>{ORD_EXAMPLE.og[col.key]}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Addition */}
          <div style={{
            marginTop: 10, display: 'flex', alignItems: 'center', gap: 12,
            padding: '12px 16px',
            background: 'rgba(74,222,128,0.06)', border: '1px solid rgba(74,222,128,0.2)', borderRadius: 12,
            opacity: showAdd ? 1 : 0, transform: showAdd ? 'translateY(0)' : 'translateY(8px)', transition: 'all 0.4s ease',
          }}>
            <div style={{ fontSize: 10, fontWeight: 800, color: '#4ade80', textTransform: 'uppercase', letterSpacing: 1.5 }}>Addition</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: '#4ade80', fontVariantNumeric: 'tabular-nums' }}>{ORD_EXAMPLE.add}</div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', marginLeft: 4 }}>Correction presbytie</div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Pause atelier — vue téléphone ────────────────────────────────
function LptSanteIntroMobile({ page, pName }) {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [sendError, setSendError] = useState(false)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    setVisible(false)
    const t = setTimeout(() => setVisible(true), 100)
    return () => clearTimeout(t)
  }, [page.id])

  const handleSend = async () => {
    if (!text.trim() || sending) return
    setSending(true)
    setSendError(false)
    try {
      const safeName = (pName || 'Anonyme').replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_À-ɏ-]/g, '') || 'Anonyme'
      const key = `oa__${page.id}__${safeName}`
      const result = await setRoomSharedState(
        { [key]: { name: pName || 'Anonyme', answer: text.trim(), ts: Date.now() } },
        getParticipantSessionCode()
      )
      if (result != null) { setText(''); setSent(true) }
      else { setSendError(true); setTimeout(() => setSendError(false), 4000) }
    } finally { setSending(false) }
  }

  return (
    <div style={{
      minHeight: '100dvh',
      background: 'linear-gradient(160deg, #03112a 0%, #0a2a1a 65%, #0d3b1a 100%)',
      display: 'flex', flexDirection: 'column',
    }}>
      <div style={{ padding: '20px 20px 0', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', flexShrink: 0 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: '#4db85c', textTransform: 'uppercase', letterSpacing: 1.5 }}>LPT Santé</div>
      </div>

      <div style={{
        flex: 1, display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        gap: 24, padding: '24px 24px 32px',
        opacity: visible ? 1 : 0, transform: visible ? 'translateY(0)' : 'translateY(16px)',
        transition: 'all 0.6s cubic-bezier(0.22, 1, 0.36, 1)',
      }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/logo-lpt-sante.png" alt="LPT Santé" width={90} height={90} style={{ objectFit: 'contain', filter: 'drop-shadow(0 0 24px rgba(77,184,92,0.4))' }} />

        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 24, fontWeight: 900, color: '#fff', lineHeight: 1.2, marginBottom: 6 }}>{page.titre}</div>
          <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.4)' }}>LPT Santé · Qu'est-ce que c'est pour vous ?</div>
        </div>

        {sent ? (
          <div style={{
            width: '100%', maxWidth: 420, padding: '20px 24px', borderRadius: 16,
            background: 'rgba(77,184,92,0.12)', border: '1px solid rgba(77,184,92,0.35)',
            textAlign: 'center',
          }}>
            <div style={{ fontSize: 28, marginBottom: 8 }}>✅</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#4db85c' }}>Réponse envoyée !</div>
          </div>
        ) : (
          <div style={{ width: '100%', maxWidth: 420 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#4db85c', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 }}>
              Votre réponse
            </div>
            <textarea
              value={text}
              onChange={e => setText(e.target.value)}
              placeholder="Écrivez votre réponse…"
              rows={3}
              style={{
                width: '100%', boxSizing: 'border-box',
                background: 'rgba(255,255,255,0.07)', border: sendError ? '1.5px solid #ef4444' : '1.5px solid rgba(255,255,255,0.12)',
                borderRadius: 14, padding: '14px 16px', resize: 'none',
                color: '#fff', fontSize: 15, fontFamily: 'inherit', lineHeight: 1.5,
                outline: 'none', marginBottom: 12,
              }}
            />
            <button
              onClick={handleSend}
              disabled={!text.trim() || sending}
              style={{
                width: '100%', padding: '16px 0', borderRadius: 14,
                background: (text.trim() && !sending) ? 'linear-gradient(135deg, #2d7a3a, #4db85c)' : 'rgba(255,255,255,0.07)',
                border: 'none',
                color: (text.trim() && !sending) ? '#fff' : 'rgba(255,255,255,0.25)',
                fontSize: 15, fontWeight: 700, cursor: (text.trim() && !sending) ? 'pointer' : 'default',
                fontFamily: 'inherit',
                boxShadow: (text.trim() && !sending) ? '0 4px 20px rgba(77,184,92,0.3)' : 'none',
                transition: 'all .2s',
              }}
            >{sending ? '…' : sendError ? 'Erreur — réessayer' : 'Envoyer ma réponse'}</button>
          </div>
        )}
      </div>
    </div>
  )
}

function LptSantePecMobile() {
  const [visible, setVisible] = useState(false)
  const [tab, setTab] = useState(0)
  useEffect(() => { const t = setTimeout(() => setVisible(true), 100); return () => clearTimeout(t) }, [])

  const tabs = [
    {
      label: '🔍 Test Suprême', color: '#00abe9',
      steps: [
        { icon: '🏥', text: 'Charger l\'AMO (Sécu)' },
        { icon: '🛡️', text: 'Charger l\'AMC (Mutuelle)' },
        { icon: '📋', text: 'Ajouter l\'ordonnance' },
        { icon: '⚙️', text: 'Générer le devis' },
        { icon: '📤', text: 'Envoyer → réponse immédiate ✅ ou ❌' },
      ],
    },
    {
      label: '🧾 Facturation', color: '#4db85c', sub: '1=1 ou Suprême',
      steps: [
        { icon: '🏥', text: 'Charger AMO + AMC' },
        { icon: '📂', text: 'Ouvrir Facturation' },
        { icon: '⌨️', text: 'Saisir le n° de commande (visible sur le tél. de vente)' },
        { icon: '📡', text: 'LPT Santé envoie la PEC' },
        { icon: '📱', text: 'Valider sur le téléphone de vente' },
      ],
    },
    {
      label: '⚡ TP Partiel', color: '#f59e0b', sub: 'Sans AMC',
      steps: [
        { icon: '🏥', text: 'Charger AMO uniquement (pas d\'AMC)' },
        { icon: '⌨️', text: 'Saisir le n° de commande' },
        { icon: '📡', text: 'LPT Santé envoie à la Sécu' },
        { icon: '💳', text: 'Le client avance la part AMC' },
        { icon: '📱', text: 'Valider sur le téléphone de vente' },
      ],
    },
  ]
  const active = tabs[tab]

  return (
    <div style={{
      minHeight: '100dvh',
      background: 'linear-gradient(160deg, #03112a 0%, #0a2a1a 65%, #0d3b1a 100%)',
      display: 'flex', flexDirection: 'column', padding: '20px 20px 36px',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexShrink: 0 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/logo-lpt-sante.png" alt="LPT Santé" width={32} height={32} style={{ objectFit: 'contain' }} />
        <div style={{ fontSize: 11, fontWeight: 700, color: '#4db85c', textTransform: 'uppercase', letterSpacing: 1.5 }}>Prise en charge</div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 18, flexShrink: 0 }}>
        {tabs.map((t, i) => (
          <button key={i} onClick={() => setTab(i)} style={{
            flex: 1, padding: '7px 4px', borderRadius: 10, fontSize: 10, fontWeight: 800,
            background: i === tab ? `${t.color}20` : 'rgba(255,255,255,0.04)',
            border: `1px solid ${i === tab ? t.color + '60' : 'rgba(255,255,255,0.08)'}`,
            color: i === tab ? t.color : 'rgba(255,255,255,0.3)',
            cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.3s',
          }}>{t.label}</button>
        ))}
      </div>

      {/* Steps */}
      <div style={{
        flex: 1, opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(16px)',
        transition: 'all 0.5s cubic-bezier(0.22, 1, 0.36, 1)',
        display: 'flex', flexDirection: 'column', gap: 10,
      }}>
        {active.sub && (
          <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', marginBottom: 4, fontStyle: 'italic' }}>{active.sub}</div>
        )}
        {active.steps.map((s, i) => (
          <div key={`${tab}-${i}`} style={{
            display: 'flex', alignItems: 'flex-start', gap: 12,
            background: 'rgba(255,255,255,0.04)', border: `1px solid ${active.color}20`,
            borderLeft: `3px solid ${active.color}`,
            borderRadius: 12, padding: '12px 14px',
            opacity: visible ? 1 : 0,
            transform: visible ? 'translateY(0)' : 'translateY(10px)',
            transition: `all 0.45s cubic-bezier(0.22, 1, 0.36, 1) ${0.05 + i * 0.08}s`,
          }}>
            <div style={{
              width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
              background: `${active.color}20`, border: `1px solid ${active.color}40`,
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14,
            }}>{s.icon}</div>
            <div style={{ paddingTop: 4 }}>
              <div style={{ fontSize: 10, fontWeight: 800, color: active.color, marginBottom: 2 }}>Étape {i + 1}</div>
              <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.75)', lineHeight: 1.5 }}>{s.text}</div>
            </div>
          </div>
        ))}

        {tab === 2 && (
          <div style={{
            marginTop: 4, background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)',
            borderRadius: 10, padding: '10px 14px',
            fontSize: 11, color: '#f59e0b', fontWeight: 600, lineHeight: 1.6,
          }}>
            💡 Même manipulation que la facturation, mais sans charger la mutuelle. LPT Santé gère uniquement la part Sécurité Sociale.
          </div>
        )}
      </div>
    </div>
  )
}

function LptSanteExplicationMobile() {
  const [visible, setVisible] = useState(false)
  useEffect(() => { const t = setTimeout(() => setVisible(true), 100); return () => clearTimeout(t) }, [])

  const steps = [
    { icon: '🏪', color: '#00abe9', title: 'Le magasin crée des PEC', desc: 'Chaque vendeur enregistre les prises en charge dans LPT Santé tout au long de la journée.' },
    { icon: '⚡', color: '#4db85c', title: '5 min par prise en charge', desc: 'LPT Santé traite une PEC en 5 min. Chez les autres opticiens, il faut 30 min ou plus.' },
    { icon: '📡', color: '#a78bfa', title: 'Télétransmission chaque soir', desc: 'Chaque soir, LPT Santé envoie toutes les PEC à la Sécurité Sociale et aux mutuelles.' },
    { icon: '💰', color: '#f5c842', title: 'On est remboursés', desc: 'SS et mutuelles paient directement Lunettes Pour Tous — le client ne paie que son reste à charge.' },
  ]

  return (
    <div style={{
      minHeight: '100dvh',
      background: 'linear-gradient(160deg, #03112a 0%, #0a2a1a 65%, #0d3b1a 100%)',
      display: 'flex', flexDirection: 'column', padding: '20px 20px 36px',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, flexShrink: 0 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/logo-lpt-sante.png" alt="LPT Santé" width={36} height={36} style={{ objectFit: 'contain' }} />
        <div style={{ fontSize: 11, fontWeight: 700, color: '#4db85c', textTransform: 'uppercase', letterSpacing: 1.5 }}>LPT Santé</div>
      </div>

      <div style={{
        opacity: visible ? 1 : 0, transform: visible ? 'translateY(0)' : 'translateY(16px)',
        transition: 'all 0.6s cubic-bezier(0.22, 1, 0.36, 1)',
        display: 'flex', flexDirection: 'column', gap: 14,
      }}>
        <div style={{ fontSize: 22, fontWeight: 900, color: '#fff', lineHeight: 1.25, marginBottom: 6 }}>Comment ça marche ?</div>
        <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.4)', marginBottom: 8, lineHeight: 1.6 }}>
          LPT Santé est notre logiciel de tiers payant. Il nous permet de faire des lunettes <em style={{ color: 'rgba(255,255,255,0.65)' }}>plus vite que tout le monde</em>.
        </div>

        {steps.map((s, i) => (
          <div key={i} style={{
            background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
            borderLeft: `3px solid ${s.color}`, borderRadius: 14, padding: '14px 16px',
            display: 'flex', alignItems: 'flex-start', gap: 14,
            opacity: visible ? 1 : 0,
            transform: visible ? 'translateY(0)' : 'translateY(12px)',
            transition: `all 0.5s cubic-bezier(0.22, 1, 0.36, 1) ${0.1 + i * 0.1}s`,
          }}>
            <span style={{ fontSize: 24, flexShrink: 0 }}>{s.icon}</span>
            <div>
              <div style={{ fontSize: 14, fontWeight: 800, color: s.color, marginBottom: 4 }}>{s.title}</div>
              <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.55)', lineHeight: 1.55 }}>{s.desc}</div>
            </div>
          </div>
        ))}

        <div style={{
          marginTop: 8, background: 'rgba(77,184,92,0.08)', border: '1px solid rgba(77,184,92,0.2)',
          borderRadius: 12, padding: '12px 16px', textAlign: 'center',
          fontSize: 12, color: '#4db85c', fontWeight: 600,
        }}>
          Regardez l'animation sur le grand écran 📺
        </div>
      </div>
    </div>
  )
}

function MontageInfoMobile({ page }) {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    setVisible(false)
    const t = setTimeout(() => setVisible(true), 100)
    return () => clearTimeout(t)
  }, [page.id])

  return (
    <div style={{
      minHeight: '100dvh',
      background: 'linear-gradient(160deg, #03112a 0%, #001a3d 100%)',
      display: 'flex', flexDirection: 'column', padding: '20px 20px 36px',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', marginBottom: 20, flexShrink: 0 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: '#f59e0b', textTransform: 'uppercase', letterSpacing: 1.5 }}>Le montage</div>
      </div>

      <div style={{
        opacity: visible ? 1 : 0, transform: visible ? 'translateY(0)' : 'translateY(16px)',
        transition: 'all 0.6s cubic-bezier(0.22, 1, 0.36, 1)',
        display: 'flex', flexDirection: 'column', gap: 14,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
          {page.icon && <span style={{ fontSize: 26 }}>{page.icon}</span>}
          <div style={{ fontSize: 20, fontWeight: 900, color: '#fff', lineHeight: 1.25 }}>{page.titre}</div>
        </div>

        {(page.blocks || []).map((b, i) => (
          <div key={i} style={{
            background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
            borderLeft: '3px solid #f59e0b', borderRadius: 14, padding: '14px 16px',
            display: 'flex', alignItems: 'flex-start', gap: 14,
          }}>
            <span style={{ fontSize: 22, flexShrink: 0 }}>{b.icon}</span>
            <div>
              <div style={{ fontSize: 14, fontWeight: 800, color: '#fff', marginBottom: 4 }}>{b.title}</div>
              <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.55)', lineHeight: 1.55 }}>{b.desc}</div>
            </div>
          </div>
        ))}

        {page.footer && (
          page.footerStrong ? (
            <div style={{ marginTop: 6, textAlign: 'center', background: 'linear-gradient(135deg, rgba(245,158,11,0.16), rgba(245,158,11,0.06))', border: '1.5px solid rgba(245,158,11,0.45)', borderRadius: 14, padding: '18px 16px', fontSize: 17, color: '#fff', fontWeight: 800, lineHeight: 1.4 }}>
              {page.footer}
            </div>
          ) : (
            <div style={{ marginTop: 4, background: 'rgba(0,137,186,0.08)', border: '1px solid rgba(0,137,186,0.25)', borderRadius: 12, padding: '12px 16px', fontSize: 12, color: '#00abe9', fontWeight: 700, lineHeight: 1.5 }}>
              {page.footer}
            </div>
          )
        )}
      </div>
    </div>
  )
}

function PauseMobile({ page, pageIndex, total, pName }) {
  const [visible, setVisible] = useState(false)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [sendError, setSendError] = useState(false)

  useEffect(() => {
    setVisible(false)
    setText('')
    setSent(false)
    setSendError(false)
    const t = setTimeout(() => setVisible(true), 100)
    return () => clearTimeout(t)
  }, [page.id])

  const handleSend = async () => {
    if (!text.trim() || sending) return
    setSending(true)
    setSendError(false)
    try {
      const safeName = (pName || 'Anonyme').replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_À-ɏ-]/g, '') || 'Anonyme'
      const key = `oa__${page.id}__${safeName}`
      const result = await setRoomSharedState(
        { [key]: { name: pName || 'Anonyme', answer: text.trim(), ts: Date.now() } },
        getParticipantSessionCode()
      )
      if (result != null) {
        setText('')
        setSent(true)
        setTimeout(() => setSent(false), 2500)
      } else {
        setSendError(true)
        setTimeout(() => setSendError(false), 4000)
      }
    } finally {
      setSending(false)
    }
  }

  return (
    <div style={{
      minHeight: '100dvh',
      background: 'linear-gradient(160deg, #03112a 0%, #0a2a5c 65%, #0d3b7a 100%)',
      display: 'flex', flexDirection: 'column',
    }}>
      {/* Header */}
      <div style={{ padding: '20px 20px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={64} height={24} style={{ objectFit: 'contain', opacity: 0.7 }} />
        <div style={{ display: 'flex', gap: 5 }}>
          {Array(total).fill(0).map((_, i) => (
            <div key={i} style={{ height: 4, borderRadius: 2, width: i === pageIndex ? 18 : 4, background: i === pageIndex ? '#00abe9' : 'rgba(255,255,255,0.2)', transition: 'all .4s' }} />
          ))}
        </div>
      </div>

      {/* Centre */}
      <div style={{
        flex: 1, display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        gap: 24, padding: '32px 16px 24px',
        opacity: visible ? 1 : 0, transform: visible ? 'translateY(0)' : 'translateY(16px)',
        transition: 'all 0.6s cubic-bezier(0.22, 1, 0.36, 1)',
      }}>
        {page.icon && (
          <div style={{
            width: 80, height: 80, borderRadius: '50%',
            background: 'rgba(0,171,233,0.1)', border: '2px solid rgba(0,171,233,0.25)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 0 40px rgba(0,171,233,0.15)',
          }}>
            <span style={{ fontSize: 38, lineHeight: 1 }}>{page.icon}</span>
          </div>
        )}

        <div style={{ textAlign: 'center', width: '100%', maxWidth: 340 }}>
          <div style={{
            fontSize: (page.titre || '').length > 28 ? 19 : 22, fontWeight: 900, color: '#fff',
            lineHeight: 1.3, marginBottom: 8, overflowWrap: 'break-word', wordBreak: 'normal',
          }}>
            {page.titre}
          </div>
          {page.sousTitre && (
            <div style={{ fontSize: 14, color: 'rgba(255,255,255,0.5)', fontWeight: 400, lineHeight: 1.5, overflowWrap: 'break-word' }}>
              {page.sousTitre}
            </div>
          )}
        </div>

        {/* Zone de réponse — masquée sur les pages sans question réelle */}
        {!page.noAnswerBox && (
        <div style={{ width: '100%', maxWidth: 420 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#0089ba', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 }}>
            Votre réponse
          </div>
          <textarea
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder="Écrivez votre réponse…"
            rows={3}
            style={{
              width: '100%', boxSizing: 'border-box',
              background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.15)',
              borderRadius: 14, padding: '14px 16px',
              color: '#fff', fontSize: 15, fontFamily: 'inherit', lineHeight: 1.5,
              resize: 'none', outline: 'none',
            }}
            onFocus={e => { e.target.style.borderColor = 'rgba(0,171,233,0.5)' }}
            onBlur={e => { e.target.style.borderColor = 'rgba(255,255,255,0.15)' }}
          />
          <button
            onClick={handleSend}
            disabled={!text.trim() || sending}
            style={{
              marginTop: 10, width: '100%',
              padding: '14px 20px', borderRadius: 14,
              fontFamily: 'inherit', fontSize: 15, fontWeight: 700,
              cursor: (!text.trim() || sending) ? 'default' : 'pointer',
              transition: 'all .2s',
              background: sent
                ? 'rgba(74,222,128,0.15)'
                : sendError
                  ? 'rgba(239,68,68,0.15)'
                  : (!text.trim() || sending)
                    ? 'rgba(255,255,255,0.07)'
                    : 'linear-gradient(135deg, #0070a0, #0089ba)',
              border: sent ? '1px solid rgba(74,222,128,0.4)' : sendError ? '1px solid rgba(239,68,68,0.4)' : 'none',
              color: sent ? '#4ade80' : sendError ? '#f87171' : (!text.trim() || sending) ? 'rgba(255,255,255,0.3)' : '#fff',
              boxShadow: (!text.trim() || sending || sent || sendError) ? 'none' : '0 4px 16px rgba(0,137,186,0.35)',
            }}
          >
            {sent ? '✓ Envoyée !' : sendError ? '✗ Erreur — réessayez' : sending ? '…' : 'Envoyer'}
          </button>
        </div>
        )}
      </div>
    </div>
  )
}

// ── Troubles intro — vue téléphone ───────────────────────────────
function TroublesIntroMobile({ page, pageIndex, total }) {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    setVisible(false)
    const t = setTimeout(() => setVisible(true), 100)
    return () => clearTimeout(t)
  }, [page.id])

  return (
    <div style={{ minHeight: '100dvh', background: 'linear-gradient(160deg, #03112a 0%, #0a2a5c 65%, #0d3b7a 100%)', display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: '20px 20px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={64} height={24} style={{ objectFit: 'contain', opacity: 0.7 }} />
        <div style={{ display: 'flex', gap: 5 }}>
          {Array(total).fill(0).map((_, i) => (
            <div key={i} style={{ height: 4, borderRadius: 2, width: i === pageIndex ? 18 : 4, background: i === pageIndex ? '#00abe9' : 'rgba(255,255,255,0.2)', transition: 'all .4s' }} />
          ))}
        </div>
      </div>
      <div style={{
        flex: 1, display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        gap: 24, padding: '40px 24px',
        opacity: visible ? 1 : 0, transform: visible ? 'translateY(0)' : 'translateY(16px)',
        transition: 'all 0.6s cubic-bezier(0.22, 1, 0.36, 1)',
      }}>
        <div style={{
          width: 88, height: 88, borderRadius: '50%',
          background: 'rgba(0,171,233,0.1)', border: '2px solid rgba(0,171,233,0.2)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 0 40px rgba(0,171,233,0.15)',
        }}>
          <span style={{ fontSize: 42, lineHeight: 1 }}>{page.icon}</span>
        </div>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#00abe9', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 14 }}>
            Les bases de l&apos;optique
          </div>
          <div style={{ fontSize: 24, fontWeight: 900, color: '#fff', lineHeight: 1.2 }}>
            {page.titre}
          </div>
          <div style={{ fontSize: 14, color: 'rgba(255,255,255,0.4)', marginTop: 12, fontStyle: 'italic' }}>
            {page.sousTitre}
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Troubles list — vue téléphone ────────────────────────────────
function TroublesListMobile({ page, pageIndex, total, moduleLabel }) {
  const [troublesRevealed, setTroublesRevealed] = useState([])

  // Le formateur présente les 4 troubles un par un sur le diffuseur — le
  // téléphone reste en attente pour ne pas distraire, et n'affiche le récap
  // complet (les 4 noms + définitions) qu'une fois tous révélés.
  useEffect(() => {
    setTroublesRevealed([])
    let cancelled = false
    const poll = async () => {
      try {
        const state = await getSharedState()
        if (!cancelled) setTroublesRevealed(state?.troubles_revealed || [])
      } catch { /* ignore */ }
    }
    poll()
    const t = setInterval(poll, 1500)
    return () => { cancelled = true; clearInterval(t) }
  }, [page.id])

  const troubles = page.troubles || []
  const allDone = troubles.length > 0 && troublesRevealed.length >= troubles.length

  return (
    <div style={{
      minHeight: '100dvh',
      background: `linear-gradient(160deg, #03112a 0%, #0a2a5c 65%, #0d3b7a 100%)`,
      display: 'flex', flexDirection: 'column',
      padding: '0 0 24px', overflow: 'hidden',
    }}>
      <style>{`@keyframes fadeInUp { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:none; } }`}</style>
      {/* Header */}
      <div style={{ padding: '20px 20px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={64} height={24} style={{ objectFit: 'contain', opacity: 0.7 }} />
        <div style={{ display: 'flex', gap: 5 }}>
          {Array(total).fill(0).map((_, i) => (
            <div key={i} style={{
              height: 4, borderRadius: 2,
              width: i === pageIndex ? 18 : 4,
              background: i === pageIndex ? '#00abe9' : 'rgba(255,255,255,0.2)',
              transition: 'all .4s ease',
            }} />
          ))}
        </div>
      </div>

      {/* Titre */}
      <div style={{ padding: '20px 20px 0' }}>
        <div style={{
          display: 'inline-block',
          background: 'rgba(0,171,233,0.1)', border: '1px solid rgba(0,171,233,0.25)',
          borderRadius: 20, padding: '3px 12px',
          fontSize: 10, fontWeight: 700, color: '#00abe9',
          textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10,
        }}>{moduleLabel || 'Les bases de l\'optique'}</div>
        <div style={{ fontSize: 20, fontWeight: 800, color: '#fff', lineHeight: 1.2 }}>{page.titre}</div>
        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)', marginTop: 4 }}>{page.sousTitre}</div>
      </div>

      {!allDone ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 32px', textAlign: 'center' }}>
          <div style={{ fontSize: 40, marginBottom: 16 }}>👁️</div>
          <div style={{ fontSize: 15, fontWeight: 600, color: 'rgba(255,255,255,0.55)', lineHeight: 1.5 }}>
            Regardez l&apos;écran, le formateur vous présente les troubles visuels un par un…
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '20px 16px 0', flex: 1 }}>
          {troubles.map((t, i) => (
            <div key={i} style={{
              display: 'flex', alignItems: 'flex-start', gap: 14,
              background: `${t.color}09`,
              border: `1px solid ${t.color}28`,
              borderLeft: `4px solid ${t.color}`,
              borderRadius: 14, padding: '16px 18px',
              animation: 'fadeInUp 0.5s ease both',
              animationDelay: `${i * 0.12}s`,
            }}>
              <span style={{ fontSize: 10, fontWeight: 800, color: t.color, letterSpacing: 1, opacity: 0.7, paddingTop: 3, minWidth: 20 }}>
                {t.num}
              </span>
              <div>
                <div style={{ fontSize: 18, fontWeight: 800, color: '#fff', letterSpacing: -0.3, marginBottom: 4 }}>
                  {t.nom}
                </div>
                <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.55)', lineHeight: 1.5, fontWeight: 400 }}>
                  {t.def}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Saisie interactive — vue téléphone (style app LPT) ────────────
const APP_GOLD = '#c8a52a'
const APP_BG   = '#eae7f0'
const APP_DARK = '#2a2840'

// ── WheelPicker (roulette tactile) — utilisé par QuizPowerSelector ──
// circular=true : le tableau boucle sur lui-même (0° ↔ 180°)
function WheelPicker({ values, selectedIdx, onChange, showResult, isCorrect, correctLabel, circular = false }) {
  const ITEM_H = 38
  const H = ITEM_H * 3
  const CENTER = ITEM_H

  // Pour le mode circulaire, on préfixe/suffixe quelques items pour que
  // le défilement au-delà des bords affiche les valeurs enroulées
  const PAD = circular ? 3 : 0
  const padded = circular
    ? [...values.slice(-PAD), ...values, ...values.slice(0, PAD)]
    : values
  const paddedSelected = selectedIdx + PAD

  const [offset, setOffset] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const containerRef = useRef(null)
  const offsetRef = useRef(0)
  const dragRef = useRef({ active: false, startY: 0, lastY: 0, lastT: 0, vel: 0 })

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const onStart = (e) => {
      const y = e.touches ? e.touches[0].clientY : e.clientY
      dragRef.current = { active: true, startY: y, lastY: y, lastT: Date.now(), vel: 0 }
      setIsDragging(true)
    }

    const onMove = (e) => {
      if (!dragRef.current.active) return
      if (e.cancelable) e.preventDefault()
      const y = e.touches ? e.touches[0].clientY : e.clientY
      const now = Date.now()
      const dt = now - dragRef.current.lastT
      if (dt > 0) dragRef.current.vel = (y - dragRef.current.lastY) / dt
      dragRef.current.lastY = y
      dragRef.current.lastT = now
      offsetRef.current = y - dragRef.current.startY
      setOffset(offsetRef.current)
    }

    const onEnd = () => {
      if (!dragRef.current.active) return
      dragRef.current.active = false
      setIsDragging(false)

      const momentum = dragRef.current.vel * 90
      const total = offsetRef.current + momentum
      const delta = -Math.round(total / ITEM_H)

      let newIdx
      if (circular) {
        newIdx = ((selectedIdx + delta) % values.length + values.length) % values.length
      } else {
        newIdx = Math.max(0, Math.min(values.length - 1, selectedIdx + delta))
      }

      // Chemin le plus court pour l'animation (évite le saut visuel)
      let diff = selectedIdx - newIdx
      if (circular) {
        if (diff >  values.length / 2) diff -= values.length
        if (diff < -values.length / 2) diff += values.length
      }
      offsetRef.current = diff * ITEM_H
      setOffset(diff * ITEM_H)

      onChange(newIdx)
      requestAnimationFrame(() => { offsetRef.current = 0; setOffset(0) })
    }

    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove',  onMove,  { passive: false })
    el.addEventListener('touchend',   onEnd)
    el.addEventListener('mousedown',  onStart)
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup',   onEnd)

    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove',  onMove)
      el.removeEventListener('touchend',   onEnd)
      el.removeEventListener('mousedown',  onStart)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup',   onEnd)
    }
  }, [selectedIdx, onChange, values.length, circular])

  const translateY = CENTER - paddedSelected * ITEM_H + offset
  const bandBg     = showResult ? (isCorrect ? 'rgba(34,197,94,0.18)' : 'rgba(239,68,68,0.15)') : 'rgba(200,165,42,0.13)'
  const bandBorder = showResult ? (isCorrect ? '#22c55e' : '#ef4444') : 'rgba(200,165,42,0.45)'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
      <div ref={containerRef} style={{ width: '100%', height: H, overflow: 'hidden', position: 'relative', cursor: 'grab', userSelect: 'none', touchAction: 'none' }}>
        {/* Bande centrale */}
        <div style={{
          position: 'absolute', top: CENTER, left: 0, right: 0, height: ITEM_H,
          background: bandBg, borderTop: `1.5px solid ${bandBorder}`, borderBottom: `1.5px solid ${bandBorder}`,
          zIndex: 1, pointerEvents: 'none',
        }} />

        {/* Items (padded pour le circulaire) */}
        <div style={{
          transform: `translateY(${translateY}px)`,
          transition: isDragging ? 'none' : 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
          willChange: 'transform',
        }}>
          {padded.map((item, i) => {
            const dist = Math.abs(i - paddedSelected)
            return (
              <div key={i} style={{
                height: ITEM_H, display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: dist === 0 ? 15 : 11,
                fontWeight: dist === 0 ? 700 : 400,
                color: dist === 0 ? APP_DARK : '#bbb',
                fontVariantNumeric: 'tabular-nums',
                pointerEvents: 'none',
                transition: 'font-size 0.15s, color 0.15s',
              }}>
                {item.label}
              </div>
            )
          })}
        </div>

        {/* Fondu haut */}
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: CENTER, background: 'linear-gradient(to bottom, rgba(255,255,255,0.97) 0%, rgba(255,255,255,0.2) 100%)', pointerEvents: 'none', zIndex: 2 }} />
        {/* Fondu bas */}
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: CENTER, background: 'linear-gradient(to top, rgba(255,255,255,0.97) 0%, rgba(255,255,255,0.2) 100%)', pointerEvents: 'none', zIndex: 2 }} />
      </div>

      {/* Bonne réponse si incorrect */}
      {showResult && !isCorrect && (
        <div style={{ fontSize: 10, color: '#ef4444', fontWeight: 700, textAlign: 'center' }}>
          ✓ {correctLabel}
        </div>
      )}
    </div>
  )
}

// ── Formatage valeurs saisie interactive / ordonnance (dioptrie, add, degrés) ──
const fmtDiop = (v) => {
  const a = Math.abs(v).toFixed(2).replace('.', ',')
  return v > 0.001 ? `+${a}` : v < -0.001 ? `−${a}` : '0,00'
}
const fmtAdd  = (v) => (v > 0.001 ? `+${v.toFixed(2).replace('.', ',')}` : '0,00')
const fmtAxe  = (v) => `${Math.round(v)}°`

// ── Pavé numérique générique (dioptrie signée, addition positive, ou degrés) ──
// Saisie 100% manuelle pour les dioptries : le formé tape lui-même chiffres,
// virgule et signe (comme sur une vraie ordonnance) — rien n'est inséré
// automatiquement à sa place. S'il ne met pas de signe, la valeur est positive.
function ValueNumpad({ title, mode, currentValue, max, onConfirm, onClose }) {
  const isDeg = mode === 'degrees'
  const isSigned = mode === 'diopter-signed'

  const [degDigits, setDegDigits] = useState(() => String(Math.max(0, Math.round(currentValue))))

  const initRaw = () => {
    if (!currentValue) return ''
    const abs = Math.abs(currentValue)
    const s = Number.isInteger(abs) ? String(abs) : String(abs).replace('.', ',')
    return (currentValue < 0 ? '-' : '') + s
  }
  const [raw, setRaw] = useState(initRaw)

  const addDegDigit = d => setDegDigits(p => { const s = p === '0' ? d : p + d; return parseInt(s) <= 180 ? s : p })
  const addDigit = d => setRaw(r => r + d)
  const addComma = () => setRaw(r => {
    if (r.includes(',')) return r
    return (r === '' || r === '-') ? `${r}0,` : `${r},`
  })
  const toggleSign = () => setRaw(r => r.startsWith('-') ? r.slice(1) : `-${r}`)
  const delChar = () => {
    if (isDeg) { setDegDigits(p => p.length <= 1 ? '0' : p.slice(0, -1)); return }
    setRaw(r => r.slice(0, -1))
  }
  const confirm = () => {
    if (isDeg) { onConfirm(Math.max(0, Math.min(180, parseInt(degDigits) || 0))); return }
    const parsed = parseFloat(raw.replace(',', '.')) || 0
    onConfirm(isSigned ? Math.max(-max, Math.min(max, parsed)) : Math.max(0, Math.min(max, parsed)))
  }

  const display = isDeg ? `${degDigits}°` : (raw === '' || raw === '-' ? `${raw}0` : raw)

  const keyStyle = (k) => ({
    padding: '15px 8px', borderRadius: 12, fontFamily: 'inherit', cursor: 'pointer', WebkitTapHighlightColor: 'transparent',
    background: k === '✓' ? APP_GOLD : (k === '⌫' || k === '-' || k === ',') ? '#e0dcf0' : '#fff',
    border: '1px solid #ddd9ec',
    color: k === '✓' ? '#fff' : APP_DARK,
    fontSize: k === '✓' || k === '⌫' ? 20 : 22, fontWeight: 700,
  })

  const degreeKeys = ['1','2','3','4','5','6','7','8','9','⌫','0','✓']
  const diopterKeys = isSigned
    ? ['1','2','3','4','5','6','7','8','9','-','0',',','⌫','✓']
    : ['1','2','3','4','5','6','7','8','9','0',',','⌫','✓']

  const handleKey = (k) => {
    if (k === '⌫') return delChar()
    if (k === '✓') return confirm()
    if (k === '-') return toggleSign()
    if (k === ',') return addComma()
    return isDeg ? addDegDigit(k) : addDigit(k)
  }

  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 99 }} />
      <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 100, background: APP_BG, borderRadius: '20px 20px 0 0', padding: '18px 18px 40px', boxShadow: '0 -8px 40px rgba(0,0,0,0.25)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: '#555' }}>{title}</span>
          <button onPointerDown={onClose} style={{ background: 'transparent', border: 'none', fontSize: 22, cursor: 'pointer', color: '#888', padding: '10px', margin: '-10px', minWidth: 44, minHeight: 44, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
        </div>
        <div style={{ marginBottom: 14, background: '#fff', borderRadius: 12, padding: '12px 20px', fontSize: 30, fontWeight: 800, color: APP_DARK, textAlign: 'center', border: `2px solid ${APP_GOLD}`, fontVariantNumeric: 'tabular-nums' }}>
          {display}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          {(isDeg ? degreeKeys : diopterKeys).map((k, i) => (
            <button key={`${k}-${i}`} onPointerDown={() => handleKey(k)} style={keyStyle(k)}>{k}</button>
          ))}
        </div>
      </div>
    </>
  )
}

// ── Case de valeur tappable (remplace le WheelPicker pour la saisie interactive) ──
function ValueBox({ value, mode, locked, isCorrect, showResult, correctLabel, onClick }) {
  const label = mode === 'degrees' ? fmtAxe(value) : mode === 'diopter-positive' ? fmtAdd(value) : fmtDiop(value)
  const bg     = showResult ? (isCorrect ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.1)') : '#fff'
  const border = showResult ? (isCorrect ? '#22c55e' : '#ef4444') : `${APP_GOLD}88`
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <button
        onPointerDown={locked ? undefined : onClick}
        disabled={locked}
        style={{
          width: '100%', minHeight: 56, padding: '14px 8px', borderRadius: 14,
          background: bg, border: `2px solid ${border}`,
          fontSize: 19, fontWeight: 800, color: APP_DARK,
          fontFamily: 'inherit', cursor: locked ? 'default' : 'pointer',
          fontVariantNumeric: 'tabular-nums', WebkitTapHighlightColor: 'transparent',
        }}
      >{label}</button>
      {showResult && !isCorrect && (
        <div style={{ fontSize: 11, color: '#ef4444', fontWeight: 700, textAlign: 'center' }}>✓ {correctLabel}</div>
      )}
    </div>
  )
}

const SAISIE_WRONG_MSG = "Ton client ne verra rien avec les corrections que tu as entrées !"

function SaisieInteractiveMobile({ page, pageIndex, total, pName, moduleId }) {
  // Valeurs brutes (dioptries/degrés) — plus d'indices dans un tableau de
  // molette : la saisie se fait maintenant au clavier numérique (cf. ValueNumpad).
  const initVals = () => ({
    od: { sph: 0, cyl: 0, axe: 0, add: 0 },
    og: { sph: 0, cyl: 0, axe: 0, add: 0 },
  })

  const [stage, setStage] = useState('r1-entry')
  const round = (stage === 'r2-entry' || stage === 'r2-correction' || stage === 'done') ? 2 : 1
  const caseIndexes = (SAISIE_ROUNDS.find(r => r.round === round) || SAISIE_ROUNDS[0]).caseIndexes

  const [localCaseIdx, setLocalCaseIdx] = useState(0)
  const [vals, setVals] = useState(initVals)
  const [showResult, setShowResult] = useState(false)
  const [results, setResults] = useState(null)
  const [activeField, setActiveField] = useState(null) // null | { eye:'od'|'og', field:'sph'|'cyl'|'axe'|'add' }
  const [roundTally, setRoundTally] = useState({ correct: 0, total: 0 })
  // Détail de chaque cas du round (valeurs tapées + champs faux), envoyé avec
  // le score pour que le formateur voie l'erreur et pas seulement le compte (24/11).
  const [roundCases, setRoundCases] = useState([])
  const [roundDone, setRoundDone] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  // Le bouton "✓" du pavé numérique se trouve pile à l'endroit où apparaît
  // le bouton "VÉRIFIER" une fois le pavé refermé — un tap un peu long sur
  // le "✓" du pavé pouvait donc valider par erreur. On ignore les taps sur
  // "VÉRIFIER" juste après la fermeture du pavé.
  const numpadClosedAtRef = useRef(0)

  // Poll l'étape globale pilotée par le formateur (round + correction en cours)
  useEffect(() => {
    let cancelled = false
    const poll = async () => {
      try {
        const state = await getRoomSharedState(getParticipantSessionCode())
        if (!cancelled) setStage(state?.saisie_stage || 'r1-entry')
      } catch { /* best-effort */ }
    }
    poll()
    const t = setInterval(poll, 2000)
    return () => { cancelled = true; clearInterval(t) }
  }, [])

  // Nouveau round → on repart de zéro sur les 3 nouveaux cas
  useEffect(() => {
    setLocalCaseIdx(0)
    setVals(initVals())
    setShowResult(false)
    setResults(null)
    setRoundTally({ correct: 0, total: 0 })
    setRoundCases([])
    setRoundDone(false)
  }, [round]) // eslint-disable-line react-hooks/exhaustive-deps

  const ex = SAISIE_EXERCISES[caseIndexes[localCaseIdx]]
  const isLastCase = localCaseIdx === caseIndexes.length - 1

  const setEye = (eye, field, val) => {
    if (showResult) return // verrouillé après vérification, aucune modification possible
    setVals(prev => ({ ...prev, [eye]: { ...prev[eye], [field]: val } }))
  }

  const openNumpad = (eye, field) => {
    if (showResult) return
    setActiveField({ eye, field })
  }
  const activeValue = !activeField ? 0 : vals[activeField.eye][activeField.field]
  const numpadConfig = !activeField ? null
    : activeField.field === 'add' ? { title: `Addition (Add) — ${activeField.eye === 'od' ? 'Œil droit' : 'Œil gauche'}`, mode: 'diopter-positive', max: 4 }
    : activeField.field === 'axe' ? { title: `Axe — ${activeField.eye === 'od' ? 'Œil droit' : 'Œil gauche'} (0° – 180°)`, mode: 'degrees', max: 180 }
    : { title: `${activeField.field === 'sph' ? 'Sphère' : 'Cylindre'} — ${activeField.eye === 'od' ? 'Œil droit' : 'Œil gauche'}`, mode: 'diopter-signed', max: 8 }

  const near = (a, b) => Math.abs(a - b) < 0.001

  const verify = () => {
    if (Date.now() - numpadClosedAtRef.current < 500) return
    const r = {
      od: {
        sph: near(vals.od.sph, ex.od.sphere),
        cyl: near(vals.od.cyl, ex.od.cylindre),
        axe: Math.round(vals.od.axe) === ex.od.axe,
        // Une addition saisie alors qu'il n'y en a pas sur le cas est une erreur (comparaison à 0)
        add: near(vals.od.add, ex.od.add ?? 0),
      },
      og: {
        sph: near(vals.og.sph, ex.og.sphere),
        cyl: near(vals.og.cyl, ex.og.cylindre),
        axe: Math.round(vals.og.axe) === ex.og.axe,
        add: near(vals.og.add, ex.og.add ?? 0),
      },
    }
    setResults(r)
    setShowResult(true)
  }

  const totalFields = 8 // OD sph/cyl/axe/add + OG sph/cyl/axe/add
  const correctCount = results
    ? [results.od.sph, results.od.cyl, results.od.axe, results.od.add,
       results.og.sph, results.og.cyl, results.og.axe, results.og.add].filter(Boolean).length
    : 0
  const perfect = showResult && correctCount === totalFields

  const handleContinue = async () => {
    if (submitting) return
    // On compte par CAS (juste ou faux), pas par champ
    const newTally = { correct: roundTally.correct + (perfect ? 1 : 0), total: roundTally.total + 1 }
    const faux = ['od', 'og'].flatMap(eye => ['sph', 'cyl', 'axe', 'add'].filter(f => !results[eye][f]).map(f => `${eye}.${f}`))
    const newCases = [...roundCases, { cas: ex.id, ok: perfect, saisie: vals, faux }]
    if (!isLastCase) {
      setRoundTally(newTally)
      setRoundCases(newCases)
      setLocalCaseIdx(i => i + 1)
      setVals(initVals())
      setShowResult(false)
      setResults(null)
      return
    }
    setSubmitting(true)
    try {
      const name = (pName || 'Anonyme').trim()
      await sbUpsert('module_results', {
        collaborateur: name,
        pin: generatePin(name),
        week_date: new Date().toISOString().slice(0, 10),
        module_id: `${moduleId || 'optique'}-saisie-r${round}`,
        score: newTally.correct,
        score_total: newTally.total,
        xp: newTally.correct * 10,
        completed_at: new Date().toISOString(),
        // Salle en cours : l'écran de correction ne compte que les formés de sa salle
        session_code: getParticipantSessionCode() || null,
        details: { cas: newCases },
      }, 'collaborateur,module_id,week_date')
    } catch (e) { console.error('[SaisieInteractive] submit', e) }
    setRoundCases(newCases)
    setRoundTally(newTally)
    setRoundDone(true)
    setSubmitting(false)
  }

  // Une fois la réponse vérifiée, le cas reste verrouillé (aucune modification
  // possible, cf. setEye/setAdd) mais on n'enchaîne plus tout seul sur le cas
  // suivant : le formé doit avoir le temps de lire le message et clique
  // lui-même sur "Cas suivant" quand il est prêt.

  // Labels de la bonne réponse (pour feedback)
  const corrLabel = {
    od: { sph: fmtDiop(ex.od.sphere), cyl: fmtDiop(ex.od.cylindre), axe: fmtAxe(ex.od.axe), add: fmtAdd(ex.od.add ?? 0) },
    og: { sph: fmtDiop(ex.og.sphere), cyl: fmtDiop(ex.og.cylindre), axe: fmtAxe(ex.og.axe), add: fmtAdd(ex.og.add ?? 0) },
  }

  // ── Écran d'attente une fois les 3 cas du round envoyés ──
  if (roundDone) {
    return (
      <div style={{ minHeight: '100dvh', background: APP_BG, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 24px', textAlign: 'center', fontFamily: 'inherit' }}>
        <div style={{ fontSize: 48, marginBottom: 16 }}>✅</div>
        <div style={{ fontSize: 18, fontWeight: 800, color: APP_DARK, marginBottom: 10 }}>Cas envoyés !</div>
        <div style={{ fontSize: 14, color: '#666' }}>En attente des autres formés…</div>
        <div style={{ marginTop: 24, width: 32, height: 32, border: `3px solid ${APP_GOLD}33`, borderTop: `3px solid ${APP_GOLD}`, borderRadius: '50%', animation: 'saisieSpin 1s linear infinite' }} />
        <style>{`@keyframes saisieSpin { to { transform: rotate(360deg); } }`}</style>
      </div>
    )
  }

  return (
    <div style={{ height: '100dvh', overflow: 'hidden', background: APP_BG, display: 'flex', flexDirection: 'column', fontFamily: 'inherit' }}>

      {/* ── Header doré ── */}
      <div style={{ background: APP_GOLD, padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={56} height={20} style={{ objectFit: 'contain', filter: 'brightness(0) invert(1)' }} />
        <span style={{ fontSize: 15, fontWeight: 800, color: '#fff', flex: 1, textAlign: 'center' }}>Ajouter l&apos;ordonnance</span>
        <div style={{ display: 'flex', gap: 4 }}>
          {Array(total).fill(0).map((_, i) => (
            <div key={i} style={{ height: 3, borderRadius: 2, width: i === pageIndex ? 14 : 3, background: i === pageIndex ? '#fff' : 'rgba(255,255,255,0.4)', transition: 'all .4s' }} />
          ))}
        </div>
      </div>

      {/* ── Corps scrollable ── */}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '16px 16px 0' }}>

        {/* Progression des 3 cas du round */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#666', marginBottom: 8 }}>
            Round {round} — Cas {localCaseIdx + 1} / {caseIndexes.length}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {caseIndexes.map((globalI, i) => {
              const isDone   = i < localCaseIdx
              const isActive = i === localCaseIdx
              return (
                <div key={globalI} style={{
                  flex: 1, padding: '10px 4px', borderRadius: 10, textAlign: 'center',
                  border: `2px solid ${isActive ? APP_GOLD : isDone ? '#22c55e' : '#e5e2ef'}`,
                  background: isActive ? APP_GOLD : isDone ? '#f0fdf4' : '#fff',
                  color: isActive ? '#fff' : isDone ? '#16a34a' : '#aaa',
                  fontSize: 12, fontWeight: 700,
                }}>
                  {isDone ? '✓ ' : ''}{SAISIE_EXERCISES[globalI].label}
                </div>
              )
            })}
          </div>
        </div>

        {/* Label Corrections */}
        <div style={{ fontSize: 13, fontWeight: 800, color: APP_DARK, marginBottom: 12 }}>Corrections*</div>

        {/* Tableau OD / OG — même schéma que l'app LPT */}
        <div>

          {/* En-têtes colonnes */}
          <div style={{ display: 'grid', gridTemplateColumns: '72px 1fr 1fr', gap: 8, marginBottom: 8 }}>
            <div />
            <div style={{ textAlign: 'center', fontSize: 12, fontWeight: 600, color: '#666', fontStyle: 'italic' }}>Œil droit</div>
            <div style={{ textAlign: 'center', fontSize: 12, fontWeight: 600, color: '#666', fontStyle: 'italic' }}>Œil gauche</div>
          </div>

          {/* Sphère */}
          <div style={{ display: 'grid', gridTemplateColumns: '72px 1fr 1fr', gap: 10, marginBottom: 14, alignItems: 'center' }}>
            <div style={{ fontSize: 13, fontWeight: 500, color: '#555' }}>Sphère</div>
            <ValueBox value={vals.od.sph} mode="diopter-signed" locked={showResult} isCorrect={results?.od?.sph} showResult={showResult} correctLabel={corrLabel.od.sph} onClick={() => openNumpad('od', 'sph')} />
            <ValueBox value={vals.og.sph} mode="diopter-signed" locked={showResult} isCorrect={results?.og?.sph} showResult={showResult} correctLabel={corrLabel.og.sph} onClick={() => openNumpad('og', 'sph')} />
          </div>

          {/* Cylindre */}
          <div style={{ display: 'grid', gridTemplateColumns: '72px 1fr 1fr', gap: 10, marginBottom: 14, alignItems: 'center' }}>
            <div style={{ fontSize: 13, fontWeight: 500, color: '#555' }}>Cylindre</div>
            <ValueBox value={vals.od.cyl} mode="diopter-signed" locked={showResult} isCorrect={results?.od?.cyl} showResult={showResult} correctLabel={corrLabel.od.cyl} onClick={() => openNumpad('od', 'cyl')} />
            <ValueBox value={vals.og.cyl} mode="diopter-signed" locked={showResult} isCorrect={results?.og?.cyl} showResult={showResult} correctLabel={corrLabel.og.cyl} onClick={() => openNumpad('og', 'cyl')} />
          </div>

          {/* Axe */}
          <div style={{ display: 'grid', gridTemplateColumns: '72px 1fr 1fr', gap: 10, marginBottom: 14, alignItems: 'center' }}>
            <div style={{ fontSize: 13, fontWeight: 500, color: '#555' }}>Axe</div>
            <ValueBox value={vals.od.axe} mode="degrees" locked={showResult} isCorrect={results?.od?.axe} showResult={showResult} correctLabel={corrLabel.od.axe} onClick={() => openNumpad('od', 'axe')} />
            <ValueBox value={vals.og.axe} mode="degrees" locked={showResult} isCorrect={results?.og?.axe} showResult={showResult} correctLabel={corrLabel.og.axe} onClick={() => openNumpad('og', 'axe')} />
          </div>

          {/* Add — chaque œil a sa propre case à remplir, toujours modifiable
              même quand le cas n'en a pas (une valeur saisie à tort compte
              faux) ; pas d'indice sur la présence ou non d'une addition. */}
          <div style={{ display: 'grid', gridTemplateColumns: '72px 1fr 1fr', gap: 10, marginBottom: 16, alignItems: 'center' }}>
            <div style={{ fontSize: 13, fontWeight: 500, color: '#555' }}>Add</div>
            <ValueBox value={vals.od.add} mode="diopter-positive" locked={showResult} isCorrect={results?.od?.add} showResult={showResult} correctLabel={corrLabel.od.add} onClick={() => openNumpad('od', 'add')} />
            <ValueBox value={vals.og.add} mode="diopter-positive" locked={showResult} isCorrect={results?.og?.add} showResult={showResult} correctLabel={corrLabel.og.add} onClick={() => openNumpad('og', 'add')} />
          </div>
        </div>

        {/* Bannière résultat */}
        {showResult && (
          <div style={{
            borderRadius: 14, padding: '14px 18px', marginBottom: 12,
            background: perfect ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.07)',
            border: `1px solid ${perfect ? 'rgba(34,197,94,0.4)' : 'rgba(239,68,68,0.3)'}`,
            display: 'flex', alignItems: 'center', gap: 14,
          }}>
            <span style={{ fontSize: 28 }}>{perfect ? '🎉' : '😬'}</span>
            <div>
              <div style={{ fontSize: 15, fontWeight: 800, color: perfect ? '#16a34a' : '#dc2626' }}>
                {perfect ? "C'est juste !" : "Pas tout à fait !"}
              </div>
              <div style={{ fontSize: 12, color: '#555' }}>
                {perfect ? 'Toutes les corrections sont correctes.' : SAISIE_WRONG_MSG}
              </div>
            </div>
          </div>
        )}
        <div style={{ height: 12 }} />
      </div>

      {/* ── Bouton bas — bien séparé de la grille/du pavé numérique (au-dessus,
          en position fixe) pour qu'un tap sur "✓" du pavé ne valide pas par erreur ── */}
      <div style={{ padding: '40px 14px 36px', background: APP_BG, flexShrink: 0 }}>
        {!showResult ? (
          <button onPointerDown={verify} style={{
            width: '100%', padding: '16px', borderRadius: 12,
            background: APP_DARK, border: 'none', color: '#fff',
            fontSize: 14, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit',
            letterSpacing: 0.5, WebkitTapHighlightColor: 'transparent',
          }}>VÉRIFIER</button>
        ) : (
          <button onPointerDown={handleContinue} disabled={submitting} style={{
            width: '100%', padding: '16px', borderRadius: 12,
            background: perfect ? APP_GOLD : '#6b5fa6', border: 'none', color: '#fff',
            fontSize: 14, fontWeight: 800, fontFamily: 'inherit',
            letterSpacing: 0.5, cursor: submitting ? 'default' : 'pointer',
            opacity: submitting ? 0.7 : 1, WebkitTapHighlightColor: 'transparent',
          }}>
            {submitting ? 'Envoi…' : isLastCase ? "✓ Envoyer mes résultats" : 'Cas suivant →'}
          </button>
        )}
      </div>

      {/* Pavé numérique — saisie manuelle du champ actif */}
      {activeField && numpadConfig && (
        <ValueNumpad
          title={numpadConfig.title}
          mode={numpadConfig.mode}
          max={numpadConfig.max}
          currentValue={activeValue}
          onConfirm={v => {
            setEye(activeField.eye, activeField.field, v)
            setActiveField(null)
            numpadClosedAtRef.current = Date.now()
          }}
          onClose={() => { setActiveField(null); numpadClosedAtRef.current = Date.now() }}
        />
      )}
    </div>
  )
}

function EntreprisePageMobile({ page, pageIndex, total }) {
  const [entered, setEntered] = useState(false)
  useEffect(() => { setEntered(false); const t = setTimeout(() => setEntered(true), 80); return () => clearTimeout(t) }, [page.id])
  const accent = page.color || '#00abe9'

  const Header = () => (
    <div style={{ padding: '16px 20px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={56} height={22} style={{ objectFit: 'contain', opacity: 0.7 }} />
      <div style={{ display: 'flex', gap: 5 }}>
        {Array(total).fill(0).map((_, i) => (
          <div key={i} style={{ height: 4, borderRadius: 2, width: i === pageIndex ? 16 : 4, background: i === pageIndex ? accent : 'rgba(255,255,255,0.2)', transition: 'all .3s' }} />
        ))}
      </div>
    </div>
  )

  const base = {
    minHeight: '100dvh',
    background: `linear-gradient(160deg, #03112a 0%, #0a2a5c 65%, ${accent}15 100%)`,
    display: 'flex', flexDirection: 'column',
    opacity: entered ? 1 : 0, transition: 'opacity .4s ease',
  }

  // Timeline
  if (page.type === 'timeline') return (
    <div style={base}>
      <Header />
      <div style={{ padding: '16px 20px 32px', flex: 1 }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: '#fff', marginBottom: 4 }}>{page.titre}</div>
        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', marginBottom: 20 }}>{page.sousTitre}</div>
        <div style={{ position: 'relative', paddingLeft: 20 }}>
          <div style={{ position: 'absolute', left: 7, top: 0, bottom: 0, width: 2, background: 'rgba(0,171,233,0.3)' }} />
          {(page.timeline || []).map((item, i) => (
            <div key={i} style={{ display: 'flex', gap: 14, marginBottom: 18, position: 'relative' }}>
              <div style={{ width: 14, height: 14, borderRadius: '50%', background: i === page.timeline.length - 1 ? '#00abe9' : 'rgba(0,171,233,0.4)', border: '2px solid #00abe9', flexShrink: 0, marginTop: 3 }} />
              <div style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, padding: '10px 14px', flex: 1 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#00abe9', marginBottom: 2 }}>{item.year}</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#fff', marginBottom: 2 }}>{item.label}</div>
                <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)' }}>{item.detail}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )

  // Piliers (3 cards)
  if (page.type === 'piliers') return (
    <div style={base}>
      <Header />
      <div style={{ padding: '16px 20px 32px', flex: 1 }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: '#fff', marginBottom: 4 }}>{page.titre}</div>
        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', marginBottom: 20 }}>{page.sousTitre}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {(page.points || []).map((p, i) => (
            <div key={i} style={{ background: `${accent}12`, border: `1px solid ${accent}35`, borderRadius: 16, padding: '20px', display: 'flex', alignItems: 'flex-start', gap: 14 }}>
              <span style={{ fontSize: 32 }}>{p.emoji}</span>
              <div>
                <div style={{ fontSize: 15, fontWeight: 800, color: '#fff', marginBottom: 4 }}>{p.titre}</div>
                <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.5)', lineHeight: 1.5 }}>{p.texte}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )

  // Steps
  if (page.type === 'steps') return (
    <div style={base}>
      <Header />
      <div style={{ padding: '16px 20px 32px', flex: 1 }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: '#fff', marginBottom: 4 }}>{page.titre}</div>
        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', marginBottom: 20 }}>{page.sousTitre}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {(page.steps || []).map((s, i) => (
            <div key={i} style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.2)', borderRadius: 12, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#f59e0b', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, color: '#fff', flexShrink: 0 }}>{s.num}</div>
              <span style={{ fontSize: 18 }}>{s.emoji}</span>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#fff' }}>{s.titre}</div>
                <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)' }}>{s.texte}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )

  // Cases (❌/✅)
  if (page.type === 'cases') return (
    <div style={base}>
      <Header />
      <div style={{ padding: '16px 20px 32px', flex: 1 }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: '#fff', marginBottom: 4 }}>{page.titre}</div>
        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', marginBottom: 20 }}>{page.sousTitre}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {(page.cases || []).map((c, i) => (
            <div key={i} style={{ background: 'rgba(219,39,119,0.06)', border: '1px solid rgba(219,39,119,0.2)', borderRadius: 16, padding: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                <span style={{ fontSize: 24 }}>{c.emoji}</span>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: '#fff' }}>{c.prenom}</div>
                  <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)' }}>{c.age} · {c.contexte}</div>
                </div>
              </div>
              <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 8, padding: '8px 12px', marginBottom: 8, fontSize: 12, color: '#f87171' }}>❌ {c.sans}</div>
              <div style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.2)', borderRadius: 8, padding: '8px 12px', fontSize: 12, color: '#4ade80' }}>✅ {c.avec}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )

  // Visages
  if (page.type === 'visages') return (
    <div style={base}>
      <Header />
      <div style={{ padding: '16px 20px 32px', flex: 1 }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: '#fff', marginBottom: 4 }}>{page.titre}</div>
        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', marginBottom: 20 }}>{page.sousTitre}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {(page.profils || []).map((p, i) => (
            <div key={i} style={{ background: 'rgba(8,145,178,0.07)', border: '1px solid rgba(8,145,178,0.2)', borderRadius: 12, padding: '14px', display: 'flex', alignItems: 'flex-start', gap: 12 }}>
              <div style={{ width: 40, height: 40, borderRadius: 10, background: 'rgba(8,145,178,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}>{p.emoji}</div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#fff', marginBottom: 4 }}>{p.metier}</div>
                <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.45)', lineHeight: 1.4 }}>{p.message}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )

  // Croissance
  if (page.type === 'croissance') return (
    <div style={base}>
      <Header />
      <div style={{ padding: '16px 20px 32px', flex: 1 }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: '#fff', marginBottom: 4 }}>{page.titre}</div>
        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', marginBottom: 20 }}>{page.sousTitre}</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 20 }}>
          {(page.stats || []).map((s, i) => (
            <div key={i} style={{ background: 'rgba(22,163,74,0.08)', border: '1px solid rgba(22,163,74,0.25)', borderRadius: 14, padding: '16px 12px', textAlign: 'center' }}>
              <div style={{ fontSize: 28, fontWeight: 900, color: '#4ade80', lineHeight: 1, marginBottom: 4 }}>{s.value}</div>
              <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)' }}>{s.label}</div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {(page.points || []).map((p, i) => (
            <div key={i} style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 10, padding: '12px 14px', display: 'flex', gap: 10, alignItems: 'center' }}>
              <span style={{ fontSize: 18 }}>{p.emoji}</span>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#fff' }}>{p.titre}</div>
                <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)' }}>{p.texte}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )

  // Mission
  if (page.type === 'mission') return (
    <div style={base}>
      <Header />
      <div style={{ padding: '16px 20px 32px', flex: 1, display: 'flex', flexDirection: 'column' }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: '#fff', marginBottom: 4 }}>{page.titre}</div>
        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', marginBottom: 20 }}>{page.sousTitre}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 24 }}>
          {(page.temoignages || []).map((t, i) => (
            <div key={i} style={{ background: 'rgba(0,171,233,0.08)', border: '1px solid rgba(0,171,233,0.25)', borderRadius: 14, padding: '16px' }}>
              <div style={{ fontSize: 16, fontWeight: 800, color: '#fff', fontStyle: 'italic', marginBottom: 4 }}>{t.quote}</div>
              <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)' }}>{t.context}</div>
            </div>
          ))}
        </div>
        <div style={{ background: 'rgba(0,171,233,0.12)', border: '1px solid rgba(0,171,233,0.3)', borderRadius: 12, padding: '14px 16px', fontSize: 13, fontWeight: 700, color: '#00abe9', textAlign: 'center' }}>
          Tu participes à rendre la vue accessible à tous. 👁️
        </div>
      </div>
    </div>
  )

  // Fallback pour impact, probleme, machines (generic points works great)
  return (
    <div style={base}>
      <Header />
      <div style={{ padding: '16px 20px 12px' }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: '#fff', lineHeight: 1.2 }}>{page.titre}</div>
        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', marginTop: 3 }}>{page.sousTitre}</div>
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12, padding: '8px 20px 32px' }}>
        {(page.points || []).map((p, i) => (
          <div key={i} style={{ background: `${accent}10`, border: `1px solid ${accent}25`, borderRadius: 14, padding: '16px', display: 'flex', alignItems: 'flex-start', gap: 12,
            opacity: entered ? 1 : 0, transform: entered ? 'translateY(0)' : 'translateY(12px)',
            transition: `all .4s ease ${i * 0.08}s`,
          }}>
            <span style={{ fontSize: 26, flexShrink: 0 }}>{p.emoji}</span>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#fff', marginBottom: 4 }}>{p.titre}</div>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.5)', lineHeight: 1.5 }}>{p.texte}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── FAQ Réveil des acquis — saisie participant ───────────────────
const FAQ_JOURNEE_LABELS = { j1: 'Journée 1', j2: 'Journée 2', j3: 'Journée 3' }

// Observateur du mini-jeu de rôle vendeur/client (débrief) — déplacé depuis
// ParticipantView.js pour être partagé avec l'accès direct ?mode=participant
// (voir ParticipantModuleContent, branche sharedState.minijeu_game + phase).
export function MiniJeuObserverView({ sharedState }) {
  const [text, setText] = useState('')
  const [sent, setSent] = useState([])
  const [sending, setSending] = useState(false)
  const phase   = sharedState?.minijeu_phase
  const vendeur = sharedState?.minijeu_vendeur
  const client  = sharedState?.minijeu_client
  const theme   = sharedState?.minijeu_theme

  const handleSend = async () => {
    const t = text.trim()
    if (!t || sending) return
    setSending(true)
    try {
      await setSharedState({ [`mj_obs__${Date.now()}`]: t })
      setSent(prev => [...prev, t])
      setText('')
    } catch {}
    setSending(false)
  }

  const handleKey = (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleSend()
  }

  if (phase === 'debrief') {
    return (
      <div style={{
        minHeight: '100dvh',
        background: 'linear-gradient(160deg, #03112a 0%, #0a2a5c 100%)',
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        padding: '40px 24px', textAlign: 'center', gap: 20,
      }}>
        <div style={{ fontSize: 44, marginBottom: 8 }}>🎭</div>
        <div style={{ fontSize: 20, fontWeight: 800, color: '#fff', marginBottom: 6 }}>Débrief en cours</div>
        <div style={{ fontSize: 14, color: 'rgba(255,255,255,0.5)', lineHeight: 1.6 }}>
          Vos remarques s'affichent sur le grand écran
        </div>
        {sent.length > 0 && (
          <div style={{ marginTop: 8, padding: '10px 18px', background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.3)', borderRadius: 12, fontSize: 13, color: '#22c55e', fontWeight: 600 }}>
            ✓ Vous avez envoyé {sent.length} remarque{sent.length > 1 ? 's' : ''}
          </div>
        )}
      </div>
    )
  }

  return (
    <div style={{
      minHeight: '100dvh',
      background: 'linear-gradient(160deg, #03112a 0%, #0a2a5c 100%)',
      padding: '28px 20px 100px', overflowY: 'auto',
    }}>
      <div style={{ maxWidth: 560, margin: '0 auto' }}>
        <div style={{ marginBottom: 24 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#8b5cf6', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 8 }}>
            🎰 Jeu de rôle en cours
          </div>
          <div style={{ fontSize: 22, fontWeight: 900, color: '#fff', marginBottom: 4 }}>Observez &amp; notez</div>
          <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.45)', lineHeight: 1.6 }}>
            Notez vos remarques, suggestions, ce que vous auriez fait différemment…
          </div>
        </div>

        {vendeur && client && (
          <div style={{
            background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)',
            borderRadius: 14, padding: '14px 16px', marginBottom: 24,
            display: 'flex', flexDirection: 'column', gap: 8,
          }}>
            <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#8b5cf6', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 3 }}>Vendeur</div>
                <div style={{ fontSize: 15, fontWeight: 700, color: '#fff' }}>{vendeur}</div>
              </div>
              <div style={{ fontSize: 16, color: 'rgba(255,255,255,0.2)' }}>↔</div>
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#f59e0b', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 3 }}>Client</div>
                <div style={{ fontSize: 15, fontWeight: 700, color: '#fff' }}>{client}</div>
              </div>
            </div>
            {theme && (
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)', fontStyle: 'italic', borderTop: '1px solid rgba(255,255,255,0.07)', paddingTop: 8 }}>
                « {theme} »
              </div>
            )}
          </div>
        )}

        {sent.length > 0 && (
          <div style={{ marginBottom: 20 }}>
            {sent.map((t, i) => (
              <div key={i} style={{
                background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.2)',
                borderRadius: 10, padding: '10px 14px', marginBottom: 8,
                fontSize: 13, color: '#86efac', lineHeight: 1.5,
                display: 'flex', alignItems: 'flex-start', gap: 8,
              }}>
                <span style={{ color: '#22c55e', fontWeight: 700, flexShrink: 0 }}>✓</span>
                {t}
              </div>
            ))}
          </div>
        )}

        <textarea
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={handleKey}
          placeholder="Écrivez une remarque ou suggestion…"
          rows={3}
          style={{
            width: '100%', padding: '12px 14px', borderRadius: 12,
            border: '1.5px solid rgba(255,255,255,0.15)', background: 'rgba(255,255,255,0.07)',
            fontSize: 14, color: '#fff', resize: 'vertical',
            fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box',
            lineHeight: 1.5, marginBottom: 10,
          }}
          onFocus={e => { e.target.style.borderColor = 'rgba(139,92,246,0.6)' }}
          onBlur={e => { e.target.style.borderColor = 'rgba(255,255,255,0.15)' }}
        />
        <button
          onClick={handleSend}
          disabled={!text.trim() || sending}
          style={{
            width: '100%', padding: '14px 24px', borderRadius: 14,
            background: (!text.trim() || sending) ? 'rgba(139,92,246,0.25)' : 'linear-gradient(135deg, #8b5cf6, #7c3aed)',
            color: (!text.trim() || sending) ? 'rgba(255,255,255,0.3)' : '#fff',
            fontWeight: 800, fontSize: 15, border: 'none',
            cursor: (!text.trim() || sending) ? 'not-allowed' : 'pointer',
            fontFamily: 'inherit',
            boxShadow: (!text.trim() || sending) ? 'none' : '0 4px 18px rgba(139,92,246,0.4)',
            transition: 'all .2s',
          }}
        >
          {sending ? 'Envoi…' : '+ Envoyer cette remarque'}
        </button>
      </div>
    </div>
  )
}

export function FAQInputMobile({ journeeId }) {
  const [text, setText]             = useState('')
  const [sending, setSending]       = useState(false)
  const [count, setCount]           = useState(0)  // nb questions envoyées
  const [showNew, setShowNew]       = useState(false)

  const label = FAQ_JOURNEE_LABELS[journeeId] || 'FAQ'

  const handleSend = async () => {
    const trimmed = text.trim()
    if (!trimmed || sending) return
    setSending(true)
    try {
      const key = `faq_${journeeId}_q`
      const nom    = typeof window !== 'undefined' ? (localStorage.getItem('participant_name') || '') : ''
      const prenom = typeof window !== 'undefined' ? (localStorage.getItem('participant_prenom') || '') : ''
      const author = [prenom, nom].filter(Boolean).join(' ') || 'Anonyme'
      const newQ = { id: Date.now().toString(), text: trimmed, highlighted: false, author }
      // Verrou optimiste : plusieurs formés peuvent envoyer une question au même moment,
      // un simple lire-modifier-écrire perdrait silencieusement l'une des questions.
      await mutateRoomState(null, state => ({ [key]: [...(state?.[key] || []), newQ] }))
      setText('')
      setCount(c => c + 1)
      setShowNew(false)
    } catch { /* ignore */ }
    setSending(false)
  }

  const submitted = count > 0 && !showNew

  return (
    <div style={{
      minHeight: '100dvh',
      background: 'linear-gradient(160deg, #03112a 0%, #0a2a5c 100%)',
      display: 'flex', flexDirection: 'column',
      padding: '52px 24px 40px',
    }}>
      <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={100} height={38}
        style={{ objectFit: 'contain', marginBottom: 36 }} />

      <div style={{ fontSize: 11, fontWeight: 700, color: '#f59e0b', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 12 }}>
        Réveil des acquis · {label}
      </div>
      <h2 style={{ fontSize: 18, fontWeight: 800, color: '#fff', lineHeight: 1.4, marginBottom: 8 }}>
        FAQ anonyme ⚡
      </h2>
      <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.4)', marginBottom: 28, lineHeight: 1.6 }}>
        Quelle est la question qui te travaille le plus sur cette journée ?{' '}
        <span style={{ color: 'rgba(255,255,255,0.25)' }}>Ton identité reste anonyme.</span>
      </p>

      {submitted ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{
            background: 'rgba(74,222,128,0.1)', border: '1px solid rgba(74,222,128,0.3)',
            borderRadius: 16, padding: '20px',
          }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#4ade80', marginBottom: 6 }}>
              ✓ Question envoyée anonymement
            </div>
            <div style={{ fontSize: 14, color: 'rgba(255,255,255,0.5)' }}>
              {count} question{count > 1 ? 's' : ''} posée{count > 1 ? 's' : ''}
            </div>
          </div>
          <button
            onClick={() => setShowNew(true)}
            style={{
              background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)',
              color: '#f59e0b', borderRadius: 14, padding: '16px',
              fontSize: 15, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
            }}
          >+ Poser une autre question ?</button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <textarea
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder="Écris ta question ici…"
            rows={5}
            style={{
              background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.15)',
              borderRadius: 16, padding: '16px', color: '#fff', fontSize: 16,
              fontFamily: 'inherit', resize: 'none', outline: 'none', lineHeight: 1.5,
              WebkitAppearance: 'none',
            }}
          />
          <button
            onClick={handleSend}
            disabled={!text.trim() || sending}
            style={{
              background: text.trim() ? 'linear-gradient(135deg, #d97706, #f59e0b)' : 'rgba(255,255,255,0.1)',
              border: 'none', borderRadius: 14, padding: '16px',
              fontSize: 16, fontWeight: 700, color: '#fff',
              cursor: text.trim() ? 'pointer' : 'default',
              fontFamily: 'inherit', transition: 'background .2s',
              opacity: sending ? 0.7 : 1,
              boxShadow: text.trim() ? '0 6px 24px rgba(245,158,11,0.35)' : 'none',
            }}
          >
            {sending ? 'Envoi en cours…' : 'Envoyer anonymement →'}
          </button>
        </div>
      )}
    </div>
  )
}

// ── Freins à l'achat — saisie libre participant ───────────────────
function FreinsInputMobile({ page, pName }) {
  const [text, setText]               = useState('')
  const [submitted, setSubmitted]     = useState(false)
  const [submittedText, setSubmittedText] = useState('')
  const [sending, setSending]         = useState(false)
  const [saveError, setSaveError]     = useState(false)

  const handleSend = async () => {
    if (!text.trim() || sending) return
    setSending(true)
    setSaveError(false)
    try {
      const x = Math.floor(Math.random() * 65) + 3
      const y = Math.floor(Math.random() * 38) + 42
      const ok = await mergeRoomSharedField(
        getParticipantSessionCode(),
        'freins_responses',
        pName,
        { text: text.trim(), x, y }
      )
      if (!ok) {
        setSaveError(true)
        return
      }
      setSubmittedText(text.trim())
      setSubmitted(true)
    } catch {
      setSaveError(true)
    } finally {
      setSending(false)
    }
  }

  const handleModify = () => {
    setText(submittedText)
    setSubmitted(false)
  }

  return (
    <div style={{
      minHeight: '100dvh',
      background: 'linear-gradient(160deg, #03112a 0%, #0a2a5c 100%)',
      display: 'flex', flexDirection: 'column',
      padding: '52px 24px 40px',
    }}>
      <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={100} height={38}
        style={{ objectFit: 'contain', marginBottom: 36 }} />

      <div style={{ fontSize: 11, fontWeight: 700, color: '#00abe9', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 12 }}>
        Question ouverte
      </div>
      <h2 style={{ fontSize: 17, fontWeight: 800, color: '#fff', lineHeight: 1.45, marginBottom: 32 }}>
        {page.titre}
      </h2>

      {submitted ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{
            background: 'rgba(74,222,128,0.1)', border: '1px solid rgba(74,222,128,0.3)',
            borderRadius: 16, padding: '16px 20px',
          }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#4ade80', marginBottom: 8 }}>✓ Réponse envoyée</div>
            <div style={{ fontSize: 15, color: 'rgba(255,255,255,0.8)', lineHeight: 1.5 }}>{submittedText}</div>
          </div>
          <button onClick={handleModify} style={{
            background: 'rgba(0,171,233,0.1)', border: '1px solid rgba(0,171,233,0.3)',
            color: '#00abe9', borderRadius: 14, padding: '14px',
            fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
          }}>✏️ Modifier ma réponse</button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <textarea
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder="Tapez votre réponse ici…"
            rows={5}
            style={{
              background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.15)',
              borderRadius: 16, padding: '16px', color: '#fff', fontSize: 16,
              fontFamily: 'inherit', resize: 'none', outline: 'none', lineHeight: 1.5,
              WebkitAppearance: 'none',
            }}
          />
          {saveError && (
            <div style={{
              background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.4)',
              borderRadius: 12, padding: '12px 16px', fontSize: 14, color: '#fca5a5', textAlign: 'center',
            }}>
              Enregistrement impossible. Réessayez ou prévenez le formateur.
            </div>
          )}
          <button
            onClick={handleSend}
            disabled={!text.trim() || sending}
            style={{
              background: text.trim() ? '#00abe9' : 'rgba(255,255,255,0.1)',
              border: 'none', borderRadius: 14, padding: '16px',
              fontSize: 16, fontWeight: 700, color: '#fff',
              cursor: text.trim() ? 'pointer' : 'default',
              fontFamily: 'inherit', transition: 'background .2s',
              opacity: sending ? 0.7 : 1,
            }}
          >
            {sending ? 'Envoi en cours…' : 'Envoyer ma réponse →'}
          </button>
        </div>
      )}
    </div>
  )
}

// ── Ventes opticien — saisie numérique participant ────────────────
function VentesOpticienMobile({ page, pName }) {
  const [value, setValue]              = useState('')
  const [submitted, setSubmitted]      = useState(false)
  const [submittedValue, setSubmittedValue] = useState('')
  const [sending, setSending]          = useState(false)

  const handleSend = async () => {
    if (!value.trim() || sending) return
    setSending(true)
    try {
      const x = Math.floor(Math.random() * 65) + 3
      const y = Math.floor(Math.random() * 38) + 42
      const ok = await mergeRoomSharedField(
        getParticipantSessionCode(),
        'ventes_responses',
        pName,
        { text: value.trim(), x, y }
      )
      if (ok) { setSubmittedValue(value.trim()); setSubmitted(true) }
    } catch { /* ignore */ }
    finally { setSending(false) }
  }

  const handleModify = () => { setValue(submittedValue); setSubmitted(false) }

  return (
    <div style={{ minHeight: '100dvh', background: 'linear-gradient(160deg, #03112a 0%, #0a2a5c 100%)', display: 'flex', flexDirection: 'column', padding: '52px 24px 40px' }}>
      <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={100} height={38} style={{ objectFit: 'contain', marginBottom: 36 }} />
      <div style={{ fontSize: 11, fontWeight: 700, color: '#a78bfa', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 12 }}>Question ouverte</div>
      <h2 style={{ fontSize: 17, fontWeight: 800, color: '#fff', lineHeight: 1.45, marginBottom: 32 }}>{page.titre}</h2>

      {submitted ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ background: 'rgba(74,222,128,0.1)', border: '1px solid rgba(74,222,128,0.3)', borderRadius: 16, padding: '16px 20px' }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#4ade80', marginBottom: 8 }}>✓ Réponse envoyée</div>
            <div style={{ fontSize: 28, fontWeight: 900, color: '#fff' }}>
              {submittedValue} <span style={{ fontSize: 16, color: 'rgba(255,255,255,0.45)', fontWeight: 500 }}>paires / jour</span>
            </div>
          </div>
          <button onClick={handleModify} style={{ background: 'rgba(167,139,250,0.1)', border: '1px solid rgba(167,139,250,0.3)', color: '#a78bfa', borderRadius: 14, padding: '14px', fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>✏️ Modifier ma réponse</button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 16, padding: '0 20px', overflow: 'hidden' }}>
            <input
              type="number" inputMode="numeric" pattern="[0-9]*"
              value={value}
              onChange={e => setValue(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="0"
              style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', color: '#fff', fontSize: 36, fontWeight: 900, padding: '20px 0', fontFamily: 'inherit', WebkitAppearance: 'none', MozAppearance: 'textfield' }}
            />
            <span style={{ fontSize: 14, fontWeight: 600, color: 'rgba(255,255,255,0.4)', paddingLeft: 8, whiteSpace: 'nowrap' }}>paires / jour</span>
          </div>
          <button onClick={handleSend} disabled={!value.trim() || sending} style={{ background: value.trim() ? '#a78bfa' : 'rgba(255,255,255,0.1)', border: 'none', borderRadius: 14, padding: '16px', fontSize: 16, fontWeight: 700, color: '#fff', cursor: value.trim() ? 'pointer' : 'default', fontFamily: 'inherit', transition: 'background .2s', opacity: sending ? 0.7 : 1 }}>
            {sending ? 'Envoi en cours…' : 'Envoyer ma réponse →'}
          </button>
        </div>
      )}
    </div>
  )
}

// ── Promesse — saisie libre participant ───────────────────────────
function PromesseInputMobile({ page, pName }) {
  const [text, setText]               = useState('')
  const [submitted, setSubmitted]     = useState(false)
  const [submittedText, setSubmittedText] = useState('')
  const [sending, setSending]         = useState(false)
  const accent = '#34d399'

  const handleSend = async () => {
    if (!text.trim() || sending) return
    setSending(true)
    try {
      const x = Math.floor(Math.random() * 65) + 3
      const y = Math.floor(Math.random() * 38) + 42
      const ok = await mergeRoomSharedField(
        getParticipantSessionCode(),
        'promesse_responses',
        pName,
        { text: text.trim(), x, y }
      )
      if (ok) { setSubmittedText(text.trim()); setSubmitted(true) }
    } catch { /* ignore */ }
    finally { setSending(false) }
  }

  const handleModify = () => {
    setText(submittedText)
    setSubmitted(false)
  }

  return (
    <div style={{
      minHeight: '100dvh',
      background: 'linear-gradient(160deg, #03112a 0%, #0a2a5c 100%)',
      display: 'flex', flexDirection: 'column',
      padding: '52px 24px 40px',
    }}>
      <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={100} height={38}
        style={{ objectFit: 'contain', marginBottom: 36 }} />

      <div style={{ fontSize: 11, fontWeight: 700, color: accent, textTransform: 'uppercase', letterSpacing: 2, marginBottom: 12 }}>
        Question ouverte
      </div>
      <h2 style={{ fontSize: 17, fontWeight: 800, color: '#fff', lineHeight: 1.45, marginBottom: 32 }}>
        {page.titre}
      </h2>

      {submitted ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{
            background: 'rgba(52,211,153,0.1)', border: '1px solid rgba(52,211,153,0.3)',
            borderRadius: 16, padding: '16px 20px',
          }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: accent, marginBottom: 8 }}>✓ Réponse envoyée</div>
            <div style={{ fontSize: 15, color: 'rgba(255,255,255,0.8)', lineHeight: 1.5 }}>{submittedText}</div>
          </div>
          <button onClick={handleModify} style={{
            background: 'rgba(52,211,153,0.1)', border: `1px solid rgba(52,211,153,0.3)`,
            color: accent, borderRadius: 14, padding: '14px',
            fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
          }}>✏️ Modifier ma réponse</button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <textarea
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder="Tapez votre réponse ici…"
            rows={5}
            style={{
              background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.15)',
              borderRadius: 16, padding: '16px', color: '#fff', fontSize: 16,
              fontFamily: 'inherit', resize: 'none', outline: 'none', lineHeight: 1.5,
              WebkitAppearance: 'none',
            }}
          />
          <button
            onClick={handleSend}
            disabled={!text.trim() || sending}
            style={{
              background: text.trim() ? accent : 'rgba(255,255,255,0.1)',
              border: 'none', borderRadius: 14, padding: '16px',
              fontSize: 16, fontWeight: 700, color: '#fff',
              cursor: text.trim() ? 'pointer' : 'default',
              fontFamily: 'inherit', transition: 'background .2s',
              opacity: sending ? 0.7 : 1,
            }}
          >
            {sending ? 'Envoi en cours…' : 'Envoyer ma réponse →'}
          </button>
        </div>
      )}
    </div>
  )
}

// ── Montures : matériaux — saisie libre participant ────────────────
function MonturesMateriauxMobile({ page, pName }) {
  const [text, setText]               = useState('')
  const [submitted, setSubmitted]     = useState(false)
  const [submittedText, setSubmittedText] = useState('')
  const [sending, setSending]         = useState(false)
  const [saveError, setSaveError]     = useState(false)

  const handleSend = async () => {
    if (!text.trim() || sending) return
    setSending(true)
    setSaveError(false)
    try {
      const x = Math.floor(Math.random() * 65) + 3
      const y = Math.floor(Math.random() * 38) + 42
      const ok = await mergeRoomSharedField(
        getParticipantSessionCode(),
        'montures_materiaux_responses',
        pName,
        { text: text.trim(), x, y }
      )
      if (!ok) {
        setSaveError(true)
        return
      }
      setSubmittedText(text.trim())
      setSubmitted(true)
    } catch {
      setSaveError(true)
    } finally {
      setSending(false)
    }
  }

  const handleModify = () => {
    setText(submittedText)
    setSubmitted(false)
  }

  return (
    <div style={{
      minHeight: '100dvh',
      background: 'linear-gradient(160deg, #03112a 0%, #0a2a5c 100%)',
      display: 'flex', flexDirection: 'column',
      padding: '52px 24px 40px',
    }}>
      <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={100} height={38}
        style={{ objectFit: 'contain', marginBottom: 36 }} />

      <div style={{ fontSize: 11, fontWeight: 700, color: '#00abe9', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 12 }}>
        Question ouverte
      </div>
      <h2 style={{ fontSize: 17, fontWeight: 800, color: '#fff', lineHeight: 1.45, marginBottom: 32 }}>
        {page.titre}
      </h2>

      {submitted ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{
            background: 'rgba(74,222,128,0.1)', border: '1px solid rgba(74,222,128,0.3)',
            borderRadius: 16, padding: '16px 20px',
          }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#4ade80', marginBottom: 8 }}>✓ Réponse envoyée</div>
            <div style={{ fontSize: 15, color: 'rgba(255,255,255,0.8)', lineHeight: 1.5 }}>{submittedText}</div>
          </div>
          <button onClick={handleModify} style={{
            background: 'rgba(0,171,233,0.1)', border: '1px solid rgba(0,171,233,0.3)',
            color: '#00abe9', borderRadius: 14, padding: '14px',
            fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
          }}>✏️ Modifier ma réponse</button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <textarea
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder="Tapez votre réponse ici…"
            rows={5}
            style={{
              background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.15)',
              borderRadius: 16, padding: '16px', color: '#fff', fontSize: 16,
              fontFamily: 'inherit', resize: 'none', outline: 'none', lineHeight: 1.5,
              WebkitAppearance: 'none',
            }}
          />
          {saveError && (
            <div style={{
              background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.4)',
              borderRadius: 12, padding: '12px 16px', fontSize: 14, color: '#fca5a5', textAlign: 'center',
            }}>
              Enregistrement impossible. Réessayez ou prévenez le formateur.
            </div>
          )}
          <button
            onClick={handleSend}
            disabled={!text.trim() || sending}
            style={{
              background: text.trim() ? '#00abe9' : 'rgba(255,255,255,0.1)',
              border: 'none', borderRadius: 14, padding: '16px',
              fontSize: 16, fontWeight: 700, color: '#fff',
              cursor: text.trim() ? 'pointer' : 'default',
              fontFamily: 'inherit', transition: 'background .2s',
              opacity: sending ? 0.7 : 1,
            }}
          >
            {sending ? 'Envoi en cours…' : 'Envoyer ma réponse →'}
          </button>
        </div>
      )}
    </div>
  )
}

// ── Prix moyen — saisie numérique participant ─────────────────────
function PrixInputMobile({ page, pName }) {
  const [value, setValue]              = useState('')
  const [submitted, setSubmitted]      = useState(false)
  const [submittedValue, setSubmittedValue] = useState('')
  const [sending, setSending]          = useState(false)

  const handleSend = async () => {
    if (!value.trim() || sending) return
    setSending(true)
    try {
      const x = Math.floor(Math.random() * 65) + 3
      const y = Math.floor(Math.random() * 38) + 42
      const ok = await mergeRoomSharedField(
        getParticipantSessionCode(),
        'prix_responses',
        pName,
        { text: value.trim(), x, y }
      )
      if (ok) { setSubmittedValue(value.trim()); setSubmitted(true) }
    } catch { /* ignore */ }
    finally { setSending(false) }
  }

  const handleModify = () => {
    setValue(submittedValue)
    setSubmitted(false)
  }

  return (
    <div style={{
      minHeight: '100dvh',
      background: 'linear-gradient(160deg, #03112a 0%, #0a2a5c 100%)',
      display: 'flex', flexDirection: 'column',
      padding: '52px 24px 40px',
    }}>
      <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={100} height={38}
        style={{ objectFit: 'contain', marginBottom: 36 }} />

      <div style={{ fontSize: 11, fontWeight: 700, color: '#f59e0b', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 12 }}>
        Question ouverte
      </div>
      <h2 style={{ fontSize: 17, fontWeight: 800, color: '#fff', lineHeight: 1.45, marginBottom: 32 }}>
        {page.titre}
      </h2>

      {submitted ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{
            background: 'rgba(74,222,128,0.1)', border: '1px solid rgba(74,222,128,0.3)',
            borderRadius: 16, padding: '16px 20px',
          }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#4ade80', marginBottom: 8 }}>✓ Réponse envoyée</div>
            <div style={{ fontSize: 28, fontWeight: 900, color: '#fff', lineHeight: 1 }}>
              {submittedValue} <span style={{ color: '#f59e0b' }}>€</span>
            </div>
          </div>
          <button onClick={handleModify} style={{
            background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)',
            color: '#f59e0b', borderRadius: 14, padding: '14px',
            fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
          }}>✏️ Modifier ma réponse</button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Champ numérique avec € */}
          <div style={{
            display: 'flex', alignItems: 'center',
            background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.15)',
            borderRadius: 16, padding: '0 20px', overflow: 'hidden',
          }}>
            <input
              type="number"
              inputMode="numeric"
              pattern="[0-9]*"
              value={value}
              onChange={e => setValue(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="0"
              style={{
                flex: 1, background: 'transparent', border: 'none', outline: 'none',
                color: '#fff', fontSize: 36, fontWeight: 900, padding: '20px 0',
                fontFamily: 'inherit', fontVariantNumeric: 'tabular-nums',
                WebkitAppearance: 'none', MozAppearance: 'textfield',
              }}
            />
            <span style={{ fontSize: 36, fontWeight: 900, color: '#f59e0b', paddingLeft: 8 }}>€</span>
          </div>
          <button
            onClick={handleSend}
            disabled={!value.trim() || sending}
            style={{
              background: value.trim() ? '#f59e0b' : 'rgba(255,255,255,0.1)',
              border: 'none', borderRadius: 14, padding: '16px',
              fontSize: 16, fontWeight: 700, color: '#fff',
              cursor: value.trim() ? 'pointer' : 'default',
              fontFamily: 'inherit', transition: 'background .2s',
              opacity: sending ? 0.7 : 1,
            }}
          >
            {sending ? 'Envoi en cours…' : 'Envoyer ma réponse →'}
          </button>
        </div>
      )}
    </div>
  )
}

function ForceLPTMobile({ page, pageIndex, total }) {
  const [visible, setVisible] = useState(0)
  useEffect(() => {
    setVisible(0)
    const timers = (page.items || []).map((_, i) =>
      setTimeout(() => setVisible(v => Math.max(v, i + 1)), 400 + i * 500)
    )
    return () => timers.forEach(clearTimeout)
  }, [page.id])

  return (
    <div style={{
      minHeight: '100dvh',
      background: 'linear-gradient(160deg, #03112a 0%, #0a2a5c 100%)',
      display: 'flex', flexDirection: 'column',
      padding: '32px 20px 40px',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 }}>
        <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={80} height={30} style={{ objectFit: 'contain', opacity: 0.7 }} />
        <div style={{ display: 'flex', gap: 5 }}>
          {Array(total).fill(0).map((_, i) => (
            <div key={i} style={{ height: 4, borderRadius: 2, width: i === pageIndex ? 16 : 4, background: i === pageIndex ? '#00abe9' : 'rgba(255,255,255,0.2)', transition: 'all .3s' }} />
          ))}
        </div>
      </div>
      <div style={{ fontSize: 10, fontWeight: 700, color: '#00abe9', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 8 }}>Notre modèle</div>
      <div style={{ fontSize: 18, fontWeight: 800, color: '#fff', marginBottom: 24, lineHeight: 1.3 }}>{page.titre}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {(page.items || []).map((item, i) => (
          <div key={i} style={{
            display: 'flex', alignItems: 'center', gap: 14,
            background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)',
            borderLeft: `4px solid ${item.color}`,
            borderRadius: 14, padding: '14px 16px',
            opacity: i < visible ? 1 : 0,
            transform: i < visible ? 'translateX(0)' : 'translateX(-16px)',
            transition: 'all 0.5s cubic-bezier(0.22, 1, 0.36, 1)',
          }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: item.color, flexShrink: 0, boxShadow: `0 0 6px ${item.color}` }} />
            <div style={{ fontSize: 14, fontWeight: 600, color: '#fff', lineHeight: 1.4 }}>{item.label}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Progressif : Page cours avec verre 3D ────────────────────────
function ProgressifCoursMobile({ page, pageIndex, total }) {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    setVisible(false)
    const t = setTimeout(() => setVisible(true), 80)
    return () => clearTimeout(t)
  }, [page.id])

  const accent = '#7c3aed'

  return (
    <div style={{
      minHeight: '100dvh',
      background: 'linear-gradient(160deg, #03112a 0%, #0d1d3a 50%, #100820 100%)',
      display: 'flex', flexDirection: 'column',
      padding: '0 0 32px',
    }}>
      {/* Header */}
      <div style={{
        padding: '18px 20px 0',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        flexShrink: 0,
      }}>
        <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={64} height={24}
          style={{ objectFit: 'contain', opacity: 0.7 }} />
        <div style={{ display: 'flex', gap: 5 }}>
          {Array(total).fill(0).map((_, i) => (
            <div key={i} style={{
              height: 4, borderRadius: 2,
              width: i === pageIndex ? 18 : 4,
              background: i === pageIndex ? accent : 'rgba(255,255,255,0.2)',
              transition: 'all .4s',
            }} />
          ))}
        </div>
      </div>

      {/* Badge module */}
      <div style={{ padding: '14px 20px 0' }}>
        <div style={{
          display: 'inline-block',
          background: `${accent}20`, border: `1px solid ${accent}45`,
          borderRadius: 20, padding: '3px 14px',
          fontSize: 10, fontWeight: 700, color: '#a78bfa',
          textTransform: 'uppercase', letterSpacing: 1.5,
        }}>Le Verre Progressif</div>
      </div>

      {/* Titre */}
      <div style={{
        padding: '10px 20px 0',
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(10px)',
        transition: 'all 0.5s ease',
      }}>
        <div style={{ fontSize: 20, fontWeight: 900, color: '#fff', lineHeight: 1.2 }}>
          {page.titre}
        </div>
        {page.sousTitre && (
          <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.4)', marginTop: 4, lineHeight: 1.5 }}>
            {page.sousTitre}
          </div>
        )}
      </div>

      {/* Verre 3D */}
      <div style={{
        flex: '0 0 auto',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '10px 0 6px',
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(16px)',
        transition: 'all 0.7s cubic-bezier(0.22,1,0.36,1)',
      }}>
        <div style={{ position: 'relative' }}>
          {/* Halo violet */}
          <div style={{
            position: 'absolute', inset: -20, borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(124,58,237,0.22) 0%, transparent 70%)',
            animation: 'haloBreath 3.5s ease-in-out infinite',
          }} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/verre-prog.png"
            alt="Verre progressif"
            style={{
              width: 220, height: 'auto', display: 'block', position: 'relative', zIndex: 1,
              animation: 'verreFloat 5s ease-in-out infinite',
              filter: 'drop-shadow(0 0 28px rgba(124,58,237,0.55)) drop-shadow(0 10px 20px rgba(0,0,0,0.4))',
            }}
          />
        </div>
      </div>

      {/* Points du cours */}
      {page.points && page.points.length > 0 && (
        <div style={{
          padding: '0 16px',
          display: 'flex', flexDirection: 'column', gap: 6,
          opacity: visible ? 1 : 0,
          transition: 'opacity 0.6s ease 0.3s',
        }}>
          {page.points.map((pt, i) => (
            <div key={i} style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '9px 12px',
              borderRadius: 10,
              background: 'rgba(255,255,255,0.04)',
              borderBottom: '1px solid rgba(255,255,255,0.06)',
            }}>
              <span style={{ fontSize: 18, flexShrink: 0 }}>
                {typeof pt === 'object' ? pt.emoji : String(i + 1)}
              </span>
              <div>
                {typeof pt === 'object' ? (
                  <>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#e2d9ff', lineHeight: 1.3 }}>{pt.titre}</div>
                    <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)', lineHeight: 1.4, marginTop: 1 }}>{pt.texte}</div>
                  </>
                ) : (
                  <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)', fontWeight: 500, lineHeight: 1.5 }}>{pt}</div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Bas de page — écoute formateur */}
      <div style={{
        marginTop: 'auto', paddingTop: 20, padding: '20px 20px 0',
        display: 'flex', alignItems: 'center', gap: 8,
        opacity: visible ? 0.7 : 0, transition: 'opacity 0.8s ease 0.5s',
      }}>
        <div style={{ width: 7, height: 7, borderRadius: '50%', background: accent, animation: 'waitDot 1.5s ease-in-out infinite' }} />
        <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.45)', fontWeight: 500 }}>
          Écoutez le formateur et regardez l&apos;écran de diffusion
        </span>
      </div>
    </div>
  )
}

// ── Progressif : verre animé réutilisable (défini hors composant) ──
function ZoneVerreMobile({ size = 190 }) {
  return (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{
        position: 'absolute', inset: -18, borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(124,58,237,0.2) 0%, transparent 70%)',
        animation: 'haloBreath 3.5s ease-in-out infinite',
      }} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/assets/verre-prog.png" alt="Verre progressif" style={{
        width: size, height: 'auto', display: 'block', position: 'relative', zIndex: 1,
        animation: 'verreFloat 5s ease-in-out infinite',
        filter: 'drop-shadow(0 0 24px rgba(124,58,237,0.5)) drop-shadow(0 8px 16px rgba(0,0,0,0.4))',
      }} />
    </div>
  )
}

// ── Progressif : Zone interactif participant ──────────────────────
function ZoneInteractifMobile({ page, pName, progZoneQ, progZoneResponses }) {
  const [selected, setSelected] = useState(null)
  const [sent, setSent] = useState(false)

  useEffect(() => {
    setSelected(null); setSent(false)
  }, [progZoneQ])

  useEffect(() => {
    if (progZoneQ !== null && progZoneQ !== undefined && progZoneResponses?.[pName] !== undefined) {
      setSelected(progZoneResponses[pName])
      setSent(true)
    }
  }, [progZoneResponses, pName, progZoneQ])

  const q = progZoneQ !== null && progZoneQ !== undefined ? page.zoneQuestions?.[progZoneQ] : null
  const COLORS = ['#ef4444', '#3b82f6', '#f59e0b']

  const handleSelect = async (idx) => {
    if (sent) return
    setSelected(idx)
    try {
      await mergeRoomSharedField(getParticipantSessionCode(), 'prog_zone_responses', pName, idx)
      setSent(true)
    } catch { setSent(false); setSelected(null) }
  }

  const bg = 'linear-gradient(160deg, #03112a 0%, #12013a 100%)'

  if (!q) return (
    <div style={{ minHeight: '100dvh', background: bg, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 24px', gap: 0 }}>
      <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={80} height={30} style={{ objectFit: 'contain', marginBottom: 32, opacity: 0.7 }} />
      <div style={{ marginBottom: 28 }}><ZoneVerreMobile size={210} /></div>
      <div style={{ fontSize: 10, fontWeight: 700, color: '#a78bfa', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 8 }}>
        Identifie les zones
      </div>
      <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.4)', textAlign: 'center', maxWidth: 240 }}>
        En attente de la question du formateur…
      </div>
      <div style={{ display: 'flex', gap: 5, marginTop: 16 }}>
        {[0,1,2].map(i => (
          <div key={i} style={{ width: 7, height: 7, borderRadius: '50%', background: '#7c3aed', animation: `waitDot 1.4s ease-in-out ${i * 0.2}s infinite` }} />
        ))}
      </div>
    </div>
  )

  return (
    <div style={{ minHeight: '100dvh', background: bg, display: 'flex', flexDirection: 'column', padding: '44px 24px 36px' }}>
      {/* Logo + badge */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={72} height={28} style={{ objectFit: 'contain', opacity: 0.7 }} />
        <div style={{ fontSize: 10, fontWeight: 700, color: '#a78bfa', background: 'rgba(124,58,237,0.15)', border: '1px solid rgba(124,58,237,0.3)', borderRadius: 20, padding: '3px 12px', textTransform: 'uppercase', letterSpacing: 1.5 }}>
          Q{(progZoneQ || 0) + 1} / {page.zoneQuestions?.length}
        </div>
      </div>

      {/* Verre */}
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 18 }}>
        <ZoneVerreMobile size={160} />
      </div>

      {/* Question */}
      <h2 style={{ fontSize: 17, fontWeight: 800, color: '#fff', lineHeight: 1.4, marginBottom: 20, textAlign: 'center' }}>{q.question}</h2>

      {/* Réponses ABC */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {(q?.options || []).map((opt, i) => (
          <button key={i} onClick={() => handleSelect(i)} disabled={sent} style={{
            background: sent ? (selected === i ? 'rgba(124,58,237,0.22)' : 'rgba(255,255,255,0.03)') : 'rgba(255,255,255,0.07)',
            border: `2px solid ${sent && selected === i ? '#7c3aed' : 'rgba(255,255,255,0.1)'}`,
            borderRadius: 14, padding: '14px 18px',
            display: 'flex', alignItems: 'center', gap: 14,
            cursor: sent ? 'default' : 'pointer', fontFamily: 'inherit',
            transition: 'all .2s',
          }}>
            <div style={{ width: 38, height: 38, borderRadius: '50%', background: COLORS[i], display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 900, color: '#fff', flexShrink: 0 }}>{'ABC'[i]}</div>
            <span style={{ fontSize: 15, fontWeight: 600, color: sent && selected === i ? '#c4b5fd' : '#fff', textAlign: 'left' }}>{opt}</span>
            {sent && selected === i && <span style={{ marginLeft: 'auto', fontSize: 20 }}>✓</span>}
          </button>
        ))}
      </div>

      {sent && (
        <div style={{ marginTop: 20, textAlign: 'center', fontSize: 12, color: 'rgba(255,255,255,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#4ade80', display: 'inline-block' }} />
          Réponse envoyée — en attente du formateur
        </div>
      )}
    </div>
  )
}

// ── Progressif : Retour terrain participant ───────────────────────
function RetourTerrainMobile({ page, pName }) {
  const [text, setText] = useState('')
  const [sent, setSent] = useState(false)
  const [sentText, setSentText] = useState('')
  const [sending, setSending] = useState(false)

  const handleSend = async () => {
    if (!text.trim() || sending) return
    setSending(true)
    try {
      const ok = await mergeRoomSharedField(
        getParticipantSessionCode(),
        'prog_retour_responses',
        pName,
        { text: text.trim() }
      )
      if (ok) { setSentText(text.trim()); setSent(true) }
    } catch { /* ignore */ }
    finally { setSending(false) }
  }

  const bg = 'linear-gradient(160deg, #03112a 0%, #12013a 100%)'
  return (
    <div style={{ minHeight: '100dvh', background: bg, display: 'flex', flexDirection: 'column', padding: '52px 24px 40px' }}>
      <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={90} height={34} style={{ objectFit: 'contain', marginBottom: 28 }} />
      <div style={{ fontSize: 10, fontWeight: 700, color: '#a78bfa', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 10 }}>Retour du terrain · J+14</div>
      <h2 style={{ fontSize: 18, fontWeight: 800, color: '#fff', lineHeight: 1.4, marginBottom: 8 }}>{page.question}</h2>
      <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.4)', marginBottom: 24 }}>Partagez une expérience réelle de vos 2 semaines en magasin</p>

      {sent ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ background: 'rgba(124,58,237,0.12)', border: '1px solid rgba(124,58,237,0.35)', borderRadius: 16, padding: '16px 20px' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#a78bfa', marginBottom: 6, textTransform: 'uppercase' }}>Votre réponse</div>
            <div style={{ fontSize: 14, color: '#fff', lineHeight: 1.6 }}>{sentText}</div>
          </div>
          <div style={{ textAlign: 'center', fontSize: 13, color: 'rgba(255,255,255,0.4)' }}>Réponse partagée avec le groupe</div>
          <button onClick={() => setSent(false)} style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.6)', padding: '12px', borderRadius: 12, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>Modifier</button>
        </div>
      ) : (
        <>
          <textarea value={text} onChange={e => setText(e.target.value)} placeholder={page.placeholder || "Décrivez votre expérience…"}
            style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 14, padding: '16px', fontSize: 15, color: '#fff', lineHeight: 1.6, resize: 'none', height: 160, fontFamily: 'inherit', marginBottom: 16, outline: 'none' }} />
          <button onClick={handleSend} disabled={!text.trim() || sending}
            style={{ background: text.trim() ? 'linear-gradient(135deg, #7c3aed, #9f67fa)' : 'rgba(255,255,255,0.06)', border: 'none', color: text.trim() ? '#fff' : 'rgba(255,255,255,0.3)', padding: '16px', borderRadius: 14, fontSize: 15, fontWeight: 700, cursor: text.trim() ? 'pointer' : 'default', fontFamily: 'inherit' }}>
            {sending ? 'Envoi…' : 'Partager avec le groupe →'}
          </button>
        </>
      )}
    </div>
  )
}

// ── Progressif : Jeu d'objections participant ─────────────────────
function JeuObjectionsMobile({ page, pName, progObjectionIdx, progObjectionResponses }) {
  const [text, setText] = useState('')
  const [sent, setSent] = useState(false)
  const [sentText, setSentText] = useState('')
  const [sending, setSending] = useState(false)

  useEffect(() => { setText(''); setSent(false); setSentText('') }, [progObjectionIdx])

  useEffect(() => {
    if (progObjectionIdx !== null && progObjectionIdx !== undefined && progObjectionResponses?.[pName]) {
      const r = progObjectionResponses[pName]
      setSentText(r.text || r)
      setSent(true)
    }
  }, [progObjectionResponses, pName, progObjectionIdx])

  const objection = progObjectionIdx !== null && progObjectionIdx !== undefined ? page.objections?.[progObjectionIdx] : null
  const bg = 'linear-gradient(160deg, #03112a 0%, #12013a 100%)'

  const handleSend = async () => {
    if (!text.trim() || sending) return
    setSending(true)
    try {
      const ok = await mergeRoomSharedField(
        getParticipantSessionCode(),
        'prog_objection_responses',
        pName,
        { text: text.trim() }
      )
      if (!ok) { setSending(false); return }
      setSentText(text.trim())
      setSent(true)
    } catch { /* ignore */ }
    setSending(false)
  }

  if (!objection) return (
    <div style={{ minHeight: '100dvh', background: bg, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 24px' }}>
      <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={90} height={34} style={{ objectFit: 'contain', marginBottom: 32 }} />
      <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.4)', textAlign: 'center' }}>Le formateur va choisir une objection…</div>
    </div>
  )

  return (
    <div style={{ minHeight: '100dvh', background: bg, display: 'flex', flexDirection: 'column', padding: '52px 24px 40px' }}>
      <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={90} height={34} style={{ objectFit: 'contain', marginBottom: 28 }} />
      <div style={{ fontSize: 10, fontWeight: 700, color: '#f59e0b', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 10 }}>Le client dit :</div>
      <div style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)', borderRadius: 16, padding: '16px 20px', marginBottom: 24 }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: '#fff', lineHeight: 1.4, fontStyle: 'italic' }}>"{objection}"</div>
      </div>
      <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.4)', marginBottom: 16 }}>Quelle est votre meilleure réponse à cette objection ?</p>

      {sent ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ background: 'rgba(124,58,237,0.12)', border: '1px solid rgba(124,58,237,0.35)', borderRadius: 16, padding: '16px 20px' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#a78bfa', marginBottom: 6, textTransform: 'uppercase' }}>Votre réponse</div>
            <div style={{ fontSize: 14, color: '#fff', lineHeight: 1.6 }}>{sentText}</div>
          </div>
          <div style={{ textAlign: 'center', fontSize: 13, color: 'rgba(255,255,255,0.4)' }}>En attente du formateur</div>
          <button onClick={() => setSent(false)} style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.6)', padding: '12px', borderRadius: 12, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>Modifier</button>
        </div>
      ) : (
        <>
          <textarea value={text} onChange={e => setText(e.target.value)} placeholder="Tapez votre meilleure réponse…"
            style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 14, padding: '16px', fontSize: 15, color: '#fff', lineHeight: 1.6, resize: 'none', height: 140, fontFamily: 'inherit', marginBottom: 16, outline: 'none' }} />
          <button onClick={handleSend} disabled={!text.trim() || sending}
            style={{ background: text.trim() ? 'linear-gradient(135deg, #7c3aed, #9f67fa)' : 'rgba(255,255,255,0.06)', border: 'none', color: text.trim() ? '#fff' : 'rgba(255,255,255,0.3)', padding: '16px', borderRadius: 14, fontSize: 15, fontWeight: 700, cursor: text.trim() ? 'pointer' : 'default', fontFamily: 'inherit' }}>
            {sending ? 'Envoi…' : 'Envoyer ma réponse →'}
          </button>
        </>
      )}
    </div>
  )
}

// Trame d'accueil complète : dès que le formateur a tout révélé sur une
// objection ou une question client, la réponse arrive aussi sur le téléphone
// (la plus récente en haut, les précédentes restent consultables).
const TC_TEMPS_COULEURS_TEL = ['#00abe9', '#9f67fa', '#22c55e']

function TrameCompleteMobile({ slide, revele, deck = TC_DECK_BELGIQUE }) {
  const reponses = tcReponsesAffichees(slide ?? 0, revele ?? 0, deck.slides)
  const nbQa = tcNombre(deck.slides, 'qa'), nbObj = tcNombre(deck.slides, 'objection')
  const france = deck !== TC_DECK_BELGIQUE
  if (!reponses.length) return (
    <div style={{ minHeight: '100dvh', background: 'linear-gradient(160deg, #03112a 0%, #001a3d 100%)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 24px', textAlign: 'center' }}>
      <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={140} height={52} style={{ objectFit: 'contain', marginBottom: 40 }} />
      <div style={{ fontSize: 32, marginBottom: 16 }}>🤝</div>
      <div style={{ fontSize: 11, fontWeight: 700, color: '#00abe9', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 12 }}>
        Formation {deck.jour}
      </div>
      <div style={{ fontSize: 22, fontWeight: 800, color: '#fff', lineHeight: 1.3, marginBottom: 12 }}>
        La trame d&apos;accueil<br />
        <span style={{ color: '#00abe9' }}>{france ? 'Lunettes Pour Tous' : 'complète'}</span>
      </div>
      <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.45)', lineHeight: 1.6 }}>
        Suivez sur l&apos;écran.<br />{nbQa || nbObj ? 'Préparez vos réponses aux questions des clients.' : 'Écoutez le formateur.'}
      </p>
    </div>
  )
  return (
    <div style={{ minHeight: '100dvh', background: 'linear-gradient(160deg, #03112a 0%, #001a3d 100%)', padding: '28px 18px 40px' }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: '#00abe9', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 4 }}>{deck.titre}</div>
      <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.45)', marginBottom: 20 }}>Les réponses affichées par le formateur</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {reponses.map((s, k) => {
          const objection = s.type === 'objection'
          const couleur = objection ? '#9f67fa' : '#f59e0b'
          return (
            <div key={s.i} style={{ background: 'rgba(255,255,255,0.05)', border: `1px solid ${k === 0 ? couleur : 'rgba(255,255,255,0.1)'}`, borderRadius: 16, padding: 16 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: couleur, textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 8 }}>
                {objection ? `Objection ${s.n} / ${nbObj} · ${s.who}` : `Question client ${s.n} / ${nbQa}`}{k === 0 ? ' · À l\'instant' : ''}
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#fff', lineHeight: 1.4, marginBottom: 12 }}>💬 {s.q}</div>
              {objection ? s.parts.map((p, j) => (
                <div key={j} style={{ borderLeft: `3px solid ${TC_TEMPS_COULEURS_TEL[j]}`, padding: '4px 0 4px 10px', marginTop: j ? 10 : 0 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: TC_TEMPS_COULEURS_TEL[j], marginBottom: 2 }}>{j + 1} · {TC_TEMPS_OBJECTION[j][0]}</div>
                  <div style={{ fontSize: 14, color: 'rgba(255,255,255,0.85)', lineHeight: 1.5 }}>{p}</div>
                </div>
              )) : (
                <div style={{ borderLeft: '3px solid #22c55e', padding: '4px 0 4px 10px' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#22c55e', marginBottom: 2 }}>La réponse</div>
                  <div style={{ fontSize: 14, color: 'rgba(255,255,255,0.85)', lineHeight: 1.5 }}>{s.a}</div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function TrameAccueilMobile() {
  return (
    <div style={{
      minHeight: '100dvh',
      background: 'linear-gradient(160deg, #03112a 0%, #001a3d 100%)',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      padding: '40px 24px', textAlign: 'center',
    }}>
      <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={140} height={52}
        style={{ objectFit: 'contain', marginBottom: 40 }} />
      <div style={{ fontSize: 32, marginBottom: 16 }}>🎧</div>
      <div style={{ fontSize: 11, fontWeight: 700, color: '#00abe9', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 12 }}>
        Formation Journée 2
      </div>
      <div style={{ fontSize: 22, fontWeight: 800, color: '#fff', lineHeight: 1.3, marginBottom: 12 }}>
        La trame d'accueil<br />
        <span style={{ color: '#00abe9' }}>Lunettes Pour Tous</span>
      </div>
      <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.45)', lineHeight: 1.6 }}>
        Écoutez le formateur.<br />La trame s'affiche sur l'écran.
      </p>
    </div>
  )
}

function SAVBrainstormMobile({ page, moduleId, pName }) {
  const [text, setText] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const pageId = `${moduleId}:brainstorm`
  const sessionCode = getParticipantSessionCode()

  useEffect(() => {
    const poll = async () => {
      const s = await getSharedState()
      setRevealed(!!s?.brainstorm_revealed)
    }
    poll()
    const t = setInterval(poll, 3000)
    return () => clearInterval(t)
  }, [])

  const handleSubmit = async () => {
    if (!text.trim() || saving) return
    setSaving(true)
    try {
      if (editing) {
        await updateOpenAnswer({ sessionCode, pageId, participantName: (pName || 'Anonyme').trim(), answer: text.trim() })
      } else {
        await insertOpenAnswer({ sessionCode, pageId, participantName: (pName || 'Anonyme').trim(), answer: text.trim() })
      }
      setSubmitted(true)
      setEditing(false)
    } catch { /* best-effort */ } finally {
      setSaving(false)
    }
  }

  if (submitted && !editing) return (
    <div style={{ minHeight: '100dvh', background: 'linear-gradient(160deg, #03112a 0%, #0a2a5c 100%)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 24px', textAlign: 'center' }}>
      <div style={{ fontSize: 48, marginBottom: 16 }}>✍️</div>
      <div style={{ fontSize: 20, fontWeight: 800, color: '#fff', marginBottom: 10 }}>Réponse envoyée !</div>
      {revealed ? (
        <div style={{ fontSize: 14, color: 'rgba(255,255,255,0.5)' }}>Les réponses sont affichées sur l'écran.</div>
      ) : (
        <>
          <div style={{ fontSize: 14, color: 'rgba(255,255,255,0.45)', marginBottom: 24 }}>En attente des autres participants…</div>
          <button
            onClick={() => { setEditing(true) }}
            style={{ background: 'rgba(255,255,255,0.08)', border: `1px solid ${page.color}60`, color: page.color, padding: '12px 28px', borderRadius: 14, fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}
          >✏️ Modifier ma réponse</button>
        </>
      )}
      <div style={{ marginTop: 28, width: 32, height: 32, border: '3px solid rgba(255,255,255,0.15)', borderTop: `3px solid ${page.color}`, borderRadius: '50%', animation: 'savSpin 1s linear infinite' }} />
      <style>{`@keyframes savSpin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )

  return (
    <div style={{ minHeight: '100dvh', background: 'linear-gradient(160deg, #03112a 0%, #0a2a5c 100%)', padding: '40px 20px 40px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div style={{ display: 'inline-block', background: `${page.color}20`, border: `1px solid ${page.color}40`, borderRadius: 20, padding: '5px 18px', fontSize: 10, fontWeight: 700, color: page.color, textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 20 }}>
        {editing ? '✏️ Modification' : '💬 Brainstorm'}
      </div>
      <div style={{ fontSize: 20, fontWeight: 800, color: '#fff', lineHeight: 1.35, textAlign: 'center', marginBottom: 28, whiteSpace: 'pre-line' }}>{page.question}</div>
      <textarea
        value={text}
        onChange={e => setText(e.target.value)}
        placeholder="Tapez votre réponse…"
        rows={5}
        style={{ width: '100%', maxWidth: 420, padding: '16px', borderRadius: 16, background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.15)', color: '#fff', fontSize: 16, fontFamily: 'inherit', resize: 'none', outline: 'none', marginBottom: 20 }}
      />
      <button onClick={handleSubmit} disabled={!text.trim() || saving} style={{ background: text.trim() ? `linear-gradient(135deg, ${page.color}, ${page.color}cc)` : 'rgba(255,255,255,0.08)', border: 'none', color: '#fff', padding: '16px 40px', borderRadius: 16, fontSize: 16, fontWeight: 700, cursor: text.trim() ? 'pointer' : 'default', fontFamily: 'inherit', width: '100%', maxWidth: 420, marginBottom: 12 }}>
        {saving ? 'Envoi…' : editing ? '✓ Mettre à jour' : '✓ Envoyer'}
      </button>
      {editing && (
        <button onClick={() => { setEditing(false) }} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.35)', fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>Annuler</button>
      )}
    </div>
  )
}

function SAVContentMobile({ page, pageIndex, total }) {
  const { color, icon, titre, sousTitre, points } = page
  return (
    <div style={{ minHeight: '100dvh', background: 'linear-gradient(160deg, #03112a 0%, #0a2a5c 100%)', display: 'flex', flexDirection: 'column', padding: '20px 18px 32px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={72} height={28} style={{ objectFit: 'contain', opacity: 0.6 }} />
        <div style={{ display: 'flex', gap: 4 }}>
          {Array(total).fill(0).map((_, i) => <div key={i} style={{ height: 4, borderRadius: 2, width: i === pageIndex ? 14 : 4, background: i === pageIndex ? color : 'rgba(255,255,255,0.2)', transition: 'all .3s' }} />)}
        </div>
      </div>
      <div style={{ fontSize: 36, marginBottom: 10 }}>{icon}</div>
      <div style={{ fontSize: 9, fontWeight: 700, color, textTransform: 'uppercase', letterSpacing: 2, marginBottom: 4 }}>{sousTitre}</div>
      <div style={{ fontSize: 22, fontWeight: 900, color: '#fff', lineHeight: 1.2, marginBottom: 20 }}>{titre}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
        {points.map((pt, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderLeft: `3px solid ${color}70`, borderRadius: 12, padding: '12px 14px' }}>
            <span style={{ fontSize: 20, flexShrink: 0 }}>{pt.emoji}</span>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#fff', marginBottom: 2 }}>{pt.titre}</div>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.5)', lineHeight: 1.5 }}>{pt.desc}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// Écran générique « regardez le diffuseur » pour les phases pilotées par un
// module_page hors des pages normales (ex : animation PDM sur plage 1000+).
function WatchDiffuserMobile({ moduleLabel, titre }) {
  const t = useThemeTel()
  return (
    <PageTel t={t} centre>
      <div style={{ fontSize: 11, letterSpacing: 4, textTransform: 'uppercase', color: t.accent, fontWeight: 700 }}>{moduleLabel || 'Formation LPT'}</div>
      <TitreTel t={t} style={{ marginTop: 12 }}>{titre}</TitreTel>
      <p style={{ fontSize: 15, color: t.doux, lineHeight: 1.6, maxWidth: 300, marginTop: 12 }}>Regardez l&apos;écran de diffusion et suivez le formateur</p>
      <PointAttente t={t}>En cours sur le grand écran</PointAttente>
    </PageTel>
  )
}

function ModuleScreen({ page, pageIndex, total, moduleLabel, moduleId, pName, belgique, progZoneQ, progZoneResponses, progObjectionIdx, progObjectionResponses, modelePoint, rembfrRevealed, rembfrDemarcheA, rembfrDemarcheB, entrainementQ, entrainementVfCorrect, entrainementClearTs, entrainementCustomQText, ordoRevealStep, trameSlide, trameRevele }) {
  const [key, setKey] = useState(0)
  useEffect(() => { setKey(k => k + 1) }, [page.id])

  if (page.type === 'trame-accueil')    return belgique ? <TrameAccueilMobile /> : <TrameCompleteMobile slide={trameSlide} revele={trameRevele} deck={TRAME_FRANCE_DECK} />
  if (page.type === 'trame-complete')   return <TrameCompleteMobile slide={trameSlide} revele={trameRevele} />
  if (page.type === 'offres-classique' || page.type === 'offres-1-1') return (
    <div style={{ minHeight: '100dvh', background: 'linear-gradient(160deg, #03112a 0%, #001e40 100%)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 24px', textAlign: 'center' }}>
      <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={140} height={52} style={{ objectFit: 'contain', marginBottom: 40 }} />
      <div style={{ fontSize: 32, marginBottom: 16 }}>🎧</div>
      <div style={{ fontSize: 11, fontWeight: 700, color: '#00abe9', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 12 }}>Les offres · Formation Journée 2</div>
      <div style={{ fontSize: 22, fontWeight: 800, color: '#fff', lineHeight: 1.3, marginBottom: 10 }}>
        {page.type === 'offres-classique' ? 'Le parcours Classique' : belgique ? 'Le Pack 2 paires' : 'Le parcours 1=1'}
      </div>
      <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.45)', lineHeight: 1.6 }}>Écoutez le formateur.<br />Le contenu s'affiche sur l'écran.</p>
    </div>
  )
  if (page.type === 'troubles-intro')    return <TroublesIntroMobile      page={page} pageIndex={pageIndex} total={total} />
  if (page.type === 'troubles-list')    return <TroublesListMobile       page={page} pageIndex={pageIndex} total={total} moduleLabel={moduleLabel} />
  if (page.type === 'correction-scale') return <CorrectionScaleMobile    page={page} pageIndex={pageIndex} total={total} moduleLabel={moduleLabel} />
  if (page.type === 'ordonnance')        return <OrdonnanceMobile         page={page} pageIndex={pageIndex} total={total} ordoRevealStep={ordoRevealStep} />
  if (page.type === 'pause')             return <PauseMobile              page={page} pageIndex={pageIndex} total={total} pName={pName} />
  if (page.type === 'parcours-tiers-payant') return <PauseMobile          page={page} pageIndex={pageIndex} total={total} pName={pName} />
  if (page.type === 'tiers-payant-explication') return (
    <div style={{ minHeight: '100dvh', background: '#03112a', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '32px 24px', textAlign: 'center' }}>
      <div style={{ fontSize: 52, marginBottom: 20 }}>📺</div>
      <h2 style={{ fontSize: 20, fontWeight: 800, color: '#fff', marginBottom: 10 }}>Regardez le grand écran</h2>
      <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.45)', lineHeight: 1.6, maxWidth: 280 }}>
        L&apos;animation explique comment fonctionne le tiers payant complet et partiel.
      </p>
      <div style={{ marginTop: 28, background: 'rgba(74,222,128,0.12)', border: '1px solid rgba(74,222,128,0.3)', borderRadius: 16, padding: '12px 24px' }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: '#4ade80' }}>Dans les deux cas : 0 € reste à charge 🎉</span>
      </div>
    </div>
  )

  if (page.type === 'rembfr-demarche') return (
    <div style={{
      minHeight: '100dvh', background: 'linear-gradient(160deg, #03112a 0%, #001a3d 100%)',
      display: 'flex', flexDirection: 'column', padding: '28px 20px 40px',
      fontFamily: 'inherit',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={72} height={28} style={{ objectFit: 'contain', opacity: 0.7 }} />
        <div style={{ fontSize: 10, fontWeight: 700, color: '#0089ba', textTransform: 'uppercase', letterSpacing: 1.5 }}>Remboursement</div>
      </div>
      <div style={{ fontSize: 10, fontWeight: 700, color: '#0089ba', textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 8 }}>Ma démarche</div>
      <h2 style={{ fontSize: 16, fontWeight: 800, color: '#fff', lineHeight: 1.35, marginBottom: 20 }}>
        Quand un client souhaite se faire rembourser je dois :
      </h2>

      {/* Scénario A */}
      <div style={{ marginBottom: 20 }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10,
          padding: '7px 12px', background: 'rgba(0,137,186,0.1)', border: '1px solid rgba(0,137,186,0.25)', borderRadius: 8,
        }}>
          <span style={{ fontSize: 13 }}>📋</span>
          <div>
            <div style={{ fontSize: 9, fontWeight: 800, color: '#00abe9', textTransform: 'uppercase', letterSpacing: 1 }}>Scénario A</div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.55)' }}>Avec ordonnance valide</div>
          </div>
        </div>
        {[
          "Prendre l'ordonnance, la carte Vitale et la mutuelle.",
          "Aller sur AMELIPRO pour verifier le dernier remboursement.",
          "Faire le Test Supreme (sauf CSS → 1=1 directement).",
          "Retourner voir le client et adapter le discours.",
        ].slice(0, rembfrDemarcheA || 0).map((txt, i) => (
          <div key={i} style={{
            display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 8,
            padding: '10px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 10,
          }}>
            <div style={{ width: 22, height: 22, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,171,233,0.15)', fontSize: 11, fontWeight: 900, color: '#00abe9' }}>{i + 1}</div>
            <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.8)', lineHeight: 1.45 }}>{txt}</span>
          </div>
        ))}
        {!rembfrDemarcheA && (
          <div style={{ padding: '12px 14px', background: 'rgba(0,137,186,0.06)', border: '1px dashed rgba(0,137,186,0.25)', borderRadius: 10, textAlign: 'center', fontSize: 12, color: 'rgba(255,255,255,0.45)' }}>
            👀 Le formateur va révéler les étapes une par une…
          </div>
        )}
      </div>

      {/* Scénario B */}
      <div style={{ marginBottom: 20 }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10,
          padding: '7px 12px', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)', borderRadius: 8,
        }}>
          <span style={{ fontSize: 13 }}>🚫</span>
          <div>
            <div style={{ fontSize: 9, fontWeight: 800, color: '#f59e0b', textTransform: 'uppercase', letterSpacing: 1 }}>Scénario B</div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.55)' }}>Sans ordonnance valide</div>
          </div>
        </div>
        {[
          "Prendre la carte Vitale et verifier la mutuelle.",
          "Aller sur AMELIPRO pour verifier le dernier remboursement.",
          "Si ok → inscrire en examen de vue et obtenir ordonnance via LYLEOO.",
          "Faire le Test Supreme avec l'ordonnance (sauf CSS → 1=1).",
        ].slice(0, rembfrDemarcheB || 0).map((txt, i) => (
          <div key={i} style={{
            display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 8,
            padding: '10px 12px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 10,
          }}>
            <div style={{ width: 22, height: 22, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(245,158,11,0.15)', fontSize: 11, fontWeight: 900, color: '#f59e0b' }}>{i + 1}</div>
            <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.8)', lineHeight: 1.45 }}>{txt}</span>
          </div>
        ))}
        {!rembfrDemarcheB && (
          <div style={{ padding: '12px 14px', background: 'rgba(245,158,11,0.06)', border: '1px dashed rgba(245,158,11,0.25)', borderRadius: 10, textAlign: 'center', fontSize: 12, color: 'rgba(255,255,255,0.45)' }}>
            👀 Le formateur va révéler les étapes une par une…
          </div>
        )}
      </div>

      {/* Note bas */}
      <div style={{
        padding: '12px 14px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: 10, fontSize: 12, color: 'rgba(255,255,255,0.5)', lineHeight: 1.6,
      }}>
        <strong style={{ color: 'rgba(255,255,255,0.7)' }}>Si le client n&apos;a pas droit au remboursement :</strong> proposer l&apos;offre <strong style={{ color: '#fff' }}>1=1</strong> ou <strong style={{ color: '#fff' }}>Classique</strong> a ses frais.
      </div>
    </div>
  )

  if (page.type === 'rembfr-supreme') return (
    <div style={{
      minHeight: '100dvh', background: 'linear-gradient(160deg, #03112a 0%, #001a3d 100%)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      padding: '40px 20px', textAlign: 'center',
    }}>
      <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={88} height={34} style={{ objectFit: 'contain', marginBottom: 32, opacity: 0.7 }} />
      <div style={{
        display: 'inline-flex', alignItems: 'center', gap: 6,
        background: 'rgba(0,137,186,0.15)', border: '1px solid rgba(0,137,186,0.35)',
        borderRadius: 20, padding: '4px 14px', fontSize: 11, fontWeight: 700, color: '#00abe9',
        textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 20,
      }}>
        🏥 LPT Santé · Test Suprême
      </div>
      <div style={{ fontSize: 24, fontWeight: 900, color: '#fff', marginBottom: 12 }}>Test Supreme</div>
      <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.45)', lineHeight: 1.6, maxWidth: 260 }}>
        Le formateur révèle les résultats.<br />Regardez l&apos;écran de diffusion.
      </p>
      <div style={{ marginTop: 28, display: 'flex', gap: 12 }}>
        <div style={{ padding: '10px 20px', background: 'rgba(74,222,128,0.1)', border: '1px solid rgba(74,222,128,0.25)', borderRadius: 12, fontSize: 13, fontWeight: 700, color: '#4ade80' }}>
          Accepté → Parcours Suprême
        </div>
        <div style={{ padding: '10px 20px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 12, fontSize: 13, fontWeight: 700, color: '#f87171' }}>
          Refusé → Parcours 1=1
        </div>
      </div>
      <div style={{ marginTop: 16, fontSize: 13, fontWeight: 700, color: 'rgba(255,255,255,0.5)' }}>
        Dans les deux cas : 2 paires pour 0 € 🎉
      </div>
    </div>
  )
  if (page.type === 'lpt-sante-intro')        return <LptSanteIntroMobile       page={page} pName={pName} />
  if (page.type === 'lpt-sante-explication') return <LptSanteExplicationMobile />
  if (page.type === 'lpt-sante-pec')         return <LptSantePecMobile />
  if (page.type === 'montage-question') return <PauseMobile page={page} pageIndex={pageIndex} total={total} pName={pName} />
  if (page.type === 'montage-info')     return <MontageInfoMobile page={page} />
  if (page.type === 'montage-upgrade') return (
    <div style={{ minHeight: '100dvh', background: 'linear-gradient(160deg, #03112a 0%, #001a3d 100%)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 24px', textAlign: 'center' }}>
      <div style={{ fontSize: 52, marginBottom: 20 }}>⬆️</div>
      <h2 style={{ fontSize: 20, fontWeight: 800, color: '#fff', marginBottom: 10 }}>Regardez le diffuseur</h2>
      <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.45)', lineHeight: 1.6, maxWidth: 280 }}>
        Le formateur fait défiler la gamme de traitements en direct sur le grand écran.
      </p>
    </div>
  )
  if (page.type === 'outlet-flow') return (
    <div style={{ minHeight: '100dvh', background: 'linear-gradient(160deg, #03112a 0%, #001a3d 100%)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 24px', textAlign: 'center' }}>
      <div style={{ fontSize: 52, marginBottom: 20 }}>{page.icon || '📦'}</div>
      <h2 style={{ fontSize: 20, fontWeight: 800, color: '#fff', marginBottom: 10 }}>Regardez le diffuseur</h2>
      <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.45)', lineHeight: 1.6, maxWidth: 280 }}>{page.sousTitre}</p>
    </div>
  )

  if (page.type === 'rembfr-conditions') {
    const revealed = rembfrRevealed || []
    const ordoRevealed = revealed.includes('ordonnance')
    const delaisRevealed = revealed.includes('delais')
    return (
      <div style={{ minHeight: '100dvh', background: 'linear-gradient(160deg, #03112a 0%, #001a3d 100%)', display: 'flex', flexDirection: 'column', padding: '28px 20px 40px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
          <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={72} height={28} style={{ objectFit: 'contain', opacity: 0.7 }} />
          <div style={{ fontSize: 10, fontWeight: 700, color: '#0089ba', textTransform: 'uppercase', letterSpacing: 1.5 }}>Remboursement</div>
        </div>
        <div style={{ fontSize: 10, fontWeight: 700, color: '#0089ba', textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 8 }}>Les 3 conditions</div>
        <h2 style={{ fontSize: 16, fontWeight: 800, color: '#fff', lineHeight: 1.35, marginBottom: 20 }}>Pour être remboursé, le client doit :</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Condition 1 — toujours visible */}
          <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', borderRadius: 14, padding: '16px 18px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <span style={{ fontSize: 16 }}>🏥</span>
              <span style={{ fontSize: 10, fontWeight: 700, color: '#0089ba' }}>01</span>
              <span style={{ fontSize: 14, fontWeight: 800, color: '#fff' }}>Couverture SS + mutuelle / CSS</span>
            </div>
            <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.5)', margin: 0, lineHeight: 1.5 }}>Être couvert par la Sécurité Sociale et une mutuelle complémentaire ou la Complémentaire Santé Solidaire.</p>
          </div>
          {/* Condition 2 — révélée par le formateur */}
          {ordoRevealed && (
            <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', borderRadius: 14, padding: '16px 18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <span style={{ fontSize: 16 }}>📋</span>
                <span style={{ fontSize: 10, fontWeight: 700, color: '#0089ba' }}>02</span>
                <span style={{ fontSize: 14, fontWeight: 800, color: '#fff' }}>Ordonnance en cours de validité</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
                {[{ label: 'Moins de 16 ans', duree: '1 an', color: '#f59e0b' }, { label: 'De 16 à 42 ans', duree: '5 ans', color: '#00abe9' }, { label: '43 ans et plus', duree: '3 ans', color: '#a78bfa' }].map(r => (
                  <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', background: 'rgba(255,255,255,0.03)', borderRadius: 8 }}>
                    <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.6)' }}>{r.label}</span>
                    <span style={{ fontSize: 13, fontWeight: 800, color: r.color }}>{r.duree}</span>
                  </div>
                ))}
              </div>
              <div style={{ padding: '8px 10px', background: 'rgba(201,162,39,0.08)', border: '1px solid rgba(201,162,39,0.2)', borderRadius: 8 }}>
                <div style={{ fontSize: 10, fontWeight: 800, color: '#c9a227', marginBottom: 3 }}>💡 Pas d'ordonnance valable ? → LYLEOO</div>
                <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.5)', lineHeight: 1.5 }}>Disponible en magasin pour les +18 ans. À utiliser uniquement pour débloquer un remboursement.</div>
              </div>
            </div>
          )}
          {/* Condition 3 — révélée par le formateur */}
          {delaisRevealed && (
            <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)', borderRadius: 14, padding: '16px 18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <span style={{ fontSize: 16 }}>📅</span>
                <span style={{ fontSize: 10, fontWeight: 700, color: '#0089ba' }}>03</span>
                <span style={{ fontSize: 14, fontWeight: 800, color: '#fff' }}>Délais de renouvellement</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ padding: '8px 10px', background: 'rgba(245,158,11,0.07)', border: '1px solid rgba(245,158,11,0.18)', borderRadius: 8 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: '#f59e0b', marginBottom: 3 }}>Moins de 16 ans</div>
                  <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.65)', lineHeight: 1.5 }}>Tous les ans · <strong style={{ color: '#fff' }}>Sans délai</strong> si changement ≥ 0,50</div>
                </div>
                <div style={{ padding: '8px 10px', background: 'rgba(0,171,233,0.07)', border: '1px solid rgba(0,171,233,0.18)', borderRadius: 8 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: '#00abe9', marginBottom: 3 }}>16 ans et plus</div>
                  <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.65)', lineHeight: 1.5 }}>Tous les <strong style={{ color: '#fff' }}>2 ans</strong> · Anticipé à partir de <strong style={{ color: '#fff' }}>1 an et 1 jour</strong> si changement ≥ 0,50</div>
                </div>
                <div style={{ padding: '6px 10px', background: 'rgba(255,255,255,0.03)', borderRadius: 8, fontSize: 10, color: 'rgba(255,255,255,0.4)' }}>
                  💻 Vérifiable sur <strong style={{ color: '#00abe9' }}>AMELIPRO</strong> avec le numéro de sécu du patient
                </div>
              </div>
            </div>
          )}
          {/* Indication d'attente si rien n'est encore révélé */}
          {!ordoRevealed && !delaisRevealed && (
            <div style={{ padding: '16px 18px', background: 'rgba(0,137,186,0.06)', border: '1px dashed rgba(0,137,186,0.25)', borderRadius: 14, textAlign: 'center' }}>
              <div style={{ fontSize: 20, marginBottom: 8 }}>👀</div>
              <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.45)', lineHeight: 1.5 }}>Le formateur va révéler les conditions une par une…</div>
            </div>
          )}
        </div>
      </div>
    )
  }

  if (page.type === 'parcours-rembourses-offres') return (
    <div style={{ minHeight: '100dvh', background: 'linear-gradient(160deg, #03112a 0%, #001a3d 100%)', display: 'flex', flexDirection: 'column', padding: '28px 20px 40px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={72} height={28} style={{ objectFit: 'contain', opacity: 0.7 }} />
        <div style={{ fontSize: 10, fontWeight: 700, color: '#0089ba', textTransform: 'uppercase', letterSpacing: 1.5 }}>Parcours remboursés</div>
      </div>
      <div style={{ fontSize: 10, fontWeight: 700, color: '#0089ba', textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 8 }}>Les offres</div>
      <h2 style={{ fontSize: 16, fontWeight: 800, color: '#fff', lineHeight: 1.35, marginBottom: 20 }}>Les offres remboursées LPT</h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Suprême */}
        <div style={{ background: 'rgba(139,113,134,0.1)', border: '1px solid rgba(139,113,134,0.35)', borderRadius: 14, padding: '18px' }}>
          <div style={{ fontSize: 18, fontWeight: 900, color: '#8B7186', marginBottom: 12 }}>Suprême</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {['1 paire achetée, une paire offerte', 'Choix sur tout le magasin (montures et verres)', 'Verres Origine France Garantie', 'Uniquement avec tiers payant complet', 'Non compatible avec la CSS'].map((p, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ width: 5, height: 5, borderRadius: '50%', background: '#8B7186', marginTop: 6, flexShrink: 0 }} />
                <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.75)', lineHeight: 1.5 }}>{p}</span>
              </div>
            ))}
          </div>
        </div>
        {/* 1=1 */}
        <div style={{ background: 'rgba(106,173,84,0.08)', border: '1px solid rgba(106,173,84,0.28)', borderRadius: 14, padding: '18px' }}>
          <div style={{ fontSize: 18, fontWeight: 900, color: '#6aad54', marginBottom: 12 }}>1=1 100% Santé</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
            {['1 paire achetée, une paire offerte', 'Sur tout le magasin (montures et verres au choix)', 'Tarifs 100% Santé : 0 € de reste à charge quelle que soit la mutuelle'].map((p, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ width: 5, height: 5, borderRadius: '50%', background: '#6aad54', marginTop: 6, flexShrink: 0 }} />
                <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.75)', lineHeight: 1.5 }}>{p}</span>
              </div>
            ))}
          </div>
          <div style={{ padding: '8px 10px', background: 'rgba(255,255,255,0.04)', borderLeft: '2px solid #6aad54', borderRadius: '0 8px 8px 0' }}>
            <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)', fontStyle: 'italic', lineHeight: 1.6 }}>Le 100% Santé est un dispositif légal qui garantit des lunettes entièrement remboursées par la Sécu et la mutuelle — sans aucun reste à charge pour le client.</span>
          </div>
        </div>
      </div>
    </div>
  )

  if (page.type === 'saisie-interactive') return <SaisieInteractiveMobile page={page} pageIndex={pageIndex} total={total} pName={pName} moduleId={moduleId} />
  if (page.type === 'entrainement-oral')  return <QuestionsGameParticipantView pName={pName} moduleId="optique" questionIdx={entrainementQ} vfCorrect={entrainementVfCorrect} clearTs={entrainementClearTs} customQText={entrainementCustomQText} questions={ENTRAINEMENT_QUESTIONS} />

  // Freins à l'achat — saisie libre
  if (page.type === 'freins') return <FreinsInputMobile page={page} pName={pName || 'Anonyme'} />

  // Montures : matériaux — saisie libre
  if (page.type === 'montures-materiaux') return <MonturesMateriauxMobile page={page} pName={pName || 'Anonyme'} />

  // Prix moyen — saisie numérique
  if (page.type === 'prix') return <PrixInputMobile page={page} pName={pName || 'Anonyme'} />

  // Ventes opticien — saisie numérique
  if (page.type === 'ventes-opticien') {
    return <VentesOpticienMobile page={page} pName={pName || 'Anonyme'} />
  }

  // Promesse — saisie libre
  if (page.type === 'promesse') return <PromesseInputMobile page={page} pName={pName || 'Anonyme'} />

  // Force LPT — liste progressive (écran neutre si vidéo en cours)
  if (page.type === 'force-lpt') {
    if (modelePoint !== null) return (
      <div style={{ minHeight: '100dvh', background: 'linear-gradient(160deg, #03112a 0%, #001e40 100%)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 24px', textAlign: 'center' }}>
        <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={120} height={45} style={{ objectFit: 'contain', marginBottom: 40 }} />
        <div style={{ fontSize: 32, marginBottom: 16 }}>📺</div>
        <div style={{ fontSize: 11, fontWeight: 700, color: '#00abe9', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 12 }}>Notre modèle · Formation Journée 1</div>
        <p style={{ fontSize: 16, color: 'rgba(255,255,255,0.45)', lineHeight: 1.6 }}>Regardez l&apos;écran.<br />Une vidéo est diffusée.</p>
      </div>
    )
    return <ForceLPTMobile page={page} pageIndex={pageIndex} total={total} />
  }

  // Progressif module types
  const isProgressif = moduleLabel?.includes('Progressif')
  if (page.type === 'cours' && isProgressif)
    return <ProgressifCoursMobile page={page} pageIndex={pageIndex} total={total} />
  if (page.type === 'zone-interactif') return <ZoneInteractifMobile page={page} pName={pName || 'Anonyme'} progZoneQ={progZoneQ} progZoneResponses={progZoneResponses} />
  if (page.type === 'prog-retour')     return <RetourTerrainMobile  page={page} pName={pName || 'Anonyme'} />
  if (page.type === 'prog-objections') return <JeuObjectionsMobile  page={page} pName={pName || 'Anonyme'} progObjectionIdx={progObjectionIdx} progObjectionResponses={progObjectionResponses} />

  // Chiffres clés LPT
  if (page.type === 'chiffres') return (
    <div style={{
      minHeight: '100dvh',
      background: 'linear-gradient(160deg, #03112a 0%, #0a2a5c 100%)',
      display: 'flex', flexDirection: 'column',
      padding: '32px 20px 40px',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 }}>
        <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={80} height={30} style={{ objectFit: 'contain', opacity: 0.7 }} />
        <div style={{ display: 'flex', gap: 5 }}>
          {Array(total).fill(0).map((_, i) => (
            <div key={i} style={{ height: 4, borderRadius: 2, width: i === pageIndex ? 16 : 4, background: i === pageIndex ? '#00abe9' : 'rgba(255,255,255,0.2)', transition: 'all .3s' }} />
          ))}
        </div>
      </div>
      <div style={{ fontSize: 10, fontWeight: 700, color: '#00abe9', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 8 }}>Chiffres clés</div>
      <div style={{ fontSize: 18, fontWeight: 800, color: '#fff', marginBottom: 24, lineHeight: 1.3 }}>{page.titre}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {(page.stats || []).map((stat, i) => (
          <div key={i} style={{
            display: 'flex', alignItems: 'center', gap: 14,
            background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)',
            borderLeft: `4px solid ${stat.color}`,
            borderRadius: 14, padding: '14px 16px',
          }}>
            <div style={{ fontSize: 18, fontWeight: 900, color: '#fff', minWidth: 90 }}>{stat.value}</div>
            <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.55)', fontWeight: 500, lineHeight: 1.4 }}>{stat.label}</div>
          </div>
        ))}
      </div>
    </div>
  )

  // Vidéo LPT — écran passif
  if (page.type === 'video-lpt') return (
    <div style={{
      minHeight: '100dvh',
      background: 'linear-gradient(160deg, #03112a 0%, #0a2a5c 100%)',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      padding: '40px 24px', textAlign: 'center',
    }}>
      <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={110} height={42}
        style={{ objectFit: 'contain', marginBottom: 44 }} />
      <div style={{
        width: 72, height: 72, borderRadius: '50%',
        background: 'rgba(0,171,233,0.12)', border: '2px solid rgba(0,171,233,0.25)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 34, marginBottom: 24,
        boxShadow: '0 0 32px rgba(0,171,233,0.15)',
      }}>🎬</div>
      <div style={{ fontSize: 22, fontWeight: 800, color: '#fff', lineHeight: 1.3, marginBottom: 10 }}>
        Vidéo en cours
      </div>
      <div style={{ fontSize: 15, color: 'rgba(255,255,255,0.45)', lineHeight: 1.6, maxWidth: 280, marginBottom: 36 }}>
        Regardez l&apos;écran de diffusion
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {[0, 1, 2].map(i => (
          <div key={i} style={{
            width: 7, height: 7, borderRadius: '50%', background: '#00abe9',
            animation: `waitDot 1.4s ease-in-out ${i * 0.25}s infinite`,
          }} />
        ))}
      </div>
    </div>
  )

  // Naissance LPT — écran passif
  if (page.type === 'naissance') return (
    <div style={{
      minHeight: '100dvh',
      background: 'linear-gradient(160deg, #03112a 0%, #0a2a5c 100%)',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      padding: '40px 24px', textAlign: 'center',
    }}>
      <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={110} height={42}
        style={{ objectFit: 'contain', marginBottom: 44 }} />
      <div style={{
        width: 72, height: 72, borderRadius: '50%',
        background: 'rgba(0,171,233,0.12)', border: '2px solid rgba(0,171,233,0.25)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 34, marginBottom: 24,
        boxShadow: '0 0 32px rgba(0,171,233,0.15)',
      }}>👂</div>
      <div style={{ fontSize: 22, fontWeight: 800, color: '#fff', lineHeight: 1.3, marginBottom: 10 }}>
        Le formateur parle
      </div>
      <div style={{ fontSize: 15, color: 'rgba(255,255,255,0.45)', lineHeight: 1.6, maxWidth: 280, marginBottom: 36 }}>
        Écoutez et regardez l&apos;écran de diffusion
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {[0, 1, 2].map(i => (
          <div key={i} style={{
            width: 7, height: 7, borderRadius: '50%', background: '#00abe9',
            animation: `waitDot 1.4s ease-in-out ${i * 0.25}s infinite`,
          }} />
        ))}
      </div>
    </div>
  )

  // Entreprise module types
  if (['impact','probleme','timeline','piliers','steps','machines','cases','visages','croissance','mission'].includes(page.type))
    return <EntreprisePageMobile page={page} pageIndex={pageIndex} total={total} />

  // SAV modules (Retraits, Ajustages, RAZ)
  if (page.type === 'sav-brainstorm') return <SAVBrainstormMobile page={page} moduleId={moduleId} pName={pName} />
  if (page.type === 'sav-content') return <SAVContentMobile page={page} pageIndex={pageIndex} total={total} />

  // Types de verres — verre progressif
  if (page.type === 'progressif') return (
    <div style={{
      minHeight: '100dvh',
      background: 'linear-gradient(160deg, #03112a 0%, #0d1d3a 50%, #100820 100%)',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      padding: '40px 24px',
    }}>
      <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={72} height={28}
        style={{ objectFit: 'contain', opacity: 0.6, marginBottom: 32 }} />
      <div style={{
        display: 'inline-block',
        background: 'rgba(124,58,237,0.18)', border: '1px solid rgba(124,58,237,0.4)',
        borderRadius: 20, padding: '4px 16px',
        fontSize: 10, fontWeight: 700, color: '#a78bfa',
        textTransform: 'uppercase', letterSpacing: 2, marginBottom: 14,
      }}>Types de verres · Journée 1</div>
      <div style={{ fontSize: 28, fontWeight: 900, color: '#fff', textAlign: 'center', lineHeight: 1.2, marginBottom: 32 }}>
        Le Verre Progressif
      </div>
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{
          position: 'absolute', inset: -30, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(124,58,237,0.25) 0%, transparent 70%)',
          animation: 'haloBreath 3.5s ease-in-out infinite',
        }} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/verre-prog.png"
          alt="Verre progressif"
          style={{
            width: 240, height: 'auto', display: 'block', position: 'relative', zIndex: 1,
            animation: 'verreFloat 5s ease-in-out infinite',
            filter: 'drop-shadow(0 0 32px rgba(124,58,237,0.6)) drop-shadow(0 12px 24px rgba(0,0,0,0.5))',
          }}
        />
      </div>
    </div>
  )

  // Par défaut, le tel n'a rien de spécifique à afficher pour cette page (le contenu
  // détaillé — points, animations… — est réservé à l'écran diffuseur). On évite donc
  // toute illustration/avatar décoratifs sans rapport avec le module, et on se contente
  // d'indiquer clairement de suivre le diffuseur et le formateur.
  return (
    <div style={{
      minHeight: '100dvh',
      background: `linear-gradient(160deg, #03112a 0%, #0a2a5c 65%, ${page.color || '#00abe9'}15 100%)`,
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      padding: '40px 24px', textAlign: 'center',
    }}>
      <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={110} height={42}
        style={{ objectFit: 'contain', marginBottom: 40 }} />

      <div key={key} style={{ animation: 'fadeSlideUp .5s ease forwards' }}>
        <div style={{
          display: 'inline-block',
          background: `${page.color || '#00abe9'}20`, border: `1px solid ${page.color || '#00abe9'}40`,
          borderRadius: 20, padding: '3px 14px',
          fontSize: 10, fontWeight: 700, color: page.color || '#00abe9',
          textTransform: 'uppercase', letterSpacing: 1.2, marginBottom: 12,
        }}>{moduleLabel || 'Formation LPT'}</div>
        <div style={{ fontSize: 22, fontWeight: 800, color: '#fff', lineHeight: 1.3, marginBottom: 10 }}>
          {page.titre}
        </div>
        <div style={{ fontSize: 15, color: 'rgba(255,255,255,0.45)', lineHeight: 1.6, maxWidth: 300, marginBottom: 36 }}>
          Regardez l&apos;écran de diffusion et suivez le formateur
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {[0, 1, 2].map(i => (
          <div key={i} style={{
            width: 7, height: 7, borderRadius: '50%', background: page.color || '#00abe9',
            animation: `waitDot 1.4s ease-in-out ${i * 0.25}s infinite`,
          }} />
        ))}
      </div>

      {total > 1 && (
        <div style={{ display: 'flex', gap: 6, marginTop: 32 }}>
          {Array(total).fill(0).map((_, i) => (
            <div key={i} style={{
              height: 4, borderRadius: 2,
              width: i === pageIndex ? 20 : 4,
              background: i === pageIndex ? (page.color || '#00abe9') : 'rgba(255,255,255,0.2)',
              transition: 'all .4s ease',
            }} />
          ))}
        </div>
      )}
    </div>
  )
}

function RhAccessDenied({ message }) {
  return (
    <div style={{
      minHeight: '100dvh',
      background: 'linear-gradient(160deg, #03112a 0%, #0a2a5c 100%)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      padding: '40px 24px', textAlign: 'center',
    }}>
      <Image src="/assets/logo-lpt.png" alt="LPT" width={160} height={60} style={{ objectFit: 'contain', marginBottom: 32 }} />
      <h2 style={{ fontSize: 20, fontWeight: 700, color: '#fff', marginBottom: 12 }}>Accès refusé</h2>
      <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.55)', maxWidth: 360, lineHeight: 1.6 }}>{message}</p>
      <a href="/" style={{
        marginTop: 28, background: '#00abe9', color: '#fff', padding: '12px 24px',
        borderRadius: 12, fontSize: 14, fontWeight: 600, textDecoration: 'none',
      }}>Retour à l&apos;accueil</a>
    </div>
  )
}

// Pas de reconnexion automatique : le formé doit toujours ressaisir nom et
// prénom lui-même (pas de lecture du dernier nom connu en localStorage).
function RhParticipantGate({ children }) {
  const [nom, setNom] = useState('')
  const [prenom, setPrenom] = useState('')
  // Reconnexion auto sur simple rafraîchissement (F5, écran verrouillé...) :
  // sessionStorage survit à un rechargement mais disparaît à la fermeture de
  // l'onglet/l'appli — un formé qui recharge n'a pas à ressaisir son nom, un
  // formé qui ferme et rouvre (autre visiteur sur un tel dédié) si.
  const [submitted, setSubmitted] = useState(() => {
    if (typeof window === 'undefined') return ''
    const stillAlive = sessionStorage.getItem('participant_tab_alive')
    const saved = localStorage.getItem('participant_name')
    return (stillAlive && saved) || ''
  })
  const [status, setStatus] = useState('idle')
  const [canonicalName, setCanonicalName] = useState('')
  const [denyMessage, setDenyMessage] = useState('')

  const canJoin = nom.trim().length > 0 && prenom.trim().length > 0
  const handleJoin = () => { if (canJoin) setSubmitted(`${nom.trim()} ${prenom.trim()}`) }

  useEffect(() => {
    if (!submitted) return
    let cancelled = false
    setStatus('loading')
    ;(async () => {
      const raw = submitted.trim()
      const resolved = await resolveParticipantName(raw)
      if (!resolved.ok) {
        if (!cancelled) {
          setDenyMessage(
            resolved.reason === 'no_list'
              ? 'Liste RH indisponible. Le formateur doit importer « Entrées de la semaine ».'
              : resolved.reason === 'need_full_name'
                ? 'Saisissez nom et prénom (comme sur la ligne bleue « Connexion : … »).'
                : resolved.reason === 'ambiguous_prenom'
                  ? 'Plusieurs personnes portent ce prénom — précisez aussi votre nom de famille.'
                  : 'Nom non reconnu. Vérifiez nom et prénom comme sur la liste RH.'
          )
          setStatus('denied')
        }
        return
      }

      // Même logique de résolution/auto-réparation de salle que la connexion
      // classique (écran d'accueil) : un code de salle périmé (raccourci
      // enregistré sur un téléphone dédié, ancienne session...) est purgé et
      // remplacé par la salle ouverte du jour, au lieu de rester bloqué dessus.
      const roomResolved = await resolveParticipantSessionCode(resolved.entry)
      if (!roomResolved.ok) {
        if (!cancelled) {
          setDenyMessage(participantJoinBlockedMessage(roomResolved.reason, roomResolved.message))
          setStatus('denied')
        }
        return
      }
      const session = roomResolved.session
      if (session?.status === 'ended') {
        if (!cancelled) {
          setDenyMessage('Cette session est terminée.')
          setStatus('denied')
        }
        return
      }
      if (!canParticipantJoinSession(session, resolved.entry)) {
        if (!cancelled) {
          setDenyMessage(getCategoryJoinDeniedMessage(session, resolved.entry))
          setStatus('denied')
        }
        return
      }

      const canonical = resolved.canonicalName
      if (typeof window !== 'undefined') {
        localStorage.setItem('participant_name', canonical)
        sessionStorage.setItem('participant_tab_alive', '1')
      }
      try {
        await ensureSession(roomResolved.code)
        await sbUpsert('participants', {
          session_code: roomResolved.code,
          name: canonical,
          joined_at: new Date().toISOString(),
          left_at: null,
          last_seen_at: new Date().toISOString(),
        }, 'session_code,name')
      } catch (e) {
        console.warn('participant upsert (module QR)', e)
      }
      if (!cancelled) {
        setCanonicalName(canonical)
        setStatus('ok')
      }
    })()
    return () => { cancelled = true }
  }, [submitted])

  if (status === 'loading') return <WaitingScreen />
  if (status === 'denied') return <RhAccessDenied message={denyMessage} />
  if (status === 'ok') return children(canonicalName)

  return (
    <div style={{
      minHeight: '100dvh',
      background: 'linear-gradient(160deg, #03112a 0%, #0a2a5c 100%)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      padding: '40px 24px',
    }}>
      <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={160} height={60} style={{ objectFit: 'contain', marginBottom: 32 }} />
      <div style={{ width: '100%', maxWidth: 340 }}>
        <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.55)', textAlign: 'center', marginBottom: 18, lineHeight: 1.5 }}>
          Saisissez votre nom et prénom pour rejoindre la formation.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <input
            className="finput"
            type="text"
            placeholder="Nom"
            value={nom}
            onChange={e => setNom(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleJoin()}
            autoComplete="family-name"
          />
          <input
            className="finput"
            type="text"
            placeholder="Prénom"
            value={prenom}
            onChange={e => setPrenom(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleJoin()}
            autoComplete="given-name"
          />
        </div>
        <button
          className="gbtn"
          style={{ width: '100%', marginTop: 10, opacity: canJoin ? 1 : 0.55 }}
          onClick={handleJoin}
          disabled={!canJoin}
        >
          Rejoindre →
        </button>
      </div>
    </div>
  )
}

function ParticipantPlanningScreen({ planningDay }) {
  const jour = PLANNING_JOURS.find(j => j.id === planningDay)
  if (!jour) return <WaitingScreen />

  return (
    <div style={{ minHeight: '100dvh', background: 'linear-gradient(160deg, #03112a 0%, #0a2a5c 100%)', display: 'flex', flexDirection: 'column', padding: '32px 20px 40px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 }}>
        <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={80} height={30} style={{ objectFit: 'contain', opacity: 0.7 }} />
        <div style={{ background: `${jour.color}20`, border: `1px solid ${jour.color}50`, borderRadius: 20, padding: '4px 14px', fontSize: 11, fontWeight: 700, color: jour.color, textTransform: 'uppercase', letterSpacing: 1 }}>{jour.jour}</div>
      </div>

      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 26, fontWeight: 900, color: '#fff', marginBottom: 6 }}>{jour.label}</div>
        <div style={{ width: 40, height: 3, borderRadius: 2, background: jour.color }} />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: 1 }}>
        {jour.blocs.map((bloc, i) => {
          const isPause = bloc.titre === 'Pause déjeuner'
          if (isPause) return (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0' }}>
              <div style={{ flex: 1, height: 1, background: 'rgba(245,158,11,0.3)' }} />
              <div style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', borderRadius: 20, padding: '5px 16px', fontSize: 11, fontWeight: 700, color: '#f59e0b', textTransform: 'uppercase', letterSpacing: 1, whiteSpace: 'nowrap' }}>
                {bloc.horaire && <span style={{ opacity: 0.7, marginRight: 8 }}>{bloc.horaire}</span>}Pause déjeuner
              </div>
              <div style={{ flex: 1, height: 1, background: 'rgba(245,158,11,0.3)' }} />
            </div>
          )
          return (
            <div key={i} style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderTop: `2px solid ${jour.color}`, borderRadius: 14, padding: '16px 16px' }}>
              {bloc.horaire && (
                <div style={{ fontSize: 10, fontWeight: 700, color: jour.color, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 }}>{bloc.horaire}</div>
              )}
              <div style={{ fontSize: 15, fontWeight: 800, color: '#fff', marginBottom: bloc.items.length > 0 ? 10 : 0 }}>{bloc.titre}</div>
              {bloc.items.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {bloc.items.map((item, j) => (
                    <div key={j} style={{
                      background: 'rgba(255,255,255,0.06)',
                      border: '1px solid rgba(255,255,255,0.09)',
                      borderLeft: `2px solid ${jour.color}60`,
                      borderRadius: 8, padding: '7px 12px',
                      fontSize: 12, color: 'rgba(255,255,255,0.75)',
                      fontWeight: 500, lineHeight: 1.4,
                    }}>{item}</div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function useParticipantFullscreen() {
  const [isFS, setIsFS] = useState(false)
  useEffect(() => {
    const handler = () => setIsFS(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', handler)
    document.addEventListener('webkitfullscreenchange', handler)
    return () => {
      document.removeEventListener('fullscreenchange', handler)
      document.removeEventListener('webkitfullscreenchange', handler)
    }
  }, [])
  const toggle = () => {
    if (!document.fullscreenElement) {
      const el = document.documentElement
      if (el.requestFullscreen) el.requestFullscreen()
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen()
    } else {
      if (document.exitFullscreen) document.exitFullscreen()
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen()
    }
  }
  return { isFS, toggle }
}

function DisconnectChip({ pName, onDisconnect }) {
  const [open, setOpen] = useState(false)
  const [showIOSGuide, setShowIOSGuide] = useState(false)
  const prenom = extractPrenom(pName)
  const { isFS, toggle: toggleFS } = useParticipantFullscreen()
  const isIOS = typeof window !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent)
  const isStandalone = typeof window !== 'undefined' && (window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches)

  const handleFullscreen = () => {
    if (isIOS) { setShowIOSGuide(v => !v); return }
    toggleFS()
  }

  const handleDisconnect = () => {
    localStorage.removeItem('participant_name')
    localStorage.removeItem('participant_prenom')
    if (onDisconnect) {
      onDisconnect()
    } else {
      window.location.reload()
    }
  }

  return (
    <div style={{ position: 'fixed', top: 14, right: 14, zIndex: 1000, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,255,255,0.15)',
          borderRadius: 20, padding: '10px 16px', minHeight: 40,
          color: 'rgba(255,255,255,0.7)', fontSize: 13, fontWeight: 600,
          cursor: 'pointer', fontFamily: 'inherit',
          backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', gap: 6,
        }}
      >
        <span style={{ fontSize: 14 }}>👤</span>
        {prenom}
      </button>
      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
          <button
            onClick={handleFullscreen}
            style={{
              background: 'rgba(0,137,186,0.2)', border: '1px solid rgba(0,171,233,0.4)',
              borderRadius: 12, padding: '8px 16px',
              color: '#7dd3fc', fontSize: 13, fontWeight: 700,
              cursor: 'pointer', fontFamily: 'inherit',
              backdropFilter: 'blur(8px)',
              whiteSpace: 'nowrap',
            }}
          >
            {isIOS ? (isStandalone ? '✓ Plein écran' : '⛶ Plein écran') : (isFS ? '⊠ Quitter' : '⛶ Plein écran')}
          </button>
          {showIOSGuide && (
            <div style={{
              background: 'rgba(0,0,0,0.7)', border: '1px solid rgba(255,255,255,0.15)',
              borderRadius: 10, padding: '10px 12px',
              fontSize: 12, color: 'rgba(255,255,255,0.8)', lineHeight: 1.5, maxWidth: 220,
              backdropFilter: 'blur(8px)',
            }}>
              Appuie sur <strong>Partager ⬆️</strong> puis <strong>« Sur l'écran d'accueil »</strong>
            </div>
          )}
          <button
            onClick={handleDisconnect}
            style={{
              background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.4)',
              borderRadius: 12, padding: '8px 16px',
              color: '#f87171', fontSize: 13, fontWeight: 700,
              cursor: 'pointer', fontFamily: 'inherit',
              backdropFilter: 'blur(8px)',
              whiteSpace: 'nowrap',
            }}
          >
            Se déconnecter
          </button>
        </div>
      )}
    </div>
  )
}

function AlertPopup({ message, onDismiss }) {
  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 99999,
      background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(6px)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      padding: 32, fontFamily: 'system-ui, sans-serif',
    }}>
      <div style={{
        background: 'linear-gradient(160deg, #1a0a00 0%, #2d1200 100%)',
        border: '2px solid rgba(251,191,36,0.4)',
        borderRadius: 24, padding: '32px 28px', maxWidth: 340, width: '100%',
        textAlign: 'center', boxShadow: '0 24px 80px rgba(0,0,0,0.6)',
      }}>
        <div style={{ fontSize: 64, marginBottom: 16 }}>😠</div>
        <div style={{ fontSize: 17, fontWeight: 700, color: '#fff', lineHeight: 1.5, marginBottom: 24 }}>
          {message}
        </div>
        <button
          onClick={onDismiss}
          style={{
            background: '#fbbf24', border: 'none', borderRadius: 14,
            padding: '14px 28px', fontSize: 15, fontWeight: 700,
            color: '#1a0a00', cursor: 'pointer', fontFamily: 'inherit', width: '100%',
          }}
        >
          J'y retourne ! 🫡
        </button>
      </div>
    </div>
  )
}

function TestResetButton({ pName }) {
  const [confirm, setConfirm] = useState(false)
  const [resetting, setResetting] = useState(false)

  const handleReset = async () => {
    setResetting(true)
    const code = getParticipantSessionCode()
    try {
      const name = encodeURIComponent(pName.trim())
      const sc   = encodeURIComponent(code)
      await Promise.all([
        sbDelete('quiz_answers', `session_code=eq.${sc}&collaborateur=eq.${name}`),
        sbDelete('open_answers', `session_code=eq.${sc}&participant_name=eq.${name}`),
      ])
    } catch (e) { console.error('reset test', e) }
    window.location.reload()
  }

  return (
    <div style={{ position: 'fixed', top: 14, right: 14, zIndex: 99999 }}>
      {confirm ? (
        <div style={{ display: 'flex', gap: 6 }}>
          <button onClick={() => setConfirm(false)} style={{ background: '#374151', border: 'none', color: '#fff', borderRadius: 8, padding: '8px 14px', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }}>
            Annuler
          </button>
          <button onClick={handleReset} disabled={resetting} style={{ background: '#ef4444', border: 'none', color: '#fff', borderRadius: 8, padding: '8px 14px', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
            {resetting ? '…' : '✓ Reset'}
          </button>
        </div>
      ) : (
        <button onClick={() => setConfirm(true)} style={{ background: '#ef4444', border: 'none', color: '#fff', borderRadius: 8, padding: '8px 14px', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 2px 8px rgba(0,0,0,0.4)' }}>
          🔄 Reset
        </button>
      )}
    </div>
  )
}


function ParticipantModuleContent({ forcedModule, forcedPage, pName, sharedStateProp, onDisconnect, trackPresence = true }) {
  const sessionCode = getParticipantSessionCode()
  const [sessionEnded, setSessionEnded] = useState(false)
  const [alertMessage, setAlertMessage] = useState(null)
  const seenAlertsRef = useRef(new Set())
  const alertQueueRef = useRef([])

  useEffect(() => {
    if (!pName || !sessionCode) return
    const pageLoadTs = Date.now()
    const safeName = (pName || '').replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_À-ɏ]/g, '')
    const prefix = `alert__${safeName}__`

    const showNext = () => {
      if (alertQueueRef.current.length > 0) {
        setAlertMessage(alertQueueRef.current.shift())
      }
    }

    const check = async () => {
      const state = await getRoomSharedState(sessionCode).catch(() => ({}))
      const newAlerts = Object.entries(state || {})
        .filter(([k, v]) => k.startsWith(prefix) && v?.ts && v.ts > pageLoadTs && !seenAlertsRef.current.has(k))
        .sort(([, a], [, b]) => a.ts - b.ts)
      for (const [k, v] of newAlerts) {
        seenAlertsRef.current.add(k)
        alertQueueRef.current.push(v.message)
      }
      if (newAlerts.length > 0 && !alertMessage) showNext()
    }
    check()
    const interval = setInterval(check, 5000)
    return () => clearInterval(interval)
  }, [pName, sessionCode])

  // trackPresence=false quand ParticipantView (qui suit déjà la présence en
  // continu) englobe ce composant : sans ça, les deux hooks écrivaient en
  // parallèle sur la même ligne trainer_state (heartbeat + active_time),
  // doublant les collisions d'écriture concurrente pile pendant les
  // modules/quiz — la période où le suivi du temps actif compte le plus
  // (voir alerte activité écran, incident du 13/08).
  useParticipantPresence({
    sessionCode,
    name: pName,
    enabled: trackPresence && !!sessionCode && !!pName && !sessionEnded,
    onSessionEnded: () => setSessionEnded(true),
  })

  // Déconnexion automatique après 45 min d'inactivité (page en arrière-plan)
  useEffect(() => {
    if (!onDisconnect) return
    const TIMEOUT_MS = 45 * 60 * 1000
    let hiddenAt = null
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now()
      } else if (hiddenAt !== null) {
        if (Date.now() - hiddenAt > TIMEOUT_MS) onDisconnect()
        hiddenAt = null
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [onDisconnect])

  // forcedModule = via ParticipantView (polling géré là-bas) → useModuleSync désactivé
  // sans forcedModule = accès direct ?mode=participant → useModuleSync actif
  const sync = useModuleSync({ disabled: forcedModule != null })
  const activeModule  = forcedModule ?? sync.activeModule
  const modulePage    = forcedPage   ?? sync.modulePage
  const sharedState   = sharedStateProp ?? sync.sharedState
  // Dernier écran résultat affiché ({ page, at }) — cf. ResultatAfficheCtx
  const [resultatAffiche, setResultatAffiche] = useState(null)
  const pageCouranteRef = useRef(modulePage)
  pageCouranteRef.current = modulePage
  const [signalerResultat] = useState(() => () => setResultatAffiche({ page: pageCouranteRef.current, at: Date.now() }))
  // Réaffichage à la fin du délai (sinon rien ne redéclenche le rendu)
  const [, setFinDelai] = useState(0)
  useEffect(() => {
    if (!resultatAffiche || !sharedState?.quiz_show_correction) return
    const reste = DUREE_MIN_RESULTAT_MS - (Date.now() - resultatAffiche.at)
    if (reste <= 0) return
    const t = setTimeout(() => setFinDelai(n => n + 1), reste + 50)
    return () => clearTimeout(t)
  }, [resultatAffiche, sharedState?.quiz_show_correction])
  const [planningDay, setPlanningDay]         = useState(null)
  const [tvScreen, setTvScreen]               = useState(null)
  const [progZoneQ, setProgZoneQ]             = useState(null)
  const [progZoneResponses, setProgZoneResponses] = useState({})
  const [progObjectionIdx, setProgObjectionIdx]   = useState(null)
  const [progObjectionResponses, setProgObjectionResponses] = useState({})
  const [modelePoint, setModelePoint]             = useState(null)
  const [faqJournee, setFaqJournee]               = useState(null)
  const [rembfrRevealed, setRembfrRevealed]       = useState([])
  const [rembfrDemarcheA, setRembfrDemarcheA]     = useState(0)
  const [rembfrDemarcheB, setRembfrDemarcheB]     = useState(0)
  const [entrainementQ, setEntrainementQ]           = useState(null)
  const [entrainementVfCorrect, setEntrainementVfCorrect] = useState(null)
  const [entrainementClearTs, setEntrainementClearTs]     = useState(null)
  const [entrainementCustomQText, setEntrainementCustomQText] = useState(null)
  const [ordoRevealStep, setOrdoRevealStep]       = useState(0)
  const [autoEvalDone, setAutoEvalDone]           = useState(false)

  // ── Hydratation depuis sharedState (fourni par useModuleSync — 1 seul appel Supabase) ──
  useEffect(() => {
    if (!sharedState) return
    setTvScreen(sharedState.tv_screen || null)
    setPlanningDay(sharedState.planning_day || null)
    setProgZoneQ(sharedState.prog_zone_q ?? null)
    setProgZoneResponses(sharedState.prog_zone_responses || {})
    setProgObjectionIdx(sharedState.prog_objection_idx ?? null)
    setProgObjectionResponses(sharedState.prog_objection_responses || {})
    setModelePoint(sharedState.modele_point ?? null)
    setFaqJournee(sharedState.faq_journee || null)
    setRembfrRevealed(sharedState.rembfr_revealed || [])
    setRembfrDemarcheA(sharedState.rembfr_demarche_a ?? 0)
    setRembfrDemarcheB(sharedState.rembfr_demarche_b ?? 0)
    setEntrainementQ(sharedState.entrainement_q ?? null)
    setEntrainementVfCorrect(sharedState.entrainement_vf_correct ?? null)
    setEntrainementClearTs(sharedState.entrainement_clear_ts ?? null)
    setEntrainementCustomQText(sharedState.entrainement_custom_q_text ?? null)
    setOrdoRevealStep(sharedState.ordo_reveal_step ?? 0)
    // Force-disconnect déclenché par le formateur — dure toute la salle en
    // cours (pas d'expiration à 30 min, voir isKickActive dans
    // participantPresence.js). Ignoré uniquement si le formé s'est reconnecté
    // volontairement après le kick (joined_at > kickTimestamp).
    const kickTimestamp = Number(sharedState.forced_disconnects?.[pName]) || 0
    const joinedAt = Number(typeof window !== 'undefined' && localStorage.getItem('participant_joined_at')) || 0
    const kicked = kickTimestamp > joinedAt
    if (pName && kicked) {
      onDisconnect?.()
      return
    }
  }, [sharedState])

  // Heartbeat de présence : signale la page courante + visibilité de l'onglet
  useEffect(() => {
    if (!activeModule || modulePage == null || modulePage < 0 || !pName || !sessionCode) return

    const write = () => {
      setParticipantPage(sessionCode, pName, {
        moduleId: activeModule,
        pageIndex: modulePage,
        ts: Date.now(),
        visible: document.visibilityState === 'visible',
      }).catch(() => {})
    }

    write()
    const interval = setInterval(write, 45000)

    const onVisibility = () => write()
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [activeModule, modulePage, pName, sessionCode])

  const moduleData = moduleDataPour(activeModule, !!sharedState?.session_belgique)
  const pages = moduleData?.pages || []
  const quiz = moduleData?.quiz || []

  const isLobby   = !!moduleData && modulePage === -1
  const isResults = !!moduleData && modulePage === 200
  const isQuiz    = !!moduleData && modulePage >= 100 && modulePage < 200
  // Animation PDM (« du verre brut à la paire parfaite ») : le formateur pilote un module_page
  // spécial (1000+, hors des bornes du tableau pages) — même plage que côté diffuseur.
  const isPdmAnimation = activeModule === 'pdm' && modulePage >= 1000 && modulePage < 2000
  const qIdx = modulePage - 100
  const page = (!isQuiz && !isResults && !isLobby && !isPdmAnimation && moduleData) ? (pages[modulePage] ?? null) : null
  // Le podium interstitiel (toutes les 5 questions) est piloté par quiz_interstitial_q
  // (même flag que le diffuseur — qui contient l'index de la prochaine question, module_page
  // ayant déjà avancé). Si le formateur a avancé au-delà sans clôturer l'interstitiel, on
  // sort automatiquement (même garde-fou que côté TV) pour ne jamais rester bloqué dessus.
  const interstitialQ = sharedState?.quiz_interstitial_q
  const quizPodiumActive    = interstitialQ != null && !(qIdx > interstitialQ)
  const quizShowCorrectionBrut = !!sharedState?.quiz_show_correction
  // Résultat de CETTE question affiché depuis moins de 4 s → on le laisse
  // visible avant le classement. Sans réponse (aucun résultat affiché), le
  // classement s'affiche tout de suite, comme avant.
  const resultatRecent = resultatAffiche?.page === modulePage && Date.now() - resultatAffiche.at < DUREE_MIN_RESULTAT_MS
  const quizShowCorrection = quizShowCorrectionBrut && !resultatRecent

  if (sessionEnded) return <SessionEndedScreen />

  // ── LPTSale simulator — participants travaillent en autonomie ──
  if (activeModule === 'atelier-pec') return <LPTSaleApp pName={pName} />

  // ── Module complémentaire (après-formation) — en autonomie sur le téléphone ──
  const moduleComplementaire = moduleDeSession(activeModule)
  if (moduleComplementaire) return <ModuleApresFormationParticipant module={moduleComplementaire} pName={pName} sessionCode={sessionCode} />

  // Mini-jeu "Questions" (module Mini Jeux) — piloté par sharedState.minijeu_game,
  // pas par activeModule (Mini Jeux n'est pas un module MODULE_DATA classique,
  // active_module reste null tant qu'il tourne). Même mécanique que l'entraînement
  // oral de Bases de l'optique — voir ParticipantView.js pour le même branchement
  // côté accès QR/connexion classique.
  // Gardé par !activeModule : minijeu_game n'est censé s'appliquer que tant
  // qu'aucun vrai module n'est lancé (voir commentaire ci-dessus). Sans ce
  // garde-fou, un minijeu_game resté bloqué en base (le formateur ayant
  // quitté les Mini Jeux pour lancer un module sans repasser par handleBack)
  // piégeait les formés sur l'écran du jeu indéfiniment, même une fois un
  // vrai module lancé et visible côté formateur/diffuseur (incident du 14/08).
  if (!activeModule && sharedState?.minijeu_game === 'questions') return (
    <>
      <DisconnectChip pName={pName} onDisconnect={onDisconnect} />
      <QuestionsGameParticipantView
        pName={pName}
        moduleId="minijeu-questions"
        questionIdx={sharedState?.mjq_q}
        vfCorrect={sharedState?.mjq_vf_correct}
        clearTs={sharedState?.mjq_clear_ts}
        customQText={sharedState?.mjq_custom_q_text}
        questions={ENTRAINEMENT_QUESTIONS}
      />
    </>
  )

  // Mini-jeu "Questions Jour 2" — même mécanique, contenu Jour 2
  if (!activeModule && sharedState?.minijeu_game === 'questions-j2') return (
    <>
      <DisconnectChip pName={pName} onDisconnect={onDisconnect} />
      <QuestionsGameParticipantView
        pName={pName}
        moduleId="minijeu-questions-j2"
        questionIdx={sharedState?.mjq2_q}
        vfCorrect={sharedState?.mjq2_vf_correct}
        clearTs={sharedState?.mjq2_clear_ts}
        customQText={sharedState?.mjq2_custom_q_text}
        questions={ENTRAINEMENT_QUESTIONS_J2}
      />
    </>
  )

  // Mini-jeu de rôle vendeur/client — les observateurs notent des remarques
  // pendant le débrief. Même branchement que ParticipantView.js (flux QR).
  if (!activeModule && sharedState?.minijeu_game && ['revealed', 'debrief'].includes(sharedState?.minijeu_phase)) {
    const isObserver = pName !== sharedState?.minijeu_vendeur && pName !== sharedState?.minijeu_client
    if (isObserver) return (
      <>
        <DisconnectChip pName={pName} onDisconnect={onDisconnect} />
        <MiniJeuObserverView sharedState={sharedState} />
      </>
    )
  }

  // Jeu de questions entre formés — uniquement si le formateur l'a lancé explicitement
  if (sharedState?.tv_screen === 'peer-quiz' && sharedState?.pq_phase) return (
    <>
      <DisconnectChip pName={pName} onDisconnect={onDisconnect} />
      <PeerQuizParticipant sharedState={sharedState} pName={pName} sessionCode={sessionCode} />
    </>
  )

  // Quiz réponses libres — le formateur pose une question, le formé répond sur son téléphone
  if (sharedState?.free_quiz_active && sharedState?.free_quiz_prompt) return (
    <>
      <DisconnectChip pName={pName} onDisconnect={onDisconnect} />
      <FreeQuizParticipant sharedState={sharedState} pName={pName} />
    </>
  )

  // Auto-évaluation fin de formation
  if (sharedState?.tv_screen === 'auto-eval') {
    const autoEvalLaunched = Array.isArray(sharedState?.auto_eval_names)
      ? sharedState.auto_eval_names.includes(pName)
      : false
    if (autoEvalLaunched && !autoEvalDone) return (
      <>
        <DisconnectChip pName={pName} onDisconnect={onDisconnect} />
        <AutoEvalParticipant pName={pName} sharedState={sharedState} sessionCode={sessionCode} onDone={() => setAutoEvalDone(true)} />
      </>
    )
    if (!autoEvalLaunched) return (
      <>
        <DisconnectChip pName={pName} onDisconnect={onDisconnect} />
        <div style={{ minHeight: '100dvh', background: 'linear-gradient(135deg, #0f172a 0%, #1e3a5f 100%)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '32px 24px', textAlign: 'center' }}>
          <div style={{ fontSize: 48, marginBottom: 20 }}>📋</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: '#fff', marginBottom: 10 }}>Auto-évaluation</div>
          <div style={{ fontSize: 14, color: 'rgba(255,255,255,0.5)', lineHeight: 1.6 }}>
            Le formateur va vous envoyer le questionnaire dans quelques instants…
          </div>
        </div>
      </>
    )
  }

  return (
    <ResultatAfficheCtx.Provider value={signalerResultat}>
      <style>{STYLES}</style>
      {alertMessage && (
        <AlertPopup message={alertMessage} onDismiss={() => {
          setAlertMessage(alertQueueRef.current.length > 0 ? alertQueueRef.current.shift() : null)
        }} />
      )}
      <DisconnectChip pName={pName} onDisconnect={onDisconnect} />
      {/* Bouton reset test — visible uniquement pour les comptes test formateur */}
      {['bahougne', 'dupuy', 'duchemin', 'huchet'].some(n => pName?.toLowerCase().includes(n)) && (
        <TestResetButton pName={pName} />
      )}
      {/* Bulle question — discrète, visible sur toutes les pages de module */}
      {activeModule && !isLobby && !isResults && !sessionEnded && (
        <QuestionBubble moduleId={activeModule} pName={pName} />
      )}
      {/* Planning prioritaire : écrase tout si le formateur diffuse le planning */}
      {tvScreen === 'planning' && planningDay
        ? <ParticipantPlanningScreen planningDay={planningDay} />
        // Apprendre avec Lipto (03/12) : le téléphone suit le jeu diffusé (lipto_jeu)
        : activeModule?.startsWith('lipto-')
          ? <LiptoJeuTel jeu={sharedState?.lipto_jeu} pName={pName} moduleId={activeModule} />
        : isLobby
          ? <ParticipantModuleLobby moduleLabel={moduleData?.label || ''} moduleSub={moduleData?.sub || ''} />
          : isResults
            ? <PersonalResultsScreen key="results" pName={pName} quiz={quiz} moduleId={activeModule} />
            : isQuiz && quizPodiumActive
              ? <ParticipantQuizRanking pName={pName} moduleId={activeModule} qIdx={interstitialQ - 1} />
              : isQuiz && quizShowCorrection && quiz[qIdx]?.type !== 'text-open' && quiz[qIdx]?.type !== 'text-open-multi' && quiz[qIdx]?.type !== 'text-open-pairs'
              ? <ParticipantQuizRanking pName={pName} moduleId={activeModule} qIdx={qIdx} />
              : isQuiz
              ? <QuizAnswerScreen key={modulePage} pName={pName} qIdx={qIdx} quiz={quiz} moduleId={activeModule} />
              : isPdmAnimation
                ? <WatchDiffuserMobile moduleLabel={moduleData?.label} titre="Du verre brut à la paire parfaite" />
                : page
                  ? <ModuleScreen page={page} pageIndex={modulePage} total={pages.length} moduleLabel={moduleData?.label} moduleId={activeModule} pName={pName} belgique={!!sharedState?.session_belgique} progZoneQ={progZoneQ} progZoneResponses={progZoneResponses} progObjectionIdx={progObjectionIdx} progObjectionResponses={progObjectionResponses} modelePoint={modelePoint} rembfrRevealed={rembfrRevealed} rembfrDemarcheA={rembfrDemarcheA} rembfrDemarcheB={rembfrDemarcheB} entrainementQ={entrainementQ} entrainementVfCorrect={entrainementVfCorrect} entrainementClearTs={entrainementClearTs} entrainementCustomQText={entrainementCustomQText} ordoRevealStep={ordoRevealStep} trameSlide={sharedState?.tc_slide} trameRevele={sharedState?.tc_revele} />
                  : faqJournee
                    ? <FAQInputMobile journeeId={faqJournee} />
                    : <ParticipantDashboard pName={pName} sessionCode={sessionCode} />
      }
    </ResultatAfficheCtx.Provider>
  )
}

export default function ParticipantModuleView({ forcedModule, forcedPage, pName: pNameProp, sharedState, onDisconnect }) {
  // Quand pName est passé explicitement (participant déjà authentifié via la page d'accueil),
  // on bypasse RhParticipantGate — la validation a déjà eu lieu dans handleParticipantJoin.
  if (pNameProp) {
    return (
      <ParticipantModuleContent
        forcedModule={forcedModule}
        forcedPage={forcedPage}
        pName={pNameProp}
        sharedStateProp={sharedState}
        onDisconnect={onDisconnect}
        trackPresence={false}
      />
    )
  }

  // Accès direct via ?mode=participant → connexion manuelle obligatoire
  return (
    <RhParticipantGate>
      {canonicalName => (
        <ParticipantModuleContent
          forcedModule={forcedModule}
          forcedPage={forcedPage}
          pName={canonicalName}
          onDisconnect={onDisconnect}
        />
      )}
    </RhParticipantGate>
  )
}
