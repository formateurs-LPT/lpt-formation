'use client'
// Menu « Modules de formation » du formateur (23/12) : frise des journées +
// modules lancés en un clic (pas de page intermédiaire, demande de Thomas),
// bouton « Diffuser le parcours » sur la TV. Couleurs : l'ancienne DA du
// tableau de bord (cartes blanches, bleu LPT), choix de Kevin le 23/12.
// Partagé entre la France (OnboardingView) et la Belgique (OnboardingViewBelgique).
import { useEffect, useState } from 'react'
import Image from 'next/image'
import { getSharedState, getRoomSharedState, setSharedState, setRoomSharedState, getActiveSessionCode } from '@/lib/supabase'
import { isDynamicRoomCode } from '@/lib/sessionCode'

const BLEU = '#00abe9', BLEU_F = '#0089ba', TEXTE = '#14161a', DOUX = '#6b7280', BORD = '#e5e7eb', VERT = '#16a34a'
const PILULE = { fontSize: 12, fontWeight: 700, borderRadius: 20, padding: '8px 16px', cursor: 'pointer', fontFamily: 'inherit' }

const CSS = `
.mf-etape { transition: box-shadow .18s, transform .18s, border-color .18s; }
.mf-etape:hover { transform: translateY(-2px); box-shadow: 0 6px 20px rgba(16,24,40,.08); }
.mf-chip { transition: border-color .15s, color .15s; }
.mf-chip:hover { border-color: ${BLEU} !important; color: ${BLEU_F} !important; }
@media (max-width: 760px) { .mf-grille { grid-template-columns: 1fr !important; } .mf-frise { flex-wrap: wrap; } .mf-frise > div { flex: 1 1 45% !important; } }
`

// Journée « du jour » : la dernière ouverte aujourd'hui sur ce poste.
const CLE_JOUR = 'lpt_journee_du_jour'
export function useJourneeDuJour() {
  const [id, setId] = useState(null)
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(CLE_JOUR) || 'null')
      if (v && v.date === new Date().toDateString()) setId(v.id)
    } catch { /* rien */ }
  }, [])
  const marquer = (journeeId) => {
    setId(journeeId)
    try { localStorage.setItem(CLE_JOUR, JSON.stringify({ id: journeeId, date: new Date().toDateString() })) } catch { /* navigation privée */ }
  }
  return [id, marquer]
}


export function PanneauMenu({ children }) {
  return <><style>{CSS}</style>{children}</>
}

// Salle active : pastille + boutons, dans l'en-tête (comme avant).
export function BarreSalle({ roomCode, onQr, onTerminer }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 14, alignItems: 'center' }}>
      <span style={{ fontSize: 13, fontWeight: 700, color: BLEU, background: 'rgba(0,171,233,0.12)', border: '1px solid rgba(0,171,233,0.3)', borderRadius: 20, padding: '6px 14px', letterSpacing: 2, fontFamily: 'monospace' }}>
        Salle {roomCode}
      </span>
      <button type="button" onClick={onQr} style={{ ...PILULE, color: '#fff', background: BLEU_F, border: 'none' }}>Réafficher le QR sur TV</button>
      {onTerminer && (
        <button type="button" onClick={onTerminer} style={{ ...PILULE, color: BLEU, background: 'rgba(0,171,233,0.12)', border: '1px solid rgba(0,171,233,0.3)' }}>Terminer la salle</button>
      )}
    </div>
  )
}

export function EnteteMenu({ surtitre, date, droite, children }) {
  return (
    <div className="dash-hero" style={{ marginBottom: 20 }}>
      <div style={{ position: 'relative', zIndex: 1, flex: 1 }}>
        <div className="dash-hero-label">{surtitre}</div>
        <h2 className="dash-hero-title">Modules de formation</h2>
        {date && <p className="dash-hero-date">{date}</p>}
        {children}
      </div>
      {droite && <div style={{ position: 'relative', zIndex: 1, flexShrink: 0, alignSelf: 'flex-start' }}>{droite}</div>}
    </div>
  )
}

export function OngletsMenu({ onglets, actif, onChange }) {
  return (
    <div style={{ display: 'flex', gap: 8, marginBottom: 18 }}>
      {onglets.map(o => (
        <button key={o.id} type="button" onClick={() => onChange(o.id)} style={{
          padding: '8px 20px', borderRadius: 99, border: actif === o.id ? 'none' : `1px solid ${BORD}`, cursor: 'pointer', fontFamily: 'inherit',
          fontSize: 13, fontWeight: actif === o.id ? 700 : 500,
          background: actif === o.id ? BLEU : '#fff', color: actif === o.id ? '#fff' : DOUX,
          boxShadow: actif === o.id ? '0 2px 8px rgba(0,171,233,0.35)' : 'none',
        }}>{o.label}</button>
      ))}
    </div>
  )
}

// Avancement du groupe (23/12, choix A de Kevin) :
// - un module est coché quand le formateur revient de ce module au menu
//   (« Terminer le module » ou retour) — sans durée minimale depuis le 23/12
//   (Kevin : modules validés en salle test en 10-15 s, jamais cochés avec les 30 s) ;
//   une fois coché, il le reste (revoir un point ne décoche rien) ;
// - un module jamais ouvert n'est pas coché, même si on est allé plus loin ;
// - « À suivre » : le dernier module lancé s'il n'est pas fini, sinon le
//   premier module non coché qui vient après.
// Gardé dans l'état de la salle : parcours_faits (clés) et parcours_pos.
export const cleModule = (journeeId, label) => `${journeeId}|${label}`
const DUREE_MIN_MS = 0
const CLE_ATTENTE = 'lpt_parcours_module_ouvert'

// journees : [{ id, modules: [{ cle, soon? }] }] → { [cle]: 'fait' | 'actuel' | 'avenir' }
// selonValidation (diffuseur, 23/12, Kevin) : le parcours n'avance qu'avec
// les modules validés — « on est ici » = le premier module non validé après
// le dernier validé, quel que soit le module lancé.
// Simulation fin de Jour N ou Quiz Jour N : au choix — l'un validé vaut pour les deux.
const choixDuJour = cle => {
  const m = /\|(?:Simulation fin de Jour|Quiz Jour) (\d+)/.exec(cle || '')
  return m ? `${cle.split('|')[0]}#${m[1]}` : null
}
export function etatsParcours(journees, faits, pos, { selonValidation = false } = {}) {
  const f = new Set(faits || [])
  const choixFaits = new Set([...f].map(choixDuJour).filter(Boolean))
  const liste = journees.flatMap(j => j.modules.map((m, i) => ({ j: j.id, i, cle: m.cle, soon: m.soon })))
  const etats = {}
  liste.forEach(x => { etats[x.cle] = f.has(x.cle) || choixFaits.has(choixDuJour(x.cle)) ? 'fait' : 'avenir' })
  if (selonValidation) {
    let k = 0
    liste.forEach((x, n) => { if (etats[x.cle] === 'fait') k = n + 1 })
    while (k < liste.length && (etats[liste[k].cle] === 'fait' || liste[k].soon)) k++
    if (k < liste.length) etats[liste[k].cle] = 'actuel'
    return etats
  }
  if (pos) {
    let k = liste.findIndex(x => (pos.cle ? x.cle === pos.cle : x.j === pos.id && x.i === pos.idx))
    if (k >= 0) {
      while (k < liste.length && (etats[liste[k].cle] === 'fait' || liste[k].soon)) k++
      if (k < liste.length) etats[liste[k].cle] = 'actuel'
    }
  }
  return etats
}

const numerotees = journees => journees.filter(j => typeof j.numero === 'number')
  .map(j => ({ ...j, modules: j.modules.map(m => ({ ...m, cle: cleModule(j.id, m.label) })) }))

// Version allégée des journées pour le diffuseur (sans fonctions).
export function parcoursPourTV(journees, pos, surtitre, faits) {
  return {
    surtitre,
    pos: pos || null,
    faits: faits || [],
    journees: numerotees(journees).map(j => ({
      id: j.id, n: j.numero, theme: j.sub,
      modules: j.modules.filter(m => !m.soon).map(m => ({
        cle: m.cle,
        label: m.label.replace(/\s*\(Lipto\)$/, ''),
        icone: m.visual === 'emoji' ? m.icon : null,
        src: m.visual === 'avatar' || m.visual === 'image' ? m.src : null,
        type: /^Quiz/.test(m.label) ? 'quiz' : /^Simulation fin de Jour/.test(m.label) ? 'choix' : null,
      })),
    })),
  }
}

export function FriseJournees({ journees, actif, onChoisir }) {
  const numerotees = journees.filter(j => typeof j.numero === 'number')
  return (
    <div className="mf-frise" style={{ display: 'flex', alignItems: 'center', gap: 0 }}>
      {numerotees.map((j, i) => {
        const sel = actif === j.id
        return (
          <div key={j.id} style={{ display: 'flex', alignItems: 'center', flex: 1, minWidth: 0 }}>
            <button type="button" className="mf-etape" onClick={() => onChoisir(j.id)} style={{
              flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', cursor: 'pointer',
              padding: '12px 14px', borderRadius: 14, fontFamily: 'inherit',
              border: sel ? '1px solid transparent' : `1px solid ${BORD}`,
              background: sel ? `linear-gradient(135deg, ${BLEU_F} 0%, ${BLEU} 100%)` : '#fff',
              color: sel ? '#fff' : TEXTE,
              boxShadow: sel ? '0 6px 20px rgba(0,137,186,0.3)' : '0 1px 2px rgba(16,24,40,.03)',
            }}>
              <span style={{
                width: 38, height: 38, borderRadius: 10, flexShrink: 0, display: 'grid', placeItems: 'center', fontSize: 18, fontWeight: 800,
                background: sel ? '#fff' : 'rgba(0,171,233,0.15)', border: sel ? 'none' : '1px solid rgba(0,171,233,0.25)', color: sel ? BLEU_F : BLEU,
              }}>{j.numero}</span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 14, fontWeight: 700 }}>{j.titre}</span>
                <span style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', fontSize: 12, lineHeight: 1.3, marginTop: 1, color: sel ? 'rgba(255,255,255,0.85)' : DOUX }}>{j.sub}</span>
              </span>
            </button>
            {i < numerotees.length - 1 && <div style={{ width: 14, height: 2, background: BORD, flexShrink: 0 }} />}
          </div>
        )
      })}
    </div>
  )
}

function Visuel({ m }) {
  if (m.visual === 'avatar') return <Image src={m.src} alt="" width={38} height={38} style={{ borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
  if (m.visual === 'image') return <Image src={m.src} alt="" width={38} height={38} style={{ objectFit: 'contain', flexShrink: 0 }} />
  if (m.visual === 'badge2p') return (
    <div className="dash-tile-icon" style={{ flexDirection: 'column', gap: 1, lineHeight: 1.1 }}>
      <span style={{ fontSize: 10, fontWeight: 800, color: VERT }}>2 paires</span>
      <span style={{ fontSize: 14, fontWeight: 900, color: TEXTE }}>0 €</span>
    </div>
  )
  return <div className="dash-tile-icon">{m.icon}</div>
}

const PASTILLE = { fontSize: 10, fontWeight: 700, borderRadius: 20, padding: '2px 9px', letterSpacing: 0.5, whiteSpace: 'nowrap' }

export function CartesModules({ journee, etatDe, onLancer }) {
  const mods = journee.modules
  return (
    <>
      {typeof journee.numero !== 'number' && (
        <div style={{ marginTop: 22, display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <span style={{ fontSize: 22 }}>{journee.numero}</span>
          <span style={{ fontSize: 18, fontWeight: 700, color: TEXTE }}>{journee.titre}</span>
          <span style={{ fontSize: 13, color: DOUX }}>{journee.sub}</span>
        </div>
      )}
      <div className="dash-tiles mf-grille" style={{ gridTemplateColumns: '1fr 1fr', gap: 16, marginTop: 18, marginBottom: 0 }}>
        {mods.map((m, i) => {
          const st = etatDe(i)
          const desactive = !!m.soon
          return (
            <div key={`${m.label}-${i}`} className="dash-tile" role="button" tabIndex={desactive ? -1 : 0}
              onClick={desactive ? undefined : () => onLancer(m, i)}
              onKeyDown={e => !desactive && (e.key === 'Enter' || e.key === ' ') && onLancer(m, i)}
              style={{
                cursor: desactive ? 'default' : 'pointer', opacity: desactive ? 0.75 : 1,
                ...(st === 'actuel' ? { borderColor: BLEU, boxShadow: `0 0 0 1px ${BLEU}, 0 6px 20px rgba(0,171,233,0.15)` } : {}),
                ...(m.large ? { gridColumn: '1 / -1' } : {}),
              }}>
              <div className="dash-tile-top">
                <Visuel m={m} />
                {desactive
                  ? <span style={{ ...PASTILLE, color: '#f59e0b', background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.3)' }}>Bientôt</span>
                  : st === 'fait'
                    ? <span style={{ ...PASTILLE, color: VERT, background: '#dcfce7', border: '1px solid rgba(22,163,74,0.3)' }}>✓ Fait</span>
                    : st === 'actuel'
                      ? <span style={{ ...PASTILLE, color: '#fff', background: BLEU, border: `1px solid ${BLEU}` }}>À suivre</span>
                      : <span style={{ fontSize: 12, fontWeight: 700, color: '#9aa1ac' }}>{i + 1}</span>}
              </div>
              <div className="dash-tile-label" style={{ marginTop: 12 }}>{m.label}</div>
              {m.sub && <div className="dash-tile-sub">{m.sub}</div>}
              {!desactive && <div style={{ fontSize: 11, color: BLEU, marginTop: 8, fontWeight: 600 }}>Lancer →</div>}
            </div>
          )
        })}
      </div>
    </>
  )
}

export function LigneActivites({ items }) {
  return (
    <div style={{ marginTop: 24, paddingTop: 16, borderTop: `1px solid ${BORD}`, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', color: DOUX, marginRight: 6 }}>Autres activités</span>
      {items.filter(Boolean).map(it => (
        <button key={it.label} type="button" onClick={it.onClick} className="mf-chip" style={{
          display: 'flex', alignItems: 'center', gap: 7, borderRadius: 99, padding: '8px 14px', cursor: 'pointer', fontFamily: 'inherit',
          fontSize: 13, fontWeight: 600, background: it.actif ? 'rgba(0,171,233,0.12)' : '#fff',
          border: `1px solid ${it.actif ? 'rgba(0,171,233,0.4)' : BORD}`, color: it.actif ? BLEU_F : TEXTE,
        }}>
          <span>{it.icone}</span>{it.label}
        </button>
      ))}
    </div>
  )
}

export function BoutonDiffuserParcours({ actif, onClick }) {
  return (
    <button type="button" onClick={onClick} style={{
      ...PILULE, fontSize: 13, padding: '10px 18px', whiteSpace: 'nowrap',
      ...(actif
        ? { color: BLEU, background: 'rgba(0,171,233,0.12)', border: '1px solid rgba(0,171,233,0.3)' }
        : { color: '#fff', background: BLEU_F, border: 'none', boxShadow: '0 4px 14px rgba(0,137,186,0.3)' }),
    }}>{actif ? '⏹ Arrêter la diffusion du parcours' : '📺 Diffuser le parcours'}</button>
  )
}

// Position du groupe + diffusion du parcours, dans l'état de la salle.
// Lecture au chargement (et toutes les 10 s, si un autre poste avance) ;
// écriture seulement quand le formateur lance un module ou diffuse.
export function useParcoursSalle({ roomCode, journees, surtitre }) {
  const [pos, setPos] = useState(null)
  const [faits, setFaits] = useState([])
  const [diffusion, setDiffusion] = useState(false)
  // Salle mémorisée sur ce poste tant que le code n'est pas encore chargé
  const memo = typeof window !== 'undefined' ? getActiveSessionCode() : ''
  const code = isDynamicRoomCode(roomCode) ? roomCode : isDynamicRoomCode(memo) ? memo : null
  const salle = code || 'principale'

  const ecrire = (patch) => (code ? setRoomSharedState(patch, code) : setSharedState(patch)).catch(e => console.warn('[parcours]', e))

  useEffect(() => {
    let annule = false
    // Module dont on revient (lancé depuis la frise) : lu et effacé tout de
    // suite, pour ne le compter qu'une fois.
    // Effacé seulement par la bonne salle : au retour au menu, le code de la
    // salle arrive un instant après (vide au premier passage) — la validation
    // était jetée avant que la salle soit connue (23/12, « Terminer le module »
    // ne cochait rien).
    let attente = null
    try {
      attente = JSON.parse(sessionStorage.getItem(CLE_ATTENTE) || 'null')
      if (attente && attente.salle === salle) sessionStorage.removeItem(CLE_ATTENTE)
    } catch { /* stockage indisponible */ }
    if (attente && (attente.salle !== salle || Date.now() - attente.t < DUREE_MIN_MS)) attente = null

    const lire = async (premiere) => {
      try {
        const st = code ? await getRoomSharedState(code) : await getSharedState()
        if (annule || !st) return
        let f = Array.isArray(st.parcours_faits) ? st.parcours_faits : []
        if (premiere && attente && !f.includes(attente.cle)) {
          f = [...f, attente.cle]
          ecrire({ parcours_faits: f, ...(st.tv_screen === 'parcours' ? { parcours: parcoursPourTV(journees, st.parcours_pos, surtitre, f) } : {}) })
        }
        setPos(st.parcours_pos || null)
        setFaits(f)
        setDiffusion(st.tv_screen === 'parcours')
      } catch { /* hors ligne : on garde l'affichage */ }
    }
    lire(true)
    const t = setInterval(() => lire(false), 10000)
    // Module ouvert par-dessus le menu (simulation Lipto, qui ne quitte pas
    // le menu) : coché à sa fermeture, avec la même règle des 30 s
    const ferme = () => {
      let a = null
      try { a = JSON.parse(sessionStorage.getItem(CLE_ATTENTE) || 'null') } catch { /* stockage indisponible */ }
      if (!a || a.salle !== salle) return
      try { sessionStorage.removeItem(CLE_ATTENTE) } catch { /* stockage indisponible */ }
      if (Date.now() - a.t < DUREE_MIN_MS) return
      attente = a
      lire(true)
    }
    window.addEventListener('lpt-module-ferme', ferme)
    return () => { annule = true; clearInterval(t); window.removeEventListener('lpt-module-ferme', ferme) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code])

  const lesJournees = numerotees(journees)
  const etats = etatsParcours(lesJournees, faits, pos)
  const etatDe = (journee, i) => (typeof journee.numero === 'number' ? etats[cleModule(journee.id, journee.modules[i]?.label)] : null) || 'avenir'

  // Lancer un module depuis la frise : il devient l'étape en cours, et sera
  // coché au retour au menu.
  const lancer = (journee, m, idx) => {
    if (typeof journee.numero === 'number' && !m.soon) {
      const p = { id: journee.id, idx, cle: cleModule(journee.id, m.label) }
      setPos(p)
      try { sessionStorage.setItem(CLE_ATTENTE, JSON.stringify({ salle, cle: p.cle, t: Date.now() })) } catch { /* stockage indisponible */ }
      ecrire({ parcours_pos: p, ...(diffusion ? { parcours: parcoursPourTV(journees, p, surtitre, faits) } : {}) })
    }
    m.onClick?.()
  }

  const basculerDiffusion = () => {
    if (diffusion) { setDiffusion(false); ecrire({ tv_screen: null }) }
    else { setDiffusion(true); ecrire({ tv_screen: 'parcours', parcours: parcoursPourTV(journees, pos, surtitre, faits) }) }
  }

  return { pos, faits, diffusion, etatDe, lancer, basculerDiffusion }
}
