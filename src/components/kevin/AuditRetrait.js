'use client'
// Test connaissance retrait (10/12), ouvert depuis la page Applications de
// Kevin : il fait passer la trame d'audit retrait à chaque collaborateur de
// l'équipe de Châtelet (question à poser, ce qu'on attend, note Acquis / À
// consolider / Non acquis, commentaire), puis lit le bilan et l'historique.
// Tout est rangé dans une seule ligne trainer_state (AUDIT_RETRAIT_CLE),
// enregistrée au fil de la saisie.
import { useEffect, useMemo, useRef, useState } from 'react'
import { sbSelect, mutateRoomState } from '@/lib/supabase'
import { AUDIT_RETRAIT_CLE, AUDIT_RETRAIT_MAGASIN, BLOCS, NIVEAUX, TOUS_LES_POINTS, scoreTest } from '@/lib/auditRetraitData'

const COULEURS = ['#5e5ce6', '#ff9f0a', '#30b0c7', '#34c759', '#ff375f', '#af52de', '#0a84ff']
const nouvelId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
// Kevin et Mateo partagent l'équipe (11/12) : chaque test garde le nom de qui l'a fait passer
const prenomAuteur = (nom) => (nom || 'Kevin').trim().split(/\s+/)[0]
const dateCourte = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
const couleurScore = (pc) => pc == null ? '#c7c7cc' : pc >= 80 ? '#34c759' : pc >= 50 ? '#ff9f0a' : '#ff3b30'

function lireEtat(row) {
  let s = row?.state ?? {}
  if (typeof s === 'string') { try { s = JSON.parse(s) } catch { s = {} } }
  return { equipe: Array.isArray(s.equipe) ? s.equipe : [], tests: s.tests && typeof s.tests === 'object' ? s.tests : {} }
}

function Anneau({ pc, taille = 56, epais = 6 }) {
  const r = (taille - epais) / 2, c = 2 * Math.PI * r
  return (
    <svg width={taille} height={taille} className="ar-anneau" aria-label={pc == null ? 'Pas encore noté' : `${pc} %`}>
      <circle cx={taille / 2} cy={taille / 2} r={r} fill="none" stroke="#e5e5ea" strokeWidth={epais} />
      {pc != null && <circle cx={taille / 2} cy={taille / 2} r={r} fill="none" stroke={couleurScore(pc)} strokeWidth={epais} strokeLinecap="round"
        strokeDasharray={`${c * pc / 100} ${c}`} transform={`rotate(-90 ${taille / 2} ${taille / 2})`} style={{ transition: 'stroke-dasharray .6s' }} />}
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" fontSize={taille * .27} fontWeight="700" fill="#1d1d1f">{pc == null ? '–' : pc}</text>
    </svg>
  )
}

export default function AuditRetrait({ onRetour, auteur, retourLibelle = 'Applications' }) {
  const [etat, setEtat] = useState(null)
  const [erreur, setErreur] = useState(false)
  const [enCours, setEnCours] = useState(null) // id du test ouvert
  const [enreg, setEnreg] = useState('ok') // ok | en-cours | erreur

  useEffect(() => {
    sbSelect('trainer_state', `trainer=eq.${encodeURIComponent(AUDIT_RETRAIT_CLE)}`)
      .then(rows => setEtat(lireEtat(rows?.[0])))
      .catch(() => setErreur(true))
  }, [])

  // Écriture : relit la ligne, applique le changement, réécrit (sans écraser
  // une autre modification faite entre-temps sur un autre test)
  const ecrire = async (changer) => {
    setEnreg('en-cours')
    try {
      const row = await mutateRoomState(AUDIT_RETRAIT_CLE, s => changer(lireEtat({ state: s })))
      if (!row) throw new Error('écriture')
      setEnreg('ok')
    } catch { setEnreg('erreur') }
  }

  const ajouterCollab = (nom) => {
    const c = { id: nouvelId(), nom: nom.trim() }
    setEtat(e => ({ ...e, equipe: [...e.equipe, c] }))
    ecrire(s => ({ equipe: [...s.equipe, c] }))
  }
  const retirerCollab = (id) => {
    setEtat(e => ({ ...e, equipe: e.equipe.filter(c => c.id !== id) }))
    ecrire(s => ({ equipe: s.equipe.filter(c => c.id !== id) }))
  }
  const nouveauTest = (collab) => {
    const t = { id: nouvelId(), collab, date: new Date().toISOString(), auteur, notes: {}, mot: '', fini: false }
    setEtat(e => ({ ...e, tests: { ...e.tests, [t.id]: t } }))
    ecrire(s => ({ tests: { ...s.tests, [t.id]: t } }))
    setEnCours(t.id)
  }
  const supprimerTest = (id) => {
    setEtat(e => { const tests = { ...e.tests }; delete tests[id]; return { ...e, tests } })
    ecrire(s => { const tests = { ...s.tests }; delete tests[id]; return { tests } })
  }

  // Saisie du test : affichée tout de suite, enregistrée 0,6 s après la dernière frappe
  const minuteur = useRef(null)
  const etatRef = useRef(etat)
  etatRef.current = etat
  const majTest = (id, changer) => {
    const t = changer(etatRef.current.tests[id])
    etatRef.current = { ...etatRef.current, tests: { ...etatRef.current.tests, [id]: t } }
    setEtat(etatRef.current)
    clearTimeout(minuteur.current)
    setEnreg('en-cours')
    enAttente.current = s => ({ tests: { ...s.tests, [id]: t } })
    minuteur.current = setTimeout(() => { const f = enAttente.current; enAttente.current = null; if (f) ecrire(f) }, 600)
  }
  // En quittant l’outil avant la fin du délai : on enregistre quand même
  const enAttente = useRef(null)
  useEffect(() => () => { clearTimeout(minuteur.current); if (enAttente.current) ecrire(enAttente.current) }, [])

  const test = enCours && etat?.tests[enCours]
  return (
    <div className="ar"><style>{CSS}</style>
      {erreur ? (
        <div className="ar-page"><button className="ar-lien" onClick={onRetour}>‹ {retourLibelle}</button><div className="ar-vide"><span>⚠️</span><b>Impossible de charger les tests</b>Vérifie la connexion internet, puis recharge la page.</div></div>
      ) : !etat ? (
        <div className="ar-page"><div className="ar-vide">Chargement…</div></div>
      ) : test ? (
        <Passation test={test} collab={etat.equipe.find(c => c.id === test.collab)} enreg={enreg}
          onMaj={(f) => majTest(test.id, f)} onFermer={() => setEnCours(null)} />
      ) : (
        <Equipe etat={etat} enreg={enreg} onRetour={onRetour} retourLibelle={retourLibelle} onAjouter={ajouterCollab} onRetirer={retirerCollab}
          onNouveau={nouveauTest} onOuvrir={setEnCours} onSupprimer={supprimerTest} />
      )}
    </div>
  )
}

function Enregistrement({ enreg }) {
  return <span className={`ar-enreg ${enreg}`}>{enreg === 'en-cours' ? 'Enregistrement…' : enreg === 'erreur' ? '⚠️ Non enregistré, vérifie la connexion' : '✓ Enregistré'}</span>
}

// ── Accueil : l'équipe, le dernier score de chacun, l'historique ──
function Equipe({ etat, enreg, onRetour, retourLibelle, onAjouter, onRetirer, onNouveau, onOuvrir, onSupprimer }) {
  const [nom, setNom] = useState('')
  const testsDe = (id) => Object.values(etat.tests).filter(t => t.collab === id).sort((a, b) => b.date.localeCompare(a.date))
  const finis = Object.values(etat.tests).filter(t => t.fini && etat.equipe.some(c => c.id === t.collab))
  const derniers = etat.equipe.map(c => testsDe(c.id).find(t => t.fini)).filter(Boolean)
  const moyenne = derniers.length ? Math.round(derniers.reduce((s, t) => s + (scoreTest(t.notes).pc ?? 0), 0) / derniers.length) : null
  // Point faible de l'équipe : le bloc le moins réussi aux derniers tests
  const blocFaible = derniers.length ? BLOCS.map(b => ({ b, pcs: derniers.map(t => scoreTest(t.notes, b.id).pc).filter(x => x != null) }))
    .filter(x => x.pcs.length).map(x => ({ ...x, moy: Math.round(x.pcs.reduce((s, v) => s + v, 0) / x.pcs.length) }))
    .sort((a, b) => a.moy - b.moy)[0] : null

  const ajouter = (e) => { e.preventDefault(); if (nom.trim()) { onAjouter(nom); setNom('') } }
  return (
    <div className="ar-page">
      <div className="ar-barre"><button className="ar-lien" onClick={onRetour}>‹ {retourLibelle}</button><Enregistrement enreg={enreg} /></div>
      <div className="ar-tag">Équipe retrait · {AUDIT_RETRAIT_MAGASIN}</div>
      <h1>Test connaissance retrait</h1>
      <p className="ar-sub">Trame du retrait, connaissances, conformité des corrections et garanties : {TOUS_LES_POINTS.length} points à vérifier avec chaque collaborateur.</p>

      <div className="ar-stats">
        <div><b>{etat.equipe.length}</b><span>collaborateur{etat.equipe.length > 1 ? 's' : ''}</span></div>
        <div><b>{finis.length}</b><span>test{finis.length > 1 ? 's' : ''} terminé{finis.length > 1 ? 's' : ''}</span></div>
        <div><b style={{ color: couleurScore(moyenne) }}>{moyenne == null ? '–' : `${moyenne} %`}</b><span>moyenne de l’équipe</span></div>
        <div><b className="ar-petit">{blocFaible ? blocFaible.b.titre : '–'}</b><span>{blocFaible ? `bloc le plus faible · ${blocFaible.moy} %` : 'bloc le plus faible'}</span></div>
      </div>

      <div className="ar-rub"><h3>L’équipe</h3></div>
      {!etat.equipe.length && <div className="ar-vide"><span>👋</span><b>Commence par ajouter ton équipe</b>Ajoute le prénom de chaque collaborateur du retrait, puis lance son test.</div>}
      <div className="ar-grille">
        {etat.equipe.map((c, i) => {
          const tests = testsDe(c.id)
          const dernier = tests.find(t => t.fini)
          const ouvert = tests.find(t => !t.fini)
          const s = dernier ? scoreTest(dernier.notes) : null
          return (
            <div key={c.id} className="ar-carte">
              <div className="ar-haut">
                <span className="ar-ini" style={{ background: COULEURS[i % COULEURS.length] }}>{(c.nom[0] || '?').toUpperCase()}</span>
                <div className="ar-qui"><div className="ar-nom">{c.nom}</div><div className="ar-date">{dernier ? `Dernier test le ${dateCourte(dernier.date)}` : 'Pas encore testé'}</div></div>
                <Anneau pc={s?.pc ?? null} />
              </div>
              {dernier && (
                <div className="ar-blocs">
                  {BLOCS.map(b => { const pc = scoreTest(dernier.notes, b.id).pc; return (
                    <div key={b.id} className="ar-bl"><span>{b.titre}</span><i><em style={{ width: `${pc ?? 0}%`, background: couleurScore(pc) }} /></i><b>{pc == null ? '–' : `${pc} %`}</b></div>
                  ) })}
                </div>
              )}
              <div className="ar-actions">
                {ouvert
                  ? <button className="ar-bouton" onClick={() => onOuvrir(ouvert.id)}>Reprendre le test</button>
                  : <button className="ar-bouton" onClick={() => onNouveau(c.id)}>{dernier ? 'Nouveau test' : 'Commencer le test'}</button>}
              </div>
              {tests.length > 0 && (
                <details className="ar-hist">
                  <summary>Historique · {tests.length} test{tests.length > 1 ? 's' : ''}</summary>
                  {tests.map(t => { const pc = scoreTest(t.notes).pc; return (
                    <div key={t.id} className="ar-ligne">
                      <button className="ar-lien" onClick={() => onOuvrir(t.id)}>{dateCourte(t.date)}{t.auteur ? ` · ${prenomAuteur(t.auteur)}` : ''}{t.fini ? '' : ' · en cours'}</button>
                      <span style={{ color: couleurScore(pc) }}>{pc == null ? '–' : `${pc} %`}</span>
                      <button className="ar-x" title="Supprimer ce test" onClick={() => { if (confirm(`Supprimer le test de ${c.nom} du ${dateCourte(t.date)} ?`)) onSupprimer(t.id) }}>✕</button>
                    </div>
                  ) })}
                </details>
              )}
              <button className="ar-retirer" onClick={() => { if (confirm(`Retirer ${c.nom} de l’équipe ? Ses tests restent enregistrés.`)) onRetirer(c.id) }}>Retirer de l’équipe</button>
            </div>
          )
        })}
        <form className="ar-carte ar-ajout" onSubmit={ajouter}>
          <div className="ar-nom">Ajouter un collaborateur</div>
          <input value={nom} onChange={e => setNom(e.target.value)} placeholder="Prénom (et nom)" maxLength={60} />
          <button className="ar-bouton" disabled={!nom.trim()}>+ Ajouter</button>
        </form>
      </div>
    </div>
  )
}

// ── Passation : bloc par bloc, puis le bilan ──
function Passation({ test, collab, enreg, onMaj, onFermer }) {
  const [etape, setEtape] = useState(0) // 0..3 = blocs, 4 = bilan
  const haut = useRef(null)
  useEffect(() => { haut.current?.scrollIntoView({ block: 'start' }) }, [etape])
  const notes = test.notes || {}
  const s = scoreTest(notes)
  const noter = (pid, n) => onMaj(t => ({ ...t, notes: { ...t.notes, [pid]: { ...t.notes?.[pid], n: t.notes?.[pid]?.n === n ? null : n } } }))
  const commenter = (pid, c) => onMaj(t => ({ ...t, notes: { ...t.notes, [pid]: { ...t.notes?.[pid], c } } }))
  const bilan = etape === BLOCS.length
  const bloc = BLOCS[etape]

  return (
    <div className="ar-page ar-passation" ref={haut}>
      <div className="ar-barre">
        <button className="ar-lien" onClick={onFermer}>‹ Équipe</button>
        <Enregistrement enreg={enreg} />
      </div>
      <div className="ar-tete">
        <div>
          <div className="ar-tag">Test du {dateCourte(test.date)}{test.fini ? ' · terminé' : ''}</div>
          <h1>{collab?.nom || 'Collaborateur retiré'}</h1>
        </div>
        <div className="ar-tete-score"><Anneau pc={s.pc} taille={64} /><span>{s.evalues} / {s.sur} points notés</span></div>
      </div>

      <div className="ar-onglets">
        {BLOCS.map((b, i) => {
          const fait = b.points.filter(p => notes[p.id]?.n).length
          return (
            <button key={b.id} className={`ar-onglet${i === etape ? ' actif' : ''}`} onClick={() => setEtape(i)} style={{ '--c': b.couleur }}>
              <span className="ar-onglet-t">{b.icone} {b.court || b.titre}</span>
              <span className="ar-onglet-p"><i style={{ width: `${fait / b.points.length * 100}%` }} /></span>
              <span className="ar-onglet-n">{fait} / {b.points.length}</span>
            </button>
          )
        })}
        <button className={`ar-onglet${bilan ? ' actif' : ''}`} onClick={() => setEtape(BLOCS.length)} style={{ '--c': '#1d1d1f' }}>
          <span className="ar-onglet-t">📋 Bilan</span><span className="ar-onglet-p"><i style={{ width: `${s.evalues / s.sur * 100}%` }} /></span><span className="ar-onglet-n">{s.pc == null ? '–' : `${s.pc} %`}</span>
        </button>
      </div>

      {!bilan ? (
        <>
          <div className="ar-bloc-tete" style={{ '--c': bloc.couleur }}><span>{bloc.icone}</span><div><h2>{bloc.titre}</h2><p>{bloc.sous}</p></div></div>
          {bloc.points.map((p, i) => <Point key={p.id} p={p} n={i + 1} note={notes[p.id]} couleur={bloc.couleur} onNoter={(n) => noter(p.id, n)} onCommenter={(c) => commenter(p.id, c)} />)}
          <div className="ar-suite">
            {etape > 0 ? <button className="ar-bouton gris" onClick={() => setEtape(etape - 1)}>‹ {BLOCS[etape - 1].titre}</button> : <span />}
            <button className="ar-bouton" onClick={() => setEtape(etape + 1)}>{etape + 1 < BLOCS.length ? `${BLOCS[etape + 1].titre} ›` : 'Voir le bilan ›'}</button>
          </div>
        </>
      ) : (
        <Bilan test={test} onMaj={onMaj} onFermer={onFermer} onAller={setEtape} />
      )}
    </div>
  )
}

function Point({ p, n, note, couleur, onNoter, onCommenter }) {
  const [com, setCom] = useState(!!note?.c)
  return (
    <div className={`ar-point${note?.n ? ' note' : ''}`}>
      <div className="ar-point-t"><span className="ar-num" style={{ background: couleur }}>{n}</span><b>{p.titre}</b></div>
      <div className="ar-question">« {p.question} »</div>
      {p.attendu.length ? (
        <details className="ar-attendu" open>
          <summary>Ce qu’on attend{p.source ? <em> · {p.source}</em> : null}</summary>
          <ul>{p.attendu.map(a => <li key={a}>{a}</li>)}</ul>
        </details>
      ) : (
        <div className="ar-attendu libre">Pas de réponse type dans l’app : à juger selon ta connaissance du terrain.</div>
      )}
      <div className="ar-niveaux" role="radiogroup" aria-label={`Note : ${p.titre}`}>
        {NIVEAUX.map(x => (
          <button key={x.id} role="radio" aria-checked={note?.n === x.id} className={`ar-niveau${note?.n === x.id ? ' choisi' : ''}`} style={{ '--c': x.couleur }} onClick={() => onNoter(x.id)}>{x.nom}</button>
        ))}
      </div>
      {com
        ? <textarea className="ar-com" value={note?.c || ''} onChange={e => onCommenter(e.target.value)} placeholder="Commentaire : ce qu’il a dit, ce qui manque…" rows={2} maxLength={500} />
        : <button className="ar-lien petit" onClick={() => setCom(true)}>+ Ajouter un commentaire</button>}
    </div>
  )
}

function Bilan({ test, onMaj, onFermer, onAller }) {
  const notes = test.notes || {}
  const s = scoreTest(notes)
  const aRevoir = useMemo(() => TOUS_LES_POINTS.filter(p => notes[p.id]?.n === 'non' || notes[p.id]?.n === 'partiel')
    .sort((a, b) => (notes[a.id].n === 'non' ? 0 : 1) - (notes[b.id].n === 'non' ? 0 : 1)), [notes])
  const forts = TOUS_LES_POINTS.filter(p => notes[p.id]?.n === 'acquis')
  const manquants = TOUS_LES_POINTS.filter(p => !notes[p.id]?.n)
  return (
    <div className="ar-bilan">
      <div className="ar-bilan-haut">
        <Anneau pc={s.pc} taille={120} epais={10} />
        <div>
          <h2>{s.pc == null ? 'Aucun point noté' : s.pc >= 80 ? 'Retrait maîtrisé' : s.pc >= 50 ? 'Bonnes bases, à consolider' : 'À reprendre avec lui'}</h2>
          <p>{forts.length} acquis · {aRevoir.filter(p => notes[p.id].n === 'partiel').length} à consolider · {aRevoir.filter(p => notes[p.id].n === 'non').length} non acquis{manquants.length ? ` · ${manquants.length} non noté${manquants.length > 1 ? 's' : ''}` : ''}</p>
        </div>
      </div>
      <div className="ar-blocs grand">
        {BLOCS.map((b, i) => { const pc = scoreTest(notes, b.id).pc; return (
          <button key={b.id} className="ar-bl" onClick={() => onAller(i)}><span>{b.icone} {b.titre}</span><i><em style={{ width: `${pc ?? 0}%`, background: couleurScore(pc) }} /></i><b>{pc == null ? '–' : `${pc} %`}</b></button>
        ) })}
      </div>
      {aRevoir.length > 0 && (
        <>
          <div className="ar-rub"><h3>À revoir</h3></div>
          <div className="ar-liste">
            {aRevoir.map(p => { const x = NIVEAUX.find(v => v.id === notes[p.id].n); return (
              <div key={p.id} className="ar-item"><span className="ar-pastille" style={{ background: x.couleur }}>{x.court}</span><div><b>{p.titre}</b>{notes[p.id].c ? <p>{notes[p.id].c}</p> : null}</div></div>
            ) })}
          </div>
        </>
      )}
      {manquants.length > 0 && <p className="ar-note">Points non notés : {manquants.map(p => p.titre).join(', ')}. Ils ne comptent pas dans le score.</p>}
      <div className="ar-rub"><h3>Mot de {prenomAuteur(test.auteur)}</h3></div>
      <textarea className="ar-com grand" value={test.mot || ''} onChange={e => onMaj(t => ({ ...t, mot: e.target.value }))} placeholder="Ce qui va bien, ce qu’il doit travailler, ce qu’on revoit ensemble…" rows={4} maxLength={1500} />
      <div className="ar-suite">
        <button className="ar-bouton gris" onClick={() => onAller(BLOCS.length - 1)}>‹ {BLOCS[BLOCS.length - 1].titre}</button>
        {test.fini
          ? <button className="ar-bouton" onClick={onFermer}>Retour à l’équipe</button>
          : <button className="ar-bouton vert" onClick={() => { onMaj(t => ({ ...t, fini: true })); onFermer() }}>✓ Terminer le test</button>}
      </div>
    </div>
  )
}

const CSS = `
.ar { min-height: 100vh; background: #f5f5f7; color: #1d1d1f; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", sans-serif; -webkit-font-smoothing: antialiased; }
.ar-page { max-width: 1080px; margin: 0 auto; padding: 28px 24px 80px; }
.ar-passation { max-width: 860px; scroll-margin-top: 0; }
.ar-barre { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.ar-lien { all: unset; cursor: pointer; color: #0071e3; font-size: 15px; font-weight: 500; }
.ar-lien.petit { font-size: 13.5px; margin-top: 12px; display: inline-block; }
.ar-enreg { font-size: 12.5px; color: #a1a1a6; }
.ar-enreg.erreur { color: #ff3b30; font-weight: 600; }
.ar-tag { margin-top: 26px; font-size: 12.5px; font-weight: 600; color: #6e6e73; text-transform: uppercase; letter-spacing: .06em; }
.ar h1 { font-size: 34px; font-weight: 700; letter-spacing: -.8px; margin: 4px 0 0; line-height: 1.1; }
.ar-sub { font-size: 16px; color: #6e6e73; margin: 8px 0 0; max-width: 620px; line-height: 1.45; }
.ar-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-top: 28px; }
.ar-stats > div { background: #fff; border-radius: 18px; padding: 16px 18px; min-width: 0; }
.ar-stats b { display: block; font-size: 26px; font-weight: 700; letter-spacing: -.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ar-stats b.ar-petit { font-size: 18px; line-height: 31px; }
.ar-stats span { font-size: 12.5px; color: #6e6e73; }
.ar-rub { margin: 36px 4px 12px; }
.ar-rub h3 { font-size: 13px; font-weight: 600; color: #6e6e73; text-transform: uppercase; letter-spacing: .06em; margin: 0; }
.ar-grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 16px; }
.ar-carte { background: #fff; border-radius: 22px; padding: 20px 22px; display: flex; flex-direction: column; min-width: 0; }
.ar-haut { display: flex; align-items: center; gap: 12px; }
.ar-ini { width: 42px; height: 42px; border-radius: 50%; display: grid; place-items: center; color: #fff; font-weight: 700; font-size: 17px; flex-shrink: 0; }
.ar-qui { min-width: 0; flex: 1; }
.ar-nom { font-size: 17px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ar-date { font-size: 12.5px; color: #6e6e73; margin-top: 1px; }
.ar-anneau { flex-shrink: 0; }
.ar-blocs { margin-top: 16px; display: flex; flex-direction: column; gap: 8px; }
.ar-bl { all: unset; display: grid; grid-template-columns: minmax(0, 1fr) 70px 46px; align-items: center; gap: 10px; font-size: 13px; }
.ar-bl span { color: #3a3a3c; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ar-bl i { height: 6px; background: #e5e5ea; border-radius: 6px; overflow: hidden; display: block; }
.ar-bl em { display: block; height: 100%; border-radius: 6px; transition: width .6s; }
.ar-bl b { text-align: right; white-space: nowrap; font-weight: 600; font-variant-numeric: tabular-nums; }
.ar-blocs.grand { background: #fff; border-radius: 20px; padding: 18px 20px; gap: 12px; margin-top: 16px; }
.ar-blocs.grand .ar-bl { cursor: pointer; grid-template-columns: minmax(0, 1fr) minmax(80px, 200px) 48px; font-size: 14.5px; }
.ar-actions { margin-top: 18px; }
.ar-bouton { appearance: none; border: none; background: #0071e3; color: #fff; font: inherit; font-size: 15px; font-weight: 600; padding: 11px 20px; border-radius: 980px; cursor: pointer; transition: background .2s, transform .1s; }
.ar-bouton:active { transform: scale(.97); }
.ar-bouton:hover { background: #0077ed; }
.ar-bouton:disabled { background: #c7c7cc; cursor: default; }
.ar-bouton.gris { background: #e8e8ed; color: #1d1d1f; }
.ar-bouton.vert { background: #34c759; }
.ar-carte .ar-bouton { width: 100%; }
.ar-hist { margin-top: 12px; font-size: 13.5px; }
.ar-hist summary { cursor: pointer; color: #0071e3; font-weight: 500; }
.ar-ligne { display: grid; grid-template-columns: 1fr auto 24px; align-items: center; gap: 10px; padding: 8px 0; border-bottom: .5px solid #e5e5ea; }
.ar-ligne .ar-lien { font-size: 13.5px; }
.ar-ligne span { font-weight: 600; font-variant-numeric: tabular-nums; }
.ar-x { all: unset; cursor: pointer; color: #a1a1a6; text-align: center; }
.ar-x:hover { color: #ff3b30; }
.ar-retirer { all: unset; cursor: pointer; color: #a1a1a6; font-size: 12px; margin-top: 14px; align-self: flex-start; }
.ar-retirer:hover { color: #ff3b30; }
.ar-ajout { gap: 12px; border: 1.5px dashed #d2d2d7; background: transparent; justify-content: center; }
.ar-ajout input { font: inherit; font-size: 16px; padding: 11px 14px; border-radius: 12px; border: 1px solid #d2d2d7; background: #fff; outline: none; }
.ar-ajout input:focus { border-color: #0071e3; box-shadow: 0 0 0 3px rgba(0,113,227,.15); }
.ar-vide { background: #fff; border-radius: 22px; padding: 36px 24px; text-align: center; color: #6e6e73; font-size: 14.5px; margin-bottom: 16px; }
.ar-vide > span { font-size: 30px; }
.ar-vide b { display: block; font-size: 17px; color: #1d1d1f; margin: 8px 0 4px; }


.ar-tete { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; }
.ar-tete-score { display: flex; align-items: center; gap: 10px; font-size: 12.5px; color: #6e6e73; }
.ar-onglets { position: sticky; top: 0; z-index: 5; display: flex; gap: 8px; overflow-x: auto; padding: 14px 0 12px; margin-top: 18px; background: #f5f5f7; scrollbar-width: none; }
.ar-onglets::-webkit-scrollbar { display: none; }
.ar-onglet { appearance: none; border: none; font: inherit; cursor: pointer; background: #fff; border-radius: 14px; padding: 10px 14px; min-width: 150px; flex: 1; text-align: left; display: grid; grid-template-columns: 1fr auto; gap: 6px 8px; color: #1d1d1f; box-shadow: 0 0 0 1.5px transparent; transition: box-shadow .2s; }
.ar-onglet.actif { box-shadow: 0 0 0 2px var(--c); }
.ar-onglet-t { grid-column: 1 / -1; font-size: 13.5px; font-weight: 600; white-space: nowrap; }
.ar-onglet-p { height: 4px; background: #e5e5ea; border-radius: 4px; overflow: hidden; align-self: center; }
.ar-onglet-p i { display: block; height: 100%; background: var(--c); border-radius: 4px; transition: width .4s; }
.ar-onglet-n { font-size: 12px; color: #6e6e73; font-variant-numeric: tabular-nums; }
.ar-bloc-tete { display: flex; align-items: center; gap: 14px; margin: 18px 4px 14px; }
.ar-bloc-tete > span { width: 48px; height: 48px; border-radius: 14px; background: color-mix(in srgb, var(--c) 14%, #fff); display: grid; place-items: center; font-size: 24px; }
.ar-bloc-tete h2 { font-size: 24px; font-weight: 700; letter-spacing: -.4px; margin: 0; }
.ar-bloc-tete p { font-size: 14px; color: #6e6e73; margin: 2px 0 0; }
.ar-point { background: #fff; border-radius: 20px; padding: 20px 22px; margin-bottom: 12px; border: 1.5px solid transparent; transition: border-color .2s; }
.ar-point-t { display: flex; align-items: center; gap: 10px; font-size: 16px; }
.ar-num { width: 24px; height: 24px; border-radius: 50%; color: #fff; display: grid; place-items: center; font-size: 12.5px; font-weight: 700; flex-shrink: 0; }
.ar-question { font-size: 18px; line-height: 1.4; margin-top: 10px; letter-spacing: -.2px; }
.ar-attendu { margin-top: 12px; background: #f5f5f7; border-radius: 14px; padding: 12px 14px; font-size: 14px; color: #3a3a3c; }
.ar-attendu summary { cursor: pointer; font-weight: 600; font-size: 13px; color: #1d1d1f; }
.ar-attendu summary em { font-style: normal; font-weight: 400; color: #8e8e93; }
.ar-attendu ul { margin: 8px 0 0; padding-left: 18px; line-height: 1.5; }
.ar-attendu.libre { color: #8e8e93; font-style: italic; }
.ar-niveaux { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 14px; }
.ar-niveau { appearance: none; font: inherit; font-size: 14.5px; font-weight: 600; padding: 12px 8px; border-radius: 12px; border: 1.5px solid #e5e5ea; background: #fff; color: #3a3a3c; cursor: pointer; transition: background .15s, border-color .15s, color .15s, transform .1s; }
.ar-niveau:hover { border-color: var(--c); }
.ar-niveau:active { transform: scale(.97); }
.ar-niveau.choisi { background: var(--c); border-color: var(--c); color: #fff; }
.ar-com { width: 100%; box-sizing: border-box; margin-top: 12px; font: inherit; font-size: 15px; padding: 10px 12px; border-radius: 12px; border: 1px solid #d2d2d7; resize: vertical; outline: none; background: #fff; }
.ar-com:focus { border-color: #0071e3; box-shadow: 0 0 0 3px rgba(0,113,227,.15); }
.ar-com.grand { margin-top: 0; }
.ar-suite { display: flex; justify-content: space-between; gap: 12px; margin-top: 20px; }

.ar-bilan-haut { display: flex; align-items: center; gap: 22px; background: #fff; border-radius: 22px; padding: 22px 24px; margin-top: 18px; }
.ar-bilan-haut h2 { font-size: 24px; font-weight: 700; letter-spacing: -.4px; margin: 0; }
.ar-bilan-haut p { color: #6e6e73; margin: 6px 0 0; font-size: 14.5px; }
.ar-liste { background: #fff; border-radius: 20px; padding: 6px 20px; }
.ar-item { display: flex; align-items: flex-start; gap: 12px; padding: 12px 0; border-bottom: .5px solid #e5e5ea; }
.ar-item:last-child { border-bottom: none; }
.ar-item b { font-size: 15px; }
.ar-item p { margin: 3px 0 0; font-size: 13.5px; color: #6e6e73; }
.ar-pastille { color: #fff; font-size: 11.5px; font-weight: 700; padding: 3px 9px; border-radius: 20px; white-space: nowrap; margin-top: 1px; }
.ar-note { font-size: 13px; color: #8e8e93; margin: 12px 4px 0; }

@media (max-width: 700px) {
  .ar-page { padding: 20px 16px 60px; }
  .ar h1 { font-size: 28px; }
  .ar-stats { grid-template-columns: repeat(2, 1fr); }
  .ar-tete { align-items: center; }
  .ar-tete-score span { display: none; }
  .ar-onglet { min-width: 128px; }
  .ar-question { font-size: 16.5px; }
  .ar-niveau { font-size: 13.5px; padding: 12px 4px; }
  .ar-bilan-haut { flex-direction: column; text-align: center; }
  .ar-blocs.grand .ar-bl { grid-template-columns: minmax(0, 1fr) 70px 44px; font-size: 13.5px; }
}
@media (prefers-reduced-motion: reduce) { .ar * { transition: none !important; } }
`
