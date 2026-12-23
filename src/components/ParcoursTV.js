'use client'
// Diffuseur : le parcours de formation en chemin (23/12, idée de Kevin) —
// toutes les journées sur un écran, une colonne par journée (on descend, on
// remonte…), ce qui est fait en or, Lipto sur la journée en cours.
// Données envoyées par le formateur (parcoursPourTV, MenuFormation.js) dans
// l'état de la salle : { surtitre, pos: { id, idx }, journees: [...] }.
import { useEffect, useRef, useState } from 'react'
import { cleModule, etatsParcours } from '@/components/MenuFormation'

const SERIF = 'Georgia, "Times New Roman", serif'
const OR = '#c9a227'
const NUIT = '#03112a'
const W = 1600, H = 900

const CSS = `
@keyframes ptvPulse { 0% { box-shadow: 0 5px 0 #8f7116, 0 0 0 0 rgba(201,162,39,0.6); } 70% { box-shadow: 0 5px 0 #8f7116, 0 0 0 20px rgba(201,162,39,0); } 100% { box-shadow: 0 5px 0 #8f7116, 0 0 0 0 rgba(201,162,39,0); } }
@keyframes ptvFlotte { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-8px); } }
@keyframes ptvApparait { from { opacity: 0; transform: scale(.6); } to { opacity: 1; transform: scale(1); } }
@keyframes ptvTrace { from { stroke-dashoffset: var(--long); } to { stroke-dashoffset: 0; } }
`

function courbe(pts) {
  if (pts.length < 2) return ''
  let d = `M ${pts[0][0]} ${pts[0][1]}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2
    d += ` C ${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6}, ${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6}, ${p2[0]} ${p2[1]}`
  }
  return d
}

function Rond({ m, st, delai }) {
  const quiz = m.type === 'quiz'
  const t = quiz ? 66 : 56
  return (
    <div style={{
      width: t, height: t, borderRadius: '50%', position: 'relative', flexShrink: 0,
      background: st === 'fait' ? NUIT : st === 'actuel' ? OR : '#ffffff',
      border: st === 'fait' ? '2px solid rgba(255,255,255,0.25)' : quiz && st === 'avenir' ? `3px solid ${OR}` : 'none',
      boxShadow: st === 'avenir' ? '0 5px 0 rgba(0,0,0,0.25)' : `0 5px 0 ${st === 'fait' ? '#000814' : '#8f7116'}`,
      display: 'grid', placeItems: 'center', fontSize: t * 0.44,
      animation: `ptvApparait .45s ease ${delai}s both${st === 'actuel' ? ', ptvPulse 2s ease 1s infinite' : ''}`,
    }}>
      {m.icone ? <span>{m.icone}</span> : m.src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={m.src} alt="" style={{ width: t * 0.62, height: t * 0.62, objectFit: 'contain', borderRadius: '50%' }} />
      ) : <span>{quiz ? '🏆' : '📘'}</span>}
      {st === 'fait' && (
        <span style={{ position: 'absolute', right: -3, bottom: -3, width: 22, height: 22, borderRadius: '50%', background: '#16a34a', color: '#fff', fontSize: 12, fontWeight: 800, display: 'grid', placeItems: 'center', border: `3px solid ${NUIT}` }}>✓</span>
      )}
    </div>
  )
}

export default function ParcoursTV({ parcours }) {
  const cadre = useRef(null)
  const [k, setK] = useState(1)
  useEffect(() => {
    const maj = () => {
      const el = cadre.current
      if (el) setK(Math.min(el.clientWidth / W, el.clientHeight / H))
    }
    maj(); window.addEventListener('resize', maj)
    return () => window.removeEventListener('resize', maj)
  }, [])

  const journees = parcours?.journees || []
  const pos = parcours?.pos || null
  // Anciennes diffusions sans clés : on les recalcule à partir du libellé.
  const avecCles = journees.map(j => ({ ...j, modules: j.modules.map(m => ({ ...m, cle: m.cle || cleModule(j.id, m.label) })) }))
  const etats = etatsParcours(avecCles, parcours?.faits, pos)
  const etat = (d, i) => etats[avecCles[d]?.modules[i]?.cle] || 'avenir'

  const X0 = 110, X1 = W - 110, HAUT = 440, BAS = 800
  const LARG = journees.length ? (X1 - X0) / journees.length : 1
  const pts = journees.flatMap((j, d) => {
    const cx = X0 + LARG * d + Math.min(92, LARG * 0.27)
    const c = j.modules.length
    return j.modules.map((m, i) => {
      const r = c > 1 ? i / (c - 1) : 0
      return { m, d, i, x: cx + (i % 2 ? 34 : -6), y: d % 2 === 0 ? HAUT + r * (BAS - HAUT) : BAS - r * (BAS - HAUT) }
    })
  })
  const total = pts.length
  const idxActuel = pts.findIndex(p => etat(p.d, p.i) === 'actuel')
  const faits = pts.filter(p => etat(p.d, p.i) === 'fait').length
  const cheminFait = idxActuel >= 0 ? pts.slice(0, idxActuel + 1) : []
  // Lipto se tient sur la journée de l'étape à suivre (ou de la dernière lancée).
  const idxJour = idxActuel >= 0 ? pts[idxActuel].d : pos ? journees.findIndex(j => j.id === pos.id) : -1

  return (
    <div ref={cadre} style={{ position: 'absolute', inset: 0, background: NUIT, overflow: 'hidden' }}>
      <style>{CSS}</style>
      <div style={{ position: 'absolute', left: '50%', top: '50%', width: W, height: H, marginLeft: -W / 2, marginTop: -H / 2, transform: `scale(${k})`, color: '#fff' }}>
        <div style={{ position: 'absolute', inset: -200, background: 'radial-gradient(ellipse 60% 55% at 50% 50%, rgba(201,162,39,0.12), transparent 70%)' }} />

        <div style={{ position: 'absolute', left: 80, top: 38 }}>
          <div style={{ fontSize: 16, letterSpacing: 6, textTransform: 'uppercase', color: OR, fontWeight: 700 }}>{parcours?.surtitre || 'Lunettes Pour Tous · Formation'}</div>
          <div style={{ fontFamily: SERIF, fontSize: 64, fontWeight: 600, marginTop: 10 }}>Votre parcours</div>
        </div>
        <div style={{ position: 'absolute', right: 80, top: 70, textAlign: 'right' }}>
          <div style={{ fontSize: 14, letterSpacing: 3, textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)' }}>Étapes faites</div>
          <div style={{ fontSize: 72, fontWeight: 300, lineHeight: 1.1 }}>{faits}<span style={{ fontSize: 32, color: 'rgba(255,255,255,0.5)' }}> / {total}</span></div>
          <div style={{ fontSize: 18, color: 'rgba(255,255,255,0.6)', marginTop: 4 }}>{journees.length} journées · on avance ensemble</div>
        </div>

        {journees.map((j, d) => {
          const enCours = d === idxJour
          return (
            <div key={j.id} style={{ position: 'absolute', left: X0 + LARG * d + 8, width: LARG - 16, top: 262, height: 590, borderRadius: 30, background: enCours ? 'rgba(201,162,39,0.10)' : 'rgba(255,255,255,0.035)', border: enCours ? '1px solid rgba(201,162,39,0.4)' : '1px solid rgba(255,255,255,0.07)' }}>
              <div style={{ padding: '18px 22px' }}>
                <div style={{ fontSize: 14, letterSpacing: 4, textTransform: 'uppercase', fontWeight: 700, color: enCours ? OR : 'rgba(255,255,255,0.45)' }}>Jour {j.n}{enCours ? ' · aujourd’hui' : ''}</div>
                <div style={{ fontFamily: SERIF, fontSize: 23, fontWeight: 600, marginTop: 4, lineHeight: 1.2, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{j.theme}</div>
              </div>
            </div>
          )
        })}

        <svg width={W} height={H} style={{ position: 'absolute', inset: 0 }}>
          <path d={courbe(pts.map(p => [p.x, p.y]))} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="8" strokeLinecap="round" strokeDasharray="2 18" />
          {cheminFait.length > 1 && (
            <path d={courbe(cheminFait.map(p => [p.x, p.y]))} fill="none" stroke={OR} strokeWidth="8" strokeLinecap="round"
              style={{ '--long': 4000, strokeDasharray: 4000, animation: 'ptvTrace 2.2s ease .4s both' }} />
          )}
        </svg>

        {pts.map((p, n) => {
          const st = etat(p.d, p.i)
          return (
            <div key={n} style={{ position: 'absolute', left: p.x - (p.m.type === 'quiz' ? 33 : 28), top: p.y - (p.m.type === 'quiz' ? 33 : 28), display: 'flex', alignItems: 'center', gap: 14 }}>
              <Rond m={p.m} st={st} delai={0.15 + n * 0.05} />
              <div style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.2, width: Math.max(120, LARG - 150), color: st === 'avenir' ? 'rgba(255,255,255,0.55)' : '#fff' }}>
                {p.m.label}
                {p.m.type === 'choix' && <span style={{ display: 'block', fontSize: 11, letterSpacing: 2, textTransform: 'uppercase', color: OR, marginTop: 2 }}>ou le quiz</span>}
              </div>
            </div>
          )
        })}

        {idxJour >= 0 && (
          <div style={{ position: 'absolute', left: X0 + LARG * idxJour + 28, top: 160, display: 'flex', alignItems: 'center', gap: 8, animation: 'ptvFlotte 3s ease-in-out infinite' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/lipto/encouragement.webp?v=4" alt="Lipto" style={{ width: 84, height: 'auto' }} />
            <div style={{ background: '#fff', color: NUIT, borderRadius: 14, padding: '8px 14px', fontSize: 16, fontWeight: 700, whiteSpace: 'nowrap' }}>On est ici !</div>
          </div>
        )}
        {idxJour < 0 && (
          <div style={{ position: 'absolute', left: 80, top: 190, display: 'flex', alignItems: 'center', gap: 10 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/lipto/bienvenue.webp?v=4" alt="Lipto" style={{ width: 70, height: 'auto' }} />
            <div style={{ fontSize: 18, color: 'rgba(255,255,255,0.75)' }}>Voici tout ce qui vous attend. C’est parti !</div>
          </div>
        )}
      </div>
    </div>
  )
}
