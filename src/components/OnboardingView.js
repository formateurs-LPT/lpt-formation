'use client'
import { useState, useEffect } from 'react'
import Image from 'next/image'
import { getSharedState, setSharedState, setRoomSharedState, sbSelect, getActiveSessionCode } from '@/lib/supabase'
import { getLevelInfo, getRankMessage } from '@/lib/scoring'
import {
  countEntreesByCategory,
  listFormationCategories,
} from '@/lib/formationCategories'
import { getLegacySessionCode, isDynamicRoomCode } from '@/lib/sessionCode'
import { getLiveTrainerRoomCode, trainerLoginFromDisplayName } from '@/lib/sessionRoom'
import ConfirmModal from '@/components/ConfirmModal'
import { peutLancerSimulationFinale } from '@/lib/atelierSimulation'
import { MODULE_GROUPES, PREFIXE_SESSION } from '@/lib/modulesApresFormation'
import { calculerSeries } from '@/lib/quizClassement'

const JOURNEES = (onLaunchModule, onLaunchPeerQuiz, onLancerSimulationJ1) => [
  {
    id: 'journee1',
    numero: 1,
    titre: 'Journée 1',
    sub: 'Les fondamentaux de l\'optique',
    modules: [
      {
        visual: 'avatar', src: '/assets/avatar_paul.png',
        label: "Présentation de l'entreprise",
        sub: 'Paul Morlet — Histoire, valeurs et missions de LPT',
        onClick: () => onLaunchModule('entreprise'),
      },
      {
        visual: 'emoji', icon: '👁️',
        label: "Les bases de l'optique",
        sub: 'Lecture d\'ordonnance — Décoder une prescription optique',
        onClick: () => onLaunchModule('optique'),
      },
      {
        visual: 'image', src: '/assets/verre-unifocal-2.png',
        label: 'Les types de verres',
        sub: 'Unifocaux, progressifs, antireflets et traitements',
        onClick: () => onLaunchModule('types-verres'),
      },
      {
        visual: 'emoji', icon: '👓',
        label: 'Connaissances Montures',
        sub: 'Acétate · Métal · Injecté — fin de journée',
        onClick: () => onLaunchModule('montures'),
      },
      {
        visual: 'emoji', icon: '🚀',
        label: 'Simulation fin de Jour 1 (Lipto)',
        sub: 'La simulation de Thomas · au choix avec le Quiz Jour 1',
        onClick: () => onLancerSimulationJ1?.(),
      },
      {
        visual: 'emoji', icon: '🧠',
        label: 'Quiz Jour 1',
        sub: 'Entreprise · Optique · Ordonnances · Montures',
        onClick: () => onLaunchModule('quiz-j1'),
        large: true,
      },
    ],
  },
  {
    id: 'journee2',
    numero: 2,
    titre: 'Journée 2',
    sub: 'Les offres et la vente',
    modules: [
      {
        visual: 'emoji', icon: '🎯',
        label: 'Jeu de questions',
        sub: 'Les formés s\'interrogent entre eux — révision Jour 1',
        onClick: () => onLaunchPeerQuiz?.(),
      },
      {
        visual: 'emoji', icon: '🪟',
        label: 'Merch montures',
        sub: 'Merchandising — avant l\'accueil (matin)',
        soon: true,
      },
      {
        visual: 'emoji', icon: '🤝',
        label: "Trame d'accueil",
        sub: 'Concept · Client qui connaît déjà · Bons réflexes · Objections',
        onClick: () => onLaunchModule('trame-accueil'),
      },
      {
        visual: 'emoji', icon: '🏷️',
        label: 'Les offres',
        sub: 'Découverte des offres LPT et argumentation commerciale',
        onClick: () => onLaunchModule('offres'),
      },
      {
        visual: 'emoji', icon: '🧠',
        label: 'Quiz Jour 2',
        sub: 'Trame d\'accueil · Offre 1=1 · Pack Plan · Ordonnances',
        onClick: () => onLaunchModule('quiz-j2'),
      },
    ],
  },
  {
    id: 'journee3',
    numero: 3,
    titre: 'Journée 3',
    sub: 'La prise de mesures',
    complementaires: true,
    modules: [
      {
        visual: 'image', src: '/assets/LPT003-EFO-001.avif',
        label: 'Prise de mesures',
        sub: 'Écart pupillaire · Hauteur · LPTVISION',
        onClick: () => onLaunchModule('pdm'),
      },
      {
        visual: 'badge2p',
        label: 'Les parcours remboursés',
        sub: 'Le Suprême · Le 1=1 · 100% Santé',
        onClick: () => onLaunchModule('parcours-rembourses'),
      },
      {
        visual: 'emoji', icon: '🇫🇷',
        label: 'Remboursement optique en France',
        sub: 'SS · Mutuelle · 100% Santé · Conditions',
        onClick: () => onLaunchModule('remboursement-france'),
      },
      {
        visual: 'image', src: '/assets/logo-lpt-sante.png',
        label: 'LPT Santé',
        sub: 'Tiers payant · Remboursements',
        onClick: () => onLaunchModule('lpt-sante'),
      },
    ],
  },
  {
    id: 'journee4',
    numero: 4,
    titre: 'Journée 4',
    sub: 'Le SAV — Retraits, Ajustages & Recommandes',
    modules: [
      {
        visual: 'emoji', icon: '📦',
        label: 'Les Retraits',
        sub: 'SMS · Recherche · Essayage · Signature',
        onClick: () => onLaunchModule('retraits'),
      },
      {
        visual: 'emoji', icon: '🔧',
        label: 'Les Ajustages',
        sub: "Confort · Acétate · Métal · Règles d'or",
        onClick: () => onLaunchModule('ajustages'),
      },
      {
        visual: 'emoji', icon: '🔄',
        label: 'Les RAZ',
        sub: 'Recommandes · Process · Dernier recours',
        onClick: () => onLaunchModule('raz'),
      },
      {
        visual: 'emoji', icon: '⏱️',
        label: 'Le montage',
        sub: 'Des lunettes en 10 minutes — upgrade & adaptation',
        onClick: () => onLaunchModule('montage'),
      },
      {
        visual: 'emoji', icon: '📦',
        label: 'Montures Outlet',
        sub: 'Anticiper les ruptures de stock monture',
        onClick: () => onLaunchModule('montures-outlet'),
      },
    ],
  },
  // Test de la nouvelle journée 2 (proposition de Valentine, 22/12) : tuile à
  // part, le programme habituel ne change pas. Remboursement coupé en deux
  // autour des parcours remboursés et de LPT Santé ; tuiles numérotées.
  {
    id: 'journee2-test',
    numero: '🧪',
    titre: 'Test journée 2',
    sub: 'Nouvelle organisation (proposition de Valentine) · offres et remboursement',
    modules: [
      {
        visual: 'emoji', icon: '🎯',
        label: 'Jeu de questions',
        sub: 'Les formés s\'interrogent entre eux — révision Jour 1',
        onClick: () => onLaunchPeerQuiz?.('journee2-test'),
      },
      {
        visual: 'emoji', icon: '🏷️',
        ordre: 1,
        label: 'Les offres',
        sub: 'Découverte des offres LPT et argumentation commerciale',
        onClick: () => onLaunchModule('offres'),
      },
      {
        visual: 'emoji', icon: '🇫🇷',
        ordre: 2,
        label: 'Remboursement optique en France — partie 1',
        sub: 'Les conditions de remboursement',
        onClick: () => onLaunchModule('remboursement-france', undefined, null, { partie: 1 }),
      },
      {
        visual: 'badge2p',
        ordre: 3,
        label: 'Les parcours remboursés',
        sub: 'Après-midi · Le Suprême · Le 1=1 · 100% Santé',
        onClick: () => onLaunchModule('parcours-rembourses'),
      },
      {
        visual: 'image', src: '/assets/logo-lpt-sante.png',
        ordre: 4,
        label: 'LPT Santé',
        sub: 'Tiers payant · Remboursements',
        onClick: () => onLaunchModule('lpt-sante'),
      },
      {
        visual: 'emoji', icon: '🇫🇷',
        ordre: 5,
        label: 'Remboursement optique en France — partie 2',
        sub: 'Démarche à suivre · Test Suprême',
        onClick: () => onLaunchModule('remboursement-france', undefined, null, { partie: 2 }),
      },
      {
        visual: 'emoji', icon: '🧠',
        label: 'Quiz Jour 2',
        sub: 'Offres · Remboursement (à remodeler)',
        onClick: () => onLaunchModule('quiz-j2'),
      },
    ],
  },
]

// ── Step 1 : Choix du groupe ──────────────────────────────────────
function GroupSelect({ onSelect, onBack }) {
  const [counts, setCounts] = useState({})
  // Belgique a son propre parcours dédié (OnboardingViewBelgique, choisi un
  // écran plus haut) avec ses propres modules — la proposer ici mènerait aux
  // modules France pour des collaborateurs belges, donc exclue de ce choix.
  const categories = listFormationCategories().filter(c => c.slug !== 'belgique')

  useEffect(() => {
    const load = async () => {
      try {
        const state = await getSharedState()
        const data = state.entrees_data || JSON.parse(localStorage.getItem('entrees_data') || '[]')
        setCounts(countEntreesByCategory(data))
      } catch {
        const data = JSON.parse(localStorage.getItem('entrees_data') || '[]')
        setCounts(countEntreesByCategory(data))
      }
    }
    load()
  }, [])

  return (
    <div className="dash-wrap">
      <button className="detail-back" onClick={onBack}>← Retour</button>
      <div className="dash-hero" style={{ marginBottom: 24 }}>
        <div style={{ position: 'relative', zIndex: 1, flex: 1 }}>
          <div className="dash-hero-label">Formation · Suivi collaborateurs</div>
          <h2 className="dash-hero-title">ONBOARDING</h2>
          <p className="dash-hero-date">Choisissez le groupe que vous accompagnez aujourd'hui</p>
        </div>
        <div style={{ width: 56, height: 56, background: 'rgba(255,255,255,.08)', borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, flexShrink: 0, position: 'relative', zIndex: 1 }}>🚀</div>
      </div>

      <div className="ob-group-grid">
        {categories.map(({ slug, emoji, shortLabel, subLabel }) => {
          const n = counts[slug] || 0
          return (
            <div key={slug} className="ob-group-card" onClick={() => onSelect(slug)}>
              <div className="ob-group-card-icon">{emoji}</div>
              <div className="ob-group-card-title">{shortLabel}</div>
              {subLabel ? <div className="ob-group-card-sub">{subLabel}</div> : null}
              <div className="ob-group-card-count">
                {n} collaborateur{n !== 1 ? 's' : ''}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Step 3a : Modules d'une journée ──────────────────────────────
// Formateurs en test des modules complémentaires (après-formation) en session.
const COMPLEMENTAIRES_LOGINS = ['kevin', 'quentin']

// Liste des modules complémentaires : chacun se lance comme un module de la
// journée, mais les formés le font en autonomie sur leur téléphone.
function ModulesComplementaires({ onBack, onLaunchModule }) {
  return (
    <div className="dash-wrap">
      <button className="detail-back" onClick={onBack}>← Retour à la journée</button>
      <div className="dash-hero" style={{ marginBottom: 24 }}>
        <div style={{ position: 'relative', zIndex: 1, flex: 1 }}>
          <div className="dash-hero-label">Formation · Lunettes Pour Tous</div>
          <h2 className="dash-hero-title">Modules complémentaires</h2>
          <p className="dash-hero-date">Lance un module : chaque formé connecté le fait sur son téléphone, à son rythme. Le score du test compte dans son score de formation.</p>
        </div>
        <div style={{ width: 56, height: 56, background: 'rgba(255,255,255,.08)', borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, flexShrink: 0, position: 'relative', zIndex: 1 }}>📱</div>
      </div>
      {MODULE_GROUPES.map(groupe => (
        <div key={groupe.titre} style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-m)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 }}>{groupe.titre}</div>
          <div className="dash-tiles" style={{ gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            {groupe.modules.map(m => (
              <div key={m.id} className="dash-tile" onClick={() => onLaunchModule(PREFIXE_SESSION + m.id)} style={{ cursor: 'pointer' }}>
                <div className="dash-tile-label">{m.nom}</div>
                <div className="dash-tile-sub">Cours · entraînement · test sur 12</div>
                <div style={{ fontSize: 11, color: '#00abe9', marginTop: 8, fontWeight: 600 }}>Lancer →</div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function JourneeModules({ journee, onBack, onLaunchModule, avecComplementaires = false }) {
  const [complementairesOuverts, setComplementairesOuverts] = useState(false)
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : ''
  const dateStr = new Date().toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
  const complementaires = avecComplementaires && journee.complementaires

  if (complementaires && complementairesOuverts) {
    return <ModulesComplementaires onBack={() => setComplementairesOuverts(false)} onLaunchModule={onLaunchModule} />
  }

  return (
    <div className="dash-wrap">
      <button className="detail-back" onClick={onBack}>← Retour aux journées</button>
      <div className="dash-hero" style={{ marginBottom: 24 }}>
        <div style={{ position: 'relative', zIndex: 1, flex: 1 }}>
          <div className="dash-hero-label">Formation · Lunettes Pour Tous</div>
          <h2 className="dash-hero-title">{journee.titre}</h2>
          <p className="dash-hero-date">{cap(dateStr)}</p>
        </div>
        <div style={{ width: 56, height: 56, background: 'rgba(255,255,255,.08)', borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, flexShrink: 0, position: 'relative', zIndex: 1 }}>🎓</div>
      </div>

      <div className="dash-tiles" style={{ gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
        {journee.modules.map((mod, i) => (
          <div
            key={i}
            className="dash-tile"
            onClick={mod.soon ? undefined : mod.onClick}
            style={{ position: 'relative', cursor: mod.soon ? 'default' : 'pointer', opacity: mod.soon ? 0.75 : 1, ...(mod.large ? { gridColumn: '1 / -1' } : {}) }}
          >
            <div className="dash-tile-top">
              {mod.visual === 'avatar' && (
                <Image src={mod.src} alt="" width={38} height={38} style={{ borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
              )}
              {mod.visual === 'emoji' && (
                <div className="dash-tile-icon">{mod.icon}</div>
              )}
              {mod.visual === 'badge2p' && (
                <div className="dash-tile-icon" style={{ flexDirection: 'column', gap: 1, lineHeight: 1.1 }}>
                  <span style={{ fontSize: 10, fontWeight: 800, color: '#4ade80' }}>2 paires</span>
                  <span style={{ fontSize: 14, fontWeight: 900, color: '#fff' }}>0 €</span>
                </div>
              )}
              {mod.visual === 'image' && (
                <Image src={mod.src} alt="" width={38} height={38} style={{ objectFit: 'contain', flexShrink: 0 }} />
              )}
              {mod.soon && (
                <span style={{
                  fontSize: 10, fontWeight: 700, color: '#f59e0b',
                  background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.3)',
                  borderRadius: 20, padding: '2px 8px', letterSpacing: 0.5,
                }}>Bientôt</span>
              )}
            </div>
            {mod.ordre && (
              <div aria-label={`Étape ${mod.ordre}`} style={{
                position: 'absolute', top: 14, right: 14,
                width: 36, height: 36, borderRadius: '50%',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: 'linear-gradient(145deg, #3cc8f5 0%, #0089ba 100%)',
                boxShadow: '0 4px 14px rgba(0,137,186,0.45), inset 0 1px 0 rgba(255,255,255,0.35)',
                border: '2px solid rgba(255,255,255,0.85)',
                color: '#fff', fontSize: 17, fontWeight: 800, fontVariantNumeric: 'tabular-nums',
                lineHeight: 1, letterSpacing: -0.5, pointerEvents: 'none',
              }}>{mod.ordre}</div>
            )}
            <div className="dash-tile-label" style={{ marginTop: 12 }}>{mod.label}</div>
            <div className="dash-tile-sub">{mod.sub}</div>
            {!mod.soon && (
              <div style={{ fontSize: 11, color: '#00abe9', marginTop: 8, fontWeight: 600 }}>Lancer →</div>
            )}
          </div>
        ))}
        {complementaires && (
          <div className="dash-tile" onClick={() => setComplementairesOuverts(true)} style={{ cursor: 'pointer' }}>
            <div className="dash-tile-top">
              <div className="dash-tile-icon">📱</div>
            </div>
            <div className="dash-tile-label" style={{ marginTop: 12 }}>Modules complémentaires</div>
            <div className="dash-tile-sub">8 modules à faire en autonomie sur téléphone</div>
            <div style={{ fontSize: 11, color: '#00abe9', marginTop: 8, fontWeight: 600 }}>Voir les modules →</div>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Classement temps réel de la session ──────────────────────────
function SessionRanking({ sessionCode }) {
  const [ranking, setRanking] = useState(null)

  useEffect(() => {
    if (!sessionCode) return
    let cancelled = false
    const load = async () => {
      const rows = await sbSelect('quiz_answers', `session_code=eq.${encodeURIComponent(sessionCode)}`)
      if (cancelled) return
      const counts = {}
      for (const r of (rows || [])) {
        if (!(r.collaborateur in counts)) counts[r.collaborateur] = 0
        if (r.is_correct) counts[r.collaborateur] += 1
      }
      // + bonus de série (bonnes réponses d'affilée dans un même quiz)
      const series = calculerSeries(rows || [])
      const sorted = Object.entries(counts)
        .filter(([, cnt]) => cnt > 0) // comme avant : seuls ceux qui ont au moins une bonne réponse
        .map(([name, cnt]) => ({ name, points: cnt * 10 + (series[name]?.bonus || 0) }))
        .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
      let rk = 1
      const withRanks = sorted.map((entry, i) => {
        if (i > 0 && entry.points !== sorted[i - 1].points) rk = i + 1
        return { ...entry, rank: rk, ...getLevelInfo(entry.points) }
      })
      setRanking(withRanks)
    }
    load()
    const t = setInterval(load, 8000)
    return () => { cancelled = true; clearInterval(t) }
  }, [sessionCode])

  const MEDALS = ['🥇', '🥈', '🥉']

  if (!sessionCode) return (
    <div style={{ padding: '40px 24px', textAlign: 'center', color: 'rgba(255,255,255,0.35)', fontSize: 14 }}>
      Aucune session active.
    </div>
  )
  if (ranking === null) return (
    <div style={{ padding: '40px 24px', textAlign: 'center', color: 'rgba(255,255,255,0.4)', fontSize: 14 }}>
      Chargement du classement…
    </div>
  )
  if (ranking.length === 0) return (
    <div style={{ padding: '40px 24px', textAlign: 'center' }}>
      <div style={{ fontSize: 36, marginBottom: 12 }}>📊</div>
      <div style={{ fontSize: 15, fontWeight: 700, color: 'rgba(255,255,255,0.6)', marginBottom: 6 }}>Classement vide</div>
      <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.35)' }}>Les formés n'ont pas encore répondu à des quizz.</div>
    </div>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'rgba(255,255,255,0.45)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
          {ranking.length} participant{ranking.length > 1 ? 's' : ''}
        </span>
        <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.25)' }}>Mise à jour auto · 8s</span>
      </div>
      {ranking.map((entry, i) => {
        const msg = getRankMessage(entry.rank)
        return (
          <div key={entry.name} style={{
            background: i === 0 ? 'rgba(234,179,8,0.08)' : 'rgba(255,255,255,0.04)',
            border: `1px solid ${i === 0 ? 'rgba(234,179,8,0.25)' : 'rgba(255,255,255,0.07)'}`,
            borderRadius: 14, padding: '14px 16px',
            display: 'flex', alignItems: 'center', gap: 14,
          }}>
            <span style={{ fontSize: i < 3 ? 22 : 15, width: 28, textAlign: 'center', flexShrink: 0, fontWeight: 800, color: 'rgba(255,255,255,0.3)' }}>
              {i < 3 ? MEDALS[i] : `${entry.rank}`}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#f1f5f9', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {entry.name}
              </div>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.35)', marginTop: 2 }}>{msg.text}</div>
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ fontSize: 11, marginBottom: 2 }}>{entry.levelDef.icon} <span style={{ color: entry.levelDef.color, fontWeight: 700 }}>{entry.levelDef.name}</span></div>
              <div style={{ fontSize: 18, fontWeight: 900, color: '#fff' }}>{entry.points} pts</div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ── Step 3 : Sélection de la journée ─────────────────────────────
function SessionModules({ pName, onBack, onLaunchModule, onEndRoom, onLaunchPeerQuiz, onLancerSimulationJ1, initialJournee = null }) {
  const [selectedJournee, setSelectedJournee] = useState(initialJournee)
  const [activeTab, setActiveTab] = useState('modules')
  const journees = JOURNEES(onLaunchModule, onLaunchPeerQuiz, onLancerSimulationJ1)
  const dateStr = new Date().toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : ''
  const [roomCode, setRoomCode] = useState('')
  const [endConfirmOpen, setEndConfirmOpen] = useState(false)
  // Simulation finale avec Lipto : même accès que l'Atelier Lipto (23/11)
  const [simulationRefusee, setSimulationRefusee] = useState(false)
  const [endingRoom, setEndingRoom] = useState(false)
  const categories = listFormationCategories()

  useEffect(() => {
    let cancelled = false
    const syncRoom = async () => {
      const code = await getLiveTrainerRoomCode(trainerLoginFromDisplayName(pName), pName)
      if (!cancelled) setRoomCode(code || getLegacySessionCode())
    }
    syncRoom()
    const interval = setInterval(syncRoom, 5000)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [pName])
  const isRoomSession = isDynamicRoomCode(roomCode)

  // Marque le "Jour 1" de l'onboarding au premier lancement des modules —
  // reprend la logique qui vivait auparavant dans l'écran de présence
  // (supprimé), pour ne pas perdre le badge "Jour X" de la bannière d'accueil.
  useEffect(() => {
    const markDay1 = async () => {
      const state = await getSharedState().catch(() => ({}))
      if (!state.ob_date) {
        const today = new Date().toDateString()
        localStorage.setItem('ob_date', today)
        localStorage.setItem('ob_day', '1')
        setSharedState({ ob_date: today, ob_day: '1' }).catch(console.warn)
      }
    }
    markDay1()
  }, [])

  const showQrOnTv = async () => {
    // roomCode peut être vide si l'async n'est pas terminé → fallback localStorage immédiat
    const code = (isDynamicRoomCode(roomCode) ? roomCode : null) || getActiveSessionCode()
    try {
      if (isDynamicRoomCode(code)) {
        await setRoomSharedState({ tv_screen: 'qr' }, code)
      } else {
        await setSharedState({ tv_screen: 'qr' })
      }
    } catch (e) {
      console.warn('[showQrOnTv]', e)
    }
  }

  const handleConfirmEndRoom = async () => {
    if (!onEndRoom) return
    setEndingRoom(true)
    try {
      await onEndRoom(roomCode)
      setEndConfirmOpen(false)
    } finally {
      setEndingRoom(false)
    }
  }

  const openJournee = (journeeId) => {
    setSelectedJournee(journeeId)
    showQrOnTv()
  }

  if (selectedJournee) {
    const journee = journees.find(j => j.id === selectedJournee)
    return (
      <JourneeModules
        journee={journee} onBack={() => setSelectedJournee(null)} onLaunchModule={onLaunchModule}
        avecComplementaires={COMPLEMENTAIRES_LOGINS.includes(trainerLoginFromDisplayName(pName))}
      />
    )
  }

  return (
    <div className="dash-wrap">
      <button className="detail-back" onClick={onBack}>← Retour à la liste</button>
      <div className="dash-hero" style={{ marginBottom: 24 }}>
        <div style={{ position: 'relative', zIndex: 1, flex: 1 }}>
          <div className="dash-hero-label">Formation · Lunettes Pour Tous</div>
          <h2 className="dash-hero-title">Modules de formation</h2>
          <p className="dash-hero-date">{cap(dateStr)}</p>
          {isRoomSession && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 14, alignItems: 'center' }}>
              <span style={{
                fontSize: 13, fontWeight: 700, color: '#00abe9',
                background: 'rgba(0,171,233,0.12)', border: '1px solid rgba(0,171,233,0.3)',
                borderRadius: 20, padding: '6px 14px', letterSpacing: 2, fontFamily: 'monospace',
              }}>
                Salle {roomCode}
              </span>
              <button
                type="button"
                onClick={showQrOnTv}
                style={{
                  fontSize: 12, fontWeight: 700, color: '#fff',
                  background: '#0089ba', border: 'none', borderRadius: 20,
                  padding: '8px 16px', cursor: 'pointer', fontFamily: 'inherit',
                }}
              >
                Réafficher le QR sur TV
              </button>
              {onEndRoom && isRoomSession && (
                <button
                  type="button"
                  onClick={() => setEndConfirmOpen(true)}
                  style={{
                    fontSize: 12, fontWeight: 700, color: '#00abe9',
                    background: 'rgba(0,171,233,0.12)', border: '1px solid rgba(0,171,233,0.3)',
                    borderRadius: 20, padding: '8px 16px', cursor: 'pointer', fontFamily: 'inherit',
                  }}
                >
                  Terminer la salle
                </button>
              )}
            </div>
          )}
        </div>
        <div style={{ width: 56, height: 56, background: 'rgba(255,255,255,.08)', borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, flexShrink: 0, position: 'relative', zIndex: 1 }}>🎓</div>
      </div>

      {/* Onglets Modules / Classement */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
        {[
          { id: 'modules', label: '📚 Modules' },
          { id: 'classement', label: '📊 Classement' },
        ].map(tab => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: '8px 20px', borderRadius: 99, border: 'none', cursor: 'pointer',
              fontSize: 13, fontWeight: activeTab === tab.id ? 700 : 500,
              background: activeTab === tab.id ? '#00abe9' : 'rgba(255,255,255,0.06)',
              color: activeTab === tab.id ? '#fff' : 'rgba(255,255,255,0.5)',
              transition: 'all .15s',
              boxShadow: activeTab === tab.id ? '0 2px 8px rgba(0,171,233,0.35)' : 'none',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'classement' && (
        <div style={{ marginBottom: 24 }}>
          <SessionRanking sessionCode={(isDynamicRoomCode(roomCode) ? roomCode : null) || getActiveSessionCode()} />
        </div>
      )}

      {activeTab === 'modules' && <div className="dash-tiles" style={{ gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
        {journees.map((j) => (
          <div key={j.id} className="dash-tile" onClick={() => openJournee(j.id)} style={{ cursor: 'pointer' }}>
            <div className="dash-tile-top">
              <div style={{
                width: 38, height: 38, borderRadius: 10, flexShrink: 0,
                background: 'rgba(0,171,233,0.15)', border: '1px solid rgba(0,171,233,0.25)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 18, fontWeight: 800, color: '#00abe9',
              }}>{j.numero}</div>
              <span style={{ fontSize: 11, color: 'rgba(255,255,255,.35)', fontWeight: 500 }}>
                {j.modules.length} module{j.modules.length > 1 ? 's' : ''}
              </span>
            </div>
            <div className="dash-tile-label" style={{ marginTop: 12 }}>{j.titre}</div>
            <div className="dash-tile-sub">{j.sub}</div>
            <div style={{ fontSize: 11, color: '#00abe9', marginTop: 8, fontWeight: 600 }}>Voir les modules →</div>
          </div>
        ))}

        {/* Tuile Mini Jeux */}
        <div className="dash-tile" onClick={() => { setSharedState({ tv_screen: null }).catch(() => {}); onLaunchModule('mini-jeux') }} style={{ cursor: 'pointer', borderColor: 'rgba(139,92,246,0.25)' }}>
          <div className="dash-tile-top">
            <div style={{
              width: 38, height: 38, borderRadius: 10, flexShrink: 0,
              background: 'rgba(139,92,246,0.15)', border: '1px solid rgba(139,92,246,0.3)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20,
            }}>🎮</div>
            <span style={{ fontSize: 10, fontWeight: 700, color: '#8b5cf6', background: 'rgba(139,92,246,0.12)', border: '1px solid rgba(139,92,246,0.3)', borderRadius: 20, padding: '2px 8px', letterSpacing: 0.5 }}>
              Nouveau
            </span>
          </div>
          <div className="dash-tile-label" style={{ marginTop: 12 }}>Mini Jeux</div>
          <div className="dash-tile-sub">Accueil moi si tu peux</div>
          <div style={{ fontSize: 11, color: '#8b5cf6', marginTop: 8, fontWeight: 600 }}>Lancer le jeu →</div>
        </div>

        {/* Quiz Final remis le 27/11 : il reste à côté de la Simulation finale
            tant que celle-ci n'est pas prête (Kevin dira quand le retirer) */}
        <div className="dash-tile" onClick={() => onLaunchModule('quiz-final')} style={{ cursor: 'pointer', borderColor: 'rgba(201,162,39,0.35)' }}>
          <div className="dash-tile-top">
            <div style={{
              width: 38, height: 38, borderRadius: 10, flexShrink: 0,
              background: 'rgba(201,162,39,0.15)', border: '1px solid rgba(201,162,39,0.3)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20,
            }}>🏆</div>
            <span style={{ fontSize: 10, fontWeight: 700, color: '#c9a227', background: 'rgba(201,162,39,0.12)', border: '1px solid rgba(201,162,39,0.3)', borderRadius: 20, padding: '2px 8px', letterSpacing: 0.5 }}>
              30 questions
            </span>
          </div>
          <div className="dash-tile-label" style={{ marginTop: 12 }}>Quiz Final</div>
          <div className="dash-tile-sub">Toute la formation en un quiz</div>
          <div style={{ fontSize: 11, color: '#c9a227', marginTop: 8, fontWeight: 600 }}>Lancer le quiz →</div>
        </div>

        {/* Simulation finale (19/11) */}
        <div className="dash-tile" onClick={() => (peutLancerSimulationFinale(pName) ? onLaunchModule('simulation-accueil') : setSimulationRefusee(true))} style={{ cursor: 'pointer', borderColor: 'rgba(201,162,39,0.35)' }}>
          <div className="dash-tile-top">
            <div style={{
              width: 38, height: 38, borderRadius: 10, flexShrink: 0,
              background: 'rgba(201,162,39,0.15)', border: '1px solid rgba(201,162,39,0.3)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20,
            }}>🎬</div>
            <span style={{ fontSize: 10, fontWeight: 700, color: '#c9a227', background: 'rgba(201,162,39,0.12)', border: '1px solid rgba(201,162,39,0.3)', borderRadius: 20, padding: '2px 8px', letterSpacing: 0.5 }}>
              Avec Lipto
            </span>
          </div>
          <div className="dash-tile-label" style={{ marginTop: 12 }}>Simulation finale</div>
          <div className="dash-tile-sub">Lipto entre en magasin — vos collaborateurs l’accueillent</div>
          <div style={{ fontSize: 11, color: '#c9a227', marginTop: 8, fontWeight: 600 }}>Lancer la simulation →</div>
        </div>
        {simulationRefusee && (
          <div onClick={() => setSimulationRefusee(false)} style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(3,17,42,0.55)', display: 'grid', placeItems: 'center', padding: 16 }}>
            <div onClick={e => e.stopPropagation()} style={{ background: '#fff', color: '#03112a', borderRadius: 16, padding: '30px 28px', maxWidth: 380, textAlign: 'center' }}>
              <div style={{ fontSize: 36 }}>🔒</div>
              <div style={{ fontSize: 17, fontWeight: 800, marginTop: 8 }}>Simulation finale</div>
              <p style={{ color: '#4a5568', marginTop: 8, fontSize: 14 }}>Vous n’avez pas d’accès à ce module pour le moment.</p>
              <button onClick={() => setSimulationRefusee(false)} style={{ marginTop: 16, border: 'none', background: '#03112a', color: '#fff', borderRadius: 10, padding: '10px 22px', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}>OK</button>
            </div>
          </div>
        )}

        {/* ── Nouveau module — Atelier prise en charge (test) ── */}
        <div
          className="dash-tile"
          onClick={() => { setSharedState({ tv_screen: null }).catch(() => {}); onLaunchModule('atelier-pec') }}
          style={{ cursor: 'pointer', borderColor: 'rgba(249,115,22,0.35)', gridColumn: '1 / -1' }}
        >
          <div className="dash-tile-top">
            <div style={{
              width: 38, height: 38, borderRadius: 10, flexShrink: 0,
              background: 'rgba(249,115,22,0.15)', border: '1px solid rgba(249,115,22,0.3)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20,
            }}>📋</div>
            <span style={{ fontSize: 10, fontWeight: 700, color: '#f97316', background: 'rgba(249,115,22,0.12)', border: '1px solid rgba(249,115,22,0.3)', borderRadius: 20, padding: '2px 8px', letterSpacing: 0.5 }}>
              Nouveau · Test
            </span>
          </div>
          <div className="dash-tile-label" style={{ marginTop: 12 }}>L&#39;app de vente LPTSale</div>
          <div className="dash-tile-sub">Simulation de l&#39;application magasin sur mobile</div>
          <div style={{ fontSize: 11, color: '#f97316', marginTop: 8, fontWeight: 600 }}>Tester le module →</div>
        </div>
      </div>}

      {endConfirmOpen && (
        <ConfirmModal
          title="Terminer la salle ?"
          message="Les participants ne pourront plus rejoindre cette salle. Cette action est définitive."
          confirmLabel="Oui, terminer"
          onConfirm={handleConfirmEndRoom}
          onCancel={() => !endingRoom && setEndConfirmOpen(false)}
          danger
          loading={endingRoom}
        />
      )}
    </div>
  )
}

// ── Composant principal ───────────────────────────────────────────
export default function OnboardingView({ pName, onBack, onLaunchModule, onEndRoom, onLaunchPeerQuiz, onLancerSimulationJ1, initialStep = 'select', initialJournee = null, initialGroup = null }) {
  const [step, setStep] = useState(initialStep === 'select' && initialGroup ? 'modules' : initialStep) // select | modules

  if (step === 'select') return <GroupSelect onSelect={() => setStep('modules')} onBack={onBack} />
  if (step === 'modules') {
    return (
      <SessionModules
        pName={pName}
        onBack={() => (initialGroup ? onBack() : setStep('select'))}
        onLaunchModule={onLaunchModule}
        onEndRoom={onEndRoom}
        onLancerSimulationJ1={onLancerSimulationJ1}
        onLaunchPeerQuiz={onLaunchPeerQuiz}
        initialJournee={initialJournee}
      />
    )
  }
  return null
}
