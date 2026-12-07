'use client'
// Rendu des slides « Trame d'accueil complète » (Belgique, J3), repris de
// l'artefact de Thomas : scène 1600 × 900 mise à l'échelle de son conteneur,
// même CSS (limité à .tc-scene), mêmes révélations. Partagé par l'écran
// formateur et la TV. Sert aussi la trame d'accueil France (J2, 07/12) : le
// jeu de slides est passé en `deck`. Le contenu est statique
// (trameCompleteData.js, trameAccueilFranceData.js) et échappé : le HTML
// généré ne contient aucune donnée saisie par quelqu'un.
import { useEffect, useRef, useState } from 'react'
import { TC_DECK_BELGIQUE, TC_COULEURS as C, TC_TEMPS_OBJECTION, tcNombre } from '@/lib/trameCompleteData'

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800&display=swap');
.tc-scene{--bg1:#071530;--bg2:#0a2554;--bg3:#0d3573;--ink:#fff;--muted:#8ea3c6;--soft:#c4d2ea;--line:rgba(130,170,230,.18);--card:rgba(255,255,255,.035);
  --cyan:#25b9f2;--orange:#ff9a4d;--purple:#b98cf8;--green:#3fd69b;--red:#ff6f7a;
  width:1600px;height:900px;position:absolute;left:50%;top:50%;transform-origin:center center;overflow:hidden;color:var(--ink);
  font-family:Figtree,"Circular Std","Segoe UI",-apple-system,Helvetica,Arial,sans-serif;
  background:linear-gradient(125deg,var(--bg1) 0%,var(--bg2) 55%,var(--bg3) 100%)}
.tc-scene *{box-sizing:border-box}
.tc-scene::before{content:"";position:absolute;width:900px;height:900px;right:-300px;top:-420px;border-radius:50%;background:radial-gradient(circle,rgba(37,185,242,.10),transparent 65%);pointer-events:none}
.tc-scene .hdr{position:absolute;left:0;right:0;top:0;height:84px;display:flex;align-items:center;padding:0 56px;gap:22px;z-index:3}
.tc-scene .hdr img{height:38px;width:auto}
.tc-scene .hdr .sep{width:1px;height:30px;background:var(--line)}
.tc-scene .hdr .mod{font-size:17px;color:var(--soft)}
.tc-scene .hdr .grow{flex:1}
.tc-scene .hdr .count{font-size:17px;color:var(--muted);font-variant-numeric:tabular-nums}
.tc-scene .dots{display:flex;gap:7px;align-items:center}
.tc-scene .dots i{display:block;width:7px;height:7px;border-radius:99px;background:rgba(142,163,198,.45);transition:.3s}
.tc-scene .dots i.on{width:34px;background:var(--cyan)}
.tc-scene .dots i.done{background:rgba(37,185,242,.55)}
.tc-scene .body{position:absolute;left:0;right:0;top:84px;bottom:0;padding:34px 96px 64px;display:flex;flex-direction:column}
.tc-scene .body.center{align-items:center;justify-content:center;text-align:center;padding-bottom:110px}
.tc-scene .pill{display:inline-flex;align-self:flex-start;align-items:center;gap:8px;padding:8px 18px;border-radius:999px;font-size:15px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;
  color:var(--c,var(--cyan));border:1.5px solid color-mix(in srgb,var(--c,var(--cyan)) 45%,transparent);background:color-mix(in srgb,var(--c,var(--cyan)) 12%,transparent)}
.tc-scene .center .pill{align-self:center}
.tc-scene h1{font-size:96px;line-height:1.04;font-weight:800;margin:26px 0 0;letter-spacing:-.01em}
.tc-scene h2{font-size:60px;line-height:1.08;font-weight:800;margin:20px 0 0;letter-spacing:-.01em}
.tc-scene .sub{font-size:24px;color:var(--muted);margin:14px 0 0;line-height:1.4}
.tc-scene .center .sub{font-style:italic}
.tc-scene .center h2{font-size:76px;max-width:1250px}
.tc-scene .content{flex:1;display:flex;flex-direction:column;justify-content:center;gap:22px;margin-top:22px}
.tc-scene .label{font-size:14px;letter-spacing:.18em;text-transform:uppercase;font-weight:700;color:var(--muted)}
.tc-scene .grid{display:grid;gap:22px}
.tc-scene .g2{grid-template-columns:repeat(2,minmax(0,1fr))}
.tc-scene .g3{grid-template-columns:repeat(3,minmax(0,1fr))}
.tc-scene .g4{grid-template-columns:repeat(4,minmax(0,1fr))}
.tc-scene .card{position:relative;background:var(--card);border:1px solid var(--line);border-radius:22px;padding:26px 28px;overflow:hidden;transition:.35s}
.tc-scene .card::before{content:"";position:absolute;left:0;right:0;top:0;height:4px;background:var(--c,var(--cyan))}
.tc-scene .card .tag{display:inline-block;padding:6px 14px;border-radius:999px;font-size:13px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:var(--c);border:1.5px solid color-mix(in srgb,var(--c) 45%,transparent);background:color-mix(in srgb,var(--c) 12%,transparent)}
.tc-scene .card h3{font-size:30px;line-height:1.15;font-weight:700;margin:16px 0 0}
.tc-scene .card p{font-size:21px;line-height:1.45;color:var(--muted);margin:10px 0 0}
.tc-scene .card.ghost{background:transparent;border:1.5px dashed rgba(142,163,198,.35)}
.tc-scene .card.ghost::before{display:none}
.tc-scene .card.ghost .hide{visibility:hidden}
.tc-scene .qm{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:54px;font-weight:800;color:rgba(142,163,198,.45)}
.tc-scene .num{flex:none;width:52px;height:52px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:800;color:#06142e;background:var(--c,var(--cyan))}
.tc-scene .num.off{background:transparent;border:2px dashed rgba(142,163,198,.45);color:rgba(142,163,198,.7)}
.tc-scene .rows{display:flex;flex-direction:column;gap:14px}
.tc-scene .row{display:flex;align-items:center;gap:24px;padding:18px 26px;border-radius:18px;background:var(--card);border:1px solid var(--line);transition:.35s}
.tc-scene .row .t{font-size:28px;font-weight:700;width:440px;flex:none}
.tc-scene .row .d{font-size:22px;color:var(--muted)}
.tc-scene .row.ghost{background:transparent;border:1.5px dashed rgba(142,163,198,.3)}
.tc-scene .row.ghost .t,.tc-scene .row.ghost .d{visibility:hidden}
.tc-scene .row .q{font-size:30px;font-weight:800;color:rgba(142,163,198,.5)}
.tc-scene .step{display:flex;align-items:center;gap:24px;padding:20px 26px;border-radius:18px;background:var(--card);border:1px solid var(--line)}
.tc-scene .step .t{font-size:30px;font-weight:600}
.tc-scene .chips{display:flex;flex-wrap:wrap;gap:14px}
.tc-scene .chip{padding:12px 24px;border-radius:999px;font-size:24px;font-weight:700;border:1.5px solid var(--line);background:var(--card)}
.tc-scene .chip.ghost{border-style:dashed;color:transparent;min-width:220px}
.tc-scene .chip.time{color:var(--green);border-color:color-mix(in srgb,var(--green) 50%,transparent);background:color-mix(in srgb,var(--green) 10%,transparent)}
.tc-scene .trame{display:flex;flex-direction:column;gap:12px}
.tc-scene .tl{display:flex;gap:22px;align-items:flex-start;padding:14px 24px;border-radius:18px;background:var(--card);border:1px solid var(--line);transition:.4s}
.tc-scene .tl .num{width:44px;height:44px;font-size:20px;margin-top:2px}
.tc-scene .tl .txt{font-size:25px;line-height:1.4}
.tc-scene .tl .k{font-size:13px;letter-spacing:.18em;text-transform:uppercase;font-weight:700;color:var(--c);display:block;margin-bottom:4px}
.tc-scene .tl.dim{opacity:.13;filter:blur(3px)}
.tc-scene .ring{display:grid;grid-template-columns:1fr 440px 1fr;grid-template-rows:auto auto;gap:22px 40px;align-items:center}
.tc-scene .ring svg{grid-column:2;grid-row:1/3;width:440px;height:440px}
.tc-scene .ring .p1{grid-column:3;grid-row:1}.tc-scene .ring .p2{grid-column:3;grid-row:2}.tc-scene .ring .p3{grid-column:1;grid-row:2}.tc-scene .ring .p4{grid-column:1;grid-row:1}
.tc-scene .ring .card{display:flex;gap:20px;align-items:center;padding:22px 24px}
.tc-scene .ring .card h3{margin:0;font-size:27px}
.tc-scene .ring .card p{font-size:19px;margin:6px 0 0}
.tc-scene .seg{transition:.4s}
.tc-scene .seg-n{font-size:40px;font-weight:800;text-anchor:middle;dominant-baseline:central}
.tc-scene .ring-c{font-size:24px;font-weight:700;fill:var(--muted);text-anchor:middle;dominant-baseline:central}
.tc-scene .obj{display:flex;flex-direction:column;gap:18px}
.tc-scene .client{padding:26px 32px;border-radius:22px;background:var(--card);border:1px solid var(--line);display:flex;gap:24px;align-items:center}
.tc-scene .client .who{flex:none;width:64px;height:64px;border-radius:50%;background:rgba(255,154,77,.14);border:1.5px solid rgba(255,154,77,.5);display:flex;align-items:center;justify-content:center;font-size:28px}
.tc-scene .client .q{font-size:38px;font-weight:800;line-height:1.2}
.tc-scene .parts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}
.tc-scene .part{border-radius:20px;padding:22px 24px;background:var(--card);border:1px solid var(--line);position:relative;overflow:hidden;transition:.35s}
.tc-scene .part::before{content:"";position:absolute;left:0;right:0;top:0;height:4px;background:var(--c)}
.tc-scene .part .k{font-size:13px;letter-spacing:.18em;text-transform:uppercase;font-weight:700;color:var(--c)}
.tc-scene .part .t{font-size:24px;line-height:1.45;margin-top:10px}
.tc-scene .part.ghost{background:transparent;border:1.5px dashed rgba(142,163,198,.3)}
.tc-scene .part.ghost::before{display:none}
.tc-scene .part.ghost .t,.tc-scene .part.ghost .expl{visibility:hidden}
.tc-scene .big{font-size:64px;font-weight:800;line-height:1.15;max-width:1400px;margin:24px 0 0}
.tc-scene .big em{font-style:normal;color:var(--cyan)}
.tc-scene .etapes{display:flex;flex-direction:column;gap:14px}
.tc-scene .etape{display:flex;gap:22px;align-items:flex-start;padding:16px 26px;border-radius:18px;background:var(--card);border:1px solid var(--line);transition:.35s}
.tc-scene .etape .num{width:44px;height:44px;font-size:20px;margin-top:2px}
.tc-scene .etape .t{font-size:27px;font-weight:700}
.tc-scene .etape .d{font-size:21px;line-height:1.45;color:var(--soft);margin-top:4px}
.tc-scene .etape.ghost{background:transparent;border:1.5px dashed rgba(142,163,198,.3)}
.tc-scene .etape.ghost .t,.tc-scene .etape.ghost .d{visibility:hidden}
.tc-scene .note{border-radius:20px;padding:22px 28px;background:rgba(255,111,122,.08);border:1px solid rgba(255,111,122,.3);border-left:6px solid var(--red);transition:.35s}
.tc-scene .note .k{font-size:25px;font-weight:800}
.tc-scene .note .d{font-size:22px;line-height:1.45;color:var(--soft);margin-top:6px}
.tc-scene .note.ghost{background:transparent;border:1.5px dashed rgba(142,163,198,.3)}
.tc-scene .note.ghost .k,.tc-scene .note.ghost .d{visibility:hidden}
.tc-scene .evite{font-size:36px;font-weight:800;line-height:1.25;color:var(--soft);margin-top:8px}
.tc-scene .expl{font-size:21px;line-height:1.45;color:var(--muted);margin-top:12px}
.tc-scene .foot{position:absolute;left:96px;bottom:30px;font-size:15px;color:rgba(142,163,198,.7)}
.tc-scene .in{animation:tcUp .45s cubic-bezier(.2,.7,.2,1) both}
@keyframes tcUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
.tc-scene .body > *{animation:tcUp .5s cubic-bezier(.2,.7,.2,1) both}
.tc-scene .body > *:nth-child(2){animation-delay:.06s}.tc-scene .body > *:nth-child(3){animation-delay:.12s}.tc-scene .body > *:nth-child(4){animation-delay:.18s}
.tc-scene.noanim .body > *{animation:none}
@media (prefers-reduced-motion: reduce){.tc-scene .in,.tc-scene .body > *{animation:none}}
`

const RC = ['#25b9f2', '#ff9a4d', '#b98cf8', '#3fd69b']
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
function arc(c, R, rr, a0, a1) {
  const p = (d, a) => (c + d * Math.cos(a)).toFixed(1) + ' ' + (c + d * Math.sin(a)).toFixed(1)
  return `M${p(R, a0)} A${R} ${R} 0 0 1 ${p(R, a1)} L${p(rr, a1)} A${rr} ${rr} 0 0 0 ${p(rr, a0)}Z`
}

function enTete(deck, i) {
  const s = deck.slides[i]
  const dots = deck.sections.map((_, k) => `<i class="${k === s.sec ? 'on' : k < s.sec ? 'done' : ''}"></i>`).join('')
  return `<div class="hdr"><img src="/assets/logo-lpt-formation-blanc.png" alt="LPT Formation"><div class="sep"></div>
    <div class="mod">Module · ${esc(deck.titre)}</div><div class="grow"></div>
    <div class="count">${i + 1} / ${deck.slides.length}</div><div class="dots">${dots}</div></div>`
}

function corps(deck, i, r, fresh) {
  const s = deck.slides[i]
  const pill = (t, c) => `<span class="pill" style="--c:${c || deck.couleurs[s.sec]}">${esc(t)}</span>`
  const head = () => `${pill(deck.sections[s.sec])}<h2>${esc(s.title)}</h2>${s.sub ? `<p class="sub">${esc(s.sub)}</p>` : ''}`
  switch (s.type) {
    case 'cover': return `<div class="body center">${pill(deck.cover.pill, C.cyan)}
      <h1>${esc(deck.titre)}</h1><p class="sub">${esc(deck.cover.sous)}</p></div>`

    case 'divider': return `<div class="body center">${pill('Bloc ' + s.n, deck.couleurs[s.sec])}<h2>${esc(s.title)}</h2><p class="sub">${esc(s.sub)}</p></div>`

    // s.html : texte de trameCompleteData.js (constante du code, pas une saisie).
    case 'big': return `<div class="body center">${pill(deck.sections[s.sec])}<p class="big">${s.html}</p></div>`

    case 'ring': {
      const c = 220, g = 2.4 * Math.PI / 180
      const segs = s.items.map((_, k) => {
        const a0 = (-90 + k * 90) * Math.PI / 180 + g, a1 = (-90 + (k + 1) * 90) * Math.PI / 180 - g, am = (a0 + a1) / 2, on = k < r
        return `<path class="seg" d="${arc(c, 212, 112, a0, a1)}" fill="${on ? RC[k] : 'rgba(255,255,255,.03)'}" stroke="${on ? 'none' : 'rgba(142,163,198,.4)'}" stroke-width="2" ${on ? '' : 'stroke-dasharray="8 7"'}/>
        <text class="seg-n" x="${(c + 162 * Math.cos(am)).toFixed(1)}" y="${(c + 162 * Math.sin(am)).toFixed(1)}" fill="${on ? '#06142e' : 'rgba(142,163,198,.6)'}">${on ? k + 1 : '?'}</text>`
      }).join('')
      return `<div class="body">${head()}<div class="content"><div class="ring">
        <svg viewBox="0 0 440 440">${segs}<text class="ring-c" x="220" y="206">Trame</text><text class="ring-c" x="220" y="236">d'accueil</text></svg>
        ${s.items.map((it, k) => {
          const on = k < r
          return `<div class="card p${k + 1} ${on ? (k === fresh ? 'in' : '') : 'ghost'}" style="--c:${RC[k]}">
          <div class="num ${on ? '' : 'off'}">${k + 1}</div><div class="${on ? '' : 'hide'}"><h3>${esc(it[0])}</h3><p>${esc(it[1])}</p></div></div>`
        }).join('')}
      </div></div></div>`
    }

    case 'cards': return `<div class="body">${head()}<div class="content"><div class="grid g${s.items.length}">${
      s.items.map((it, k) => {
        const on = !s.reveal || k < r
        return `<div class="card ${on ? (s.reveal && k === fresh ? 'in' : '') : 'ghost'}" style="--c:${it[2]};min-height:230px">
        <div class="${on ? '' : 'hide'}"><span class="tag">${String(k + 1).padStart(2, '0')}</span><h3>${esc(it[0])}</h3><p>${esc(it[1])}</p></div>${on ? '' : '<div class="qm">?</div>'}</div>`
      }).join('')}</div></div></div>`

    case 'trame': return `<div class="body">${head()}<div class="content"><div class="trame">${
      s.lines.map((l, k) => `<div class="tl ${k < r ? (k === fresh ? 'in' : '') : 'dim'}" style="--c:${RC[k]}"><div class="num" style="--c:${RC[k]}">${l[0]}</div>
        <div class="txt"><span class="k">${esc(l[1])}</span>${esc(l[2])}</div></div>`).join('')}</div></div></div>`

    case 'steps': return `<div class="body">${head()}<div class="content">${
      s.steps.map((t, k) => `<div class="step"><div class="num" style="--c:${RC[k % 4]}">${k + 1}</div><div class="t">${esc(t)}</div></div>`).join('')}
      ${s.chips ? `<div class="chips">${s.chips.map(c => `<span class="chip ${c[0]}">${esc(c[1])}</span>`).join('')}</div>` : ''}
      </div></div>`

    case 'chips': return `<div class="body">${head()}<div class="content"><div class="chips" style="gap:18px">${
      s.chips.map((c, k) => k < r ? `<span class="chip ${k === fresh ? 'in' : ''}" style="font-size:30px;padding:18px 30px">${esc(c)}</span>` : `<span class="chip ghost" style="font-size:30px;padding:18px 30px">${esc(c)}</span>`).join('')}</div></div>
      ${s.foot ? `<div class="foot">${esc(s.foot)}</div>` : ''}</div>`

    case 'rows': return `<div class="body">${head()}<div class="content"><div class="rows">${
      s.items.map((it, k) => {
        const on = k < r
        return `<div class="row ${on ? (k === fresh ? 'in' : '') : 'ghost'}"><div class="num ${on ? '' : 'off'}" style="--c:${it[2]}">${k + 1}</div>
        ${on ? '' : '<div class="q">?</div>'}<div class="t">${esc(it[0])}</div><div class="d">${esc(it[1])}</div></div>`
      }).join('')}</div></div></div>`

    case 'method': return `<div class="body">${head()}<div class="content"><div class="grid g3">${
      s.items.map((it, k) => {
        const on = k < r
        return `<div class="card ${on ? (k === fresh ? 'in' : '') : 'ghost'}" style="--c:${it[3]};min-height:260px">
        <div class="${on ? '' : 'hide'}"><div class="num" style="--c:${it[3]}">${it[0]}</div><h3>${esc(it[1])}</h3><p>${esc(it[2])}</p></div>${on ? '' : '<div class="qm">' + it[0] + '</div>'}</div>`
      }).join('')}</div></div></div>`

    case 'objection': {
      const K = TC_TEMPS_OBJECTION
      return `<div class="body">${pill('Objection ' + s.n + ' / ' + tcNombre(deck.slides, 'objection') + ' · ' + s.who, C.purple)}<div class="content"><div class="obj">
        <div class="client"><div class="who">💬</div><div><div class="label" style="margin-bottom:6px">Le client</div><div class="q">${esc(s.q)}</div></div></div>
        <div class="parts">${s.parts.map((p, k) => `<div class="part ${k < r ? (k === fresh ? 'in' : '') : 'ghost'}" style="--c:${K[k][1]}"><div class="k">${k + 1} · ${K[k][0]}</div><div class="t">${esc(p)}</div></div>`).join('')}</div>
        </div></div><div class="foot">Un CVO répond d'abord, puis on révèle la réponse type temps par temps.</div></div>`
    }

    case 'qa': return `<div class="body">${pill('Question client ' + s.n + ' / ' + tcNombre(deck.slides, 'qa'), C.orange)}<div class="content"><div class="obj">
        <div class="client"><div class="who">💬</div><div><div class="label" style="margin-bottom:6px">Le client</div><div class="q">${esc(s.q)}</div></div></div>
        <div class="part ${r > 0 ? (fresh === 0 ? 'in' : '') : 'ghost'}" style="--c:var(--green)"><div class="k">La réponse</div><div class="t" style="font-size:27px">${esc(s.a)}</div></div>
        </div></div><div class="foot">Un CVO répond d'abord, puis on révèle la réponse de la trame officielle.</div></div>`

    // Trame France (07/12) : étapes, phrases à dire (+ encadré), réflexes
    case 'etapes': return `<div class="body">${head()}<div class="content"><div class="etapes">${
      s.items.map((it, k) => {
        const on = k < r
        return `<div class="etape ${on ? (k === fresh ? 'in' : '') : 'ghost'}"><div class="num ${on ? '' : 'off'}" style="--c:${RC[k % 4]}">${k + 1}</div>
        <div><div class="t">${esc(it[0])}</div><div class="d">${esc(it[1])}</div></div></div>`
      }).join('')}</div></div></div>`

    case 'dire': {
      const note = (k) => s.note ? `<div class="note ${r > k ? (fresh === k ? 'in' : '') : 'ghost'}"><div class="k">${esc(s.note[0])}</div><div class="d">${esc(s.note[1])}</div></div>` : ''
      return `<div class="body">${head()}<div class="content">${
        s.blocs.map((b, k) => `<div class="part ${k < r ? (k === fresh ? 'in' : '') : 'ghost'}" style="--c:${b[2]}"><div class="k">${esc(b[0])}</div><div class="t" style="font-size:28px">${esc(b[1])}</div></div>`).join('')}
        ${note(s.blocs.length)}</div></div>`
    }

    case 'reflexe': {
      const n = tcNombre(deck.slides, 'reflexe')
      return `<div class="body">${pill('Réflexe ' + s.n + ' / ' + n, deck.couleurs[s.sec])}<div class="content">
        <div class="part" style="--c:var(--red)"><div class="k">À éviter en accroche</div><div class="evite">${esc(s.eviter)}</div></div>
        <div class="part ${r > 0 ? (fresh === 0 ? 'in' : '') : 'ghost'}" style="--c:var(--green)"><div class="k">À privilégier</div>
          <div class="t" style="font-size:34px;font-weight:800">${esc(s.privilegier)}</div><div class="expl">${esc(s.explication)}</div></div>
        ${s.note ? `<div class="note ${r > 1 ? (fresh === 1 ? 'in' : '') : 'ghost'}"><div class="k">${esc(s.note[0])}</div><div class="d">${esc(s.note[1])}</div></div>` : ''}
        </div><div class="foot">Le groupe propose d'abord une meilleure accroche, puis on révèle celle de la trame.</div></div>`
    }

    default: return ''
  }
}

/** Slide `slide` avec `revele` éléments révélés, à l'échelle de son conteneur
 * (qui doit avoir une taille : position relative et hauteur définie). */
export default function TrameCompleteSlides({ slide, revele, deck = TC_DECK_BELGIQUE }) {
  const boite = useRef(null)
  const [echelle, setEchelle] = useState(0)
  // Animation d'entrée au changement de slide ; à une simple révélation, seul
  // le nouvel élément apparaît (comme l'artefact de Thomas).
  const precedent = useRef({ slide: -1, revele: 0 })
  const i = Math.min(Math.max(0, slide || 0), deck.slides.length - 1)
  const r = Math.max(0, revele || 0)
  const memeSlide = precedent.current.slide === i
  const fresh = memeSlide && r > precedent.current.revele ? r - 1 : -1
  useEffect(() => { precedent.current = { slide: i, revele: r } })

  useEffect(() => {
    const el = boite.current
    if (!el) return
    const ajuster = () => setEchelle(Math.min(el.clientWidth / 1600, el.clientHeight / 900))
    ajuster()
    const ro = new ResizeObserver(ajuster)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <div ref={boite} style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#050f24' }}>
      <style>{CSS}</style>
      <div
        className={`tc-scene${memeSlide ? ' noanim' : ''}`}
        style={{ transform: `translate(-50%, -50%) scale(${echelle})`, visibility: echelle ? 'visible' : 'hidden' }}
        dangerouslySetInnerHTML={{ __html: enTete(deck, i) + corps(deck, i, r, fresh) }}
      />
    </div>
  )
}
