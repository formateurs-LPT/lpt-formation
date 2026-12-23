'use client'
// Atelier Lipto — aperçu jouable : la simulation telle que le diffuseur la
// montrera, avec les boutons du formateur en dessous. Rien n'est envoyé aux
// téléphones : c'est un test.
// jeu = { mode: 'score' | 'libre', etiquette } : la même simulation jouée en
// formation depuis « Apprendre avec Lipto » (02/12). Le groupe répond, le
// formateur saisit la réponse ; en mode score, les bonnes réponses sont
// comptées et le score s'affiche à la fin.
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { setRoomSharedState, sbSelect, sbUpdate, effacerReponsesPrecedentes, noterDansJournal, mutateRoomState } from '@/lib/supabase'
import Lipto from '@/components/lipto/Lipto'
import { THEMES_TEL } from '@/lib/themeTelephone'
import { TYPES_CASE, reglage, nombreFr, qcmMultiple, PD_LIPTO } from '@/lib/atelierSimulation'
import { BackendMini, FrontoMini } from './DocumentsSav'
import { normalizeNameKey } from '@/lib/participantNames'

const NAVY = '#03112a', OR = '#c9a227', VERT = '#4ade80'
const LETTRES = 'ABCDEF'
const SALLE = '/assets/magasins/salle-examen.webp'
// Espaces insécables avant « ? ! : ; » : jamais un « ? » seul à la ligne
export const fr = t => (t || '').replace(/ ([?!:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0')

export default function AtelierApercu({ projet, depart, onFermer, onEditer, jeu = null }) {
  const { cases } = projet
  const departs = Object.values(cases).filter(c => c.type === 'depart')
  const [etat, setEtat] = useState({ id: null, etape: 'scene', manque: null })
  const [historique, setHistorique] = useState([])
  // En formation (jeu.seance) : chaque question jouée reçoit un numéro
  // (question_idx des réponses des téléphones)
  const [seance, setSeance] = useState(jeu?.seance || null)
  const modeScore = jeu?.mode === 'score'
  const numeroQ = useRef(0)
  // Numéro de partie : change à chaque « Recommencer », pour que les
  // téléphones repartent d'une partie vierge
  const [partie, setPartie] = useState(jeu?.seance?.partie || '')
  // Liste des réponses des téléphones ouverte ou repliée (gardé d'une question à l'autre).
  // Repliée au départ (23/12, Kevin : elle cachait la question) ; le résumé
  // « 📱 x / y réponses · ✓ · ✗ » reste visible, et passe en or s'il y a des
  // réponses rédigées à valider.
  const [voirReponses, setVoirReponses] = useState(false)
  // Partie coupée (23/12, Kevin) : proposée au lancement, elle reprend à
  // l'étape où elle s'était arrêtée, avec les mêmes réponses (même partie) :
  // avant et après la coupure se cumulent dans le score, l'XP et le rapport.
  const [reprise, setReprise] = useState(() => {
    const r = jeu?.reprise
    return r && cases[r.etat?.id] ? r : null
  })
  const tuile = seance?.tuile || seance?.moduleId?.replace(/^lipto-/, '').split('~')[0]
  const oublierReprise = () => seance && mutateRoomState(seance.sessionCode, st => {
    const r = { ...(st?.lipto_reprise || {}) }; delete r[tuile]; return { lipto_reprise: r }
  }).catch(() => {})
  const reprendre = async () => {
    const r = reprise
    const s2 = { sessionCode: seance.sessionCode, moduleId: r.moduleId, tuile, partie: r.partie, mode: jeu?.mode }
    await demarrerSeance(s2).catch(() => {})
    setSeance(s2); setPartie(r.partie)
    numeroQ.current = r.numeroQ || 0
    setHistorique(r.historique || [])
    const ce = cases[r.etat.id]
    // Question en cours au moment de la coupure : le chrono repart à zéro
    setEtat(ce?.type === 'question' && r.etat.etape !== 'correction' ? { ...r.etat, fin: Date.now() + tempsQuestion(ce) * 1000 } : r.etat)
    setReprise(null)
  }

  // replique : la réplique choisie par le formateur, que Lipto dit à l'écran
  const aller = (id, depuis, garder = true, replique = null) => {
    const c = cases[id]
    if (garder && etat.id) setHistorique(h => [...h, etat])
    if (!c) return setEtat({ id: null, etape: 'scene', manque: depuis, replique })
    if (c.type === 'depart') return aller(c.suites[0], c.id, false)
    setEtat({ id, etape: 'scene', manque: null, replique, ...(c.type === 'question' ? { q: numeroQ.current++, fin: Date.now() + tempsQuestion(c) * 1000 } : {}) })
  }

  // En séance (diffusée), on attend « Lancer le jeu » (23/12, Kevin) : le
  // diffuseur reste sur son accueil « Prenez votre téléphone » et les deux
  // écrans démarrent ensemble.
  useEffect(() => {
    if (depart) aller(depart, null, false)
    else if (departs.length === 1 && !jeu?.seance) aller(departs[0].id, null, false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Fermer : en séance, le diffuseur et les téléphones reviennent à l'accueil
  // (la salle reste ouverte) ; en mode libre, les réponses sont effacées
  const fermer = async () => {
    if (seance && !modeScore) await oublierReprise() // mode libre : réponses effacées, rien à reprendre
    if (seance) await quitterSeance(seance, !modeScore)
    // Lancée depuis la frise d'une journée : la simulation est cochée dans le parcours
    try { window.dispatchEvent(new Event('lpt-module-ferme')) } catch { /* rien */ }
    onFermer()
  }

  useEffect(() => {
    const touche = e => { if (e.key === 'Escape') fermer() }
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  })

  const c = etat.id ? cases[etat.id] : null
  const correction = etat.etape === 'correction'
  const retour = () => { const h = [...historique]; const p = h.pop(); setHistorique(h); if (p) setEtat(p) }
  const recommencer = async () => {
    if (seance) {
      // Nouvelle partie (18/12) : ses propres réponses ; la partie terminée garde
      // les siennes et sa note (mode score). En mode libre, rien n'est gardé.
      if (!modeScore) await effacerReponsesPrecedentes(seance.sessionCode, seance.moduleId).catch(() => {})
      const suivante = nouvelleSeanceLipto(seance.sessionCode, seance.tuile || seance.moduleId.replace(/^lipto-/, '').split('~')[0], modeScore ? 'score' : 'libre')
      await demarrerSeance(suivante).catch(() => {})
      setSeance(suivante)
      setPartie(suivante.partie)
    }
    numeroQ.current = 0
    setReprise(null)
    setHistorique([]); setEtat({ id: null, etape: 'scene', manque: null })
    if (departs.length === 1 && !seance) aller(departs[0].id, null, false)
  }

  // contenu : l'écran (celui du diffuseur) ; vue : sa description, envoyée au
  // diffuseur et aux téléphones en séance (cf. DiffuseurLipto, LiptoJeuTel)
  let contenu, actions, vue
  // pilote : ce que voit le formateur sur l'écran de pilotage (en séance)
  let pilote = {}
  // Le formateur a choisi une réplique : Lipto la dit sur le diffuseur. Si la
  // case suivante a déjà sa phrase (ou est une question sans phrase, qui la
  // reprend), rien à ajouter ; sinon une scène « Lipto parle » s'intercale.
  const reprendReplique = c && (c.type === 'lipto' || c.type === 'question')
  if (etat.replique && !etat.repliqueVue && !reprendReplique) {
    const r = etat.replique
    vue = { g: 'scene', c: { type: 'lipto', bulle: r.texte, pose: 'reflexion', fond: r.fond }, correction: false }
    contenu = <Scene c={vue.c} correction={false} key={'replique' + historique.length} />
    actions = <Bouton plein onClick={() => setEtat({ ...etat, repliqueVue: true })}>Scène suivante →</Bouton>
    pilote = { surtitre: 'Scène · Lipto parle', texte: fr(`« ${r.texte || '…'} »`), principal: <BoutonPilote plein onClick={() => setEtat({ ...etat, repliqueVue: true })}>Scène suivante →</BoutonPilote> }
  } else if (!c && !etat.manque) {
    vue = { g: 'attente' }
    contenu = <ChoixScenario departs={departs} onChoix={d => aller(d.id, null, false)} />
    actions = null
    pilote = reprise ? {
      surtitre: 'Partie interrompue',
      texte: `La partie s’est arrêtée à l’étape ${reprise.etape}, à ${new Date(reprise.le).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}.`,
      detail: (
        <div style={{ fontSize: 15, color: '#6b7280', marginTop: 10, lineHeight: 1.5 }}>
          Reprends-la là où elle s’est arrêtée : les réponses déjà données sont gardées et s’ajoutent à la suite, dans le score et l’XP.
          <div style={{ marginTop: 14 }}><BoutonPilote onClick={() => { setReprise(null); oublierReprise() }}>Repartir de zéro (nouvelle partie)</BoutonPilote></div>
        </div>
      ),
      principal: <BoutonPilote plein onClick={reprendre}>▶ Reprendre la partie</BoutonPilote>,
    } : departs.length === 1 ? {
      surtitre: 'Prêt à commencer',
      texte: 'La TV affiche l’accueil de la simulation.',
      avant: null,
      detail: <div style={{ fontSize: 15, color: '#6b7280', marginTop: 10, lineHeight: 1.5 }}>Laisse les collaborateurs prendre leur téléphone, puis lance le jeu : la TV et ton écran passent ensemble à la première scène.</div>,
      principal: <BoutonPilote plein onClick={() => aller(departs[0].id, null, false)}>▶ Lancer le jeu</BoutonPilote>,
    } : {
      surtitre: 'Choisir le scénario', texte: 'Par quel scénario commence-t-on ? Le jeu démarre au clic.',
      detail: <div style={{ display: 'grid', gap: 10, marginTop: 16 }}>{departs.map(d => <button key={d.id} className="ap-choix" onClick={() => aller(d.id, null, false)}>{d.nom || 'Scénario'}</button>)}</div>,
    }
  } else if (!c) {
    const source = cases[etat.manque]
    vue = { g: 'manque' }
    contenu = <EcranManque detail={jeu ? null : `Ajoute une case après « ${source ? TYPES_CASE[source.type].nom : 'cette case'} » dans l’éditeur.`} />
    actions = <>{source && onEditer && <Bouton plein onClick={() => onEditer(source.id)}>Aller à cette case dans l’éditeur</Bouton>}<Bouton onClick={recommencer}>↺ Recommencer</Bouton></>
    pilote = { surtitre: 'Fin du scénario', texte: 'La suite n’est pas encore écrite.', principal: <BoutonPilote plein onClick={recommencer}>↺ Recommencer</BoutonPilote> }
  } else if (c.type === 'fin') {
    vue = { g: 'fin', message: c.message || '' }
    contenu = <EcranFin message={c.message} seance={modeScore ? seance : null} bacBlanc={!modeScore ? seance : null} />
    actions = <Bouton plein onClick={recommencer}>↺ Recommencer</Bouton>
    pilote = {
      surtitre: 'Fin de la simulation', texte: c.message || '🏁 C’est terminé.',
      detail: modeScore && seance ? <ClassementPilote seance={seance} /> : null,
      principal: <BoutonPilote plein onClick={recommencer}>↺ Nouvelle partie</BoutonPilote>,
    }
  } else if (c.type === 'examen') {
    vue = { g: 'examen', duree: c.duree }
    contenu = <Examen key={etat.id + historique.length} duree={c.duree} />
    actions = <Bouton plein onClick={() => aller(c.suites[0], c.id)}>Lipto revient →</Bouton>
    pilote = { surtitre: 'Examen de vue', texte: 'Lipto passe l’examen de vue sur la TV.', principal: <BoutonPilote plein onClick={() => aller(c.suites[0], c.id)}>Lipto revient →</BoutonPilote> }
  } else if (c.type === 'choix') {
    const precedente = historique.length ? cases[historique[historique.length - 1].id] : null
    const fondChoix = precedente?.fondCorrection || precedente?.fond || '/assets/magasins/magasin-comptoir.webp'
    vue = { g: 'choix', fond: fondChoix }
    contenu = (
      <Ecran fond={fondChoix}>
        <div style={{ position: 'absolute', inset: 0, background: 'rgba(3,17,42,0.72)' }} />
        <div style={{ position: 'absolute', inset: '7cqw 8cqw', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div style={{ fontSize: '1.2cqw', letterSpacing: 4, textTransform: 'uppercase', color: OR, fontWeight: 800 }}>Écran formateur · choix{seance ? ' · le diffuseur montre Lipto qui réfléchit' : ''}</div>
          <div style={{ fontSize: '3cqw', fontWeight: 800, margin: '0.6cqw 0 2cqw' }}>Que répond Lipto ?</div>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(c.repliques.length, 2)}, 1fr)`, gap: '1.4cqw' }}>
            {c.repliques.map((r, i) => (
              <button key={i} onClick={() => aller(c.suites[i], c.id, true, { texte: r.texte, fond: fondChoix })} className="aa-replique">
                <span style={{ fontSize: '1.1cqw', letterSpacing: 2, textTransform: 'uppercase', color: OR, fontWeight: 800 }}>Réplique {i + 1}</span>
                <span style={{ fontSize: '1.9cqw', fontWeight: 700, lineHeight: 1.3 }}>{fr(`« ${r.texte || '…'} »`)}</span>
              </button>
            ))}
          </div>
        </div>
      </Ecran>
    )
    actions = <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: 14 }}>Clique sur une réplique : Lipto la dira à la scène suivante.</span>
    pilote = {
      surtitre: 'Que répond Lipto ?', texte: 'Choisis la réplique de Lipto',
      avant: 'La TV montre Lipto qui réfléchit. Lipto dira la réplique choisie à la scène suivante.',
      detail: (
        <div style={{ display: 'grid', gap: 10, marginTop: 16 }}>
          {c.repliques.map((r, i) => (
            <button key={i} className="ap-choix" onClick={() => aller(c.suites[i], c.id, true, { texte: r.texte, fond: fondChoix })}>
              <span className="ap-surtitre" style={{ display: 'block', marginBottom: 4 }}>Réplique {i + 1}</span>
              {fr(`« ${r.texte || '…'} »`)}
            </button>
          ))}
        </div>
      ),
    }
  } else {
    const cAffichee = etat.replique && !c.bulle?.trim() ? { ...c, bulle: etat.replique.texte } : c
    vue = { g: 'scene', c: cAffichee, correction, q: etat.q, ...(c.type === 'question' ? { fin: etat.fin } : {}) }
    const suivante = <Bouton plein onClick={() => aller(c.suites[0], c.id)}>Scène suivante →</Bouton>
    if (seance) {
      // En formation : les collaborateurs répondent sur leur téléphone
      contenu = <Scene c={cAffichee} correction={correction} diffuseur fin={etat.fin} key={etat.id + etat.etape} />
      actions = c.type !== 'question' ? suivante
        : !correction
          ? <><PanneauReponses key={etat.q} seance={seance} q={etat.q} c={c} ouvert={voirReponses} setOuvert={setVoirReponses} /><Bouton plein onClick={() => setEtat({ ...etat, etape: 'correction' })}>Afficher la correction</Bouton></>
          : <><PanneauReponses key={etat.q} seance={seance} q={etat.q} c={c} ouvert={voirReponses} setOuvert={setVoirReponses} />{suivante}</>
      const suivantePilote = c.type === 'question' && correction && seance
        ? <SuivanteVerifiee seance={seance} q={etat.q} onSuivre={() => aller(c.suites[0], c.id)} />
        : <BoutonPilote plein onClick={() => aller(c.suites[0], c.id)}>Scène suivante →</BoutonPilote>
      pilote = c.type !== 'question'
        ? { surtitre: cAffichee.bulle?.trim() ? 'Scène · Lipto parle' : 'Scène', texte: cAffichee.bulle?.trim() ? fr(`« ${cAffichee.bulle} »`) : 'Scène en cours sur la TV', principal: suivantePilote }
        : {
          surtitre: correction ? 'Correction affichée sur la TV et les téléphones' : `Question ${etat.q + 1}`,
          avant: cAffichee.bulle?.trim() ? fr(`Lipto : « ${cAffichee.bulle} »`) : null,
          texte: fr(c.question),
          chrono: !correction ? <ChronoPilote c={c} fin={etat.fin} key={etat.q} /> : null,
          bonne: fr(bonneReponse(c)) || '—',
          detail: <><PanneauReponses key={'p' + etat.q} seance={seance} q={etat.q} c={c} integre />{!correction && <CorrectionAuto key={'a' + etat.q} seance={seance} q={etat.q} onReveal={() => setEtat(e => (e.q === etat.q && e.etape !== 'correction' ? { ...e, etape: 'correction' } : e))} />}</>,
          principal: !correction ? <BoutonPilote plein onClick={() => setEtat({ ...etat, etape: 'correction' })}>Afficher la correction</BoutonPilote> : suivantePilote,
        }
    } else {
      // Test dans l'atelier : on répond soi-même (comme un collaborateur sur son téléphone)
      const reponse = etat.reponse || null
      const repondu = aRepondu(c, reponse)
      contenu = <Scene c={cAffichee} correction={correction} reponse={reponse} onReponse={rep => setEtat(e => ({ ...e, reponse: rep }))} key={etat.id + etat.etape} />
      actions = c.type === 'question' && !correction
        ? <>
            <Bouton onClick={() => setEtat({ ...etat, reponse: null, etape: 'correction' })}>Voir la correction sans répondre</Bouton>
            <Bouton plein desactive={!repondu} onClick={() => setEtat({ ...etat, etape: 'correction' })}>Valider ma réponse</Bouton>
          </>
        : suivante
    }
  }

  // En séance : le diffuseur et les téléphones suivent l'écran du formateur
  const cle = `${partie}-${historique.length}-${etat.id}-${etat.etape}-${vue.g}-${etat.repliqueVue ? 1 : 0}`
  useEffect(() => {
    if (!seance) return
    setRoomSharedState({ lipto_jeu: { partie, titre: projet.titre, mode: jeu.mode, cle, vue } }, seance.sessionCode).catch(() => {})
    // Où en est la partie, gardé dans la salle pour pouvoir la reprendre après
    // une coupure ; effacé quand elle arrive à la fin
    if (etat.id && cases[etat.id]) {
      const fini = cases[etat.id].type === 'fin'
      const suivi = { moduleId: seance.moduleId, partie, mode: jeu.mode, etat, historique, numeroQ: numeroQ.current, etape: historique.length + 1, le: Date.now() }
      mutateRoomState(seance.sessionCode, st => {
        const r = { ...(st?.lipto_reprise || {}) }
        if (fini) delete r[tuile]; else r[tuile] = suivi
        return { lipto_reprise: r }
      }).catch(() => {})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle])

  // En séance (diffusée) : écran de pilotage du formateur (23/12, Kevin) ;
  // le diffuseur garde son affichage, montré ici en miniature.
  if (seance) {
    return (
      <div className="ap-pilote" style={{ position: 'fixed', inset: 0, zIndex: 400, background: '#f5f6f8', color: '#14161a', display: 'flex', flexDirection: 'column', overflowY: 'auto' }}>
        <style>{CSS}</style>
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 12, padding: '14px 24px', background: '#fff', borderBottom: '1px solid #e5e7eb' }}>
          <span className="ap-surtitre" style={{ color: '#0089ba' }}>Écran de pilotage</span>
          <span style={{ fontSize: 16, fontWeight: 800 }}>{jeu?.etiquette || projet.titre}</span>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#0089ba', background: 'rgba(0,171,233,0.12)', border: '1px solid rgba(0,171,233,0.3)', borderRadius: 20, padding: '4px 12px' }}>{modeScore ? '🏆 Mode score' : '🎮 Mode libre'} · 📺 diffusé</span>
          <span style={{ flex: 1 }} />
          <BoutonPilote onClick={recommencer}>↺ Nouvelle partie</BoutonPilote>
          <BoutonPilote onClick={fermer}>Fermer ✕</BoutonPilote>
        </div>
        <div className="ap-grille">
          <div style={{ minWidth: 0 }}>
            <div className="ap-surtitre" style={{ marginBottom: 8 }}>📺 Sur la TV</div>
            <Apercu jeu={{ partie, titre: projet.titre, mode: jeu?.mode, cle, vue }} seance={seance} />
            <div style={{ fontSize: 13, color: '#6b7280', marginTop: 8 }}>Les collaborateurs voient cet écran sur le diffuseur, et répondent sur leur téléphone.</div>
          </div>
          <div style={{ minWidth: 0, minHeight: 0, background: '#fff', border: '1px solid #e5e7eb', borderRadius: 18, display: 'flex', flexDirection: 'column', boxShadow: '0 1px 2px rgba(16,24,40,0.03)' }}>
            <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '22px 26px' }}>
              {pilote.surtitre && <div className="ap-surtitre">{pilote.surtitre}</div>}
              {pilote.avant && <div style={{ fontSize: 15, color: '#6b7280', marginTop: 10, lineHeight: 1.45 }}>{pilote.avant}</div>}
              {pilote.texte && <div style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.3, marginTop: 8 }}>{pilote.texte}</div>}
              {pilote.chrono}
              {pilote.bonne && (
                <div className="aa-bonne" style={{ marginTop: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 2, textTransform: 'uppercase', color: '#15803d' }}>Bonne réponse · visible par toi seulement</div>
                  <div style={{ fontSize: 15, fontWeight: 700, marginTop: 4, whiteSpace: 'pre-line', lineHeight: 1.45 }}>{pilote.bonne}</div>
                </div>
              )}
              {pilote.detail}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 20px', borderTop: '1px solid #e5e7eb' }}>
              <BoutonPilote onClick={retour} desactive={!historique.length}>← Retour</BoutonPilote>
              <span style={{ flex: 1 }} />
              {pilote.principal}
            </div>
          </div>
        </div>
        <Deroule cases={cases} historique={historique} c={c} departs={departs} correction={correction} replique={etat.replique && !etat.repliqueVue && !reprendReplique ? etat.replique : null} seance={seance} q={c?.type === 'question' && !correction ? etat.q : null} />
      </div>
    )
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: jeu ? 400 : 60, background: 'rgba(3,17,42,0.94)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 20 }}>
      <style>{CSS}</style>
      <div style={{ width: 'min(1180px, 94vw, calc((100vh - 150px) * 16 / 9))', display: 'flex', alignItems: 'center', color: '#fff', gap: 12 }}>
        <span style={{ fontSize: 12, letterSpacing: 3, textTransform: 'uppercase', color: OR, fontWeight: 800 }}>{jeu ? jeu.etiquette : `Test · ${projet.titre}`}</span>
        <span style={{ flex: 1 }} />
        {jeu
          ? <span style={{ fontSize: 14, fontWeight: 800, color: '#fff', background: 'rgba(255,255,255,0.12)', borderRadius: 20, padding: '5px 14px' }}>{modeScore ? '🏆 Mode score' : '🎮 Mode libre'}{seance ? ' · 📺 diffusé' : ''}</span>
          : <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.55)' }}>Aperçu du diffuseur · rien n’est envoyé aux téléphones</span>}
        {seance && <button onClick={recommencer} style={{ ...styleBouton, background: 'rgba(255,255,255,0.12)', color: '#fff', border: 'none' }}>↺ Nouvelle partie</button>}
        <button onClick={fermer} style={{ ...styleBouton, background: 'rgba(255,255,255,0.12)', color: '#fff', border: 'none' }}>Fermer ✕</button>
      </div>
      <div className="aa-cadre">{contenu}</div>
      <div style={{ width: 'min(1180px, 94vw, calc((100vh - 150px) * 16 / 9))', display: 'flex', alignItems: 'center', gap: 10, minHeight: 44 }}>
        <Bouton onClick={retour} desactive={!historique.length}>← Retour</Bouton>
        <span style={{ flex: 1 }} />
        {actions}
      </div>
    </div>
  )
}

// ── Écran de pilotage (23/12) ──
// Miniature du diffuseur : le cadre est rendu à 1180 px de large (comme sur
// l'écran formateur d'avant), puis réduit à la largeur disponible.
function Apercu({ jeu, seance }) {
  const ref = useRef(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(el.clientWidth))
    ro.observe(el); setW(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  const k = w / 1180
  return (
    <div ref={ref} style={{ width: '100%', height: w * 9 / 16, borderRadius: 14, overflow: 'hidden', background: NAVY, boxShadow: '0 10px 30px rgba(16,24,40,0.18)', position: 'relative' }}>
      {w > 0 && (
        <LargeurCadre.Provider value="apercu">
          <div className="aa-cadre" style={{ width: 1180, borderRadius: 0, boxShadow: 'none', transform: `scale(${k})`, transformOrigin: 'top left', position: 'absolute', left: 0, top: 0, pointerEvents: 'none', color: '#fff' }}>
            {contenuDiffuseur(jeu, seance)}
          </div>
        </LargeurCadre.Provider>
      )}
    </div>
  )
}
// Déroulé (23/12, Kevin) : sous l'écran de pilotage, les scènes en cartes —
// les dernières faites, celle en cours, les suivantes — qui glissent de
// droite à gauche à chaque étape. Les suivantes suivent le scénario jusqu'au
// prochain choix de réplique (après, ça dépend du choix).
const NOMS_CARTE = { lipto: 'Lipto parle', question: 'Question', choix: 'Choix de réplique', examen: 'Examen de vue', fin: 'Fin' }
const texteCarte = c => c?.type === 'question' ? c.question : c?.type === 'choix' ? 'Tu choisis ce que répond Lipto' : c?.type === 'examen' ? 'Lipto passe l’examen sur la TV' : c?.type === 'fin' ? (c.message || 'Classement et scores') : c?.bulle
function Deroule({ cases, historique, c, departs, correction, replique, seance, q }) {
  const passees = historique.map(h => cases[h.id]).filter(Boolean)
  const actuelle = replique ? { type: 'lipto', bulle: replique.texte } : c
  const suivantes = []
  let id = replique ? c?.id : c ? c.suites?.[0] : departs.length === 1 ? departs[0].id : null
  if (replique && c) suivantes.push(c), id = c.type === 'choix' ? null : c.suites?.[0]
  while (id && suivantes.length < 6) {
    const x = cases[id]
    if (!x) break
    if (x.type === 'depart') { id = x.suites?.[0]; continue }
    suivantes.push(x)
    if (x.type === 'choix' || x.type === 'fin') break
    id = x.suites?.[0]
  }
  const cartes = [
    ...passees.map(x => ({ x, etat: 'fait' })),
    actuelle ? { x: actuelle, etat: 'actuel' } : passees.length ? { x: { type: 'fin', message: 'Fin du scénario' }, etat: 'actuel' } : { x: { type: 'depart' }, etat: 'actuel', depart: true },
    ...suivantes.map(x => ({ x, etat: 'avenir' })),
  ]
  // Scènes restantes jusqu'à la fin du scénario (Kevin, 23/12) ; après un
  // choix de réplique, la suite dépend du choix : « entre x et y »
  // (la scène en cours n'est pas comptée ; la réplique choisie est une scène
  // à part, avant la case c)
  const depuis = scenesRestantes(cases, c ? c.id : departs.length === 1 ? departs[0].id : null)
  const enCours = c && !replique && c.type !== 'fin' ? 1 : 0
  const restantes = { min: Math.max(0, depuis.min - enCours), max: Math.max(0, depuis.max - enCours) }
  const iActuel = passees.length
  const L = 236, G = 14
  // La carte en cours reste en 2e position : les faites glissent vers la gauche
  const decalage = Math.max(0, iActuel - 1) * (L + G)
  return (
    <div style={{ padding: '0 24px 24px' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginBottom: 10 }}>
        <span className="ap-surtitre">Déroulé de la simulation</span>
        <span style={{ fontSize: 13, color: '#6b7280' }}>Étape {passees.length + 1}{texteRestantes(restantes)}</span>
      </div>
      <div style={{ overflow: 'hidden', maskImage: 'linear-gradient(90deg, #000 85%, transparent)' }}>
        <div style={{ display: 'flex', gap: G, transform: `translateX(-${decalage}px)`, transition: 'transform .6s cubic-bezier(.22,.8,.3,1)' }}>
          {cartes.map((k, i) => (
            <CarteDeroule key={i} k={k} largeur={L} correction={correction && k.etat === 'actuel'} seance={k.etat === 'actuel' ? seance : null} q={k.etat === 'actuel' ? q : null} />
          ))}
        </div>
      </div>
    </div>
  )
}
// { min, max } scènes de id jusqu'à la fin (écran de fin non compté)
function scenesRestantes(cases, id) {
  const memo = {}
  const compter = (x, vus) => {
    const k = cases[x]
    if (!k || vus.has(x)) return { min: 0, max: 0 }
    if (memo[x]) return memo[x]
    const v = new Set(vus); v.add(x)
    const moi = k.type === 'depart' || k.type === 'fin' ? 0 : 1
    if (k.type === 'fin') return (memo[x] = { min: 0, max: 0 })
    const suites = k.type === 'choix' ? (k.suites || []).filter(Boolean) : [k.suites?.[0]].filter(Boolean)
    const r = suites.length ? suites.map(sx => compter(sx, v)) : [{ min: 0, max: 0 }]
    return (memo[x] = { min: moi + Math.min(...r.map(y => y.min)), max: moi + Math.max(...r.map(y => y.max)) })
  }
  return compter(id, new Set())
}
const texteRestantes = ({ min, max }) => !max ? ' · dernière scène'
  : min === max ? ` · ${max} scène${max > 1 ? 's' : ''} restante${max > 1 ? 's' : ''}`
    : ` · entre ${min} et ${max} scènes restantes (selon la réplique choisie)`
function CarteDeroule({ k, largeur, correction, seance, q }) {
  const { x, etat } = k
  const actuel = etat === 'actuel'
  const nom = k.depart ? 'Accueil' : correction ? 'Correction' : NOMS_CARTE[x.type] || TYPES_CASE[x.type]?.nom || 'Scène'
  const texte = k.depart ? 'La TV affiche l’accueil, en attente du lancement' : texteCarte(x)
  return (
    <div style={{
      flex: 'none', width: largeur, minHeight: 112, borderRadius: 14, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 6,
      background: actuel ? '#fff' : etat === 'fait' ? '#eef0f3' : '#fff',
      border: actuel ? '2px solid #00abe9' : '1px solid #e5e7eb',
      boxShadow: actuel ? '0 8px 24px rgba(0,171,233,0.18)' : 'none',
      opacity: etat === 'fait' ? 0.6 : 1, transition: 'opacity .4s, box-shadow .4s',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: 1.5, textTransform: 'uppercase', color: actuel ? '#0089ba' : '#6b7280' }}>{nom}</span>
        <span style={{ flex: 1 }} />
        {etat === 'fait' && <span style={{ fontSize: 12, fontWeight: 800, color: '#16a34a' }}>✓</span>}
        {actuel && <span style={{ fontSize: 10, fontWeight: 800, color: '#fff', background: '#00abe9', borderRadius: 20, padding: '2px 8px' }}>En cours</span>}
      </div>
      <div style={{ fontSize: 13.5, fontWeight: actuel ? 700 : 600, lineHeight: 1.35, color: '#14161a', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{fr(texte) || '…'}</div>
      {actuel && q != null && seance && <ReponsesEnDirect seance={seance} q={q} />}
    </div>
  )
}
// Compte des réponses en direct, sur la carte de la question en cours
function ReponsesEnDirect({ seance, q }) {
  const [rep] = useReponses(seance, q)
  const connectes = useConnectes(seance)
  const ont = new Set(rep.map(l => (l.collaborateur || '').trim()))
  const attente = connectes.filter(n => !ont.has(n))
  const total = new Set([...connectes, ...ont]).size
  return (
    <div style={{ marginTop: 'auto', fontSize: 12, color: '#6b7280' }}>
      📱 <b style={{ color: '#14161a' }}>{rep.length} / {total || '?'}</b>{attente.length ? ` · attend ${attente.map(n => n.split(' ').slice(-1)[0]).join(', ')}` : ''}
    </div>
  )
}

// Comme dans les quiz : la correction s'affiche toute seule dès que tous les
// collaborateurs connectés ont répondu (le bouton reste là, en secours).
// Correction automatique (23/12, test avec Thomas et Valentine) : elle part
// seulement quand CHAQUE personne présente dans la salle (entrée et pas
// repartie, la liste « x / y » de l'écran de pilotage) a répondu — sans
// dépendre du signal de présence des téléphones, qui peut manquer quelques
// secondes (téléphone en veille, réseau lent). Lecture fraîche de la salle
// juste avant de déclencher. Le bouton « Afficher la correction » reste là
// si quelqu'un ne répond pas.
function CorrectionAuto({ seance, q, onReveal }) {
  const [lignes] = useReponses(seance, q)
  const fait = useRef(false)
  const cle = n => normalizeNameKey((n || '').trim())
  const ont = new Set(lignes.map(l => cle(l.collaborateur)).filter(Boolean))
  useEffect(() => {
    if (fait.current || !ont.size) return
    let vivant = true
    sbSelect('participants', `session_code=eq.${encodeURIComponent(seance.sessionCode)}&left_at=is.null&select=name`)
      .then(r => {
        if (!vivant || fait.current || !Array.isArray(r)) return
        const presents = new Set(r.map(p => cle(p.name)).filter(Boolean))
        if (presents.size && [...presents].every(k => ont.has(k))) { fait.current = true; onReveal() }
      }).catch(() => {})
    return () => { vivant = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [[...ont].sort().join('|')])
  return null
}
function ChronoPilote({ c, fin }) {
  const temps = tempsQuestion(c)
  const restant = useChrono(fin, temps)
  const alerte = restant <= 30
  const couleur = restant === 0 ? '#b91c1c' : alerte ? '#dc2626' : '#0089ba'
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 14 }}>
      <span style={{ fontSize: 18, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: couleur, minWidth: 64 }}>⏱ {formatChrono(restant)}</span>
      <div style={{ flex: 1, height: 6, borderRadius: 99, background: '#eef0f3', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${(restant / temps) * 100}%`, background: couleur, transition: 'width .25s linear' }} />
      </div>
      {restant === 0 && <span style={{ fontSize: 13, fontWeight: 700, color: couleur }}>Temps écoulé</span>}
    </div>
  )
}
function ClassementPilote({ seance }) {
  const [lignes, setLignes] = useState([])
  useEffect(() => {
    let vivant = true
    const lire = () => sbSelect('quiz_answers', `session_code=eq.${encodeURIComponent(seance.sessionCode)}&module_id=eq.${encodeURIComponent(seance.moduleId)}&question_idx=lt.100&select=collaborateur,is_correct,question_idx`)
      .then(r => { if (vivant) setLignes(r || []) }).catch(() => {})
    lire()
    const t = setInterval(lire, 4000)
    return () => { vivant = false; clearInterval(t) }
  }, [seance.sessionCode, seance.moduleId])
  const liste = classerJoueurs(lignes)
  if (!liste.length) return <div style={{ color: '#6b7280', marginTop: 14 }}>Aucune réponse enregistrée.</div>
  return (
    <div className="ap-liste" style={{ marginTop: 16 }}>
      <div className="ap-surtitre" style={{ padding: '4px 8px 8px' }}>🏆 Classement</div>
      {liste.map((x, i) => (
        <div key={x.nom} className="aa-valider-ligne" style={{ fontSize: 15 }}>
          <span style={{ width: 28, textAlign: 'center' }}>{['🥇', '🥈', '🥉'][i] || i + 1}</span>
          <b style={{ flex: 1 }}>{x.nom}</b>
          <span style={{ fontWeight: 800, color: '#0089ba' }}>{x.bonnes} / {x.total}</span>
        </div>
      ))}
    </div>
  )
}
// « Scène suivante » après une correction (Kevin, 23/12) : s'il reste des
// réponses rédigées pas encore validées (✗ / ✓), une fenêtre le rappelle
// avant de passer — sinon elles comptent fausses et faussent les scores.
function SuivanteVerifiee({ seance, q, onSuivre }) {
  const [attente, setAttente] = useState(null) // null : pas de fenêtre ; sinon les noms
  const [lecture, setLecture] = useState(false)
  const verifier = async () => {
    setLecture(true)
    const lignes = await sbSelect('quiz_answers', `session_code=eq.${encodeURIComponent(seance.sessionCode)}&module_id=eq.${encodeURIComponent(seance.moduleId)}&question_idx=eq.${q}&select=collaborateur,is_correct,answer`).catch(() => null)
    setLecture(false)
    const noms = (lignes || []).filter(l => etatReponse(l) === 'a-valider').map(l => l.collaborateur)
    if (noms.length) setAttente(noms)
    else onSuivre()
  }
  return (
    <>
      <BoutonPilote plein desactive={lecture} onClick={verifier}>Scène suivante →</BoutonPilote>
      {attente && (
        <div onClick={() => setAttente(null)} style={{ position: 'fixed', inset: 0, zIndex: 500, background: 'rgba(3,17,42,0.5)', display: 'grid', placeItems: 'center', padding: 16 }}>
          <div onClick={e => e.stopPropagation()} style={{ background: '#fff', color: '#14161a', borderRadius: 18, padding: '26px 26px 22px', width: 'min(460px, 100%)', boxShadow: '0 24px 60px rgba(3,17,42,0.3)', textAlign: 'center' }}>
            <div style={{ fontSize: 38 }}>✍️</div>
            <div style={{ fontSize: 19, fontWeight: 800, marginTop: 6 }}>{attente.length > 1 ? `${attente.length} réponses à valider` : 'Une réponse à valider'}</div>
            <p style={{ color: '#6b7280', fontSize: 14, lineHeight: 1.5, margin: '8px 0 0' }}>
              {attente.join(', ')} {attente.length > 1 ? 'attendent' : 'attend'} ta validation (✗ ou ✓). Sans validation, {attente.length > 1 ? 'ces réponses comptent' : 'cette réponse compte'} comme fausse{attente.length > 1 ? 's' : ''} dans le score.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 18 }}>
              <BoutonPilote onClick={() => { setAttente(null); onSuivre() }}>Passer quand même</BoutonPilote>
              <BoutonPilote plein onClick={() => setAttente(null)}>Valider maintenant</BoutonPilote>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
function BoutonPilote({ plein, desactive, onClick, children }) {
  return (
    <button disabled={desactive} onClick={onClick} style={{
      border: plein ? 'none' : '1px solid #e5e7eb', borderRadius: 12, padding: plein ? '12px 22px' : '10px 16px',
      fontSize: plein ? 15 : 14, fontWeight: 700, fontFamily: 'inherit', whiteSpace: 'nowrap',
      background: plein ? '#0089ba' : '#fff', color: plein ? '#fff' : '#14161a',
      boxShadow: plein ? '0 4px 14px rgba(0,137,186,0.3)' : 'none',
      opacity: desactive ? 0.4 : 1, cursor: desactive ? 'default' : 'pointer',
    }}>{children}</button>
  )
}

// ── En formation (03/12) : le jeu passe sur le diffuseur et les téléphones ──
// Démarrage : le module de la salle devient « lipto-<simulation> » ; le
// diffuseur et les téléphones affichent alors lipto_jeu (état partagé).
// Une partie = un module_id à elle : « lipto-<tuile>~<partie> » (18/12)
// mode libre : « ~libre » à la fin de l'identifiant, pour que la partie ne
// compte jamais dans l'XP, le classement ni les rapports (liptoRapport.js)
export function nouvelleSeanceLipto(salle, tuile, mode = 'score') {
  const partie = Date.now().toString(36)
  return { sessionCode: salle, moduleId: `lipto-${tuile}~${partie}${mode === 'libre' ? '~libre' : ''}`, tuile, partie, mode }
}
export async function demarrerSeance(seance) {
  await noterDansJournal(seance.sessionCode, seance.moduleId, { tv_screen: null, quiz_show_correction: false, lipto_jeu: null }).catch(() => {})
  await sbUpdate('sessions', { active_module: seance.moduleId, module_page: 1 }, `code=eq.${encodeURIComponent(seance.sessionCode)}`)
}
async function quitterSeance(seance, effacer = false) {
  if (effacer) await effacerReponsesPrecedentes(seance.sessionCode, seance.moduleId).catch(() => {})
  await sbUpdate('sessions', { active_module: null, module_page: 0 }, `code=eq.${encodeURIComponent(seance.sessionCode)}`).catch(() => {})
  await setRoomSharedState({ lipto_jeu: null }, seance.sessionCode).catch(() => {})
}

// Réponses des téléphones à une question (relues toutes les 2 s)
function useReponses(seance, q, actif = true) {
  const [lignes, setLignes] = useState([])
  useEffect(() => {
    if (!seance || q == null || !actif) return
    let vivant = true
    const lire = () => sbSelect('quiz_answers', `session_code=eq.${encodeURIComponent(seance.sessionCode)}&module_id=eq.${encodeURIComponent(seance.moduleId)}&question_idx=eq.${q}&select=id,collaborateur,is_correct,answer`)
      .then(r => { if (vivant) setLignes(r || []) }).catch(() => {})
    lire()
    const t = setInterval(lire, 2000)
    return () => { vivant = false; clearInterval(t) }
  }, [seance, q, actif])
  return [lignes, setLignes]
}
export const lireReponse = l => { try { return JSON.parse(l.answer || '{}') } catch { return {} } }

// Qui a répondu, qui n'a pas encore répondu (collaborateurs connectés à la salle)
function useConnectes(seance) {
  const [noms, setNoms] = useState([])
  useEffect(() => {
    if (!seance) return
    let vivant = true
    const lire = () => sbSelect('participants', `session_code=eq.${encodeURIComponent(seance.sessionCode)}&left_at=is.null&select=name`)
      .then(r => { if (vivant) setNoms([...new Set((r || []).map(p => (p.name || '').trim()).filter(Boolean))]) }).catch(() => {})
    lire()
    const t = setInterval(lire, 10000)
    return () => { vivant = false; clearInterval(t) }
  }, [seance])
  return noms
}

// Réponses des téléphones (demandes de Thomas, 07/12) : pendant la question
// comme à la correction, le formateur voit la réponse de chaque collaborateur
// et son verdict (juste, faux, à valider). Il valide ou refuse les réponses
// rédigées et peut corriger un verdict posé par l'app ; le téléphone du
// collaborateur l'affiche à la correction. Pas encore répondu : ⏳.
function PanneauReponses({ seance, q, c, ouvert, setOuvert, integre = false }) {
  const [lignes, setLignes] = useReponses(seance, q)
  const connectes = useConnectes(seance)
  const ont = new Set(lignes.map(l => (l.collaborateur || '').trim()))
  const attente = connectes.filter(n => !ont.has(n))
  const total = new Set([...connectes, ...ont]).size
  const nb = { juste: 0, faux: 0, 'a-valider': 0 }
  for (const l of lignes) nb[etatReponse(l)] += 1
  // Ordre fixe, par ordre d'arrivée des réponses (Kevin, 23/12) : valider
  // une réponse (✗ / ✓) ne déplace plus le formé dans la liste
  const triees = [...lignes].sort((a, b) => (a.id ?? 0) - (b.id ?? 0) || (a.collaborateur || '').localeCompare(b.collaborateur || ''))
  const trancher = async (l, juste) => {
    const answer = JSON.stringify({ ...lireReponse(l), verdict: juste ? 'juste' : 'faux', formateur: true })
    setLignes(ls => ls.map(x => x.id === l.id ? { ...x, is_correct: juste, answer } : x))
    await sbUpdate('quiz_answers', { is_correct: juste, answer }, `id=eq.${l.id}`).catch(() => {})
  }
  return (
    <div style={{ position: 'relative' }}>
      {integre && (
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, margin: '18px 0 8px' }}>
          <span className="ap-surtitre">Réponses des téléphones</span>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#14161a' }}>📱 {lignes.length}{total ? ` / ${total}` : ''}</span>
          {lignes.length > 0 && <span style={{ fontSize: 13, color: '#6b7280' }}>✓ {nb.juste} · ✗ {nb.faux}{nb['a-valider'] ? ` · ✍️ ${nb['a-valider']} à valider` : ''}</span>}
        </div>
      )}
      {!integre && <button onClick={() => setOuvert(!ouvert)} className={'aa-resume' + (nb['a-valider'] ? ' aa-resume-or' : '')}>
        <b>📱 {lignes.length}{total ? ` / ${total}` : ''} réponse{lignes.length > 1 ? 's' : ''}</b>
        {lignes.length > 0 && <span>✓ {nb.juste} · ✗ {nb.faux}{nb['a-valider'] ? ` · ✍️ ${nb['a-valider']} à valider` : ''}</span>}
        <span style={{ opacity: 0.7 }}>{ouvert ? '▾' : '▴'}</span>
      </button>}
      {(ouvert || integre) && (
        <div className={integre ? 'ap-liste' : 'aa-valider-liste'}>
          {!integre && <div className="aa-bonne">
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 2, textTransform: 'uppercase', color: '#15803d' }}>Bonne réponse · écran formateur</div>
            <div style={{ fontSize: 14, fontWeight: 700, marginTop: 3, whiteSpace: 'pre-line', lineHeight: 1.4 }}>{fr(bonneReponse(c)) || '—'}</div>
          </div>}
          {!lignes.length && !attente.length && <div className="aa-valider-ligne" style={{ color: '#8a93a6' }}>Aucune réponse pour l’instant</div>}
          {triees.map(l => {
            const e = etatReponse(l), a = lireReponse(l)
            return (
              <div key={l.id} className={'aa-valider-ligne' + (e === 'a-valider' ? ' aa-a-valider' : '')}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <b>{l.collaborateur}</b>
                    <span className={'aa-badge aa-badge-' + e}>{ETATS_REPONSE[e]}{a.formateur ? ' · par toi' : ''}</span>
                  </div>
                  <div style={{ whiteSpace: 'pre-line', marginTop: 3, color: '#3b4558' }}>{resumeReponse(c, a.rep)}</div>
                </div>
                {/* QCM, vrai/faux, ordre, nombre : corrigés tout seuls par l'app
                    (23/12, Kevin) ; ✗ / ✓ seulement pour les réponses rédigées
                    à valider (ou déjà tranchées par le formateur) */}
                {(e === 'a-valider' || a.formateur) && <>
                  <button onClick={() => trancher(l, false)} title="Refuser : réponse fausse" className={'aa-mini aa-non' + (e === 'faux' ? ' on' : '')}>✗</button>
                  <button onClick={() => trancher(l, true)} title="Valider : bonne réponse" className={'aa-mini aa-oui' + (e === 'juste' ? ' on' : '')}>✓</button>
                </>}
              </div>
            )
          })}
          {attente.map(n => (
            <div key={n} className="aa-valider-ligne" style={{ color: '#8a93a6' }}>⏳ <b style={{ color: '#5b6577' }}>{n}</b> · pas encore répondu</div>
          ))}
        </div>
      )}
    </div>
  )
}
// La bonne réponse, en clair (écran formateur et correction des téléphones)
export function bonneReponse(c) {
  if (c.mode === 'qcm') return c.options.filter(o => o.juste).map(o => o.texte).join(' · ')
  if (c.mode === 'vraifaux') return reglage(c, 'vraiFaux') ? 'Vrai' : 'Faux'
  if (c.mode === 'nombre') {
    const tol = nombreFr(reglage(c, 'tolerance'))
    return `${reglage(c, 'valeur')} ${reglage(c, 'unite')}${tol > 0 ? ` (± ${reglage(c, 'tolerance')})` : ''}`
  }
  if (c.mode === 'cases') return reglage(c, 'attendus').filter(a => a.trim()).map(a => a.split('/')[0].trim()).join(' · ')
  if (c.mode === 'ordre') return reglage(c, 'etapes').map((e, i) => `${i + 1}. ${e}`).join('\n')
  return c.reponseAttendue || ''
}
const ETATS_REPONSE = { juste: '✓ Juste', faux: '✗ Faux', 'a-valider': '✍️ À valider' }
const etatReponse = l => lireReponse(l).verdict === 'a-valider' ? 'a-valider' : l.is_correct ? 'juste' : 'faux'
// La réponse du collaborateur, en clair
function resumeReponse(c, rep) {
  if (!rep) return '—'
  if (c?.mode === 'qcm') return choixQcm(rep).map(i => `${LETTRES[i]}. ${c.options[i]?.texte || ''}`).join('\n') || '—'
  if (c?.mode === 'vraifaux') return rep.choix === 'vrai' ? 'Vrai' : 'Faux'
  if (c?.mode === 'nombre') return `${rep.nombre ?? '—'} ${reglage(c, 'unite') || ''}`.trim()
  if (c?.mode === 'ordre') { const etapes = reglage(c, 'etapes'); return (rep.ordre || []).map((x, i) => `${i + 1}. ${etapes[x] || ''}`).join('\n') || '—' }
  if (rep.cases) return rep.cases.filter(x => x?.trim()).join(' · ') || '—'
  return rep.texte ?? rep.nombre ?? '—'
}

// Mode libre : « Bac blanc » sur l'écran du formateur (demande de Thomas,
// 07/12) — résultat indicatif de chacun, sans classement ni note : ni le
// diffuseur ni le rapport ne l'affichent.
function BacBlanc({ seance }) {
  const [lignes, setLignes] = useState([])
  useEffect(() => {
    let vivant = true
    const lire = () => sbSelect('quiz_answers', `session_code=eq.${encodeURIComponent(seance.sessionCode)}&module_id=eq.${encodeURIComponent(seance.moduleId)}&question_idx=lt.100&select=collaborateur,is_correct,answer,question_idx`)
      .then(r => { if (vivant) setLignes(r || []) }).catch(() => {})
    lire()
    const t = setInterval(lire, 4000)
    return () => { vivant = false; clearInterval(t) }
  }, [seance.sessionCode, seance.moduleId])
  const parNom = {}
  for (const l of lignes) {
    const x = parNom[l.collaborateur] || (parNom[l.collaborateur] = { nom: l.collaborateur, juste: 0, faux: 0, 'a-valider': 0 })
    x[etatReponse(l)] += 1
  }
  // Une question sans réponse compte à revoir (comme le score du mode score)
  const total = totalQuestions(lignes)
  for (const x of Object.values(parNom)) x.faux += Math.max(0, total - x.juste - x.faux - x['a-valider'])
  const liste = Object.values(parNom).sort((a, b) => a.nom.localeCompare(b.nom))
  if (!liste.length) return null
  return (
    <div style={{ marginTop: '1.6cqw', background: 'rgba(3,17,42,0.75)', border: '2px solid rgba(255,255,255,0.35)', borderRadius: '1.4cqw', padding: '1.2cqw 2.4cqw', minWidth: '38cqw', maxHeight: '22cqw', overflowY: 'auto', textAlign: 'left' }}>
      <div style={{ fontSize: '1.1cqw', letterSpacing: 4, textTransform: 'uppercase', fontWeight: 800, textAlign: 'center' }}>📝 Bac blanc</div>
      <div style={{ fontSize: '1cqw', opacity: 0.7, textAlign: 'center', marginTop: 2 }}>Résultat indicatif · hors classement et hors note · visible sur ton écran seulement</div>
      {liste.map(x => (
        <div key={x.nom} style={{ display: 'flex', alignItems: 'center', gap: '1.4cqw', marginTop: '0.6cqw', fontSize: '1.5cqw', fontWeight: 700 }}>
          <span style={{ flex: 1 }}>{x.nom}</span>
          <span style={{ color: VERT }}>✓ {x.juste}</span>
          <span style={{ color: '#f87171' }}>✗ {x.faux}</span>
          {x['a-valider'] > 0 && <span style={{ color: OR }}>✍️ {x['a-valider']}</span>}
        </div>
      ))}
    </div>
  )
}

// Classement de la partie (mode score) : bonnes réponses par collaborateur
// Score de fin (23/12, test avec Thomas et Valentine) : chacun est noté sur
// le nombre de questions de la partie (toutes celles où au moins une réponse
// est arrivée), pas sur ses seules réponses enregistrées — une question sans
// réponse (temps écoulé, envoi raté) compte 0, comme une mauvaise réponse.
export function totalQuestions(lignes) {
  return new Set((lignes || []).map(l => l.question_idx)).size
}
export function classerJoueurs(lignes) {
  const total = totalQuestions(lignes)
  const parNom = {}
  for (const l of lignes || []) {
    const x = parNom[l.collaborateur] || (parNom[l.collaborateur] = { nom: l.collaborateur, bonnes: 0, total })
    if (l.is_correct) x.bonnes += 1
  }
  return Object.values(parNom).sort((a, b) => b.bonnes - a.bonnes || a.nom.localeCompare(b.nom))
}
export function Classement({ seance }) {
  const [lignes, setLignes] = useState([])
  useEffect(() => {
    let vivant = true
    const lire = () => sbSelect('quiz_answers', `session_code=eq.${encodeURIComponent(seance.sessionCode)}&module_id=eq.${encodeURIComponent(seance.moduleId)}&question_idx=lt.100&select=collaborateur,is_correct,question_idx`)
      .then(r => { if (vivant) setLignes(r || []) }).catch(() => {})
    lire()
    const t = setInterval(lire, 4000)
    return () => { vivant = false; clearInterval(t) }
  }, [seance.sessionCode, seance.moduleId])
  const liste = classerJoueurs(lignes)
  if (!liste.length) return null
  return (
    <div style={{ marginTop: '1.6cqw', background: 'rgba(3,17,42,0.75)', border: `2px solid ${OR}`, borderRadius: '1.4cqw', padding: '1.2cqw 2.4cqw', minWidth: '34cqw', maxHeight: '22cqw', overflowY: 'auto', textAlign: 'left' }}>
      <div style={{ fontSize: '1.1cqw', letterSpacing: 4, textTransform: 'uppercase', color: OR, fontWeight: 800, textAlign: 'center' }}>🏆 Classement</div>
      {liste.map((x, i) => (
        <div key={x.nom} style={{ display: 'flex', alignItems: 'center', gap: '1cqw', marginTop: '0.6cqw', fontSize: '1.6cqw', fontWeight: 700 }}>
          <span style={{ width: '2.4cqw', textAlign: 'center' }}>{['🥇', '🥈', '🥉'][i] || i + 1}</span>
          <span style={{ flex: 1 }}>{x.nom}</span>
          <span style={{ color: OR }}>{x.bonnes} / {x.total}</span>
        </div>
      ))}
    </div>
  )
}

function EcranFin({ message, seance, bacBlanc = null }) {
  return (
    <Ecran fond="/assets/magasins/magasin-10-minutes.webp">
      <Centre>
        <Lipto pose="bravo" anim="celebration" confettis taille={seance ? 150 : 200} t={THEMES_TEL.clair} />
        <div style={{ fontSize: '3cqw', fontWeight: 800, marginTop: '1.2cqw' }}>🏁 Fin de la simulation</div>
        {message && <div style={{ fontSize: '1.7cqw', opacity: 0.85, marginTop: 8 }}>{message}</div>}
        {seance && <Classement seance={seance} />}
        {bacBlanc && <BacBlanc seance={bacBlanc} />}
      </Centre>
    </Ecran>
  )
}

function EcranManque({ detail }) {
  return (
    <Ecran fond="/assets/magasins/magasin-tables.webp">
      <Centre>
        <Lipto pose="reflexion" taille={180} t={THEMES_TEL.clair} />
        <div style={{ fontSize: '2.6cqw', fontWeight: 800, marginTop: '1.5cqw' }}>La suite n’est pas encore écrite</div>
        {detail && <div style={{ fontSize: '1.5cqw', opacity: 0.8, marginTop: 6 }}>{detail}</div>}
      </Centre>
    </Ecran>
  )
}

// ── Le diffuseur (télé) : même écran que celui du formateur, en plein écran ──
export function DiffuseurLipto({ jeu, seance }) {
  return (
    <LargeurCadre.Provider value="ecran">
      <div style={{ position: 'fixed', inset: 0, background: NAVY, display: 'grid', placeItems: 'center', color: '#fff' }}>
        <style>{CSS}</style>
        <div className="aa-cadre aa-cadre-tv">{contenuDiffuseur(jeu, seance)}</div>
      </div>
    </LargeurCadre.Provider>
  )
}
// Ce que montre le diffuseur (aussi en miniature sur l'écran de pilotage)
function contenuDiffuseur(jeu, seance) {
  const v = jeu?.vue || { g: 'attente' }
  let contenu
  if (v.g === 'scene') contenu = <Scene c={v.c} correction={v.correction} diffuseur fin={v.fin} key={jeu.cle} />
  else if (v.g === 'examen') contenu = <Examen key={jeu.cle} duree={v.duree} />
  else if (v.g === 'fin') contenu = <EcranFin message={v.message} seance={jeu.mode === 'score' ? seance : null} />
  else if (v.g === 'manque') contenu = <EcranManque />
  else if (v.g === 'choix') contenu = (
    <Ecran fond={v.fond}>
      <div style={{ position: 'absolute', left: '4cqw', bottom: '3cqw' }}><LiptoTaille pose="reflexion" /></div>
    </Ecran>
  )
  else contenu = (
    <Ecran fond="/assets/magasins/magasin-allee.webp">
      <Centre>
        <Lipto pose="bienvenue" taille={220} t={THEMES_TEL.clair} />
        <div style={{ fontSize: '1.2cqw', letterSpacing: 4, textTransform: 'uppercase', color: OR, fontWeight: 800, marginTop: '1.4cqw' }}>Apprendre avec Lipto{jeu?.mode === 'score' ? ' · mode score' : jeu?.mode === 'libre' ? ' · mode libre' : ''}</div>
        <div style={{ fontSize: '3.4cqw', fontWeight: 800, marginTop: '0.6cqw' }}>{jeu?.titre || 'La simulation va commencer'}</div>
        <div style={{ fontSize: '1.6cqw', opacity: 0.8, marginTop: '0.6cqw' }}>Prenez votre téléphone : Lipto arrive en magasin…</div>
      </Centre>
    </Ecran>
  )
  return contenu
}
// Sur le diffuseur, le cadre occupe tout l'écran (Lipto suit cette largeur)
const LargeurCadre = createContext(null)

function Ecran({ fond, children }) {
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', color: '#fff' }}>
      <div key={fond} style={{ position: 'absolute', inset: '-3%', backgroundImage: `url(${fond})`, backgroundSize: 'cover', backgroundPosition: 'center', filter: 'blur(3px) saturate(1.1)', animation: 'aaFondu .8s ease both' }} />
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(3,17,42,0.1) 0%, rgba(3,17,42,0.3) 45%, rgba(3,17,42,0.82) 70%)' }} />
      {children}
    </div>
  )
}
const Centre = ({ children }) => <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', background: 'rgba(3,17,42,0.45)' }}>{children}</div>

// Juste / faux / à valider par le formateur (texte sans mots obligatoires)
const sansAccents = t => (t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '')
const variantes = a => a.split('/').map(sansAccents).filter(Boolean)
// Éléments attendus retrouvés dans les cases remplies
export function elementsTrouves(c, cases) {
  const remplies = (cases || []).filter(x => x?.trim()).map(sansAccents)
  return reglage(c, 'attendus').filter(a => a.trim()).map(a => ({ texte: a, trouve: variantes(a).some(v => remplies.some(f => f.includes(v))) }))
}
const caseJuste = (c, texte) => reglage(c, 'attendus').some(a => a.trim() && variantes(a).some(v => sansAccents(texte).includes(v)))
// Titre affiché au-dessus d'une case (retour de Thomas, 09/12) : si le titre
// saisi dans l'éditeur contient une réponse attendue, il donnerait la réponse
// avant même que le collaborateur écrive : la case s'appelle alors « Réponse n ».
export function titreCase(c, i) {
  const l = (reglage(c, 'libelles')[i] || '').trim()
  return l && !caseJuste(c, l) ? l : `Réponse ${i + 1}`
}
export const titreDonneReponse = (c, i) => { const l = (reglage(c, 'libelles')[i] || '').trim(); return !!l && caseJuste(c, l) }

// ── Chrono des questions en formation (retour de Thomas, 09/12) ──
// Il démarre quand la question s'affiche (le formateur fixe l'heure de fin,
// partagée avec le diffuseur et les téléphones), passe au rouge et clignote
// dans les 30 dernières secondes ; à 0, les téléphones envoient la réponse.
export const tempsQuestion = c => (Number(c?.temps) > 0 ? Number(c.temps) : 60)
export function useChrono(fin, temps) {
  // Horloge d'un appareil trop décalée par rapport à celle du formateur :
  // le chrono part de l'arrivée de la question sur cet appareil.
  const [echeance] = useState(() => {
    const ecart = fin ? fin - Date.now() : NaN
    return ecart > -5000 && ecart < temps * 1000 + 5000 ? fin : Date.now() + temps * 1000
  })
  const [maintenant, setMaintenant] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setMaintenant(Date.now()), 250)
    return () => clearInterval(t)
  }, [])
  return Math.max(0, Math.ceil((echeance - maintenant) / 1000))
}
export const formatChrono = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
function ChronoDiffuseur({ c, fin }) {
  const temps = tempsQuestion(c)
  const restant = useChrono(fin, temps)
  const alerte = restant <= 30
  const couleur = restant === 0 ? '#f87171' : alerte ? '#ef4444' : OR
  return (
    <div className={alerte && restant > 0 ? 'aa-chrono-alerte' : ''} style={{ display: 'flex', alignItems: 'center', gap: '1cqw', padding: '0.6cqw 1cqw', borderRadius: '0.9cqw', background: alerte ? 'rgba(239,68,68,0.22)' : 'rgba(3,17,42,0.55)', border: `1.5px solid ${couleur}` }}>
      <span style={{ fontSize: '2cqw', fontWeight: 900, fontVariantNumeric: 'tabular-nums', color: alerte ? '#fff' : couleur, minWidth: '6cqw' }}>⏱ {formatChrono(restant)}</span>
      <div style={{ flex: 1, height: '0.6cqw', borderRadius: 99, background: 'rgba(255,255,255,0.18)', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${(restant / temps) * 100}%`, background: couleur, transition: 'width .25s linear' }} />
      </div>
      {restant === 0 && <span style={{ fontSize: '1.2cqw', fontWeight: 800 }}>Temps écoulé</span>}
    </div>
  )
}
// Ordre mélangé, toujours le même pour une case donnée (et jamais déjà dans le bon ordre)
export function melange(c) {
  const n = reglage(c, 'etapes').length
  let graine = [...(c.id || 'x')].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7)
  const ordre = [...Array(n).keys()]
  for (let i = n - 1; i > 0; i--) { graine = (graine * 1103515245 + 12345) >>> 0; const j = graine % (i + 1); [ordre[i], ordre[j]] = [ordre[j], ordre[i]] }
  if (n > 1 && ordre.every((x, i) => x === i)) ordre.reverse()
  return ordre
}
// QCM : la ou les réponses cochées (toujours un tableau)
export const choixQcm = rep => (Array.isArray(rep?.choix) ? rep.choix : rep?.choix != null ? [rep.choix] : [])
export function aRepondu(c, rep) {
  if (!rep) return false
  if (c.mode === 'qcm') return choixQcm(rep).length > 0
  if (c.mode === 'vraifaux') return rep.choix != null
  if (c.mode === 'cases') return (rep.cases || []).some(x => x?.trim())
  if (c.mode === 'ordre') return (rep.ordre || []).length === reglage(c, 'etapes').length
  if (c.mode === 'nombre') return !Number.isNaN(nombreFr(rep.nombre))
  return !!rep.texte?.trim()
}
export function verdict(c, reponse) {
  if (!aRepondu(c, reponse)) return null
  if (c.mode === 'qcm') {
    const choix = choixQcm(reponse)
    return c.options.every((o, i) => !!o.juste === choix.includes(i)) ? 'juste' : 'faux'
  }
  if (c.mode === 'vraifaux') return (reponse.choix === 'vrai') === reglage(c, 'vraiFaux') ? 'juste' : 'faux'
  if (c.mode === 'cases') {
    const t = elementsTrouves(c, reponse.cases)
    if (!t.length) return 'a-valider'
    return t.filter(x => x.trouve).length >= reglage(c, 'minimum') ? 'juste' : 'a-valider'
  }
  if (c.mode === 'ordre') return reponse.ordre.every((x, i) => x === i) ? 'juste' : 'faux'
  if (c.mode === 'nombre') {
    const v = nombreFr(reglage(c, 'valeur')), tol = nombreFr(reglage(c, 'tolerance'))
    return Math.abs(nombreFr(reponse.nombre) - v) <= (Number.isNaN(tol) ? 0 : tol) ? 'juste' : 'faux'
  }
  const mots = (c.motsAttendus || '').split(',').map(sansAccents).filter(Boolean)
  if (!mots.length) return 'a-valider'
  return mots.every(m => sansAccents(reponse.texte).includes(m)) ? 'juste' : 'a-valider'
}
const VERDICTS = {
  juste: { texte: '✓ Bonne réponse !', fond: 'rgba(74,222,128,0.22)', bord: VERT },
  faux: { texte: '✗ Ce n’est pas la bonne réponse', fond: 'rgba(248,113,113,0.2)', bord: '#f87171' },
  'a-valider': { texte: '✍️ Le formateur valide cette réponse', fond: 'rgba(201,162,39,0.2)', bord: OR },
}

function Scene({ c, correction, reponse, onReponse, diffuseur = false, fin = null }) {
  const v = correction ? verdict(c, reponse) : null
  const question = c.type === 'question'
  const fond = (correction && c.fondCorrection) || c.fond
  const pose = correction ? (c.poseCorrection || 'pouce') : c.pose
  const bulle = correction && c.repliqueCorrection ? c.repliqueCorrection : c.bulle
  const docs = [c.document, c.document2].filter(Boolean)
  const doc = docs.length > 0
  // Fronto seul pendant une question : il est haut, Lipto se met à sa droite
  const apresFronto = question && docs.length === 1 && docs[0].genre === 'fronto'
  // Ticket (haut) pendant une question : petit Lipto, pour ne pas toucher le ticket
  const liptoMini = docs.length > 1 || apresFronto || (question && docs[0]?.genre === 'ticket')
  // Bulle (tour complet des affichages, 23/12) : plus la réplique est longue,
  // plus la bulle s'élargit et plus le texte est petit — elle ne recouvre plus
  // le document et ne sort plus de l'écran.
  const n = (bulle || '').length
  const bulleTaille = doc ? (n > 160 ? 1.2 : n > 100 ? 1.4 : 1.6) : (n > 450 ? 1.15 : n > 300 ? 1.3 : n > 180 ? 1.55 : 1.9)
  const bulleLargeur = doc ? (n > 100 ? '30cqw' : '20cqw') : (n > 180 ? '40cqw' : '26cqw')
  return (
    <Ecran fond={fond}>
      <div style={{ position: 'absolute', top: '3cqw', left: '3.5cqw', fontSize: '1.1cqw', letterSpacing: 4, textTransform: 'uppercase', color: 'rgba(255,255,255,0.8)' }}>
        Simulation <span style={{ color: OR }}>· {question ? (correction ? 'Correction' : 'Que répondez-vous ?') : 'Lipto parle'}</span>
      </div>
      {doc && (
        <div style={{ position: 'absolute', left: '3cqw', top: '6cqw', display: 'flex', alignItems: 'flex-start', gap: '1.6cqw', animation: 'aaDoc .7s cubic-bezier(.2,.9,.3,1.2) both' }}>
          {docs.map((x, i) => <div key={i} style={{ width: largeurDoc(x, question, docs.length) }}><DocumentMini d={x} /></div>)}
        </div>
      )}
      <div style={{ position: 'absolute', ...(doc && !question ? { right: '3cqw' } : { left: apresFronto ? '28.5cqw' : '4cqw' }), bottom: '3cqw', display: 'flex', alignItems: 'flex-end', gap: '1cqw', zIndex: 1 }}>
        <div style={{ animation: correction ? 'none' : 'aaEntree 1s cubic-bezier(.25,.8,.3,1) both' }}>
          <LiptoTaille pose={pose} correction={correction} petit={doc} mini={liptoMini} />
        </div>
        {bulle && (
          <div style={{ marginBottom: doc ? '9cqw' : '18cqw', background: '#fff', color: NAVY, borderRadius: '1.6cqw', padding: '1.3cqw 1.7cqw', maxWidth: bulleLargeur, boxShadow: '0 10px 30px rgba(0,0,0,0.25)', animation: `aaBulle .4s cubic-bezier(.2,.9,.3,1.3) ${correction ? 0.1 : 0.8}s both`, position: 'relative' }}>
            <div style={{ fontSize: '0.9cqw', letterSpacing: 2, textTransform: 'uppercase', color: '#7c5cff', fontWeight: 800 }}>Lipto · le client</div>
            <div style={{ fontSize: `${bulleTaille}cqw`, fontWeight: 700, lineHeight: 1.25, marginTop: 4 }}>{fr(`« ${bulle} »`)}</div>
            <div style={{ position: 'absolute', left: '2.4cqw', bottom: '-1cqw', borderLeft: '1cqw solid transparent', borderRight: '1cqw solid transparent', borderTop: '1.2cqw solid #fff' }} />
          </div>
        )}
      </div>
      {question && (
        <div className="aa-panneau" style={{ position: 'absolute', right: '3cqw', top: '6cqw', bottom: '3cqw', width: '31cqw', display: 'flex', flexDirection: 'column', gap: '0.9cqw', overflowY: 'auto' }}>
          <div style={{ flex: '1 0 0' }} />
          {v && (
            <div style={{ fontSize: '1.5cqw', fontWeight: 800, padding: '0.7cqw 1.1cqw', borderRadius: '0.9cqw', background: VERDICTS[v].fond, border: `1.5px solid ${VERDICTS[v].bord}`, animation: 'aaBulle .35s cubic-bezier(.2,.9,.3,1.3) both' }}>{VERDICTS[v].texte}</div>
          )}
          {diffuseur && !correction && fin && <ChronoDiffuseur c={c} fin={fin} />}
          <div style={{ fontSize: '1.9cqw', fontWeight: 800, lineHeight: 1.25, marginBottom: '0.6cqw' }}>{fr(c.question) || 'Question à écrire'}</div>
          <Reponses c={c} reponse={reponse} onReponse={onReponse} correction={correction} diffuseur={diffuseur} />
          {correction && c.explication && (
            <div style={{ fontSize: '1.1cqw', lineHeight: 1.45, opacity: 0.85, whiteSpace: 'pre-line', marginTop: '0.4cqw', background: 'rgba(3,17,42,0.5)', borderRadius: '0.8cqw', padding: '0.8cqw 1cqw' }}>
              {!diffuseur && <b style={{ color: OR }}>Écran formateur · </b>}{c.explication}
            </div>
          )}
          {!correction && diffuseur && <div style={{ fontSize: '1.3cqw', fontWeight: 700, color: OR, marginTop: '0.4cqw' }}>📱 Répondez sur votre téléphone</div>}
          {!correction && !diffuseur && <div style={{ fontSize: '1.1cqw', opacity: 0.6, marginTop: '0.4cqw' }}>⏱ {c.temps < 60 ? `${c.temps} s` : `${Math.floor(c.temps / 60)} min${c.temps % 60 ? ' 30' : ''}`} pour répondre</div>}
          <div style={{ flex: '1 0 0' }} />
        </div>
      )}
    </Ecran>
  )
}

// ── Réponses, selon le type de question ──
const carte = { padding: '1cqw 1.3cqw', borderRadius: '1cqw', background: 'rgba(255,255,255,0.1)', border: '1.5px solid rgba(255,255,255,0.18)' }
const surtitre = couleur => ({ fontSize: '1cqw', letterSpacing: 2, textTransform: 'uppercase', color: couleur, fontWeight: 800 })

function Option({ i, lettre, texte, choisie, juste, correction, onClick }) {
  const bon = correction && juste, rate = correction && choisie && !juste, eteint = correction && !juste && !choisie
  const bord = bon ? VERT : rate ? '#f87171' : choisie ? OR : 'rgba(255,255,255,0.18)'
  return (
    <button type="button" disabled={correction} onClick={onClick} className={correction ? '' : 'aa-option'}
      style={{ display: 'flex', alignItems: 'center', gap: '1cqw', padding: '0.9cqw 1.1cqw', borderRadius: '1cqw', background: bon ? 'rgba(74,222,128,0.22)' : rate ? 'rgba(248,113,113,0.2)' : choisie ? 'rgba(201,162,39,0.22)' : 'rgba(255,255,255,0.1)', border: `1.5px solid ${bord}`, opacity: eteint ? 0.4 : 1, animation: `aaOption .4s ease ${correction ? 0 : 0.3 + i * 0.08}s both`, transition: 'opacity .3s, background .15s', color: '#fff', fontFamily: 'inherit', textAlign: 'left', cursor: correction ? 'default' : 'pointer', width: '100%' }}>
      <span style={{ width: '2.4cqw', height: '2.4cqw', borderRadius: '0.7cqw', background: bon ? VERT : rate ? '#f87171' : choisie ? OR : 'rgba(255,255,255,0.16)', color: bon || choisie ? NAVY : '#fff', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: '1.3cqw', flexShrink: 0 }}>{bon ? '✓' : rate ? '✗' : lettre}</span>
      <span style={{ fontSize: '1.45cqw', fontWeight: 600, lineHeight: 1.3, flex: 1 }}>{fr(texte) || '…'}</span>
      {correction && choisie && <span style={{ fontSize: '1cqw', fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', opacity: 0.85 }}>Ton choix</span>}
    </button>
  )
}

function Reponses({ c, reponse, onReponse = () => {}, correction, diffuseur = false }) {
  // Diffuseur : les réponses à écrire se tapent sur le téléphone
  if (diffuseur && !correction && !['qcm', 'vraifaux', 'ordre'].includes(c.mode)) {
    return <div style={{ ...carte, fontSize: '1.5cqw', fontWeight: 700, textAlign: 'center', padding: '1.6cqw' }}>✍️ {c.mode === 'nombre' ? 'Tapez votre nombre' : 'Écrivez votre réponse'} sur votre téléphone</div>
  }
  if (c.mode === 'qcm') {
    // Plusieurs bonnes réponses : on peut en cocher plusieurs (un clic ajoute ou retire)
    const multiple = qcmMultiple(c), choix = choixQcm(reponse)
    const cliquer = i => onReponse({ choix: multiple ? (choix.includes(i) ? choix.filter(x => x !== i) : [...choix, i].sort()) : [i] })
    return (
      <>
        {multiple && !correction && <div style={{ fontSize: '1.1cqw', fontWeight: 700, color: OR, marginTop: '-0.3cqw' }}>☑ Plusieurs réponses possibles</div>}
        {c.options.map((o, i) => <Option key={i} i={i} lettre={LETTRES[i]} texte={o.texte} choisie={choix.includes(i)} juste={o.juste} correction={correction} onClick={() => !diffuseur && cliquer(i)} />)}
      </>
    )
  }
  if (c.mode === 'vraifaux') {
    const bonne = reglage(c, 'vraiFaux') ? 'vrai' : 'faux'
    return [['vrai', 'Vrai'], ['faux', 'Faux']].map(([v, l], i) => <Option key={v} i={i} lettre={v === 'vrai' ? '✓' : '✗'} texte={l} choisie={reponse?.choix === v} juste={bonne === v} correction={correction} onClick={() => !diffuseur && onReponse({ choix: v })} />)
  }
  if (c.mode === 'cases') return <ReponsesCases c={c} reponse={reponse} onReponse={onReponse} correction={correction} diffuseur={diffuseur} />
  if (c.mode === 'ordre') return <ReponsesOrdre c={c} reponse={reponse} onReponse={onReponse} correction={correction} diffuseur={diffuseur} />
  if (c.mode === 'nombre') {
    const unite = reglage(c, 'unite'), tol = nombreFr(reglage(c, 'tolerance'))
    return (
      <>
        {!correction ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '1cqw' }}>
            <input className="aa-texte" inputMode="decimal" value={reponse?.nombre ?? ''} onChange={e => onReponse({ nombre: e.target.value })} placeholder="Ta réponse" style={{ fontSize: '2.2cqw', fontWeight: 800, width: '18cqw' }} />
            {unite && <span style={{ fontSize: '2.2cqw', fontWeight: 800 }}>{unite}</span>}
          </div>
        ) : (
          <>
            {reponse?.nombre && <div style={carte}><div style={surtitre(OR)}>Ta réponse</div><div style={{ fontSize: '2cqw', fontWeight: 800, marginTop: 4 }}>{reponse.nombre} {unite}</div></div>}
            <div style={{ ...carte, background: 'rgba(74,222,128,0.18)', borderColor: VERT }}>
              <div style={surtitre(VERT)}>Réponse attendue</div>
              <div style={{ fontSize: '2cqw', fontWeight: 800, marginTop: 4 }}>{reglage(c, 'valeur') || '…'} {unite}{tol > 0 ? <span style={{ fontSize: '1.3cqw', opacity: 0.8 }}> (± {reglage(c, 'tolerance')} {unite})</span> : ''}</div>
            </div>
          </>
        )}
      </>
    )
  }
  // Réponse libre
  return (
    <>
      {!correction && <textarea value={reponse?.texte || ''} onChange={e => onReponse({ texte: e.target.value })} placeholder="Écris ta réponse ici…" rows={3} className="aa-texte" />}
      {correction && reponse?.texte?.trim() && (
        <div style={carte}><div style={surtitre(OR)}>Ta réponse</div><div style={{ fontSize: '1.5cqw', fontWeight: 600, marginTop: 4, lineHeight: 1.3, whiteSpace: 'pre-line' }}>{reponse.texte}</div></div>
      )}
      {correction && (
        <div style={{ ...carte, padding: '1.4cqw', background: 'rgba(74,222,128,0.18)', borderColor: VERT }}>
          <div style={surtitre(VERT)}>Réponse attendue</div>
          <div style={{ fontSize: '1.7cqw', fontWeight: 700, marginTop: 4, lineHeight: 1.3, whiteSpace: 'pre-line' }}>{fr(c.reponseAttendue) || '…'}</div>
        </div>
      )}
    </>
  )
}

function ReponsesCases({ c, reponse, onReponse, correction, diffuseur = false }) {
  // Diffuseur (correction) : seulement les éléments attendus
  if (diffuseur) {
    const attendus = reglage(c, 'attendus').filter(a => a.trim())
    return (
      <div style={{ ...carte, background: 'rgba(74,222,128,0.12)', borderColor: VERT }}>
        <div style={surtitre(VERT)}>Éléments attendus · {reglage(c, 'minimum')} suffisent</div>
        {attendus.map((a, i) => <div key={i} style={{ fontSize: '1.3cqw', fontWeight: 600, marginTop: '0.4cqw' }}>✓ {a.split('/')[0].trim()}</div>)}
      </div>
    )
  }
  const nb = reglage(c, 'nbCases')
  const cases = reponse?.cases || []
  const maj = (i, v) => { const x = [...cases]; x[i] = v; onReponse({ cases: x }) }
  const trouves = elementsTrouves(c, cases)
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: nb > 3 ? '1fr 1fr' : '1fr', gap: '0.7cqw' }}>
        {Array.from({ length: nb }).map((_, i) => {
          const texte = cases[i] || ''
          const ok = correction && texte.trim() && caseJuste(c, texte)
          return (
            <label key={i} style={{ display: 'flex', flexDirection: 'column', gap: '0.3cqw' }}>
              <span style={{ fontSize: '0.95cqw', fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', opacity: 0.75 }}>{titreCase(c, i)}</span>
              {correction
                ? <span style={{ ...carte, padding: '0.5cqw 0.8cqw', fontSize: '1.15cqw', fontWeight: 600, minHeight: '2.3cqw', borderColor: ok ? VERT : 'rgba(255,255,255,0.18)', background: ok ? 'rgba(74,222,128,0.18)' : 'rgba(255,255,255,0.08)' }}>{ok ? '✓ ' : ''}{texte || '—'}</span>
                : <input className="aa-texte" value={texte} onChange={e => maj(i, e.target.value)} style={{ fontSize: '1.25cqw', padding: '0.6cqw 0.9cqw' }} />}
            </label>
          )
        })}
      </div>
      {correction && trouves.length > 0 && (
        <div style={{ ...carte, background: 'rgba(74,222,128,0.12)', borderColor: VERT }}>
          <div style={surtitre(VERT)}>Éléments attendus · {trouves.filter(t => t.trouve).length} / {trouves.length} trouvés ({reglage(c, 'minimum')} suffisent)</div>
          <div style={{ display: 'grid', gridTemplateColumns: trouves.length > 3 ? '1fr 1fr' : '1fr', columnGap: '1cqw' }}>
            {trouves.map((t, i) => <div key={i} style={{ fontSize: '1.15cqw', fontWeight: 600, marginTop: '0.4cqw', opacity: t.trouve ? 1 : 0.65 }}>{t.trouve ? '✓' : '○'} {t.texte.split('/')[0].trim()}</div>)}
          </div>
        </div>
      )}
    </>
  )
}

function ReponsesOrdre({ c, reponse, onReponse, correction, diffuseur = false }) {
  const etapes = reglage(c, 'etapes')
  const ordre = reponse?.ordre || []
  if (correction) {
    return (
      <div style={{ ...carte, background: 'rgba(74,222,128,0.12)', borderColor: VERT }}>
        <div style={surtitre(VERT)}>Le bon ordre</div>
        {etapes.map((e, i) => {
          const ok = diffuseur || ordre[i] === i, moi = ordre.indexOf(i)
          return (
            <div key={i} style={{ display: 'flex', gap: '0.8cqw', alignItems: 'center', marginTop: '0.6cqw', fontSize: '1.3cqw', fontWeight: 600 }}>
              <span style={{ width: '2.2cqw', height: '2.2cqw', borderRadius: '50%', background: ok ? VERT : '#f87171', color: NAVY, display: 'grid', placeItems: 'center', fontWeight: 800, flexShrink: 0 }}>{i + 1}</span>
              <span style={{ flex: 1 }}>{fr(e)}</span>
              {!ok && moi >= 0 && <span style={{ fontSize: '1cqw', opacity: 0.75 }}>toi : n°{moi + 1}</span>}
            </div>
          )
        })}
      </div>
    )
  }
  const cliquer = idx => !diffuseur && onReponse({ ordre: ordre.includes(idx) ? ordre.filter(x => x !== idx) : [...ordre, idx] })
  return (
    <>
      <div style={{ fontSize: '1.1cqw', opacity: 0.75 }}>{diffuseur ? 'Remettez ces étapes dans l’ordre sur votre téléphone' : 'Clique sur les étapes dans le bon ordre : 1, 2, 3…'}</div>
      {melange(c).map((idx, k) => {
        const n = ordre.indexOf(idx)
        return (
          <button key={idx} type="button" onClick={() => cliquer(idx)} className="aa-option"
            style={{ display: 'flex', alignItems: 'center', gap: '1cqw', padding: '0.8cqw 1.1cqw', borderRadius: '1cqw', background: n >= 0 ? 'rgba(201,162,39,0.22)' : 'rgba(255,255,255,0.1)', border: `1.5px solid ${n >= 0 ? OR : 'rgba(255,255,255,0.18)'}`, color: '#fff', fontFamily: 'inherit', textAlign: 'left', cursor: 'pointer', width: '100%', animation: `aaOption .4s ease ${0.3 + k * 0.08}s both` }}>
            <span style={{ width: '2.4cqw', height: '2.4cqw', borderRadius: '50%', border: `2px ${n >= 0 ? 'solid' : 'dashed'} ${n >= 0 ? OR : 'rgba(255,255,255,0.5)'}`, background: n >= 0 ? OR : 'transparent', color: NAVY, display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: '1.3cqw', flexShrink: 0 }}>{n >= 0 ? n + 1 : ''}</span>
            <span style={{ fontSize: '1.4cqw', fontWeight: 600, lineHeight: 1.3 }}>{fr(etapes[idx]) || '…'}</span>
          </button>
        )
      })}
      {ordre.length > 0 && <button type="button" onClick={() => onReponse({ ordre: [] })} style={{ alignSelf: 'flex-start', background: 'none', border: 'none', color: '#fff', opacity: 0.7, textDecoration: 'underline', cursor: 'pointer', fontSize: '1.1cqw', fontFamily: 'inherit' }}>Recommencer la numérotation</button>}
    </>
  )
}

// La taille de Lipto suit la largeur du cadre
function LiptoTaille({ pose, correction, petit, mini }) {
  const [taille, setTaille] = useState(300)
  const ecran = useContext(LargeurCadre) === 'ecran'
  const apercu = useContext(LargeurCadre) === 'apercu'
  useEffect(() => {
    const maj = () => {
      const w = apercu ? 1180 : ecran ? Math.min(window.innerWidth, window.innerHeight * 16 / 9) : Math.min(1180, window.innerWidth * 0.94, (window.innerHeight - 150) * 16 / 9)
      setTaille(Math.round(w * (mini ? 0.14 : petit ? 0.2 : 0.29)))
    }
    maj(); window.addEventListener('resize', maj)
    return () => window.removeEventListener('resize', maj)
  }, [petit, mini, ecran, apercu])
  return <Lipto key={pose + correction} pose={pose} anim={correction ? 'rebond' : 'reflexion'} taille={taille} t={THEMES_TEL.clair} />
}

function Examen({ duree = 4 }) {
  const [fini, setFini] = useState(false)
  useEffect(() => { const t = setTimeout(() => setFini(true), duree * 1000); return () => clearTimeout(t) }, [duree])
  return (
    <Ecran fond={SALLE}>
      <Centre>
        {!fini ? (
          <>
            <div style={{ fontSize: '3cqw' }}>👁️</div>
            <div style={{ fontSize: '2.6cqw', fontWeight: 800, marginTop: '1cqw' }}>Examen de vue en cours…</div>
            <div style={{ width: '30cqw', height: '0.6cqw', background: 'rgba(255,255,255,0.2)', borderRadius: 99, marginTop: '1.6cqw', overflow: 'hidden' }}>
              <div style={{ height: '100%', background: OR, animation: `aaBarre ${duree}s linear both` }} />
            </div>
          </>
        ) : (
          <>
            <Lipto pose="pouce" anim="rebond" taille={200} t={THEMES_TEL.clair} />
            <div style={{ fontSize: '2.4cqw', fontWeight: 800, marginTop: '1cqw' }}>Examen terminé ✓</div>
          </>
        )}
      </Centre>
    </Ecran>
  )
}

function ChoixScenario({ departs, onChoix }) {
  return (
    <Ecran fond="/assets/magasins/magasin-comptoir.webp">
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(3,17,42,0.7)' }} />
      <div style={{ position: 'absolute', inset: '6cqw 7cqw', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        <div style={{ fontSize: '1.2cqw', letterSpacing: 4, textTransform: 'uppercase', color: OR, fontWeight: 800 }}>Écran formateur</div>
        <div style={{ fontSize: '3cqw', fontWeight: 800, margin: '0.5cqw 0 2cqw' }}>Choisis un scénario</div>
        {departs.length === 0 && <div style={{ fontSize: '1.6cqw', opacity: 0.8 }}>Ce projet n’a pas encore de départ 🚩.</div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.4cqw' }}>
          {departs.map((d, i) => (
            <button key={d.id} onClick={() => onChoix(d)} className="aa-replique">
              <span style={{ fontSize: '1.1cqw', letterSpacing: 2, textTransform: 'uppercase', color: OR, fontWeight: 800 }}>Scénario {i + 1}</span>
              <span style={{ fontSize: '1.8cqw', fontWeight: 700, lineHeight: 1.3 }}>{d.nom}</span>
            </button>
          ))}
        </div>
      </div>
    </Ecran>
  )
}

// Largeur d'un document sur le diffuseur (en % de la largeur de l'écran)
function largeurDoc(d, question, nb) {
  if (d.genre === 'backend') return nb > 1 ? '36cqw' : question ? '58cqw' : '62cqw'
  if (d.genre === 'fronto') return nb > 1 ? '20cqw' : '24cqw'
  return nb > 1 ? '26cqw' : question ? '34cqw' : '36cqw'
}
function DocumentMini({ d }) {
  if (d.genre === 'ticket') return <TicketMini d={d} />
  if (d.genre === 'backend') return <BackendMini d={d} />
  if (d.genre === 'fronto') return <FrontoMini d={d} />
  return <OrdoMini d={d} />
}

function OrdoMini({ d }) {
  // 23/12 (test avec Thomas et Valentine) : rien ne passe à la ligne, et les
  // parenthèses du cylindre / le « ° » de l'axe ne sont jamais doublés si la
  // valeur saisie les contient déjà (« ((+0,50)) », « 175°° »).
  const cel = { padding: '0.7cqw 0.35cqw', fontSize: '1.3cqw', fontWeight: 600, textAlign: 'center', borderBottom: '1px solid #e5e7eb', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }
  const cyl = x => { const t = String(x || '').replace(/[()]/g, '').trim(); return t ? `(${t})` : '' }
  const axe = x => { const t = String(x || '').replace(/°/g, '').trim(); return t ? `${t}°` : '' }
  return (
    <div style={{ background: '#fff', color: '#0f172a', borderRadius: 6, padding: '2cqw 2cqw', boxShadow: '0 20px 50px rgba(0,0,0,0.35)', transform: 'rotate(-1.5deg)', fontFamily: 'Georgia, serif' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
        <div><div style={{ fontSize: '1.4cqw', fontWeight: 700 }}>Cabinet d’ophtalmologie</div><div style={{ fontSize: '0.9cqw', color: '#64748b' }}>Document fictif de formation</div></div>
        <div style={{ fontSize: '1.05cqw', color: '#334155' }}>{d.date ? `Le ${d.date}` : ''}</div>
      </div>
      <div style={{ marginTop: '1.4cqw', fontSize: '1.2cqw' }}>Patient : <b style={{ letterSpacing: 2 }}>{d.patient}</b></div>
      <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '1cqw', fontFamily: 'inherit' }}>
        <thead><tr>{['', 'Sphère', 'Cylindre', 'Axe', 'Add.'].map(h => <th key={h} style={{ ...cel, fontSize: '0.85cqw', color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.5 }}>{h}</th>)}</tr></thead>
        <tbody>
          {[['Droit (OD)', d.od], ['Gauche (OG)', d.og]].map(([o, v]) => (
            <tr key={o}><td style={{ ...cel, fontWeight: 800, color: '#0089ba', whiteSpace: 'nowrap', fontSize: '1.1cqw', textAlign: 'left' }}>{o}</td><td style={cel}>{v.sph}</td><td style={cel}>{cyl(v.cyl)}</td><td style={cel}>{axe(v.axe)}</td><td style={cel}>{v.add}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function TicketMini({ d }) {
  const ligne = (g, m, dr) => <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: '1cqw' }}><span>{g}</span><span>{m}</span><span style={{ textAlign: 'right' }}>{dr}</span></div>
  return (
    <div style={{ fontFamily: '"Courier New", monospace', letterSpacing: 1.5, maxWidth: '24cqw', color: '#1f2937', fontSize: '1.3cqw', fontWeight: 600, lineHeight: 1.35, background: 'linear-gradient(180deg, #fff, #f4f6f8)', padding: '2cqw 1.6cqw', borderRadius: '4px 4px 10px 10px', boxShadow: '0 20px 50px rgba(0,0,0,0.35)', transform: 'rotate(1.5deg)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>NAME: {d.nom}</span><span>M/F</span></div>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>{d.date}</span><span>{d.heure}</span></div>
      <div style={{ textAlign: 'right' }}>WD={d.wd}</div>
      <div style={{ marginTop: '1.2cqw' }}>-- FAR --</div>
      {/* Thomas (11/12) : œil droit et œil gauche indiqués sur le ticket */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: '1cqw', fontSize: '0.95cqw', letterSpacing: 0.5, color: '#0089ba', fontWeight: 800 }}><span>Droit (OD)</span><span /><span style={{ textAlign: 'right' }}>Gauche (OG)</span></div>
      {ligne(d.od.sph, 'SPH', d.og.sph)}{ligne(d.od.cyl, 'CYL', d.og.cyl)}{ligne(d.od.axe, 'AXS', d.og.axe)}
      {(d.od.add || d.og.add) && ligne(d.od.add, 'ADD', d.og.add)}
      <div style={{ textAlign: 'center', marginTop: '0.6cqw' }}>PD {PD_LIPTO}</div>
      {d.npd && <div style={{ textAlign: 'center' }}>NPD {d.npd}</div>}
      <div style={{ textAlign: 'center', marginTop: '1.2cqw' }}>{d.magasin?.[0]}</div>
      <div style={{ textAlign: 'center' }}>{d.magasin?.[1]}</div>
    </div>
  )
}

const styleBouton = { border: '1px solid rgba(255,255,255,0.25)', background: 'transparent', color: '#fff', borderRadius: 10, padding: '10px 18px', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }
function Bouton({ plein, desactive, onClick, children }) {
  return <button disabled={desactive} onClick={onClick} style={{ ...styleBouton, ...(plein ? { background: '#fff', color: NAVY, border: '1px solid #fff' } : {}), opacity: desactive ? 0.35 : 1, cursor: desactive ? 'default' : 'pointer' }}>{children}</button>
}

const CSS = `
.ap-grille { flex: none; display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: 24px; padding: 24px; align-items: start; }
.ap-grille > div:last-child { max-height: 100%; }
@media (max-width: 900px) { .ap-grille { grid-template-columns: 1fr; overflow-y: auto; } }
.ap-surtitre { font-size: 11px; font-weight: 800; letter-spacing: 2px; text-transform: uppercase; color: #6b7280; }
.ap-liste { border: 1px solid #eef0f6; border-radius: 12px; padding: 4px; }
.ap-choix { text-align: left; padding: 14px 16px; border-radius: 12px; border: 1px solid #e5e7eb; background: #fff; color: #14161a; font-family: inherit; font-size: 16px; font-weight: 700; line-height: 1.4; cursor: pointer; transition: border-color .15s, box-shadow .15s; }
.ap-choix:hover { border-color: #00abe9; box-shadow: 0 4px 14px rgba(0,171,233,0.15); }
.aa-cadre { position: relative; width: min(1180px, 94vw, calc((100vh - 150px) * 16 / 9)); aspect-ratio: 16 / 9; border-radius: 14px; overflow: hidden; background: ${NAVY}; box-shadow: 0 30px 80px rgba(0,0,0,0.5); container-type: inline-size; }
.aa-cadre-tv { width: min(100vw, 100vh * 16 / 9); border-radius: 0; box-shadow: none; }
.aa-valider { position: relative; }
.aa-valider summary { cursor: pointer; list-style: none; background: ${OR}; color: ${NAVY}; font-weight: 800; border-radius: 10px; padding: 9px 14px; }
.aa-valider-liste { position: absolute; right: 0; bottom: calc(100% + 8px); width: 420px; max-height: 50vh; overflow-y: auto; background: #fff; color: ${NAVY}; border-radius: 14px; padding: 8px; box-shadow: 0 20px 50px rgba(0,0,0,0.4); }
.aa-valider-ligne { display: flex; align-items: center; gap: 8px; padding: 8px; border-bottom: 1px solid #eef0f6; font-size: 13px; }
.aa-resume { display: flex; align-items: center; gap: 10px; border: none; border-radius: 10px; padding: 9px 14px; background: rgba(255,255,255,0.12); color: #fff; font-family: inherit; font-size: 14px; cursor: pointer; white-space: nowrap; }
.aa-resume-or { background: ${OR}; color: ${NAVY}; }
.aa-a-valider { background: #fff8e1; border-radius: 10px; }
.aa-bonne { background: #f0fdf4; border: 1px solid #86efac; border-radius: 10px; padding: 9px 11px; margin-bottom: 6px; }
.aa-chrono-alerte { animation: aaClignote 1s ease-in-out infinite; }
@keyframes aaClignote { 50% { opacity: 0.45; } }
.aa-badge { font-size: 11px; font-weight: 800; border-radius: 20px; padding: 2px 8px; }
.aa-badge-juste { background: #dcfce7; color: #15803d; }
.aa-badge-faux { background: #fee2e2; color: #b91c1c; }
.aa-badge-a-valider { background: #fdf0c4; color: #8a6d0b; }
.aa-oui { background: #f0fdf4; color: #15803d; } .aa-oui.on { background: #16a34a; color: #fff; }
.aa-non { background: #fef2f2; color: #b91c1c; } .aa-non.on { background: #dc2626; color: #fff; }
.aa-mini { border: none; border-radius: 8px; width: 34px; height: 34px; font-size: 16px; font-weight: 800; cursor: pointer; flex-shrink: 0; }
.aa-nom { border-radius: 20px; padding: 4px 10px; font-weight: 700; white-space: nowrap; }
.aa-replique { display: flex; flex-direction: column; gap: 0.6cqw; text-align: left; padding: 1.6cqw 1.8cqw; border-radius: 1.2cqw; border: 1.5px solid rgba(255,255,255,0.2); background: rgba(255,255,255,0.08); color: #fff; cursor: pointer; font-family: inherit; transition: background .15s, border-color .15s, transform .15s; }
.aa-option:hover { background: rgba(255,255,255,0.18) !important; }
.aa-texte { width: 100%; resize: none; border-radius: 1cqw; border: 1.5px solid rgba(255,255,255,0.3); background: rgba(255,255,255,0.95); color: ${NAVY}; font-family: inherit; font-size: 1.5cqw; font-weight: 600; line-height: 1.35; padding: 1cqw 1.2cqw; }
.aa-texte:focus { outline: none; border-color: ${OR}; box-shadow: 0 0 0 3px rgba(201,162,39,0.35); }
.aa-replique:hover { background: rgba(255,255,255,0.16); border-color: ${OR}; transform: translateY(-2px); }
@keyframes aaFondu { from { opacity: 0; } to { opacity: 1; } }
@keyframes aaEntree { 0% { transform: translateX(-60cqw); } 60% { transform: translateX(1cqw); } 80% { transform: translateY(-1cqw); } 100% { transform: none; } }
@keyframes aaBulle { from { opacity: 0; transform: scale(.85) translateY(10px); } to { opacity: 1; transform: none; } }
@keyframes aaOption { from { opacity: 0; transform: translateX(14px); } }
@keyframes aaDoc { from { opacity: 0; transform: translateY(-20cqw) rotate(-10deg); } to { opacity: 1; transform: none; } }
@keyframes aaBarre { from { width: 0; } to { width: 100%; } }
@media (prefers-reduced-motion: reduce) { [style*="aaEntree"] { animation: none !important; } }
`
