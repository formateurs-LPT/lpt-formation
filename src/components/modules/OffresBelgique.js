'use client'
// Offres Belgique (30/11, demandes de Thomas) : tableaux de prix par indice
// et page « Aminci ». Partagés entre l'écran formateur (ModuleOffres.js) et
// le diffuseur (TVView.js) — `grand` agrandit tout pour la TV.
import { useEffect, useRef, useState } from 'react'
import { INDICES_VERRES, NOTE_FOURCHETTES, AMINCI_A_DIRE, LPT_CARE_CARACTERISTIQUES, LPT_CARE_COMMON, LPT_CARE_PAIEMENT, LPT_CARE_INTRO, PRIX_MOYEN_LPT_CARE, NOTE_PRIX_MOYEN } from '@/lib/modulesData'

const OR = '#c9a227'

function BadgeExterne({ grand }) {
  return (
    <span style={{
      marginLeft: 8, padding: grand ? '3px 10px' : '2px 7px', borderRadius: 6,
      fontSize: grand ? 13 : 10, fontWeight: 900, letterSpacing: 1,
      background: '#f97316', color: '#fff', verticalAlign: 'middle',
    }}>EXTERNE</span>
  )
}

// colonnes : [{ titre, prix: [4 prix dans l'ordre de INDICES_VERRES] }]
// Un prix est soit un texte, soit { prix, sous } : le prix en gros et « sous »
// (ex : « ou 3 × 75 € ») en plus petit dessous, dans la même case.
// Largeurs fixes (colonnes de prix égales) : le tableau tient toujours dans
// son cadre, sans barre de défilement ni texte coupé — le texte passe à la
// ligne plutôt que de déborder.
export function TablePrixIndices({ colonnes, couleur = OR, grand = false }) {
  const fs = grand ? 20 : 14
  const pad = grand ? '12px 16px' : '8px 10px'
  const bord = '1px solid rgba(255,255,255,0.06)'
  const th = { padding: pad, fontSize: grand ? 13 : 10, fontWeight: 800, color: couleur, textTransform: 'uppercase', letterSpacing: 1, textAlign: 'left', borderBottom: `1px solid ${couleur}55`, overflowWrap: 'anywhere' }
  const largeurPrix = `${(52 / colonnes.length).toFixed(2)}%`
  return (
    <div>
      <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 14, overflow: 'hidden' }}>
        <colgroup>
          <col style={{ width: '22%' }} />
          <col style={{ width: '26%' }} />
          {colonnes.map(c => <col key={c.titre} style={{ width: largeurPrix }} />)}
        </colgroup>
        <thead>
          <tr>
            <th style={th}>Indice</th>
            <th style={th}>Correction</th>
            {colonnes.map(c => <th key={c.titre} style={{ ...th, textAlign: 'right' }}>{c.titre}</th>)}
          </tr>
        </thead>
        <tbody>
          {INDICES_VERRES.map((ind, i) => (
            <tr key={ind.indice} style={{ background: ind.externe ? 'rgba(249,115,22,0.12)' : 'transparent' }}>
              <td style={{ padding: pad, fontSize: fs, fontWeight: 800, color: '#fff', borderTop: bord }}>
                <span style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                  {ind.indice}{ind.externe && <BadgeExterne grand={grand} />}
                </span>
              </td>
              <td style={{ padding: pad, fontSize: fs - 2, color: 'rgba(255,255,255,0.65)', borderTop: bord }}>{ind.correction}</td>
              {colonnes.map(c => {
                const p = c.prix[i]
                return (
                  <td key={c.titre} style={{ padding: pad, textAlign: 'right', borderTop: bord }}>
                    <div style={{ fontSize: fs + 1, fontWeight: 900, color: couleur, lineHeight: 1.15 }}>{typeof p === 'object' ? p.prix : p}</div>
                    {typeof p === 'object' && p.sous && (
                      <div style={{ fontSize: fs - 4, fontWeight: 600, color: 'rgba(255,255,255,0.55)', marginTop: 2 }}>{p.sous}</div>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ marginTop: grand ? 8 : 5, fontSize: grand ? 14 : 11, color: 'rgba(255,255,255,0.4)', fontStyle: 'italic' }}>{NOTE_FOURCHETTES}</div>
    </div>
  )
}

// ── LPT Care en 2 vues (Belgique, 30/11) ──────────────────────────
// Vue 1 : caractéristiques + tableau des prix. Vue 2 (après « Révéler ») :
// conditions, paiement, offre 100 % Belgique. Jamais les deux à la fois.
// Même rendu sur l'écran formateur et le diffuseur (`grand`).
const VERT = '#22c55e'
const ANIM_VUE = '@keyframes lptCareVue { from { opacity: 0; transform: translateY(14px) scale(.985) } to { opacity: 1; transform: none } } @media (prefers-reduced-motion: reduce) { .lpt-care-vue { animation: none !important } } .lpt-care-carac { grid-template-columns: repeat(4, minmax(0, 1fr)) } @media (max-width: 900px) { .lpt-care-carac { grid-template-columns: repeat(2, minmax(0, 1fr)) } }'

// Logo LPT Care animé (GIF fourni par Thomas le 01/12), dans la colonne de
// gauche comme le verre des pages Unifocal / Progressif. Le GIF a des coins
// gris (arrondi de 58 px sur 888 × 356) : un arrondi un peu plus large les masque.
export function LogoLptCare({ largeur = 520 }) {
  return (
    <div style={{ animation: 'lptCareFlotte 4s ease-in-out infinite', pointerEvents: 'none' }}>
      <style>{'@keyframes lptCareFlotte { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-10px) } } @media (prefers-reduced-motion: reduce) { .lpt-care-logo { animation: none !important } }'}</style>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="lpt-care-logo" src="/assets/lpt-care-anime.gif" alt="LPT Care" width={888} height={356}
        style={{ display: 'block', width: largeur, maxWidth: '100%', height: 'auto', borderRadius: '7.6% / 19%', clipPath: 'inset(1px round 7.6% / 19%)', boxShadow: `0 0 48px ${VERT}30, 0 14px 36px rgba(0,0,0,0.35)` }} />
    </div>
  )
}

// colonne : affichée à droite du logo (grille des caractéristiques en 2 × 2).
export function LptCareVue({ revele, grand = false, colonne = false }) {
  const t = (n) => grand ? Math.round(n * 1.4) : n
  const carte = { background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 14, padding: grand ? '16px 22px' : '11px 16px' }
  return (
    <div key={revele ? 'v2' : 'v1'} className="lpt-care-vue" style={{ animation: 'lptCareVue .45s cubic-bezier(0.22,1,0.36,1)', width: '100%', maxWidth: colonne ? 'none' : grand ? 1400 : 960, margin: '0 auto' }}>
      <style>{ANIM_VUE}</style>
      {!revele ? (
        <>
          <div className="lpt-care-carac" style={{ display: 'grid', gap: grand ? 14 : 10, marginBottom: grand ? 26 : 18, ...(colonne ? { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' } : {}) }}>
            {LPT_CARE_CARACTERISTIQUES.map(c => (
              <div key={c.text} style={{ ...carte, borderLeft: `${grand ? 4 : 3}px solid ${VERT}` }}>
                <div style={{ fontSize: t(14), fontWeight: 700, color: '#fff', lineHeight: 1.3 }}>{c.text}</div>
                {c.sub && <div style={{ fontSize: t(12), color: 'rgba(255,255,255,0.45)', marginTop: 3 }}>{c.sub}</div>}
              </div>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: grand ? 18 : 12, maxWidth: grand ? 900 : 620, margin: '0 auto' }}>
            {PRIX_MOYEN_LPT_CARE.map(p => (
              <div key={p.titre} style={{ ...carte, textAlign: 'center', padding: grand ? '22px 18px' : '16px 12px', background: `${VERT}10`, border: `1px solid ${VERT}33` }}>
                <div style={{ fontSize: t(12), fontWeight: 800, color: VERT, letterSpacing: 1.5, textTransform: 'uppercase' }}>{p.titre}</div>
                <div style={{ fontSize: t(11), color: 'rgba(255,255,255,0.45)', marginTop: 4 }}>en moyenne</div>
                <div style={{ fontSize: t(36), fontWeight: 900, color: '#4ade80', lineHeight: 1.1, marginTop: 2 }}>{p.prix}</div>
                <div style={{ fontSize: t(14), fontWeight: 600, color: 'rgba(255,255,255,0.6)', marginTop: 4 }}>{p.sous}</div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: grand ? 10 : 7, textAlign: 'center', fontSize: grand ? 14 : 11, color: 'rgba(255,255,255,0.4)', fontStyle: 'italic' }}>{NOTE_PRIX_MOYEN}</div>
        </>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: grand ? 14 : 10, maxWidth: grand ? 1100 : 760, margin: '0 auto' }}>
          {LPT_CARE_COMMON.map(c => (
            <div key={c.label} style={{ ...carte, background: `${VERT}10`, border: `1px solid ${VERT}33` }}>
              <div style={{ fontSize: t(17), fontWeight: 800, color: '#4ade80' }}>{c.label}</div>
              <div style={{ fontSize: t(13), color: 'rgba(255,255,255,0.6)', lineHeight: 1.5, marginTop: 3 }}>{c.text}</div>
            </div>
          ))}
          <div style={{ ...carte, fontSize: t(16), fontWeight: 700, color: '#fff' }}>💳 {LPT_CARE_PAIEMENT}</div>
          <div style={{ ...carte, display: 'flex', alignItems: 'flex-start', gap: 12, background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.3)' }}>
            <span style={{ fontSize: t(18), flexShrink: 0 }}>📍</span>
            <div>
              <div style={{ fontSize: t(16), fontWeight: 800, color: '#fbbf24', marginBottom: 3 }}>{LPT_CARE_INTRO.title}</div>
              <div style={{ fontSize: t(13), color: 'rgba(255,255,255,0.6)', lineHeight: 1.5 }}>{LPT_CARE_INTRO.text}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// Valeur qui glisse en douceur vers sa cible (épaisseur du verre).
function useValeurAnimee(cible, duree = 450) {
  const [valeur, setValeur] = useState(cible)
  const courante = useRef(cible)
  useEffect(() => {
    const depart = courante.current
    if (depart === cible) return
    let id
    const t0 = performance.now()
    const pas = (t) => {
      const p = Math.min(1, (t - t0) / duree)
      const e = 1 - Math.pow(1 - p, 3)
      courante.current = depart + (cible - depart) * e
      setValeur(courante.current)
      if (p < 1) id = requestAnimationFrame(pas)
    }
    id = requestAnimationFrame(pas)
    return () => cancelAnimationFrame(id)
  }, [cible, duree])
  return valeur
}

// Coupe d'un verre de myope : fin au centre, épais au bord.
function cheminVerre(epaisseurBord) {
  const cy = 110, x0 = 50, x1 = 350, centre = 14
  const te = 1.3 * epaisseurBord
  const k = te / 2 - centre
  return `M ${x0},${cy - te / 2} Q 200,${cy + k} ${x1},${cy - te / 2} L ${x1},${cy + te / 2} Q 200,${cy - k} ${x0},${cy + te / 2} Z`
}

function CoupeVerre({ epaisseurBord }) {
  const ep = useValeurAnimee(epaisseurBord)
  return (
    <svg viewBox="0 0 400 220" style={{ width: '100%', height: 'auto', display: 'block' }} aria-label="Coupe d'un verre de myope">
      <defs>
        <linearGradient id="aminciVerre" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#bfe9ff" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#00abe9" stopOpacity="0.35" />
        </linearGradient>
      </defs>
      <path d={cheminVerre(100)} fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="2" strokeDasharray="6 6" />
      <path d={cheminVerre(ep)} fill="url(#aminciVerre)" stroke="#7dd3fc" strokeWidth="2.5" />
      <text x="200" y="212" textAnchor="middle" fill="rgba(255,255,255,0.45)" fontSize="12">Pointillés : le même verre en 1.50</text>
    </svg>
  )
}

// cran : 0 à 3 (index dans INDICES_VERRES). onCran absent = affichage seul (TV).
export function AminciVue({ cran = 0, onCran, grand = false }) {
  const ind = INDICES_VERRES[cran] || INDICES_VERRES[0]
  const t = (n) => grand ? Math.round(n * 1.45) : n
  return (
    <div style={{ display: 'grid', gridTemplateColumns: grand ? '1.1fr 1fr' : 'minmax(0,1.1fr) minmax(0,1fr)', gap: grand ? 56 : 32, alignItems: 'center' }}>
      <div>
        <CoupeVerre epaisseurBord={ind.epaisseurBord} />
        <div style={{ marginTop: grand ? 18 : 12 }}>
          <input
            type="range" min={0} max={INDICES_VERRES.length - 1} step={1} value={cran}
            onChange={onCran ? (e => onCran(Number(e.target.value))) : undefined}
            readOnly={!onCran} disabled={!onCran}
            aria-label="Indice du verre"
            style={{ width: '100%', accentColor: OR, cursor: onCran ? 'pointer' : 'default', height: grand ? 28 : 22 }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
            {INDICES_VERRES.map((x, i) => (
              <button key={x.indice} type="button" onClick={onCran ? () => onCran(i) : undefined} disabled={!onCran} style={{
                background: 'none', border: 'none', padding: 0, fontFamily: 'inherit',
                cursor: onCran ? 'pointer' : 'default',
                fontSize: t(13), fontWeight: i === cran ? 900 : 600,
                color: i === cran ? OR : 'rgba(255,255,255,0.45)', transition: 'color .3s',
              }}>{x.indice}</button>
            ))}
          </div>
        </div>
      </div>
      <div>
        <div style={{ fontSize: t(12), fontWeight: 700, color: 'rgba(255,255,255,0.45)', textTransform: 'uppercase', letterSpacing: 2 }}>Indice</div>
        <div style={{ fontSize: t(52), fontWeight: 900, color: OR, lineHeight: 1.05, marginBottom: grand ? 18 : 12 }}>
          {ind.indice}{ind.externe && <BadgeExterne grand={grand} />}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: grand ? 12 : 8 }}>
          <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderLeft: `3px solid ${OR}`, borderRadius: 12, padding: grand ? '14px 20px' : '10px 14px' }}>
            <div style={{ fontSize: t(11), color: 'rgba(255,255,255,0.45)', textTransform: 'uppercase', letterSpacing: 1 }}>Gain d&apos;épaisseur</div>
            <div style={{ fontSize: t(20), fontWeight: 800, color: '#fff' }}>{ind.gain}</div>
          </div>
          <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderLeft: `3px solid ${OR}`, borderRadius: 12, padding: grand ? '14px 20px' : '10px 14px' }}>
            <div style={{ fontSize: t(11), color: 'rgba(255,255,255,0.45)', textTransform: 'uppercase', letterSpacing: 1 }}>Correction</div>
            <div style={{ fontSize: t(20), fontWeight: 800, color: '#fff' }}>{ind.correction}</div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function AminciIntro({ grand = false }) {
  return (
    <p style={{ fontSize: grand ? 20 : 14, color: 'rgba(255,255,255,0.65)', lineHeight: 1.55, margin: 0, maxWidth: grand ? 1100 : 720 }}>
      Plus la correction est forte, plus le verre est épais au bord (verre de myope).
      Un indice plus élevé permet de garder un verre <strong style={{ color: '#fff' }}>plus fin, plus léger et plus esthétique</strong>.
    </p>
  )
}

export function AminciADire({ grand = false }) {
  return (
    <div style={{ background: `${OR}18`, border: `1.5px solid ${OR}66`, borderRadius: 14, padding: grand ? '18px 26px' : '12px 18px' }}>
      <div style={{ fontSize: grand ? 13 : 10, fontWeight: 800, color: OR, textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 4 }}>À dire au client</div>
      <div style={{ fontSize: grand ? 24 : 16, fontWeight: 700, color: '#fff', lineHeight: 1.4 }}>« {AMINCI_A_DIRE} »</div>
    </div>
  )
}
