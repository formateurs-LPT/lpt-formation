'use client'
// Atelier Lipto — « Envoyer en ligne » (02/12) : l'auteur d'une simulation
// branchée sur « Apprendre avec Lipto » (ou Kevin) envoie sa version aux
// formateurs, sans mise en ligne de l'app. Kevin décide au départ quelle
// simulation va dans quelle tuile (champ `jouable` de SIMULATIONS_LIPTO).
// Toute l'équipe joue ces simulations : avant d'envoyer, on demande si
// l'équipe a été prévenue.
import { useEffect, useState } from 'react'
import { SIMULATIONS_LIPTO, PAYS } from '@/components/apprendre/ApprendreAvecLipto'
import { idEnLigne, chargerEnLigne, envoyerEnLigne } from '@/lib/atelierSimulationApi'
import { bilanProjet } from '@/lib/atelierSimulation'
import { getTrainerAvatarKey } from '@/lib/constants'

const NAVY = '#03112a', DOUX = '#64748b', TRAIT = '#e3e6ee', VERT = '#16a34a'

// Les tuiles d'Apprendre avec Lipto qui jouent ce projet
// + la Simulation fin de Jour 1 (Journée 1 France et Belgique, 23/12) : une
// seule version envoyée pour les deux pays (pays « tous »)
export const SIMULATION_FIN_J1 = { id: 'fin-j1', titre: 'Simulation fin de Jour 1', projet: 'c81s5tqb', enLigne: idEnLigne('fin-j1', 'tous') }
export const ciblesEnLigne = projetId => [
  ...SIMULATIONS_LIPTO.flatMap(s =>
    Object.entries(s.jouable || {}).filter(([, j]) => j.projet === projetId)
      .map(([pays]) => ({ id: idEnLigne(s.id, pays), titre: s.titre, pays }))),
  ...(SIMULATION_FIN_J1.projet === projetId ? [{ id: SIMULATION_FIN_J1.enLigne, titre: SIMULATION_FIN_J1.titre, pays: 'tous' }] : []),
]
const nomPays = p => PAYS[p]?.nom || 'France et Belgique'
const formationPays = p => PAYS[p]?.formation || 'Journée 1 France et Belgique'

// Bouton visible pour l'auteur (et Kevin) sur tous les projets : un projet
// pas encore branché affiche « demande à Kevin »
export const peutEnvoyerEnLigne = (projet, moi) =>
  projet.auteur === moi || getTrainerAvatarKey(moi) === 'kevin'

const quand = iso => new Date(iso).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

export default function AtelierEnLigne({ projet, moi, style }) {
  const [ouvert, setOuvert] = useState(false)
  return (
    <>
      <button onClick={() => setOuvert(true)} style={style} title="Envoyer cette version aux formateurs, dans Apprendre avec Lipto">📤 Envoyer<span className="at-etroit"> en ligne</span></button>
      {ouvert && (ciblesEnLigne(projet.id).length
        ? <Fenetre projet={projet} moi={moi} onFermer={() => setOuvert(false)} />
        : <PasBranche onFermer={() => setOuvert(false)} />)}
    </>
  )
}

function Cadre({ onFermer, children }) {
  useEffect(() => {
    const touche = e => { if (e.key === 'Escape') onFermer() }
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  }, [onFermer])
  return (
    <div onClick={onFermer} style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(3,17,42,0.55)', display: 'grid', placeItems: 'center', padding: 16 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: '#fff', color: NAVY, borderRadius: 18, padding: '28px 28px 24px', width: 'min(460px, 100%)', boxShadow: '0 24px 60px rgba(3,17,42,0.3)', animation: 'atApparait .15s ease both', textAlign: 'center' }}>
        {children}
      </div>
    </div>
  )
}

function PasBranche({ onFermer }) {
  return (
    <Cadre onFermer={onFermer}>
      <div style={{ fontSize: 40 }}>🔌</div>
      <div style={{ fontSize: 19, fontWeight: 800, marginTop: 6 }}>Ce projet n’est pas encore branché</div>
      <p style={{ color: DOUX, fontSize: 14, lineHeight: 1.5, margin: '8px 0 0' }}>Il n’est relié à aucune simulation jouée en formation. Demande à Kevin de le brancher&nbsp;: ensuite, tu pourras l’envoyer toi-même.</p>
      <button onClick={onFermer} style={{ ...bouton(true), marginTop: 18 }}>OK</button>
    </Cadre>
  )
}

function Fenetre({ projet, moi, onFermer }) {
  const cibles = ciblesEnLigne(projet.id)
  const [cible, setCible] = useState(cibles[0])
  const [enLigne, setEnLigne] = useState(undefined) // undefined : en chargement ; null : jamais envoyée
  const [etape, setEtape] = useState('question') // question | prevenir | envoi | fait | erreur
  const b = bilanProjet(projet)
  const aRegler = b.suitesManquantes + b.problemes

  useEffect(() => {
    let actif = true
    setEnLigne(undefined)
    chargerEnLigne(cible.id).then(p => actif && setEnLigne(p)).catch(() => actif && setEnLigne(null))
    return () => { actif = false }
  }, [cible.id])

  useEffect(() => {
    const touche = e => { if (e.key === 'Escape' && etape !== 'envoi') onFermer() }
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  }, [etape, onFermer])

  const envoyer = async () => {
    setEtape('envoi')
    try { await envoyerEnLigne(cible.id, projet, moi); setEtape('fait') } catch { setEtape('erreur') }
  }
  const nomCible = `«\u00a0${cible.titre.replace(/ ([?!:;])/g, '\u00a0$1')}\u00a0» · ${formationPays(cible.pays)}`

  return (
    <div onClick={() => etape !== 'envoi' && onFermer()} style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(3,17,42,0.55)', display: 'grid', placeItems: 'center', padding: 16 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: '#fff', color: NAVY, borderRadius: 18, padding: '28px 28px 24px', width: 'min(460px, 100%)', boxShadow: '0 24px 60px rgba(3,17,42,0.3)', animation: 'atApparait .15s ease both' }}>
        {etape === 'fait' ? (
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 40 }}>✅</div>
            <div style={{ fontSize: 19, fontWeight: 800, marginTop: 6 }}>C’est en ligne</div>
            <p style={{ color: DOUX, fontSize: 14, lineHeight: 1.5, margin: '8px 0 0' }}>Les formateurs jouent maintenant cette version dans {nomCible}.</p>
            <button onClick={onFermer} style={{ ...bouton(true), marginTop: 18 }}>OK</button>
          </div>
        ) : etape === 'prevenir' ? (
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 40 }}>📣</div>
            <div style={{ fontSize: 19, fontWeight: 800, marginTop: 6 }}>Préviens ton équipe d’abord</div>
            <p style={{ color: DOUX, fontSize: 14, lineHeight: 1.5, margin: '8px 0 0' }}>Tous les formateurs utilisent cette simulation en formation. Dis-leur ce que tu changes, puis reviens l’envoyer.</p>
            <button onClick={onFermer} style={{ ...bouton(true), marginTop: 18 }}>OK</button>
          </div>
        ) : (
          <>
            <div style={{ fontSize: 12, letterSpacing: 3, textTransform: 'uppercase', fontWeight: 800, color: '#7c5cff' }}>Envoyer en ligne</div>
            <div style={{ fontSize: 19, fontWeight: 800, marginTop: 4, lineHeight: 1.3 }}>{projet.titre}</div>
            {cibles.length > 1 ? (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                {cibles.map(c => (
                  <button key={c.id} onClick={() => setCible(c)} style={{ ...puce, ...(c.id === cible.id ? { background: NAVY, color: '#fff', borderColor: NAVY } : {}) }}>{c.titre} · {nomPays(c.pays)}</button>
                ))}
              </div>
            ) : null}
            <p style={{ fontSize: 14, color: DOUX, lineHeight: 1.5, margin: '10px 0 0' }}>
              Cette version remplacera celle que les formateurs jouent dans <b style={{ color: NAVY }}>{nomCible}</b>.
            </p>
            <div style={{ fontSize: 13, color: DOUX, marginTop: 8 }}>
              {enLigne === undefined ? 'Version en ligne : …'
                : enLigne ? `Version en ligne : envoyée ${quand(enLigne.majLe)} par ${enLigne.majPar}.`
                  : 'Pas encore envoyée : les formateurs jouent le projet tel qu’il est dans l’atelier.'}
            </div>
            {aRegler > 0 && (
              <div style={{ marginTop: 12, fontSize: 13, color: '#b45309', background: '#fef3c7', borderRadius: 10, padding: '8px 12px', lineHeight: 1.45 }}>
                ⚠ Il reste {[b.suitesManquantes && `${b.suitesManquantes} suite${b.suitesManquantes > 1 ? 's' : ''} à écrire`, b.problemes && `${b.problemes} point${b.problemes > 1 ? 's' : ''} à corriger`].filter(Boolean).join(' et ')} dans ce projet.
              </div>
            )}
            <div style={{ borderTop: `1px solid ${TRAIT}`, marginTop: 18, paddingTop: 16, fontSize: 16, fontWeight: 800, textAlign: 'center' }}>As-tu prévenu ton équipe de ta modification&nbsp;?</div>
            {etape === 'erreur' && <div style={{ color: '#dc2626', fontSize: 13, fontWeight: 700, textAlign: 'center', marginTop: 8 }}>L’envoi n’a pas marché. Vérifie la connexion et réessaie.</div>}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 12 }}>
              <button onClick={() => setEtape('prevenir')} disabled={etape === 'envoi'} style={bouton(false)}>Non</button>
              <button onClick={envoyer} disabled={etape === 'envoi'} style={bouton(true)}>{etape === 'envoi' ? 'Envoi…' : 'Oui, envoyer'}</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

const puce = { border: `1px solid ${TRAIT}`, background: '#fff', color: NAVY, borderRadius: 999, padding: '6px 12px', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }
const bouton = plein => ({ width: '100%', border: plein ? 'none' : `1px solid ${TRAIT}`, background: plein ? VERT : '#fff', color: plein ? '#fff' : NAVY, borderRadius: 12, padding: '12px 16px', fontSize: 15, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' })
