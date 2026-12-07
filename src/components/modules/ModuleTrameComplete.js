'use client'
// Module « Trame d'accueil complète » (Belgique, Journée 3) : le formateur fait
// défiler les slides de Thomas (Révéler / Suivant, flèches du clavier ou clic
// sur la slide) ; la TV suit via tc_slide / tc_revele, les téléphones affichent
// « Suivez sur l'écran ». Sert aussi la trame d'accueil France (J2, 07/12) :
// `deck` = ses slides, `moduleId` = 'trame-accueil'.
import { useState, useEffect, useCallback } from 'react'
import Image from 'next/image'
import { sbUpdate, getActiveSessionCode, setSharedState } from '@/lib/supabase'
import { TC_DECK_BELGIQUE, tcMaxRevele } from '@/lib/trameCompleteData'
import TrameCompleteSlides from '@/components/modules/TrameCompleteSlides'

const BOUTON = { border: '1px solid rgba(255,255,255,0.15)', padding: '10px 22px', borderRadius: 12, fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }

export default function ModuleTrameComplete({ onBack, deck = TC_DECK_BELGIQUE, moduleId = 'trame-complete' }) {
  const TC_SLIDES = deck.slides
  const [started, setStarted] = useState(false)
  const [slide, setSlide] = useState(0)
  const [revele, setRevele] = useState(0)

  useEffect(() => {
    if (!started) return
    sbUpdate('sessions', { active_module: moduleId, module_page: 0 }, 'code=eq.' + getActiveSessionCode())
    setSharedState({ tc_slide: 0, tc_revele: 0 }).catch(() => {})
  }, [started, moduleId])

  const aller = useCallback((s, r) => {
    setSlide(s)
    setRevele(r)
    setSharedState({ tc_slide: s, tc_revele: r }).catch(() => {})
  }, [])

  const max = tcMaxRevele(TC_SLIDES[slide])
  const dernier = slide === TC_SLIDES.length - 1
  const suivant = useCallback(() => {
    if (revele < max) aller(slide, revele + 1)
    else if (!dernier) aller(slide + 1, 0)
  }, [revele, max, dernier, slide, aller])
  const precedent = useCallback(() => {
    if (revele > 0) aller(slide, revele - 1)
    else if (slide > 0) aller(slide - 1, 0)
  }, [revele, slide, aller])

  useEffect(() => {
    if (!started) return
    const touche = e => {
      if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); suivant() }
      if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); precedent() }
    }
    document.addEventListener('keydown', touche)
    return () => document.removeEventListener('keydown', touche)
  }, [started, suivant, precedent])

  const terminer = async () => {
    try {
      await sbUpdate('sessions', { active_module: null, module_page: 0 }, 'code=eq.' + getActiveSessionCode())
      await setSharedState({ tc_slide: null, tc_revele: null }).catch(() => {})
    } catch { /* best-effort */ }
    onBack()
  }

  if (!started) {
    return (
      <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg, #03112a 0%, #001a3d 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', maxWidth: 520, padding: '0 24px' }}>
          <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={160} height={60} style={{ objectFit: 'contain', marginBottom: 32 }} />
          <div style={{ background: 'rgba(0,171,233,0.15)', border: '1px solid rgba(0,171,233,0.3)', borderRadius: 20, padding: '4px 16px', fontSize: 11, fontWeight: 700, color: '#00abe9', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 16 }}>Formation · {deck.jour}</div>
          <h1 style={{ fontSize: 32, fontWeight: 800, color: '#fff', marginBottom: 10, textAlign: 'center' }}>{deck.titre}</h1>
          <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.45)', marginBottom: 32, lineHeight: 1.7, textAlign: 'center' }}>
            {deck.intro} : {TC_SLIDES.length} slides.<br />
            Le formateur pilote l&apos;affichage sur le diffuseur.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
            <button onClick={onBack} style={{ ...BOUTON, background: 'rgba(255,255,255,0.07)', color: 'rgba(255,255,255,0.6)' }}>← Retour</button>
            <button onClick={() => setStarted(true)} style={{ ...BOUTON, background: 'linear-gradient(135deg, #00abe9, #0090c5)', border: 'none', color: '#fff', padding: '12px 36px', fontSize: 15, fontWeight: 700, boxShadow: '0 6px 20px rgba(0,171,233,0.35)' }}>▶ Lancer le module</button>
          </div>
        </div>
      </div>
    )
  }

  const debut = slide === 0 && revele === 0
  const fin = dernier && revele >= max
  return (
    <div style={{ height: '100vh', background: '#050f24', display: 'flex', flexDirection: 'column' }}>
      <div style={{ flex: 1, position: 'relative', cursor: fin ? 'default' : 'pointer' }} onClick={suivant}>
        <TrameCompleteSlides slide={slide} revele={revele} deck={deck} />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '12px 24px', background: '#03112a', borderTop: '1px solid rgba(255,255,255,0.08)', flexShrink: 0 }}>
        <button onClick={terminer} style={{ ...BOUTON, background: 'rgba(255,255,255,0.07)', color: 'rgba(255,255,255,0.55)' }}>✕ Quitter</button>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={precedent} disabled={debut} style={{ ...BOUTON, background: 'rgba(255,255,255,0.08)', color: debut ? 'rgba(255,255,255,0.25)' : '#fff', cursor: debut ? 'default' : 'pointer' }}>← Précédent</button>
          {fin ? (
            <button onClick={terminer} style={{ ...BOUTON, background: 'rgba(255,80,80,0.15)', border: '1px solid rgba(255,80,80,0.35)', color: '#ff6b6b', fontWeight: 700 }}>Terminer →</button>
          ) : (
            <button onClick={suivant} style={{ ...BOUTON, background: 'linear-gradient(135deg, #00abe9, #0090c5)', border: 'none', color: '#fff', fontWeight: 700, minWidth: 140 }}>{revele < max ? 'Révéler →' : 'Suivant →'}</button>
          )}
        </div>
      </div>
    </div>
  )
}
