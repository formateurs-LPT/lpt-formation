'use client'
// Applications retail (22/12, demande de Kevin) : une partie des apps
// lunettes.com de la page Applications de Kevin, ouverte à toute l'équipe
// depuis le tableau de bord formateur. Même présentation que la page de Kevin
// (icônes et cartes recopiées ici : la page de Kevin n'est pas modifiée).
// Starlink est renommé « SAV ».

const SVG = {
  sav: <path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L4 16.8 7.2 20l5.3-5.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.4-.6-.6-2.4z" />,
  merch: <><path d="M3 12V4h8l9 9-8 8z" /><circle cx="7.5" cy="8.5" r="1.2" /></>,
  ship: <><path d="M2 7h11v9H2z" /><path d="M13 10h4l3 3v3h-7" /><circle cx="6" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></>,
  stock: <><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M4 7.5l8 4.5 8-4.5" /><path d="M12 12v9" /></>,
  suivi: <><path d="M4 5h16v14H4z" /><path d="M8 10l2.5 2.5L16 7" /><path d="M8 16h8" /></>,
  fournitures: <><path d="M3 7h18l-1.5 12.5a1 1 0 0 1-1 .9H5.5a1 1 0 0 1-1-.9z" /><path d="M8 7V5a4 4 0 0 1 8 0v2" /></>,
  planning: <><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="M8 14h2M14 14h2M8 17h2" /></>,
  hardware: <><rect x="4" y="5" width="16" height="11" rx="1.5" /><path d="M2 19h20" /></>,
  formation: <><path d="M2 9l10-5 10 5-10 5z" /><path d="M6 11v5c3 2.5 9 2.5 12 0v-5" /><path d="M22 9v6" /></>,
  granit: <><path d="M3 19l6-10 4 6 2.5-3.5L21 19z" /><path d="M9 9l1.5 4" /></>,
}

const GROUPES = [
  { titre: 'Magasin et clients', apps: [
    { nom: 'SAV', desc: 'Espace SAV (Starlink)', url: 'https://sav.lunettes.com/starlink/', i: 'sav', c: '#ff9500' },
    { nom: 'Merch', desc: 'Merchandising des magasins', url: 'https://merch.lunettes.com/', i: 'merch', c: '#ff2d55' },
  ] },
  { titre: 'Logistique', apps: [
    { nom: 'Ship', desc: 'Expéditions et suivi des envois', url: 'https://ship.lunettes.com/', i: 'ship', c: '#a2845e' },
    { nom: 'Stock', desc: 'Stock des magasins (verres)', url: 'https://stock.lunettes.com/#magasin=75_TURBIGO&type=verres', i: 'stock', c: '#ffcc00' },
    { nom: 'Suivi verre fabrication', desc: 'Verres externes, de B95 au magasin', url: 'https://suivi.lunettes.com/', i: 'suivi', c: '#5ac8fa' },
    { nom: 'Fournitures', desc: 'Commandes de fournitures Beauchamps', url: 'https://fournitures.lunettes.com/', i: 'fournitures', c: '#ff9f0a' },
    { nom: 'Planning', desc: 'Plannings des équipes', url: 'https://planning.lunettes.com/login?return_to=%2F', i: 'planning', c: '#ff3b30' },
    { nom: 'Déclaration matériel', desc: 'Déclarer mon matériel', url: 'https://hardware.lunettes.com/mon-materiel', i: 'hardware', c: '#8e8e93' },
  ] },
  { titre: 'Formation', apps: [
    { nom: 'Formation', desc: 'Parcours et sessions de formation', url: 'https://formation.lunettes.com/', i: 'formation', c: '#0a84ff' },
    { nom: 'Granit', desc: 'Plateforme Granit', url: 'https://app.getgranit.ai/login?next=%2F', i: 'granit', c: '#48484a' },
  ] },
]

export const NB_APPLICATIONS_RETAIL = GROUPES.reduce((n, g) => n + g.apps.length, 0)

const CSS = `
.ar { background: #f5f5f7; border-radius: 22px; padding: 26px 28px 30px; color: #1d1d1f; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif; -webkit-font-smoothing: antialiased; letter-spacing: -.01em; }
.ar-tete { display: flex; align-items: center; gap: 14px; margin-bottom: 22px; }
.ar-tete h2 { font-size: 26px; font-weight: 700; letter-spacing: -.4px; margin: 0; }
.ar-tete p { font-size: 14px; color: #6e6e73; margin: 2px 0 0; }
.ar-retour { border: none; background: #e8e8ed; color: #1d1d1f; border-radius: 980px; padding: 8px 15px; font: inherit; font-size: 14px; font-weight: 500; cursor: pointer; }
.ar-retour:hover { background: #dcdce1; }
.ar-groupe + .ar-groupe { margin-top: 22px; }
.ar-groupe h3 { font-size: 13px; font-weight: 600; color: #6e6e73; text-transform: uppercase; letter-spacing: .6px; margin: 0 0 10px 2px; }
.ar-apps { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
.ar-app { background: #fff; border-radius: 18px; padding: 18px; display: flex; flex-direction: column; gap: 12px; color: inherit; text-decoration: none; transition: transform .25s, box-shadow .25s; min-width: 0; }
.ar-app:hover { transform: translateY(-2px); box-shadow: 0 1px 2px rgba(0,0,0,.04), 0 8px 24px rgba(0,0,0,.06); }
.ar-app b { font-size: 16px; font-weight: 600; display: block; }
.ar-app small { font-size: 12.5px; color: #6e6e73; display: block; margin-top: 2px; }
.ar-ico { width: 42px; height: 42px; border-radius: 11px; display: grid; place-items: center; flex-shrink: 0; background: linear-gradient(180deg, color-mix(in srgb, var(--c) 82%, white), var(--c)); }
.ar-ico svg { width: 22px; height: 22px; stroke: #fff; fill: none; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
@media (max-width: 1100px) { .ar-apps { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 640px) {
  .ar { padding: 18px 14px 22px; border-radius: 16px; }
  .ar-apps { grid-template-columns: 1fr; }
  .ar-app { flex-direction: row; align-items: center; padding: 14px 16px; }
}
`

export default function ApplicationsRetail({ onBack }) {
  return (
    <div className="ar">
      <style>{CSS}</style>
      <div className="ar-tete">
        {onBack && <button className="ar-retour" onClick={onBack}>← Retour</button>}
        <div>
          <h2>Applications retail</h2>
          <p>Les applications Lunettes Pour Tous utiles en magasin. Chaque app s’ouvre dans un nouvel onglet.</p>
        </div>
      </div>
      {GROUPES.map(g => (
        <section key={g.titre} className="ar-groupe">
          <h3>{g.titre}</h3>
          <div className="ar-apps">
            {g.apps.map(a => (
              <a key={a.nom} className="ar-app" href={a.url} target="_blank" rel="noopener noreferrer">
                <span className="ar-ico" style={{ '--c': a.c }}><svg viewBox="0 0 24 24" aria-hidden="true">{SVG[a.i]}</svg></span>
                <div><b>{a.nom}</b><small>{a.desc}</small></div>
              </a>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
