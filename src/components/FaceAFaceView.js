'use client'
// Formation « face à face » Jour 1 : le formateur projette les slides du
// diffuseur (TVContentPage) et avance à l'oral avec un seul formé, sans
// téléphone. Tout est piloté en local : AUCUNE écriture en base ni dans la
// salle, pour ne rien déranger d'une formation qui tourne en parallèle.
// Seul le quiz de fin de journée passe par la salle du formateur (téléphone).
import { useState, useEffect, useCallback } from 'react'
import Image from 'next/image'
import { TVContentPage, STYLES } from '@/components/TVView'
import { FAF_MODULES, problemesDeVue } from '@/lib/faceAFaceData'
import { QUIZ_FACE_A_FACE } from '@/lib/quizFaceAFaceData'
import { readTrainerActiveRoomCode, isDynamicRoomCode } from '@/lib/sessionCode'

const FORME_KEY = 'faf_nom_forme'
const BARRE_H = 60
const FOND = 'linear-gradient(135deg, #03112a 0%, #0a2a5c 55%, #0d3b7a 100%)'
const BOUTON = { border: '1px solid rgba(255,255,255,0.15)', padding: '9px 18px', borderRadius: 10, fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', background: 'rgba(255,255,255,0.08)', color: '#fff' }

function lireNomForme() {
  try { return localStorage.getItem(FORME_KEY) || 'Grégory Josy' } catch { return 'Grégory Josy' }
}

// ── Slides propres au face à face ──────────────────────────────────────────
function Cadre({ etiquette, children }) {
  return (
    <div style={{ height: '100vh', background: FOND, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '18px 32px', flexShrink: 0 }}>
        <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={90} height={34} style={{ objectFit: 'contain' }} />
        <div style={{ width: 1, height: 24, background: 'rgba(255,255,255,0.15)' }} />
        <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.45)' }}>{etiquette}</span>
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '0 48px 90px' }}>
        {children}
      </div>
    </div>
  )
}

const fmt = (v, signe = true) => {
  if (v === null || v === undefined) return ''
  const s = Math.abs(v).toFixed(2).replace('.', ',')
  return signe ? (v < 0 ? '−' : '+') + s : s
}

function SlideOrdoOrale({ ex, revele }) {
  const ligne = (oeil, o) => [oeil, fmt(o.sphere), o.cylindre ? `(${fmt(o.cylindre)})` : '', o.cylindre ? `${o.axe}°` : '', o.add ? fmt(o.add) : '']
  const cellule = { padding: '18px 28px', fontSize: 34, fontWeight: 800, color: '#fff', textAlign: 'center', borderBottom: '1px solid rgba(255,255,255,0.1)' }
  const tete = { ...cellule, fontSize: 14, fontWeight: 700, color: 'rgba(255,255,255,0.45)', textTransform: 'uppercase', letterSpacing: 1.5 }
  return (
    <Cadre etiquette="Les bases de l'optique · Lire une ordonnance">
      <div style={{ fontSize: 13, fontWeight: 700, color: '#38bdf8', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 10 }}>{ex.label} · À l&apos;oral</div>
      <h1 style={{ fontSize: 38, fontWeight: 800, color: '#fff', marginBottom: 32, textAlign: 'center' }}>Lis-moi cette ordonnance : quels sont les problèmes de vue ?</h1>
      <table style={{ borderCollapse: 'collapse', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 18 }}>
        <thead><tr>{['', 'Sphère', 'Cylindre', 'Axe', 'Addition'].map(t => <th key={t} style={tete}>{t}</th>)}</tr></thead>
        <tbody>
          {[ligne('OD', ex.od), ligne('OG', ex.og)].map(r => (
            <tr key={r[0]}>{r.map((c, i) => <td key={i} style={i === 0 ? { ...cellule, color: '#38bdf8' } : cellule}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
      <div style={{ marginTop: 36, minHeight: 70, display: 'flex', gap: 12 }}>
        {revele && problemesDeVue(ex).map(p => (
          <div key={p} style={{ background: 'rgba(74,222,128,0.15)', border: '1.5px solid rgba(74,222,128,0.5)', borderRadius: 14, padding: '14px 26px', fontSize: 26, fontWeight: 800, color: '#4ade80', animation: 'bubbleIn 0.45s cubic-bezier(0.34,1.56,0.64,1) both' }}>{p}</div>
        ))}
      </div>
    </Cadre>
  )
}

function SlideComparatif() {
  const cartes = [
    { titre: 'Le verre unifocal', couleur: '#00abe9', points: ['Une seule correction sur toute la surface du verre', 'Pour corriger un seul problème : myope, hypermétrope, astigmate', 'Aussi pour un presbyte qui veut une paire dédiée à une distance (ex. lecture)', 'Fabriqué en magasin en 10 minutes'] },
    { titre: 'Le verre progressif', couleur: '#a78bfa', points: ['Vision de loin, intermédiaire et de près avec une seule paire', 'Pour les presbytes', 'Pulsar Next : Rodenstock (Allemagne), livré en 9 jours', 'Notre laboratoire parisien : dans la journée pour un client parisien'] },
  ]
  return (
    <Cadre etiquette="Types de verres · En résumé">
      <h1 style={{ fontSize: 40, fontWeight: 800, color: '#fff', marginBottom: 36 }}>Unifocal ou progressif ?</h1>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, maxWidth: 1100, width: '100%' }}>
        {cartes.map(c => (
          <div key={c.titre} style={{ background: `${c.couleur}12`, border: `1.5px solid ${c.couleur}55`, borderRadius: 22, padding: '28px 32px' }}>
            <div style={{ fontSize: 26, fontWeight: 800, color: c.couleur, marginBottom: 18 }}>{c.titre}</div>
            {c.points.map(p => (
              <div key={p} style={{ display: 'flex', gap: 12, fontSize: 19, color: 'rgba(255,255,255,0.85)', lineHeight: 1.45, marginBottom: 12 }}>
                <span style={{ color: c.couleur, fontWeight: 800 }}>•</span><span>{p}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </Cadre>
  )
}

function SlideCasVerre({ slide, revele }) {
  return (
    <Cadre etiquette="Types de verres · Quel verre pour ce client ?">
      <div style={{ fontSize: 13, fontWeight: 700, color: '#4ade80', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 14 }}>Quel verre pour ce client ?</div>
      <h1 style={{ fontSize: 42, fontWeight: 800, color: '#fff', textAlign: 'center', maxWidth: 1000, lineHeight: 1.25, marginBottom: 40 }}>{slide.client}</h1>
      <div style={{ minHeight: 150, textAlign: 'center' }}>
        {revele && (
          <div style={{ animation: 'bubbleIn 0.45s cubic-bezier(0.34,1.56,0.64,1) both' }}>
            <div style={{ display: 'inline-block', background: 'rgba(74,222,128,0.15)', border: '1.5px solid rgba(74,222,128,0.5)', borderRadius: 16, padding: '14px 32px', fontSize: 34, fontWeight: 900, color: '#4ade80', marginBottom: 16 }}>{slide.reponse}</div>
            <div style={{ fontSize: 20, color: 'rgba(255,255,255,0.65)', maxWidth: 800 }}>{slide.pourquoi}</div>
          </div>
        )}
      </div>
    </Cadre>
  )
}

function SlideQuestions({ titre }) {
  return (
    <Cadre etiquette="Formation face à face">
      <div style={{ fontSize: 80, marginBottom: 30 }}>💬</div>
      <h1 style={{ fontSize: 52, fontWeight: 900, color: '#fff', textAlign: 'center' }}>{titre}</h1>
    </Cadre>
  )
}

// ── Présentation d'un module ───────────────────────────────────────────────
function Presentation({ mod, onQuitter }) {
  const [idx, setIdx] = useState(0)
  const [etape, setEtape] = useState(0)
  const [reponses, setReponses] = useState({}) // index de slide → réponses orales notées
  const [saisie, setSaisie] = useState('')
  const [hauteur, setHauteur] = useState(0)
  const [pleinEcran, setPleinEcran] = useState(false)

  useEffect(() => {
    const maj = () => setHauteur(window.innerHeight)
    const majPleinEcran = () => setPleinEcran(!!document.fullscreenElement)
    maj()
    majPleinEcran()
    window.addEventListener('resize', maj)
    document.addEventListener('fullscreenchange', majPleinEcran)
    return () => {
      window.removeEventListener('resize', maj)
      document.removeEventListener('fullscreenchange', majPleinEcran)
    }
  }, [])

  const basculerPleinEcran = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
    else document.documentElement.requestFullscreen?.().catch(() => {})
  }, [])

  const slide = mod.slides[idx]
  const max = slide.etapes || 0
  const dernier = idx === mod.slides.length - 1

  const aller = useCallback((i, e) => { setIdx(i); setEtape(e); setSaisie('') }, [])
  const suivant = useCallback(() => {
    if (etape < max) setEtape(etape + 1)
    else if (!dernier) aller(idx + 1, 0)
  }, [etape, max, dernier, idx, aller])
  const precedent = useCallback(() => {
    if (etape > 0) setEtape(etape - 1)
    else if (idx > 0) aller(idx - 1, 0)
  }, [etape, idx, aller])

  useEffect(() => {
    const touche = e => {
      if (e.target?.tagName === 'INPUT') return
      if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); suivant() }
      if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); precedent() }
      if (e.key === 'Escape' && !document.fullscreenElement) onQuitter()
      if (e.key === 'f' || e.key === 'F') basculerPleinEcran()
    }
    document.addEventListener('keydown', touche)
    return () => document.removeEventListener('keydown', touche)
  }, [suivant, precedent, onQuitter, basculerPleinEcran])

  const notees = reponses[idx] || []
  const ajouterReponse = () => {
    const t = saisie.trim()
    if (!t) return
    setReponses(r => ({ ...r, [idx]: [...(r[idx] || []), t] }))
    setSaisie('')
  }

  let contenu
  if (slide.tv) {
    const page = slide.tv
    const bulles = Object.fromEntries(notees.map((t, i) => ['r' + i, { text: t }]))
    const n = page.troubles?.length || page.items?.length || 0
    const tvPages = mod.slides.filter(s => s.tv)
    contenu = (
      <TVContentPage
        page={page}
        pageIndex={tvPages.indexOf(slide)}
        total={tvPages.length}
        moduleLabel={mod.moduleLabel}
        audioUnlocked
        freinsResponses={bulles} revealFreins={notees.length > 0}
        promesseResponses={bulles} revealPromesse={notees.length > 0}
        prixResponses={bulles} revealPrix={etape >= 1}
        ventesResponses={bulles} revealVentes={etape >= 1}
        revealLabo={etape >= 1}
        modelePoint={page.type === 'force-lpt' && etape >= 1 && etape <= n ? etape - 1 : null}
        troublesSelected={page.type === 'troubles-list' && etape >= 1 && etape <= n ? etape - 1 : null}
        troublesRevealed={page.type === 'troubles-list' ? Array.from({ length: Math.min(etape, n) }, (_, i) => i) : []}
        ordoPlaying={page.type === 'ordonnance'} ordoRevealStep={etape} ordoHeadlightDemo={false}
        typesVerresZone={etape}
      />
    )
  } else if (slide.type === 'ordo-orale') contenu = <SlideOrdoOrale ex={slide.ex} revele={etape >= 1} />
  else if (slide.type === 'comparatif') contenu = <SlideComparatif />
  else if (slide.type === 'cas-verre') contenu = <SlideCasVerre slide={slide} revele={etape >= 1} />
  else contenu = <SlideQuestions titre={slide.titre} />

  const libelleSuivant = etape < max ? 'Révéler →' : dernier ? null : 'Suivant →'
  const echelle = hauteur ? (hauteur - BARRE_H) / hauteur : 0.93
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, overflow: 'hidden', background: '#03112a' }}>
      {/* Slide réduite à la hauteur restante (les slides du diffuseur font
          100vh) : la barre de commande, toujours visible, ne cache rien.
          Un clic sur la slide fait « Suivant ». */}
      <div onClick={suivant} style={{ height: `calc(100vh - ${BARRE_H}px)`, overflow: 'hidden', cursor: libelleSuivant ? 'pointer' : 'default' }}>
        <div key={idx} style={{ height: '100vh', transform: `scale(${echelle})`, transformOrigin: 'top center' }}>{contenu}</div>
      </div>
      <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, height: BARRE_H, zIndex: 50 }}>
      <div style={{ width: '100%', height: '100%', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 10, padding: '10px 20px', background: 'rgba(3,17,42,0.92)', borderTop: '1px solid rgba(255,255,255,0.08)', backdropFilter: 'blur(10px)' }}>
        <button onClick={onQuitter} style={{ ...BOUTON, color: 'rgba(255,255,255,0.6)' }}>✕ Programme</button>
        <button onClick={basculerPleinEcran} style={BOUTON}>{pleinEcran ? '⤡ Quitter le plein écran' : '⛶ Plein écran'}</button>
        <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)', whiteSpace: 'nowrap' }}>{mod.titre} · {idx + 1} / {mod.slides.length}</span>
        <div style={{ flex: 1, display: 'flex', justifyContent: 'center', gap: 8 }}>
          {slide.reponsesOrales && (
            <>
              <input
                value={saisie} onChange={e => setSaisie(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') ajouterReponse() }}
                placeholder="Noter sa réponse (facultatif)…"
                style={{ width: 280, padding: '9px 14px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.15)', background: 'rgba(255,255,255,0.06)', color: '#fff', fontSize: 13, fontFamily: 'inherit' }}
              />
              <button onClick={ajouterReponse} style={BOUTON}>Ajouter</button>
            </>
          )}
        </div>
        <button onClick={precedent} disabled={idx === 0 && etape === 0} style={{ ...BOUTON, opacity: idx === 0 && etape === 0 ? 0.35 : 1 }}>← Précédent</button>
        {libelleSuivant
          ? <button onClick={suivant} style={{ ...BOUTON, background: 'linear-gradient(135deg, #00abe9, #0090c5)', border: 'none', fontWeight: 700, minWidth: 130 }}>{libelleSuivant}</button>
          : <button onClick={onQuitter} style={{ ...BOUTON, background: 'rgba(74,222,128,0.18)', border: '1px solid rgba(74,222,128,0.4)', color: '#4ade80', fontWeight: 700 }}>Module terminé ✓</button>}
      </div>
      </div>
    </div>
  )
}

// ── Programme de la journée ────────────────────────────────────────────────
export default function FaceAFaceView({ onBack, onLaunchQuiz }) {
  const [enCours, setEnCours] = useState(null)
  const [nomForme, setNomForme] = useState('Grégory Josy')
  const [salle, setSalle] = useState('')

  useEffect(() => {
    setNomForme(lireNomForme())
    setSalle(readTrainerActiveRoomCode())
  }, [enCours])

  const changerNom = v => {
    setNomForme(v)
    try { localStorage.setItem(FORME_KEY, v) } catch { /* facultatif */ }
  }

  const mod = FAF_MODULES.find(m => m.id === enCours)
  if (mod) {
    return (
      <>
        <style>{STYLES}</style>
        <Presentation mod={mod} onQuitter={() => setEnCours(null)} />
      </>
    )
  }

  const salleOuverte = isDynamicRoomCode(salle)
  return (
    <div style={{ minHeight: '100vh', background: FOND, padding: '28px clamp(16px, 4vw, 56px) 60px' }}>
      <style>{STYLES}</style>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 36 }}>
        <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={110} height={40} style={{ objectFit: 'contain' }} />
        <button onClick={onBack} style={BOUTON}>← Retour</button>
      </div>

      <div style={{ maxWidth: 1000, margin: '0 auto' }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: '#00abe9', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 10 }}>Formation face à face · Journée 1</div>
        <h1 style={{ fontSize: 'clamp(28px, 4vw, 40px)', fontWeight: 900, color: '#fff', marginBottom: 8 }}>Découvrir l&apos;entreprise et les bases de l&apos;optique</h1>
        <p style={{ fontSize: 15, color: 'rgba(255,255,255,0.55)', marginBottom: 18, lineHeight: 1.6 }}>
          Tu projettes les slides et vous échangez à l&apos;oral : pas de téléphone pour les modules. Clique sur la slide, sur « Suivant » ou utilise les flèches du clavier pour avancer ; bouton « Plein écran » (ou touche F) en bas à gauche ; Échap pour revenir au programme. Rien n&apos;est envoyé en base ni sur un diffuseur.
        </p>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'rgba(255,255,255,0.5)', marginBottom: 32 }}>
          Formé :
          <input value={nomForme} onChange={e => changerNom(e.target.value)} style={{ padding: '7px 12px', borderRadius: 9, border: '1px solid rgba(255,255,255,0.15)', background: 'rgba(255,255,255,0.06)', color: '#fff', fontSize: 14, fontWeight: 700, fontFamily: 'inherit' }} />
        </label>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
          {FAF_MODULES.map((m, i) => (
            <button key={m.id} onClick={() => setEnCours(m.id)} style={{ textAlign: 'left', background: 'rgba(255,255,255,0.05)', border: `1px solid ${m.couleur}55`, borderLeft: `4px solid ${m.couleur}`, borderRadius: 18, padding: '22px 22px', cursor: 'pointer', fontFamily: 'inherit', color: '#fff' }}>
              <div style={{ fontSize: 30, marginBottom: 10 }}>{m.icone}</div>
              <div style={{ fontSize: 11, fontWeight: 700, color: m.couleur, textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 4 }}>Étape {i + 1} · À l&apos;oral</div>
              <div style={{ fontSize: 19, fontWeight: 800, marginBottom: 6 }}>{m.titre}</div>
              <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)' }}>{m.sous}</div>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.35)', marginTop: 10 }}>{m.slides.length} slides</div>
            </button>
          ))}
        </div>

        <div style={{ marginTop: 20, background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.35)', borderLeft: '4px solid #f59e0b', borderRadius: 18, padding: '22px 24px', display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
          <div style={{ fontSize: 30 }}>🧠</div>
          <div style={{ flex: 1, minWidth: 240 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#f59e0b', textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 4 }}>Étape 4 · Fin de journée · Sur téléphone</div>
            <div style={{ fontSize: 19, fontWeight: 800, color: '#fff', marginBottom: 6 }}>Quiz de fin de journée · {QUIZ_FACE_A_FACE.length} questions</div>
            <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.55)', lineHeight: 1.55 }}>
              {salleOuverte
                ? <>Dans ta salle <strong style={{ color: '#fff' }}>{salle}</strong> : {nomForme || 'le formé'} doit l&apos;avoir rejointe avec son téléphone (QR code de ta salle).</>
                : <>Ouvre d&apos;abord ta salle (Onboarding LPT) et fais scanner son QR code à {nomForme || 'ton formé'}, puis reviens ici. Ta salle est séparée de celle des autres formateurs.</>}
            </div>
          </div>
          <button
            onClick={onLaunchQuiz} disabled={!salleOuverte}
            style={{ ...BOUTON, padding: '12px 24px', fontSize: 14, fontWeight: 800, border: 'none', background: salleOuverte ? 'linear-gradient(135deg, #f59e0b, #d97706)' : 'rgba(255,255,255,0.08)', color: salleOuverte ? '#fff' : 'rgba(255,255,255,0.35)', cursor: salleOuverte ? 'pointer' : 'default' }}
          >▶ Lancer le quiz</button>
        </div>
      </div>
    </div>
  )
}
