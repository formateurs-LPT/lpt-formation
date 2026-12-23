'use client'
// Compte rendu de formation envoyé au manager — nouvelle mise en page du
// 03/12 (maquette B « tableau de bord ») : en-tête bleu nuit, acquisition
// globale et quiz du parcours comparés au groupe, XP sur le maximum, acquis
// par thème en cartes, savoir-être (avec la ponctualité) et mot du formateur.
// Les chiffres (quiz, % par thème, XP) viennent de `rapportDonnees`, enregistré
// dans la fiche par l'outil formateur ; une ancienne fiche sans ces chiffres
// garde un rapport complet, simplement sans les anneaux ni les barres.
// Pas de conic-gradient ni de flou : le PDF (html2canvas) ne les rend pas.
import { MODULE_DATA } from '@/lib/modulesData'

// ── Constantes ────────────────────────────────────────────────────

const THEMES_FRANCE   = ['entreprise','types-verres','pdm','optique','offres','verre-progressif','trame-accueil','montures','remboursement-france','parcours-rembourses','lpt-sante']
const THEMES_BELGIQUE = ['entreprise','types-verres','pdm','optique','offres','verre-progressif','trame-accueil','montures','mutuelles-inami']

const APPRECIATION_META = {
  'tres-bon':       { label: 'Je pense que ça peut être un très bon élément.',         color: '#1e8a3c', light: '#e6f6ea', icon: '★' },
  'ca-va-le-faire': { label: 'Je pense que ça va le faire.',                           color: '#4d9a1a', light: '#eef8e3', icon: '✓' },
  'accompagnement': { label: 'Aura vraiment besoin d’accompagnement, mais ça ira !',   color: '#b86a00', light: '#fff2de', icon: '↗' },
  'complique':      { label: 'Je pense que ça va être très compliqué.',                color: '#c8102e', light: '#fde6e8', icon: '!' },
}

const STATUT_META = {
  'maitrise':    { label: 'Maîtrisé',         color: '#1e8a3c', light: '#e6f6ea' },
  'en-cours':    { label: 'En cours',         color: '#b86a00', light: '#fff2de' },
  'notions':     { label: 'Quelques notions', color: '#c2410c', light: '#ffe9dc' },
  'non-compris': { label: 'Pas compris',      color: '#c8102e', light: '#fde6e8' },
}
const ORDRE_STATUT = ['maitrise', 'en-cours', 'notions', 'non-compris']

const COMMENTAIRE_META = {
  'ras':        { label: 'Rien à signaler',  color: '#1e8a3c' },
  'peut-mieux': { label: 'Peut mieux faire', color: '#b86a00' },
  'attention':  { label: 'Attention',        color: '#c8102e' },
}
const PONCTUALITE_META = {
  heure:   { label: 'À l’heure toute la semaine', color: '#1e8a3c' },
  retard:  { label: 'Retards',                    color: '#b86a00' },
  absence: { label: 'Absences',                   color: '#c8102e' },
}

const NUIT = '#071a36'

function computeRate(assessments) {
  const vals = Object.values(assessments || {}).filter(Boolean)
  if (!vals.length) return null
  const score = vals.reduce((s, v) => s + (v === 'maitrise' ? 1 : v === 'en-cours' ? 0.667 : v === 'notions' ? 0.333 : 0), 0)
  return Math.round((score / vals.length) * 100)
}

function toStars(v) {
  if (typeof v === 'number') return v
  if (v === 'maitrise')    return 5
  if (v === 'en-cours')    return 3
  if (v === 'notions')     return 2
  if (v === 'non-compris') return 1
  return 0
}

function ordFR(n) { return n === 1 ? 'er' : 'e' }

function formatDate(dateStr) {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}

const ton = (pct) => pct == null ? '#a1a1aa' : pct >= 75 ? '#1e8a3c' : pct >= 50 ? '#b86a00' : '#c8102e'

// ── Sous-composants ───────────────────────────────────────────────

function Anneau({ pct, couleur, taille = 76 }) {
  const r = (taille - 10) / 2
  const c = 2 * Math.PI * r
  return (
    <svg width={taille} height={taille} viewBox={`0 0 ${taille} ${taille}`} style={{ display: 'block' }}>
      <circle cx={taille / 2} cy={taille / 2} r={r} fill="none" stroke="#e8eaef" strokeWidth="7" />
      {pct != null && (
        <circle cx={taille / 2} cy={taille / 2} r={r} fill="none" stroke={couleur} strokeWidth="7" strokeLinecap="round"
          strokeDasharray={`${(c * Math.min(100, pct)) / 100} ${c}`} transform={`rotate(-90 ${taille / 2} ${taille / 2})`} />
      )}
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" fontSize="17" fontWeight="800" fill="#0b1324" fontFamily="DM Sans, system-ui, sans-serif">
        {pct == null ? '—' : `${pct}%`}
      </text>
    </svg>
  )
}

function Titre({ children, droite }) {
  return (
    <div className="crm-titre">
      <span>{children}</span>
      {droite}
    </div>
  )
}

// ── Composant principal ───────────────────────────────────────────

export default function CompteRenduManager({ data }) {
  const {
    collaborateur,
    trainerName,
    weekDate,
    categoryKey,
    assessments = {},
    attitudeStatus,
    attitudeNote,
    participationStatus,
    participationNote,
    comprehensionStatus,
    comprehensionNote,
    appreciation,
    ponctualite,
    ponctualiteNote,
    magasin,
    rapportDonnees,
    commentaireLibre,
    autoEval,
    pointsRank,
    pointsRankOf,
    totalPoints,
  } = data || {}

  const themes = categoryKey === 'belgique' ? THEMES_BELGIQUE : THEMES_FRANCE
  const rate = computeRate(assessments)
  const appMeta = APPRECIATION_META[appreciation]
  const rd = rapportDonnees || null
  const pctThemes = rd?.themes || {}

  // Quiz du parcours : J1, J2 et J3 — la simulation finale prend la place du J3 quand elle a été faite
  const idJ3 = categoryKey === 'belgique' ? 'quiz-final-belgique' : 'quiz-final'
  const cartesQuiz = [
    // Simulation Lipto de fin de Jour 1 jouée à la place du Quiz Jour 1 (23/12)
    rd?.quiz?.['lipto-fin-j1'] && !rd?.quiz?.['quiz-j1'] ? ['lipto-fin-j1', 'Simulation fin de Jour 1'] : ['quiz-j1', 'Quiz Jour 1'],
    ['quiz-j2', 'Quiz Jour 2'],
    rd?.quiz?.['simulation-accueil'] ? ['simulation-accueil', 'Simulation finale'] : [idJ3, 'Quiz Jour 3'],
  ]

  const evalues = themes
    .filter(t => assessments[t])
    .sort((a, b) => ORDRE_STATUT.indexOf(assessments[a]) - ORDRE_STATUT.indexOf(assessments[b]) || (pctThemes[b]?.pct ?? -1) - (pctThemes[a]?.pct ?? -1))
  const nonEvalues = themes.filter(t => !assessments[t])
  const aRetravailler = themes.filter(t => assessments[t] === 'non-compris' || assessments[t] === 'notions')
  const aConsolider = themes.filter(t => assessments[t] === 'en-cours')

  const autoEvalThemes = Object.keys(autoEval?.theme_self_assessments || {})
    .map(t => ({ themeId: t, stars: toStars(autoEval.theme_self_assessments[t]) }))
    .filter(r => r.stars > 0)
    .sort((a, b) => a.stars - b.stars)
  const autoAccomp = autoEval?.accompagnement_themes || []

  const xp = rd?.xp
  const xpMax = rd?.xp_max
  const rang = rd?.rang ?? pointsRank
  const rangSur = rd?.rang_sur ?? pointsRankOf

  const savoirEtre = [
    ['Attitude générale', COMMENTAIRE_META[attitudeStatus], attitudeNote],
    ['Participation', COMMENTAIRE_META[participationStatus], participationNote],
    ['Compréhension des contenus', COMMENTAIRE_META[comprehensionStatus], comprehensionNote],
    ['Ponctualité', PONCTUALITE_META[ponctualite], ponctualiteNote],
  ].filter(([, m]) => m)

  return (
    <div className="crm">
      <style>{CSS}</style>

      {/* ── En-tête bleu nuit ── */}
      <div className="crm-tete">
        <div className="crm-tete-l">
          <span className="crm-marque">Lunettes Pour Tous · Compte rendu de formation</span>
          <span className="crm-conf">Confidentiel · Manager</span>
        </div>
        <h1>{collaborateur || '—'}</h1>
        <div className="crm-sous">
          {[magasin, weekDate ? `Formation de la semaine du ${formatDate(weekDate)}` : null, trainerName ? `Formateur : ${trainerName}` : null].filter(Boolean).join(' · ')}
        </div>
      </div>

      <div className="crm-corps">

        {/* ── Chiffres clés ── */}
        <div className="crm-kpis">
          <div className="crm-kpi crm-acq">
            <div className="t">Acquisition globale</div>
            <div className="v">{rate == null ? '—' : `${rate} %`}</div>
            <div className="s" style={{ color: rate == null ? '#94a3b8' : rate >= 75 ? '#86efac' : rate >= 50 ? '#fcd34d' : '#fca5a5' }}>
              {rate == null ? 'Non évaluée' : rate >= 75 ? 'Bonne acquisition' : rate >= 50 ? 'Acquisition partielle' : 'À renforcer'}
            </div>
          </div>
          {cartesQuiz.map(([mid, titre]) => {
            const q = rd?.quiz?.[mid]
            const pct = q?.total ? Math.round((q.score / q.total) * 100) : null
            return (
              <div key={mid} className="crm-kpi crm-quiz">
                <Anneau pct={pct} couleur={mid === 'simulation-accueil' ? '#b8892a' : NUIT} />
                <div className="n">{titre}</div>
                <div className="s">{q ? `${q.score} / ${q.total}` : 'Non réalisé'}{q?.groupe != null ? ` · groupe ${q.groupe} %` : ''}</div>
              </div>
            )
          })}
        </div>

        {/* ── XP et classement ── */}
        {(xp != null || totalPoints > 0) && (
          <div className="crm-carte crm-xp">
            <div>
              <div className="t">XP gagnés aux quiz de la formation</div>
              <div className="v">{xp != null ? <>{xp} <small>/ {xpMax} XP</small></> : <>{totalPoints} <small>XP</small></>}</div>
            </div>
            {xp != null && xpMax > 0 && (
              <div className="crm-barre large"><i style={{ width: `${Math.min(100, Math.round((xp / xpMax) * 100))}%`, background: NUIT }} /></div>
            )}
            {rang && rangSur && <div className="crm-rang"><b>{rang}{ordFR(rang)}</b> sur {rangSur}<span>classement du groupe</span></div>}
          </div>
        )}

        {/* ── Appréciation du formateur ── */}
        {appMeta && (
          <div className="crm-carte crm-appr">
            <span className="i" style={{ background: appMeta.light, color: appMeta.color }}>{appMeta.icon}</span>
            <div>
              <div className="q">« {appMeta.label} »</div>
              <div className="s">Appréciation globale du formateur</div>
            </div>
          </div>
        )}

        {/* ── Acquis par thème ── */}
        <Titre droite={<span className="crm-leg"><i style={{ background: '#1e8a3c' }} />Maîtrisé<i style={{ background: '#b86a00' }} />En cours<i style={{ background: '#c8102e' }} />À retravailler</span>}>
          Acquis par thème
        </Titre>
        <div className="crm-themes">
          {evalues.map(t => {
            const m = STATUT_META[assessments[t]]
            const p = pctThemes[t]
            return (
              <div key={t} className="crm-carte crm-theme">
                <div className="h">
                  <span className="n">{MODULE_DATA[t]?.label || t}</span>
                  {p && <span className="p" style={{ color: m.color }}>{p.pct} %</span>}
                </div>
                <span className="pill" style={{ background: m.light, color: m.color }}>{m.label}</span>
                {p && (
                  <>
                    <div className="crm-barre"><i style={{ width: `${p.pct}%`, background: m.color }} /></div>
                    {p.groupe != null && <div className="g">Groupe : {p.groupe} %</div>}
                  </>
                )}
              </div>
            )
          })}
          {nonEvalues.map(t => (
            <div key={t} className="crm-theme vide"><span>{MODULE_DATA[t]?.label || t}</span><span>Non évalué</span></div>
          ))}
        </div>

        {/* ── Savoir-être + mot du formateur ── */}
        {(savoirEtre.length > 0 || commentaireLibre) && (
          <div className="crm-duo">
            {savoirEtre.length > 0 && (
              <div className="crm-carte">
                <div className="crm-mini">Savoir-être</div>
                {savoirEtre.map(([titre, m, note]) => (
                  <div key={titre} className="crm-se">
                    <div className="t">{titre}</div>
                    <div className="v" style={{ color: m.color }}>{m.label}</div>
                    {note && <div className="note">« {note} »</div>}
                  </div>
                ))}
              </div>
            )}
            {commentaireLibre && (
              <div className="crm-carte">
                <div className="crm-mini">Mot du formateur</div>
                <p className="crm-mot">{commentaireLibre}</p>
                {trainerName && <div className="crm-sign">— {trainerName}</div>}
              </div>
            )}
          </div>
        )}

        {/* ── Guide pour le manager ── */}
        {(aRetravailler.length > 0 || aConsolider.length > 0) && (
          <>
            <Titre>Pour l’accompagner en magasin</Titre>
            <div className="crm-carte crm-guide">
              {aRetravailler.length > 0 && (
                <div><b style={{ color: '#c8102e' }}>À retravailler en priorité</b><span>{aRetravailler.map(t => MODULE_DATA[t]?.label || t).join(' · ')}</span></div>
              )}
              {aConsolider.length > 0 && (
                <div><b style={{ color: '#b86a00' }}>À consolider par la pratique</b><span>{aConsolider.map(t => MODULE_DATA[t]?.label || t).join(' · ')}</span></div>
              )}
            </div>
          </>
        )}

        {/* ── Auto-évaluation du formé ── */}
        {(autoEvalThemes.length > 0 || autoAccomp.length > 0) && (
          <>
            <Titre>Ce que le collaborateur pense de sa formation</Titre>
            <div className="crm-carte">
              {autoEvalThemes.map(({ themeId, stars }) => (
                <div key={themeId} className="crm-ae">
                  <span>{MODULE_DATA[themeId]?.label || themeId}</span>
                  <span className="etoiles">{[1, 2, 3, 4, 5].map(k => <i key={k} className={k <= stars ? 'on' : ''}>★</i>)}</span>
                </div>
              ))}
              {autoAccomp.length > 0 && (
                <div className="crm-accomp">
                  <b>Demande d’accompagnement sur :</b> {autoAccomp.map(t => MODULE_DATA[t]?.label || t).join(' · ')}
                </div>
              )}
            </div>
          </>
        )}

        <div className="crm-pied">
          Généré par LPT Formation{trainerName ? ` · ${trainerName}` : ''} · Document confidentiel à destination du manager direct
        </div>
      </div>
    </div>
  )
}

const CSS = `
.crm { font-family: 'DM Sans', system-ui, -apple-system, sans-serif; background: #f3f5f9; max-width: 800px; margin: 0 auto; border-radius: 20px; overflow: hidden; box-shadow: 0 8px 40px rgba(0,0,0,.12); color: #0b1324; }
.crm-tete { background: ${NUIT}; padding: 30px 36px 78px; color: #fff; }
.crm-tete-l { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; font-size: 10.5px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
.crm-marque { color: rgba(255,255,255,.85); }
.crm-conf { color: rgba(255,255,255,.45); }
.crm-tete h1 { font-size: 34px; font-weight: 800; letter-spacing: -.8px; margin: 22px 0 6px; line-height: 1.1; }
.crm-sous { font-size: 13.5px; color: rgba(255,255,255,.65); }
.crm-corps { padding: 0 36px 28px; margin-top: -54px; }
.crm-kpis { break-inside: avoid; display: grid; grid-template-columns: 1.1fr 1fr 1fr 1fr; gap: 12px; }
.crm-kpi { background: #fff; border-radius: 16px; padding: 16px; box-shadow: 0 4px 18px rgba(7,26,54,.08); }
.crm-acq { background: #0e2547; color: #fff; display: flex; flex-direction: column; justify-content: center; }
.crm-acq .t { font-size: 10.5px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: rgba(255,255,255,.6); }
.crm-acq .v { font-size: 38px; font-weight: 800; letter-spacing: -1px; margin: 6px 0 4px; }
.crm-acq .s { font-size: 12.5px; font-weight: 700; }
.crm-quiz { display: flex; flex-direction: column; align-items: center; text-align: center; }
.crm-quiz .n { font-size: 13.5px; font-weight: 700; margin-top: 8px; }
.crm-quiz .s { font-size: 11.5px; color: #64748b; margin-top: 2px; }
.crm-carte { break-inside: avoid; page-break-inside: avoid; background: #fff; border-radius: 16px; padding: 16px 18px; box-shadow: 0 2px 10px rgba(7,26,54,.05); }
.crm-xp { margin-top: 12px; display: flex; align-items: center; gap: 22px; flex-wrap: wrap; }
.crm-xp .t { font-size: 12px; color: #64748b; font-weight: 600; }
.crm-xp .v { font-size: 26px; font-weight: 800; letter-spacing: -.5px; }
.crm-xp small { font-size: 14px; font-weight: 600; color: #64748b; }
.crm-xp .crm-barre { flex: 1; min-width: 160px; }
.crm-rang { text-align: right; font-size: 13px; color: #334155; }
.crm-rang b { font-size: 22px; font-weight: 800; color: #0b1324; }
.crm-rang span { display: block; font-size: 11px; color: #94a3b8; }
.crm-appr { margin-top: 12px; display: flex; align-items: center; gap: 16px; }
.crm-appr .i { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; font-size: 20px; font-weight: 800; flex-shrink: 0; }
.crm-appr .q { font-size: 17px; font-weight: 800; }
.crm-appr .s { font-size: 12px; color: #64748b; margin-top: 2px; }
.crm-titre { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin: 26px 2px 12px; font-size: 16px; font-weight: 800; }
.crm-leg { display: flex; align-items: center; gap: 6px; font-size: 11.5px; font-weight: 500; color: #64748b; }
.crm-leg i { width: 8px; height: 8px; border-radius: 50%; display: inline-block; margin-left: 8px; }
.crm-themes { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; align-items: start; }
.crm-theme .h { display: flex; justify-content: space-between; gap: 10px; }
.crm-theme .n { font-size: 14px; font-weight: 700; }
.crm-theme .p { font-size: 14px; font-weight: 800; white-space: nowrap; }
.crm-theme .pill { display: inline-block; margin-top: 8px; font-size: 11.5px; font-weight: 700; padding: 3px 9px; border-radius: 20px; }
.crm-theme .g { font-size: 11px; color: #94a3b8; margin-top: 5px; }
.crm-theme.vide { display: flex; justify-content: space-between; align-items: center; border: 1.5px dashed #d6dbe4; border-radius: 14px; padding: 12px 16px; font-size: 13px; color: #94a3b8; background: transparent; }
.crm-barre { height: 6px; border-radius: 6px; background: #e8eaef; overflow: hidden; margin-top: 10px; }
.crm-barre.large { height: 8px; margin-top: 0; }
.crm-barre i { display: block; height: 100%; border-radius: 6px; }
.crm-duo { display: grid; grid-template-columns: 1fr 1.3fr; gap: 12px; margin-top: 26px; }
.crm-mini { font-size: 10.5px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #94a3b8; margin-bottom: 12px; }
.crm-se { margin-bottom: 11px; }
.crm-se .t { font-size: 12px; color: #64748b; }
.crm-se .v { font-size: 14.5px; font-weight: 800; }
.crm-se .note { font-size: 12.5px; color: #475569; font-style: italic; margin-top: 2px; white-space: pre-wrap; }
.crm-mot { margin: 0; font-size: 14.5px; line-height: 1.65; color: #1e293b; white-space: pre-wrap; }
.crm-sign { margin-top: 10px; font-size: 12px; color: #94a3b8; font-weight: 600; }
.crm-guide { display: flex; flex-direction: column; gap: 10px; }
.crm-guide b { display: block; font-size: 12px; text-transform: uppercase; letter-spacing: .06em; margin-bottom: 2px; }
.crm-guide span { font-size: 14px; color: #1e293b; }
.crm-ae { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; border-bottom: 1px solid #f1f3f7; font-size: 13.5px; }
.crm-ae .etoiles i { color: #e2e5ec; font-style: normal; font-size: 14px; }
.crm-ae .etoiles i.on { color: #f5a623; }
.crm-accomp { margin-top: 10px; font-size: 13px; color: #334155; }
.crm-pied { text-align: center; font-size: 11px; color: #94a3b8; margin-top: 26px; }
@media (max-width: 640px) {
  .crm-tete { padding: 24px 20px 70px; }
  .crm-tete h1 { font-size: 28px; }
  .crm-corps { padding: 0 14px 22px; }
  .crm-kpis { grid-template-columns: 1fr 1fr; }
  .crm-themes, .crm-duo { grid-template-columns: 1fr; }
  .crm-rang { text-align: left; }
}
`
