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
const OR_FONCE = '#9a7a12'
const NUIT = '#03112a'
const DOUX = '#6b7280'
const FOND = '#f7f4ec'
const W = 1600, H = 900

// Mode clair (23/12, Kevin : « le rendre moins chargé, peut-être en mode clair »)
const CSS = `
@keyframes ptvPulse { 0% { box-shadow: 0 0 0 0 rgba(201,162,39,0.55); } 70% { box-shadow: 0 0 0 16px rgba(201,162,39,0); } 100% { box-shadow: 0 0 0 0 rgba(201,162,39,0); } }
@keyframes ptvFlotte { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
@keyframes ptvApparait { from { opacity: 0; transform: scale(.7); } to { opacity: 1; transform: scale(1); } }
@keyframes ptvTrace { from { stroke-dashoffset: var(--long); } to { stroke-dashoffset: 0; } }
`

// Courbe passant par tous les points (Catmull-Rom), découpée en morceaux :
// le tracé doré reprend EXACTEMENT les morceaux du chemin en pointillés
// (avant, recalculé sur une partie des points, il s'en écartait par endroits).
function morceau(pts, i) {
  const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2
  return ` C ${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6}, ${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6}, ${p2[0]} ${p2[1]}`
}
function courbe(pts, de = 0, a = pts.length - 1) {
  if (a <= de) return ''
  let d = `M ${pts[de][0]} ${pts[de][1]}`
  for (let i = de; i < a; i++) d += morceau(pts, i)
  return d
}

function Rond({ m, st, t, delai }) {
  return (
    <div style={{
      width: t, height: t, borderRadius: '50%', position: 'relative', flexShrink: 0,
      background: st === 'actuel' ? OR : '#fff',
      border: st === 'fait' ? `3px solid ${OR}` : st === 'actuel' ? 'none' : '2px solid #e4dfd2',
      boxShadow: '0 2px 8px rgba(3,17,42,0.08)',
      display: 'grid', placeItems: 'center', fontSize: t * 0.42,
      animation: `ptvApparait .35s ease ${delai}s both${st === 'actuel' ? ', ptvPulse 2.4s ease 1s infinite' : ''}`,
    }}>
      <span style={{ display: 'grid', placeItems: 'center', opacity: st === 'avenir' ? 0.55 : 1 }}>
        {m.icone ? m.icone : m.src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={m.src} alt="" style={{ width: t * 0.6, height: t * 0.6, objectFit: 'contain', borderRadius: '50%' }} />
        ) : (m.type === 'quiz' ? '🏆' : '📘')}
      </span>
      {st === 'fait' && (
        <span style={{ position: 'absolute', right: -4, bottom: -4, width: 22, height: 22, borderRadius: '50%', background: '#16a34a', color: '#fff', fontSize: 12, fontWeight: 800, display: 'grid', placeItems: 'center', border: `3px solid ${FOND}` }}>✓</span>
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

  // Simulation fin de Jour N « ou le quiz » : une seule étape sur l'écran, le
  // Quiz Jour N qui suit n'est plus affiché à part (23/12, Kevin) — valider
  // l'un ou l'autre coche cette étape (etatsParcours).
  const journees = (parcours?.journees || []).map(j => {
    const choix = j.modules.filter(m => m.type === 'choix').map(m => /Jour (\d+)/.exec(m.label)?.[1]).filter(Boolean)
    return choix.length ? { ...j, modules: j.modules.filter(m => !(m.type === 'quiz' && choix.includes(/^Quiz Jour (\d+)/.exec(m.label)?.[1]))) } : j
  })
  // Anciennes diffusions sans clés : on les recalcule à partir du libellé.
  const avecCles = journees.map(j => ({ ...j, modules: j.modules.map(m => ({ ...m, cle: m.cle || cleModule(j.id, m.label) })) }))
  // Le parcours n'avance qu'avec les modules validés par le formateur (23/12)
  const etats = etatsParcours(avecCles, parcours?.faits, null, { selonValidation: true })
  const etat = (d, i) => etats[avecCles[d]?.modules[i]?.cle] || 'avenir'

  // Une colonne par journée ; les ronds à gauche, le nom à droite, dans la colonne
  const X0 = 80, X1 = W - 80, HAUT = 440, BAS = 790, COL_HAUT = 250, COL_BAS = 862
  const LARG = journees.length ? (X1 - X0) / journees.length : 1
  const taille = m => (m.type === 'quiz' ? 62 : 54)
  const pts = journees.flatMap((j, d) => {
    const gauche = X0 + LARG * d + 8
    const c = j.modules.length
    return j.modules.map((m, i) => {
      const r = c > 1 ? i / (c - 1) : 0
      const x = gauche + 52 + (i % 2 ? 22 : 0)
      const t = taille(m)
      const debutNom = x + t / 2 + 14
      return { m, d, i, t, x, y: d % 2 === 0 ? HAUT + r * (BAS - HAUT) : BAS - r * (BAS - HAUT), debutNom, largNom: gauche + LARG - 16 - 18 - debutNom }
    })
  })
  // Chemin complet : d'une journée à l'autre, il passe sous (ou au-dessus)
  // des derniers noms au lieu de les traverser
  const chemin = []
  const indexDe = []
  pts.forEach((p, n) => {
    const prec = pts[n - 1]
    if (prec && prec.d !== p.d) {
      // coins arrondis : points intermédiaires pour que la courbe ne fasse pas de boucle
      const bas = prec.d % 2 === 0
      const y = bas ? BAS + 46 : HAUT - 52
      const s = bas ? 1 : -1
      chemin.push([prec.x, y - s * 14], [prec.x + 30, y], [p.x - 30, y], [p.x, y - s * 14])
    }
    indexDe[n] = chemin.length
    chemin.push([p.x, p.y])
  })
  const total = pts.length
  const idxActuel = pts.findIndex(p => etat(p.d, p.i) === 'actuel')
  const faits = pts.filter(p => etat(p.d, p.i) === 'fait').length
  // Tracé doré : seulement entre deux étapes validées (ou vers l'étape en cours)
  const traits = []
  for (let n = 0; n < pts.length - 1; n++) {
    const a = etat(pts[n].d, pts[n].i), b = etat(pts[n + 1].d, pts[n + 1].i)
    if (a === 'fait' && (b === 'fait' || b === 'actuel')) {
      const dernier = traits[traits.length - 1]
      if (dernier && dernier[1] === indexDe[n]) dernier[1] = indexDe[n + 1]
      else traits.push([indexDe[n], indexDe[n + 1]])
    }
  }
  const idxJour = idxActuel >= 0 ? pts[idxActuel].d : faits ? journees.length - 1 : -1

  return (
    <div ref={cadre} style={{ position: 'absolute', inset: 0, background: FOND, overflow: 'hidden' }}>
      <style>{CSS}</style>
      <div style={{ position: 'absolute', left: '50%', top: '50%', width: W, height: H, marginLeft: -W / 2, marginTop: -H / 2, transform: `scale(${k})`, color: NUIT }}>
        <div style={{ position: 'absolute', left: 80, top: 40 }}>
          <div style={{ fontSize: 15, letterSpacing: 5, textTransform: 'uppercase', color: OR_FONCE, fontWeight: 700 }}>{parcours?.surtitre || 'Lunettes Pour Tous · Formation'}</div>
          <div style={{ fontFamily: SERIF, fontSize: 58, fontWeight: 600, marginTop: 8 }}>Votre parcours</div>
        </div>
        <div style={{ position: 'absolute', right: 80, top: 64, textAlign: 'right' }}>
          <div style={{ fontSize: 13, letterSpacing: 3, textTransform: 'uppercase', color: DOUX, fontWeight: 700 }}>Étapes faites</div>
          <div style={{ fontSize: 64, fontWeight: 300, lineHeight: 1.1 }}>{faits}<span style={{ fontSize: 28, color: DOUX }}> / {total}</span></div>
        </div>

        {journees.map((j, d) => {
          const enCours = d === idxJour
          return (
            <div key={j.id} style={{ position: 'absolute', left: X0 + LARG * d + 8, width: LARG - 16, top: COL_HAUT, height: COL_BAS - COL_HAUT, borderRadius: 26, background: enCours ? '#fffaf0' : '#fff', border: enCours ? `2px solid ${OR}` : '1px solid #ebe6da', boxSizing: 'border-box' }}>
              <div style={{ padding: '18px 22px' }}>
                <div style={{ fontSize: 13, letterSpacing: 4, textTransform: 'uppercase', fontWeight: 700, color: enCours ? OR_FONCE : DOUX }}>Jour {j.n}</div>
                <div style={{ fontFamily: SERIF, fontSize: 22, fontWeight: 600, marginTop: 4, lineHeight: 1.2, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{j.theme}</div>
              </div>
            </div>
          )
        })}

        <svg width={W} height={H} style={{ position: 'absolute', inset: 0 }}>
          <path d={courbe(chemin)} fill="none" stroke="rgba(3,17,42,0.16)" strokeWidth="6" strokeLinecap="round" strokeDasharray="1 14" />
          {traits.map(([a, b], n) => (
            <path key={n} d={courbe(chemin, a, b)} fill="none" stroke={OR} strokeWidth="6" strokeLinecap="round"
              style={{ '--long': 4000, strokeDasharray: 4000, animation: 'ptvTrace 2s ease .3s both' }} />
          ))}
        </svg>

        {pts.map((p, n) => {
          const st = etat(p.d, p.i)
          return (
            <div key={n}>
              <div style={{ position: 'absolute', left: p.x - p.t / 2, top: p.y - p.t / 2 }}>
                <Rond m={p.m} st={st} t={p.t} delai={0.1 + n * 0.03} />
              </div>
              <div style={{ position: 'absolute', left: p.debutNom, top: p.y, transform: 'translateY(-50%)', width: p.largNom, fontSize: 16, fontWeight: st === 'avenir' ? 500 : 700, lineHeight: 1.2, color: st === 'avenir' ? DOUX : NUIT, overflowWrap: 'break-word' }}>
                {p.m.label}
                {p.m.type === 'choix' && <span style={{ display: 'block', fontSize: 11, letterSpacing: 2, textTransform: 'uppercase', color: OR_FONCE, fontWeight: 700, marginTop: 2 }}>ou le Quiz {/Jour \d+/.exec(p.m.label)?.[0] || ''}</span>}
              </div>
            </div>
          )
        })}

        {idxJour >= 0 ? (
          <div style={{ position: 'absolute', left: X0 + LARG * idxJour + 28, top: 152, display: 'flex', alignItems: 'center', gap: 8, animation: 'ptvFlotte 3s ease-in-out infinite' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/lipto/encouragement.webp?v=4" alt="Lipto" style={{ width: 80, height: 'auto' }} />
            <div style={{ background: NUIT, color: '#fff', borderRadius: 14, padding: '8px 14px', fontSize: 16, fontWeight: 700, whiteSpace: 'nowrap' }}>On est ici !</div>
          </div>
        ) : (
          <div style={{ position: 'absolute', left: 80, top: 172, display: 'flex', alignItems: 'center', gap: 10 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/lipto/bienvenue.webp?v=4" alt="Lipto" style={{ width: 66, height: 'auto' }} />
            <div style={{ fontSize: 18, color: DOUX }}>Voici tout ce qui vous attend. C’est parti !</div>
          </div>
        )}
      </div>
    </div>
  )
}
