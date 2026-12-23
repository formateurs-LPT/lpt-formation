'use client'
import { PanneauMenu, BarreSalle, EnteteMenu, FriseJournees, CartesModules, LigneActivites, BoutonDiffuserParcours, useParcoursSalle, useJourneeDuJour } from '@/components/MenuFormation'
import { useState, useEffect } from 'react'
import Image from 'next/image'
import { getSharedState, setSharedState, setRoomSharedState, getActiveSessionCode } from '@/lib/supabase'
import {
  listFormationCategories,
} from '@/lib/formationCategories'
import { getLegacySessionCode, isDynamicRoomCode } from '@/lib/sessionCode'
import { getLiveTrainerRoomCode, trainerLoginFromDisplayName } from '@/lib/sessionRoom'
import ConfirmModal from '@/components/ConfirmModal'
import { peutLancerSimulationFinale } from '@/lib/atelierSimulation'

// 5 journées (demandes de Thomas, 01/12 puis 11/12) : J3 et J4 Lipto,
// J4 simulation finale ; J5 montage, outlet et SAV. Modules inchangés.
const JOURNEES_BELGIQUE = ({ onLaunchModule, onLaunchPeerQuiz, onOpenApprendreLipto, onLaunchSimulationFinale, onLancerSimulationJ1 }) => [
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
        onClick: () => onLaunchModule('entreprise', 'journee1'),
      },
      {
        visual: 'emoji', icon: '👁️',
        label: "Les bases de l'optique",
        sub: 'Lecture d\'ordonnance — Décoder une prescription optique',
        onClick: () => onLaunchModule('optique', 'journee1'),
      },
      {
        visual: 'image', src: '/assets/verre-unifocal-2.png',
        label: 'Les types de verres',
        sub: 'Unifocaux, progressifs, antireflets et traitements',
        onClick: () => onLaunchModule('types-verres', 'journee1'),
      },
      {
        visual: 'emoji', icon: '👓',
        label: 'Connaissances Montures',
        sub: 'Acétate · Métal · Injecté — fin de journée',
        onClick: () => onLaunchModule('montures', 'journee1'),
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
        onClick: () => onLaunchModule('quiz-j1', 'journee1'),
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
        sub: 'Bonjour · Concept LPT · Examen de vue — 4 points clés',
        onClick: () => onLaunchModule('trame-accueil', 'journee2'),
      },
      {
        visual: 'emoji', icon: '🏷️',
        label: 'Les offres',
        sub: 'Découverte des offres LPT et argumentation commerciale',
        onClick: () => onLaunchModule('offres', 'journee2'),
      },
      {
        visual: 'emoji', icon: '🧠',
        label: 'Quiz Jour 2',
        sub: 'Trame d\'accueil · Pack 2 paires · Pack Plan · Ordonnances',
        onClick: () => onLaunchModule('quiz-j2', 'journee2'),
      },
    ],
  },
  {
    id: 'journee3',
    numero: 3,
    titre: 'Journée 3',
    sub: "La prise de mesures et la trame d'accueil complète",
    modules: [
      {
        visual: 'image', src: '/assets/LPT003-EFO-001.avif',
        label: 'Prise de mesures',
        sub: 'Écart pupillaire · Hauteur · LPTVISION',
        onClick: () => onLaunchModule('pdm', 'journee3'),
      },
      {
        visual: 'emoji', icon: '🛡️',
        label: 'Mutuelles et INAMI',
        sub: 'Remboursements · INAMI · Mutuelles belges',
        onClick: () => onLaunchModule('mutuelles-inami', 'journee3'),
      },
      {
        visual: 'emoji', icon: '🤝',
        label: "Trame d'accueil complète",
        sub: 'Trame · Pack 2 paires · Objections · Mise en situation',
        onClick: () => onLaunchModule('trame-complete', 'journee3'),
      },
      {
        visual: 'emoji', icon: '🚀',
        label: 'Apprendre avec Lipto',
        sub: 'Les mini-simulations Lipto',
        onClick: () => onOpenApprendreLipto?.(3),
      },
    ],
  },
  {
    id: 'journee4',
    numero: 4,
    titre: 'Journée 4',
    sub: 'Lipto et la simulation finale',
    modules: [
      {
        visual: 'emoji', icon: '🚀',
        label: 'Apprendre avec Lipto',
        sub: 'Les mini-simulations Lipto',
        onClick: () => onOpenApprendreLipto?.(4),
      },
      {
        visual: 'emoji', icon: '🎬',
        label: 'Simulation finale avec Lipto',
        sub: 'Lipto entre en magasin — vos collaborateurs l’accueillent',
        onClick: () => onLaunchSimulationFinale(),
      },
    ],
  },
  {
    id: 'journee5',
    numero: 5,
    titre: 'Journée 5',
    sub: 'Le montage, les montures outlet et le SAV',
    modules: [
      {
        visual: 'emoji', icon: '⏱️',
        label: 'Le montage',
        sub: 'Des lunettes en 10 minutes — upgrade & adaptation',
        onClick: () => onLaunchModule('montage', 'journee5'),
      },
      {
        visual: 'emoji', icon: '📦',
        label: 'Montures Outlet',
        sub: 'Anticiper les ruptures de stock monture',
        onClick: () => onLaunchModule('montures-outlet', 'journee5'),
      },
      {
        visual: 'emoji', icon: '🔧',
        label: 'Les Ajustages',
        sub: "Confort · Acétate · Métal · Règles d'or",
        onClick: () => onLaunchModule('ajustages', 'journee5'),
      },
      {
        visual: 'emoji', icon: '📦',
        label: 'Les Retraits',
        sub: 'SMS · Recherche · Essayage · Signature',
        onClick: () => onLaunchModule('retraits', 'journee5'),
      },
      {
        visual: 'emoji', icon: '🔄',
        label: 'Les RAZ',
        sub: 'Recommandes · Process · Dernier recours',
        onClick: () => onLaunchModule('raz', 'journee5'),
      },
    ],
  },
]

// ── Step 1 : Liste présence ───────────────────────────────────────
// ── Step 3a : Modules d'une journée ──────────────────────────────
function JourneeModulesBelgique({ journee, onBack, onLaunchModule }) {
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : ''
  const dateStr = new Date().toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })

  return (
    <div className="dash-wrap">
      <button className="detail-back" onClick={onBack}>← Retour aux journées</button>
      <div className="dash-hero" style={{ marginBottom: 24 }}>
        <div style={{ position: 'relative', zIndex: 1, flex: 1 }}>
          <div className="dash-hero-label">Formation · Lunettes Pour Tous Belgique</div>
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
            style={{ cursor: mod.soon ? 'default' : 'pointer', opacity: mod.soon ? 0.75 : 1 }}
          >
            <div className="dash-tile-top">
              {mod.visual === 'avatar' && (
                <Image src={mod.src} alt="" width={38} height={38} style={{ borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
              )}
              {mod.visual === 'emoji' && (
                <div className="dash-tile-icon">{mod.icon}</div>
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
            <div className="dash-tile-label" style={{ marginTop: 12 }}>{mod.label}</div>
            <div className="dash-tile-sub">{mod.sub}</div>
            {!mod.soon && (
              <div style={{ fontSize: 11, color: '#00abe9', marginTop: 8, fontWeight: 600 }}>Lancer →</div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Step 3 : Sélection de la journée ─────────────────────────────
function SessionModulesBelgique({ pName, onBack, onLaunchModule, onEndRoom, onLaunchPeerQuiz, onOpenApprendreLipto, onLancerSimulationJ1, initialJournee = null }) {
  const [selectedJournee, setSelectedJournee] = useState(initialJournee)
  // Simulation finale : même accès que côté France (atelierSimulation.js).
  const [simulationRefusee, setSimulationRefusee] = useState(false)
  const onLaunchSimulationFinale = () => (peutLancerSimulationFinale(pName) ? onLaunchModule('simulation-accueil', 'journee4') : setSimulationRefusee(true))
  const journees = JOURNEES_BELGIQUE({ onLaunchModule, onLaunchPeerQuiz, onOpenApprendreLipto, onLaunchSimulationFinale, onLancerSimulationJ1 })
  const dateStr = new Date().toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : ''
  const [roomCode, setRoomCode] = useState('')
  const [endConfirmOpen, setEndConfirmOpen] = useState(false)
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

  const [journeeDuJour, marquerJourneeDuJour] = useJourneeDuJour()
  const surtitre = 'Formation · Lunettes Pour Tous Belgique'
  const { pos, diffusion, etatDe, lancer, basculerDiffusion } = useParcoursSalle({ roomCode, journees, surtitre })
  // Journée affichée : celle d'où l'on revient, sinon la dernière choisie
  // aujourd'hui, sinon celle où en est le groupe, sinon la journée 1.
  const idActif = selectedJournee || journeeDuJour || pos?.id || journees[0].id
  const journee = journees.find(j => j.id === idActif) || journees[0]
  const choisirJournee = (id) => { marquerJourneeDuJour(id); setSelectedJournee(id) }

  return (
    <div className="dash-wrap">
      <button className="detail-back" onClick={onBack}>← Retour à la liste</button>
      <PanneauMenu>
        <EnteteMenu surtitre={surtitre} date={cap(dateStr)} droite={<BoutonDiffuserParcours actif={diffusion} onClick={basculerDiffusion} />}>
          {isRoomSession && (
            <BarreSalle roomCode={roomCode} onQr={showQrOnTv} onTerminer={onEndRoom ? () => setEndConfirmOpen(true) : null} />
          )}
        </EnteteMenu>
        <FriseJournees journees={journees} actif={journee.id} onChoisir={choisirJournee} />
        <CartesModules journee={journee} etatDe={i => etatDe(journee, i)} onLancer={(m, i) => lancer(journee, m, i)} />
        <LigneActivites items={[
          ...journees.filter(j => typeof j.numero !== 'number').map(j => ({ icone: j.numero, label: j.titre, actif: journee.id === j.id, onClick: () => choisirJournee(j.id) })),
          { icone: '🎮', label: 'Mini Jeux', onClick: () => { setSharedState({ tv_screen: null }).catch(() => {}); onLaunchModule('mini-jeux') } },
          { icone: '🏆', label: 'Quiz Final', onClick: () => onLaunchModule('quiz-final-belgique') },
        ]} />
      </PanneauMenu>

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
export default function OnboardingViewBelgique({ pName, onBack, onLaunchModule, onEndRoom, onLaunchPeerQuiz, onOpenApprendreLipto, onLancerSimulationJ1, initialJournee = null }) {
  return (
    <SessionModulesBelgique
      pName={pName}
      onBack={onBack}
      onLaunchModule={onLaunchModule}
      onEndRoom={onEndRoom}
      onLaunchPeerQuiz={onLaunchPeerQuiz}
      onOpenApprendreLipto={onOpenApprendreLipto}
      onLancerSimulationJ1={onLancerSimulationJ1}
      initialJournee={initialJournee}
    />
  )
}
