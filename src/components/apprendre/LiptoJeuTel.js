'use client'
// Apprendre avec Lipto (03/12) — le téléphone du collaborateur pendant un jeu
// Lipto diffusé en formation. Il suit l'écran du formateur (état partagé
// lipto_jeu, cf. AtelierApercu) : il répond aux questions, puis voit sa
// correction. Dans les deux modes, la réponse va dans quiz_answers (module
// « lipto-<simulation> », une ligne par question) pour que le formateur voie
// qui a répondu ; en mode libre, elles sont effacées quand le jeu se ferme.
import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { sbSelect, getParticipantSessionCode, envoyerReponseJeu } from '@/lib/supabase'
import { useThemeTel } from '@/lib/themeTelephone'
import Lipto from '@/components/lipto/Lipto'
import { LIPTO_REACTIONS } from '@/lib/lipto'
import { reglage, qcmMultiple } from '@/lib/atelierSimulation'
import { verdict, aRepondu, melange, choixQcm, fr, lireReponse, bonneReponse, titreCase, tempsQuestion, useChrono, formatChrono, totalQuestions } from '@/components/atelier/AtelierApercu'

const LETTRES = 'ABCDEF'
const COULEURS = ['#ef4444', '#3b82f6', '#f59e0b', '#22c55e', '#a855f7', '#14b8a6']

export default function LiptoJeuTel({ jeu, pName, moduleId }) {
  const t = useThemeTel()
  const v = jeu?.vue || { g: 'attente' }
  const question = v.g === 'scene' && v.c?.type === 'question'
  let contenu
  if (question) contenu = <Question key={`${jeu.partie}-${v.q}`} t={t} jeu={jeu} c={v.c} q={v.q} fin={v.fin} correction={v.correction} pName={pName} moduleId={moduleId} />
  else if (v.g === 'fin') contenu = <Fin t={t} jeu={jeu} pName={pName} moduleId={moduleId} />
  else contenu = <Regarde t={t} jeu={jeu} v={v} />
  return (
    <div style={{ minHeight: '100dvh', background: t.fond, color: t.texte, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'max(16px, env(safe-area-inset-top)) 22px 0' }}>
        <Image src="/assets/logo-lpt-blanc.png" alt="LPT" width={80} height={22} style={{ objectFit: 'contain', height: 22, width: 'auto', filter: t.mode === 'clair' ? 'invert(1)' : 'none' }} />
        <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, color: t.accent }}>{jeu?.mode === 'score' ? '🏆 MODE SCORE' : jeu?.mode === 'libre' ? '🎮 MODE LIBRE' : ''}</span>
      </div>
      <style>{'@keyframes ljClignote { 50% { opacity: 0.4; } } .lj-alerte { animation: ljClignote 1s ease-in-out infinite; }'}</style>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '18px 22px max(28px, env(safe-area-inset-bottom))' }}>
        {contenu}
      </div>
    </div>
  )
}

const Surtitre = ({ t, children }) => <div style={{ fontSize: 11, letterSpacing: 3, textTransform: 'uppercase', color: t.accent, fontWeight: 800 }}>{children}</div>

function Attente({ t, children }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 24 }}>
      <div style={{ width: 8, height: 8, borderRadius: '50%', background: t.accent, animation: 'waitDot 1.4s ease-in-out infinite' }} />
      <span style={{ fontSize: 14, color: t.doux }}>{children}</span>
    </div>
  )
}

// Tout ce qui n'est pas une question : on regarde le diffuseur
function Regarde({ t, jeu, v }) {
  const texte = v.g === 'scene' && v.c?.bulle ? fr(`« ${v.c.bulle} »`)
    : v.g === 'examen' ? 'Lipto passe son examen de vue 👁️'
      : v.g === 'choix' ? 'Lipto réfléchit…'
        : v.g === 'manque' ? 'La suite arrive…'
          : jeu?.titre || 'La simulation va commencer'
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
      {/* Lipto s'anime comme dans les quiz (23/12, Kevin) */}
      <div style={{ marginBottom: 16 }}>
        <Lipto key={jeu?.cle} pose={v.g === 'choix' ? 'reflexion' : 'bienvenue'} anim={v.g === 'choix' ? 'reflexion' : 'apparition'} taille={120} t={t} />
      </div>
      <Surtitre t={t}>{v.g === 'scene' ? 'Lipto · le client' : 'Apprendre avec Lipto'}</Surtitre>
      <div style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.3, marginTop: 12, maxWidth: 340 }}>{texte}</div>
      <p style={{ fontSize: 15, color: t.doux, marginTop: 12 }}>Regardez l’écran de diffusion</p>
      <Attente t={t}>La question arrive sur ton téléphone</Attente>
    </div>
  )
}

// Ma réponse déjà enregistrée pour cette question
function useMaReponse({ jeu, q, pName, moduleId, suivre }) {
  const [etat, setEtat] = useState({ chargee: false, rep: null, verdict: null, juste: null, formateur: false })
  useEffect(() => {
    let vivant = true
    const lire = async () => {
      const lignes = await sbSelect('quiz_answers', `session_code=eq.${encodeURIComponent(getParticipantSessionCode())}&module_id=eq.${encodeURIComponent(moduleId)}&question_idx=eq.${q}&collaborateur=eq.${encodeURIComponent((pName || '').trim())}&select=is_correct,answer`).catch(() => null)
      if (!vivant || !lignes) return
      const l = lignes[0]
      const a = l ? lireReponse(l) : {}
      setEtat({ chargee: true, rep: a.rep || null, verdict: l ? (a.verdict || (l.is_correct ? 'juste' : 'faux')) : null, juste: l ? !!l.is_correct : null, formateur: !!a.formateur })
    }
    lire()
    // Correction : le formateur peut encore valider une réponse rédigée
    const timer = suivre ? setInterval(lire, 3000) : null
    return () => { vivant = false; if (timer) clearInterval(timer) }
  }, [jeu.partie, q, pName, moduleId, suivre])
  return [etat, setEtat]
}

function Question({ t, jeu, c, q, fin, correction, pName, moduleId }) {
  const [mien, setMien] = useMaReponse({ jeu, q, pName, moduleId, suivre: correction })
  const [rep, setRep] = useState(null)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState(false) // false, ou le code de l'échec
  const temps = tempsQuestion(c)
  const restant = useChrono(fin, temps)
  const ecoule = restant === 0

  // force : envoi automatique à la fin du chrono, même si la réponse est
  // incomplète (QCM à moitié coché, ordre pas fini…) : elle compte fausse
  const envoyer = async (r, force = false) => {
    if (envoi) return
    if (!aRepondu(c, r) && !(force && aDebute(r))) return
    const v = verdict(c, r) || 'faux'
    setEnvoi(true); setErreur(false)
    const salle = getParticipantSessionCode(), nom = (pName || '').trim()
    const res = !salle || !nom || !moduleId
      ? { ok: false, code: 'salle' }
      : await envoyerReponseJeu({
        session_code: salle, module_id: moduleId, question_idx: q, collaborateur: nom,
        // answer_idx est un nombre en base : « vrai » / « faux » le faisaient
        // refuser (code 400, 23/12) — vrai = 0, faux = 1
        answer_idx: Number.isInteger(choixQcm(r)[0]) ? choixQcm(r)[0] : c.mode === 'vraifaux' ? (r?.choix === 'vrai' ? 0 : 1) : -1, is_correct: v === 'juste', answer: JSON.stringify({ rep: r, verdict: v }),
      }).catch(() => ({ ok: false, code: 0 }))
    if (!res.ok) { setErreur(res.code); setEnvoi(false); return }
    setMien({ chargee: true, rep: r, verdict: v, juste: v === 'juste' })
    setEnvoi(false)
  }

  const entete = (
    <>
      {c.bulle && <div style={{ fontSize: 14, color: t.doux, lineHeight: 1.45, marginBottom: 10 }}>Lipto : {fr(`« ${c.bulle} »`)}</div>}
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <div style={{ flex: 1, minWidth: 0, fontSize: 21, fontWeight: 800, lineHeight: 1.3 }}>{fr(c.question)}</div>
        {!correction && <Lipto key={q} {...LIPTO_REACTIONS.question} taille={72} t={t} />}
      </div>
    </>
  )

  // Fin du chrono : ce qui est saisi part tout seul
  const repRef = useRef(rep); repRef.current = rep
  const envoyerRef = useRef(envoyer); envoyerRef.current = envoyer
  useEffect(() => {
    if (ecoule && !correction && mien.chargee && !mien.verdict) envoyerRef.current(repRef.current, true)
  }, [ecoule, correction, mien.chargee, mien.verdict])

  if (correction) return <Correction t={t} jeu={jeu} c={c} mien={mien} entete={entete} />
  if (!mien.chargee) return <Attente t={t}>Chargement…</Attente>
  if (!mien.verdict && ecoule && !envoi && !aDebute(rep)) {
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
        <Lipto {...LIPTO_REACTIONS.faux} message="Le temps file vite ! Regarde la correction à l’écran." taille={130} t={t} />
        <div style={{ fontSize: 22, fontWeight: 800, marginTop: 10 }}>⏱ Temps écoulé</div>
        <p style={{ fontSize: 15, color: t.doux, marginTop: 8 }}>Pas de réponse pour cette question.</p>
        <Attente t={t}>Regardez l’écran, la correction arrive</Attente>
      </div>
    )
  }
  if (mien.verdict) {
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
        <Lipto {...LIPTO_REACTIONS.attente} taille={110} t={t} />
        <div style={{ fontSize: 22, fontWeight: 800, marginTop: 10 }}>✍️ Réponse envoyée</div>
        <p style={{ fontSize: 15, color: t.doux, marginTop: 8 }}>Regardez l’écran : la correction arrive.</p>
        <Attente t={t}>En attente du formateur</Attente>
      </div>
    )
  }
  return (
    <>
      <ChronoTel t={t} restant={restant} temps={temps} />
      <Surtitre t={t}>Question</Surtitre>
      <div style={{ marginTop: 8 }}>{entete}</div>
      {erreur !== false && (
        <div style={{ border: `1px solid ${t.rouge}`, color: t.rouge, borderRadius: 12, padding: '10px 14px', marginTop: 12, fontSize: 14, textAlign: 'center' }}>
          Envoi impossible. Réessaie ou préviens le formateur.
          <div style={{ fontSize: 11, opacity: 0.75, marginTop: 4 }}>{erreur === 0 ? 'Connexion internet coupée' : erreur === 'salle' ? 'Téléphone déconnecté de la salle : rescanne le QR code' : `Code ${erreur}`}</div>
        </div>
      )}
      <div style={{ marginTop: 14 }}>
        <Saisie t={t} c={c} rep={rep} setRep={setRep} envoyer={envoyer} envoi={envoi} />
      </div>
    </>
  )
}

// La saisie, selon le type de question
function Saisie({ t, c, rep, setRep, envoyer, envoi }) {
  const bouton = (
    <button onClick={() => envoyer(rep)} disabled={envoi || !aRepondu(c, rep)} style={{
      width: '100%', padding: 16, borderRadius: 12, border: 'none', marginTop: 16, fontSize: 16, fontWeight: 800, fontFamily: 'inherit',
      background: !envoi && aRepondu(c, rep) ? t.bouton : t.boutonOff, color: !envoi && aRepondu(c, rep) ? t.boutonTexte : t.boutonOffTexte, cursor: 'pointer',
    }}>{envoi ? 'Envoi…' : 'Envoyer ma réponse'}</button>
  )
  const champ = { width: '100%', padding: '14px 16px', borderRadius: 12, border: `1px solid ${t.champBord}`, background: t.champ, color: t.texte, fontSize: 16, fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box' }

  if (c.mode === 'qcm') {
    const multiple = qcmMultiple(c), choix = choixQcm(rep)
    return (
      <>
        {multiple && <div style={{ fontSize: 13, fontWeight: 700, color: t.accent, marginBottom: 4 }}>☑ Plusieurs réponses possibles</div>}
        {c.options.map((o, i) => (
          <Option key={i} t={t} lettre={LETTRES[i]} couleur={COULEURS[i]} texte={o.texte} choisie={choix.includes(i)}
            onClick={() => {
              const r = { choix: multiple ? (choix.includes(i) ? choix.filter(x => x !== i) : [...choix, i].sort()) : [i] }
              setRep(r); if (!multiple) envoyer(r)
            }} />
        ))}
        {multiple && bouton}
      </>
    )
  }
  if (c.mode === 'vraifaux') {
    return [['vrai', 'Vrai'], ['faux', 'Faux']].map(([v, l], i) => (
      <Option key={v} t={t} lettre={v === 'vrai' ? '✓' : '✗'} couleur={i ? '#ef4444' : '#22c55e'} texte={l} choisie={rep?.choix === v} onClick={() => { const r = { choix: v }; setRep(r); envoyer(r) }} />
    ))
  }
  if (c.mode === 'nombre') {
    const unite = reglage(c, 'unite')
    return (
      <>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <input inputMode="decimal" value={rep?.nombre ?? ''} onChange={e => setRep({ nombre: e.target.value })} placeholder="Ta réponse" style={{ ...champ, fontSize: 22, fontWeight: 800 }} />
          {unite && <span style={{ fontSize: 22, fontWeight: 800 }}>{unite}</span>}
        </div>
        {bouton}
      </>
    )
  }
  if (c.mode === 'cases') {
    const nb = reglage(c, 'nbCases'), cases = rep?.cases || []
    return (
      <>
        {Array.from({ length: nb }).map((_, i) => (
          <label key={i} style={{ display: 'block', marginTop: i ? 10 : 0 }}>
            <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', color: t.doux }}>{titreCase(c, i)}</span>
            <input value={cases[i] || ''} onChange={e => { const x = [...cases]; x[i] = e.target.value; setRep({ cases: x }) }} style={{ ...champ, marginTop: 4 }} />
          </label>
        ))}
        {bouton}
      </>
    )
  }
  if (c.mode === 'ordre') {
    const etapes = reglage(c, 'etapes'), ordre = rep?.ordre || []
    return (
      <>
        <div style={{ fontSize: 13, color: t.doux, marginBottom: 4 }}>Touche les étapes dans le bon ordre : 1, 2, 3…</div>
        {melange(c).map(idx => {
          const n = ordre.indexOf(idx)
          return <Option key={idx} t={t} lettre={n >= 0 ? String(n + 1) : ''} couleur={t.accent} texte={etapes[idx]} choisie={n >= 0}
            onClick={() => setRep({ ordre: n >= 0 ? ordre.filter(x => x !== idx) : [...ordre, idx] })} />
        })}
        {ordre.length > 0 && <button onClick={() => setRep({ ordre: [] })} style={{ background: 'none', border: 'none', color: t.doux, textDecoration: 'underline', marginTop: 10, fontFamily: 'inherit', fontSize: 14 }}>Recommencer la numérotation</button>}
        {bouton}
      </>
    )
  }
  return (
    <>
      <textarea value={rep?.texte || ''} onChange={e => setRep({ texte: e.target.value })} placeholder="Écris ta réponse ici…" rows={5} style={{ ...champ, resize: 'none', lineHeight: 1.4 }} />
      {bouton}
    </>
  )
}

function Option({ t, lettre, couleur, texte, choisie, onClick }) {
  return (
    <button onClick={onClick} style={{
      display: 'flex', alignItems: 'center', gap: 14, width: '100%', textAlign: 'left', fontFamily: 'inherit', cursor: 'pointer', color: t.texte,
      background: choisie ? `${couleur}22` : (t.mode === 'clair' ? t.carte : 'rgba(255,255,255,0.04)'),
      border: `1.5px solid ${choisie ? couleur : t.trait}`, borderRadius: 12, padding: '13px 14px', marginTop: 10, WebkitTapHighlightColor: 'transparent',
    }}>
      <span style={{ width: 34, height: 34, borderRadius: 8, flexShrink: 0, border: `2px solid ${couleur}`, background: choisie ? couleur : 'transparent', color: choisie ? '#fff' : couleur, display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 15 }}>{lettre}</span>
      <span style={{ fontSize: 16, fontWeight: choisie ? 700 : 500, lineHeight: 1.35 }}>{fr(texte) || '…'}</span>
    </button>
  )
}

// Le collaborateur a commencé à répondre (pour l'envoi à la fin du chrono)
function aDebute(r) {
  if (!r) return false
  if (Array.isArray(r.choix)) return r.choix.length > 0
  if (r.choix != null) return true
  if (r.cases) return r.cases.some(x => x?.trim())
  if (r.ordre) return r.ordre.length > 0
  return !!String(r.nombre ?? r.texte ?? '').trim()
}

// Chrono en haut de la question : rouge et clignotant dans les 30 dernières secondes
function ChronoTel({ t, restant, temps }) {
  const alerte = restant <= 30
  const couleur = alerte ? t.rouge : t.accent
  return (
    <div className={alerte && restant > 0 ? 'lj-alerte' : ''} style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14, padding: '9px 12px', borderRadius: 12, border: `1.5px solid ${couleur}`, background: alerte ? `${t.rouge}1f` : 'transparent' }}>
      <span style={{ fontSize: 20, fontWeight: 900, color: couleur, fontVariantNumeric: 'tabular-nums', minWidth: 70 }}>⏱ {formatChrono(restant)}</span>
      <div style={{ flex: 1, height: 6, borderRadius: 99, background: t.trait, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${(restant / temps) * 100}%`, background: couleur, transition: 'width .25s linear' }} />
      </div>
    </div>
  )
}

function Correction({ t, c, mien, entete }) {
  const v = mien.verdict === 'a-valider' && mien.juste === false ? 'a-valider' : mien.verdict
  const bandeau = !mien.chargee ? null
    : !v ? { icone: '⏱', texte: 'Pas de réponse', couleur: t.doux }
      : v === 'juste' ? { icone: '✓', texte: mien.formateur ? 'Le formateur a validé ta réponse' : 'Bonne réponse !', couleur: t.vert }
        : v === 'a-valider' ? { icone: '✍️', texte: 'Le formateur valide ta réponse…', couleur: t.accent }
          : { icone: '✗', texte: mien.formateur ? 'Le formateur n’a pas retenu ta réponse' : 'Ce n’est pas la bonne réponse', couleur: t.rouge }
  return (
    <>
      {mien.chargee && (
        <div style={{ alignSelf: 'center', marginBottom: 14 }}>
          {v === 'juste'
            ? <Lipto {...LIPTO_REACTIONS.juste} message={null} taille={130} t={t} />
            : v === 'a-valider'
              ? <Lipto {...LIPTO_REACTIONS.finEnAttente} message={null} taille={110} t={t} />
              : <Lipto {...LIPTO_REACTIONS.faux} message={null} taille={130} t={t} />}
        </div>
      )}
      {bandeau && (
        <div style={{ border: `2px solid ${bandeau.couleur}`, color: bandeau.couleur, borderRadius: 14, padding: '14px 16px', fontSize: 19, fontWeight: 800, textAlign: 'center' }}>
          {bandeau.icone} {bandeau.texte}
        </div>
      )}
      <div style={{ marginTop: 18 }}>{entete}</div>
      <div style={{ marginTop: 14, borderRadius: 12, padding: '12px 14px', background: `${t.vert}18`, border: `1px solid ${t.vert}` }}>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 2, textTransform: 'uppercase', color: t.vert }}>Bonne réponse</div>
        <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4, whiteSpace: 'pre-line', lineHeight: 1.4 }}>{fr(bonneReponse(c)) || '—'}</div>
      </div>
      {c.explication && <div style={{ fontSize: 14, color: t.doux, marginTop: 12, lineHeight: 1.5, whiteSpace: 'pre-line' }}>{c.explication}</div>}
      <Attente t={t}>Regardez l’écran, la suite arrive</Attente>
    </>
  )
}

// Fin : mon score (mode score) ou mon « Bac blanc » (mode libre, demande de
// Thomas du 07/12) : résultat indicatif, hors classement et hors note
function Fin({ t, jeu, pName, moduleId }) {
  const [score, setScore] = useState(null)
  useEffect(() => {
    let vivant = true
    // Noté sur toutes les questions de la partie, comme le classement de la TV
    const lire = () => sbSelect('quiz_answers', `session_code=eq.${encodeURIComponent(getParticipantSessionCode())}&module_id=eq.${encodeURIComponent(moduleId)}&question_idx=lt.100&select=collaborateur,question_idx,is_correct,answer`)
      .then(tout => {
        if (!vivant || !tout) return
        const moi = (pName || '').trim()
        const r = tout.filter(x => (x.collaborateur || '').trim() === moi)
        const total = Math.max(totalQuestions(tout), r.length)
        const aValider = r.filter(x => lireReponse(x).verdict === 'a-valider').length
        const bonnes = r.filter(x => x.is_correct).length
        setScore({ bonnes, total, aValider, mauvaises: total - bonnes - aValider })
      }).catch(() => {})
    lire()
    const timer = setInterval(lire, 4000)
    return () => { vivant = false; clearInterval(timer) }
  }, [jeu.mode, pName, moduleId])
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
      <Lipto pose="bravo" anim="celebration" confettis taille={140} t={t} />
      <div style={{ fontSize: 24, fontWeight: 800, marginTop: 8 }}>🏁 Fin de la simulation</div>
      {jeu.mode === 'score' && score && (
        <div style={{ marginTop: 18, border: `2px solid ${t.accent}`, borderRadius: 16, padding: '16px 28px' }}>
          <Surtitre t={t}>🏆 Mon score</Surtitre>
          <div style={{ fontSize: 40, fontWeight: 900, marginTop: 4 }}>{score.bonnes} / {score.total}</div>
          <div style={{ fontSize: 14, color: t.doux }}>bonne{score.bonnes > 1 ? 's' : ''} réponse{score.bonnes > 1 ? 's' : ''}</div>
        </div>
      )}
      {jeu.mode !== 'score' && score && score.total > 0 && (
        <div style={{ marginTop: 18, border: `2px solid ${t.trait}`, borderRadius: 16, padding: '16px 24px', minWidth: 240 }}>
          <Surtitre t={t}>📝 Mon bac blanc</Surtitre>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 22, marginTop: 8 }}>
            <div><div style={{ fontSize: 34, fontWeight: 900, color: t.vert }}>{score.bonnes}</div><div style={{ fontSize: 13, color: t.doux }}>bonne{score.bonnes > 1 ? 's' : ''}</div></div>
            <div><div style={{ fontSize: 34, fontWeight: 900, color: t.rouge }}>{score.mauvaises}</div><div style={{ fontSize: 13, color: t.doux }}>à revoir</div></div>
          </div>
          <div style={{ fontSize: 14, color: t.doux, marginTop: 6 }}>sur {score.total} question{score.total > 1 ? 's' : ''}{score.aValider ? ` · ${score.aValider} en attente du formateur` : ''}</div>
        </div>
      )}
      <p style={{ fontSize: 15, color: t.doux, marginTop: 16, maxWidth: 320 }}>{jeu.mode === 'score' ? 'Le classement est sur l’écran de diffusion.' : 'Mode libre : résultat juste pour toi, il ne compte ni dans le classement ni dans ta note.'}</p>
    </div>
  )
}
