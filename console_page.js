// The page of the developer's console. One file, no dependency: the style and the script carry the nonce the relay makes for each answer, and nothing else may run.
// Everything the page shows is put in with textContent, never as markup.

export function consolePage(nonce) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>GamePort console</title>
<style nonce="${nonce}">
:root { --env-soft:rgba(60,76,122,.6); --env-glow:rgba(79,134,255,.45); --bg:#222932; --card:rgba(23,28,34,.66); --line:rgba(255,255,255,.12); --text:#e3e8ef; --muted:#b4bdc9; --env:#2f6fed; --warn:#f0b24a; --r-control:10px; --r-pill:999px; color-scheme: dark; }
body.test { --env:#4f86ff; } body.prod { --env:#ef5b61; --env-soft:rgba(140,58,72,.55); --env-glow:rgba(239,91,97,.5); }
* { box-sizing: border-box; }
body { margin:0; background:radial-gradient(1100px 620px at 12% -12%, var(--env-soft), transparent 62%), linear-gradient(160deg, #222932 0%, #2a3350 58%, #3c4c7a 120%); background-attachment:fixed; color:var(--text); font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; }
button, input, select { font:inherit; color:inherit; }
.banner { position:sticky; top:0; z-index:5; display:flex; align-items:center; gap:16px; flex-wrap:wrap; padding:12px 24px; background:rgba(20,25,34,.74); -webkit-backdrop-filter:blur(18px); backdrop-filter:blur(18px); border-bottom:1px solid var(--line); box-shadow:inset 0 3px 0 var(--env), 0 10px 30px rgba(0,0,0,.3); color:var(--text); font-weight:600; letter-spacing:.01em; }
.brand { display:flex; line-height:0; }
.pages { display:flex; flex-wrap:wrap; gap:8px; }
.banner-btn { display:inline-flex; align-items:center; gap:8px; border:1px solid var(--line); background:rgba(255,255,255,.05); color:var(--text); cursor:pointer; padding:7px 16px; border-radius:999px; font:inherit; font-weight:600; text-decoration:none; transition:background .15s, border-color .15s; }
.banner-btn svg { width:16px; height:16px; flex:none; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; opacity:.85; }
.banner-btn .badge { margin-left:0; }
.badge[hidden] { display:none; }
.banner-btn:hover { background:rgba(255,255,255,.12); border-color:rgba(255,255,255,.3); }
.switch { display:flex; gap:2px; padding:3px; border-radius:999px; background:rgba(255,255,255,.06); border:1px solid var(--line); }
.switch button { border:0; background:none; cursor:pointer; padding:6px 16px; border-radius:999px; font-weight:700; font-size:13px; letter-spacing:.06em; color:var(--muted); transition:background .15s, color .15s; }
.switch button:hover { color:var(--text); }
.switch button[aria-pressed="true"] { background:var(--env); color:#fff; box-shadow:0 0 0 1px rgba(255,255,255,.14) inset, 0 4px 18px var(--env-glow); }
.lang-pick { margin-left:0; } .banner button.privacy { margin-left:auto; margin-right:-8px; }
main { display:grid; grid-template-columns:minmax(280px,360px) minmax(0,1fr); gap:20px; padding:20px 28px 32px; width:100%; }
@media (max-width:820px) { main { grid-template-columns:1fr; } }
/* The page of the reports has no column of games: the table takes the whole width. */
body[data-view="reports"] main { grid-template-columns:minmax(0,1fr); }
body[data-view="reports"] main > .panel:first-child { display:none; }
main > .panel:first-child { position:relative; z-index:4; }
.panel { background:var(--card); border:1px solid var(--line); border-radius:20px; padding:20px; box-shadow:0 12px 34px rgba(0,0,0,.22); -webkit-backdrop-filter:blur(14px); backdrop-filter:blur(14px); }
h2 { margin:0 0 12px; font-size:17px; }
input[type=search], .field { width:100%; height:42px; padding:0 16px; background:rgba(15,19,27,.55); border:1px solid var(--line); border-radius:999px; outline:0; }
input[type=search]:focus, .field:focus { border-color:rgba(255,255,255,.4); }
.games { margin-top:12px; max-height:68vh; overflow:auto; display:grid; gap:4px; }
.game { display:flex; align-items:center; gap:12px; width:100%; text-align:left; padding:6px 10px 6px 6px; border:1px solid transparent; border-radius:12px; background:none; cursor:pointer; }
.game img { width:40px; height:60px; object-fit:cover; border-radius:8px; background:#0f131b; flex:none; }
.game .t { flex:1; min-width:0; }
.game .t b { display:block; font-weight:600; line-height:1.25; }
.game .t small { color:var(--muted); }
.game:hover { background:rgba(255,255,255,.06); }
.game[aria-pressed="true"] { background:rgba(255,255,255,.1); border-color:var(--line); }
.game .n { min-width:26px; text-align:center; padding:2px 8px; border-radius:999px; color:#10131a; font-size:12px; font-weight:800; }
.n-works { background:#4cc38a; } .n-offline_only { background:#f0b24a; } .n-fails { background:#ef6b6b; }
/* One button component, .btn (a pill), with its variants: .fill, .danger, .block (as wide as the control next to it, with the corners of the controls: the filters of the list) and .glass (on an image). */
.btn.block { width:100%; margin-top:10px; border-radius:var(--r-control); }
.btn.block[aria-pressed="true"] { background:#fff; color:#111; border-color:transparent; }
.btn.block span { opacity:.7; font-weight:500; }
.btn.glass { background:rgba(13,16,22,.55); border-color:rgba(255,255,255,.28); color:#fff; -webkit-backdrop-filter:blur(10px); backdrop-filter:blur(10px); }
.btn.glass:hover { background:rgba(13,16,22,.75); }
.btn.glass[aria-pressed="true"] { background:rgba(122,211,155,.24); border-color:#7ad39b; color:#c4f1d6; }
.hero > .btn.glass { position:absolute; top:14px; right:14px; z-index:2; height:34px; }
.mine-menu { width:300px; }
#mine-text { width:100%; min-height:110px; box-sizing:border-box; font:inherit; font-size:13px; color:inherit; background:rgba(255,255,255,.06); border:1px solid var(--line); border-radius:8px; padding:8px; resize:vertical; }
.hero-price { margin-top:8px; font-size:13px; color:#c3cad6; }
.hero-price small { color:var(--muted); font-size:12px; font-weight:600; }
.hp-chip { font-weight:700; }
.pv-lowest .hp-chip, .pv-great .hp-chip { color:#7ad39b; }
.pv-good .hp-chip { color:#9db9ff; }
.pv-fair .hp-chip, .pv-wait .hp-chip { color:#f0b24a; }
.device-filter { margin-top:10px; width:100%; }
.filter-row { display:grid; grid-template-columns:minmax(0, 1fr) minmax(0, 1fr); gap:8px; align-items:start; }
.filter-row .device-filter { min-width:0; width:100%; box-sizing:border-box; }
.sbox { position:relative; min-width:0; margin-top:10px; }
.sbox > summary { display:block; box-sizing:border-box; width:100%; list-style:none; height:38px; line-height:36px; padding:0 38px 0 12px; border:1px solid var(--line); border-radius:var(--r-control); cursor:pointer; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; background-color:#0f131b; background-repeat:no-repeat; background-position:right 12px center; background-size:12px 8px; background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5l5 5 5-5' fill='none' stroke='%2398a2b3' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E"); }
.sbox > summary::-webkit-details-marker { display:none; }
.sbox[open] > summary { border-color:rgba(255,255,255,.4); }
.sbox-menu { position:absolute; right:0; left:auto; top:calc(100% + 4px); z-index:30; min-width:100%; width:max-content; max-width:min(320px, 86vw); background:#1b2130; border:1px solid var(--line); border-radius:10px; padding:6px; }
.sbox-menu label { display:flex; align-items:center; gap:10px; padding:8px 10px; border-radius:8px; cursor:pointer; }
.sbox-menu label:hover { background:rgba(255,255,255,.08); }
.sbox-menu input { accent-color:#fff; }
.sbox-menu .sdot { width:9px; height:9px; border-radius:50%; flex:none; }
.sdot-4cc38a { background:#4cc38a; } .sdot-f0b24a { background:#f0b24a; } .sdot-ef6b6b { background:#ef6b6b; }
.report-state { margin-top:6px; }
.tgl-row { display:flex; align-items:center; justify-content:space-between; gap:16px; cursor:pointer; padding:6px 0; font-weight:600; }
.tgl-row small { display:block; font-weight:400; font-size:12px; margin-top:2px; }
.families { display:flex; flex-wrap:wrap; align-items:center; gap:18px; flex:none; }
.families label { display:flex; align-items:center; gap:8px; font-weight:400; cursor:pointer; }
.tgl-row .where { display:flex; align-items:center; gap:6px; font-weight:400; }
.tgl { appearance:none; -webkit-appearance:none; flex:none; margin:0; width:46px; height:26px; border-radius:999px; background:rgba(255,255,255,.16); border:1px solid var(--line); position:relative; cursor:pointer; transition:background .15s; }
.tgl::after { content:""; position:absolute; top:2px; left:2px; width:20px; height:20px; border-radius:50%; background:#fff; transition:transform .15s; }
.tgl:checked { background:#4cc38a; border-color:transparent; }
.tgl:checked::after { transform:translateX(20px); }
.tgl:focus-visible { outline:2px solid rgba(255,255,255,.6); outline-offset:2px; }
.discord-icon { color:#8c96ff; vertical-align:-2px; margin-right:6px; flex:none; }
.muted { color:var(--muted); }
.hero { position:relative; min-height:200px; border-radius:16px; overflow:hidden; margin:-4px 0 16px; background:#0f131b center / cover no-repeat; display:flex; align-items:flex-end; }
.hero::before { content:""; position:absolute; inset:0; background:linear-gradient(180deg, rgba(13,16,22,.05), rgba(13,16,22,.92)); }
.hero > div { position:relative; padding:18px 20px; }
.hero h2 { margin:0 0 4px; font-size:26px; letter-spacing:-.01em; }
.hero .meta { color:#c3cad6; font-size:14px; }
.related { display:flex; flex-wrap:wrap; gap:8px; margin-top:10px; }
.related a { color:var(--text); text-decoration:none; }
.related a:hover { background:rgba(255,255,255,.18); }
.totals { display:flex; flex-wrap:wrap; gap:8px; margin:0 0 16px; }
.dot { display:inline-block; width:9px; height:9px; border-radius:50%; margin-right:6px; }
.d-works { background:#4cc38a; } .d-offline_only { background:#f0b24a; } .d-fails { background:#ef6b6b; }
tr td:first-child { border-left:4px solid transparent; }
tr.v-works td:first-child { border-left-color:#4cc38a; } tr.v-offline_only td:first-child { border-left-color:#f0b24a; } tr.v-fails td:first-child { border-left-color:#ef6b6b; }
.overview { display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:10px; margin:0 0 16px; }
.dev-card { padding:12px 14px; border-radius:12px; background:rgba(255,255,255,.04); border:1px solid var(--line); display:grid; gap:8px; align-content:start; }
.dev-card h3 { margin:0; font-size:15px; text-transform:capitalize; }
.counts, .issue-list { display:flex; flex-wrap:wrap; gap:6px; }
.count { display:inline-flex; align-items:center; gap:6px; padding:3px 10px; border-radius:999px; font-size:13px; background:rgba(255,255,255,.06); border:1px solid var(--line); white-space:nowrap; }
.count .dot { margin-right:0; }
.count.zero { opacity:.45; }
.issue { display:inline-flex; align-items:center; gap:8px; padding:2px 10px; border-radius:999px; font-size:12.5px; white-space:nowrap; background:rgba(239,107,107,.10); border:1px solid rgba(239,107,107,.30); }
.issue b { color:#ef6b6b; }
.issues-label { color:var(--muted); font-size:12.5px; }
details.incompat { margin:0 0 16px; border:1px dashed var(--line); border-radius:12px; }
details.incompat > summary { cursor:pointer; padding:10px 14px; font-weight:600; }
details.incompat[open] > summary { border-bottom:1px dashed var(--line); }
details.incompat > .add { border:0; margin:0; }
.incompat-body { display:flex; flex-direction:column; gap:12px; padding:14px; }
.incompat-body > .add { margin-bottom:0; }
.reason-preview { display:flex; flex-direction:column; gap:8px; }
.reason-preview p { margin:0; }
.reason-preview b { margin-right:6px; color:var(--text); }
details.incompat.is-incompatible > summary { color:#ff9a9a; }
.votes { display:flex; flex-direction:column; gap:10px; }
.synth { margin:0 0 10px; font-size:13px; opacity:.85; }
.trail { margin-top:4px; font-size:12px; }
.trail summary { cursor:pointer; opacity:.85; }
.trail-line { margin:2px 0 0 14px; opacity:.8; }
.mk { font-weight:700; }
.ico { fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; vertical-align:middle; }
.ico-warn { color:#f0b24a; } .ico-report-sent { color:#ef6b6b; } .ico-report-waiting { color:#f0b24a; } .ico-report-refused { color:#f0b24a; } .ico-report-none { color:var(--muted); }
.tip { position:fixed; z-index:60; max-width:320px; padding:8px 12px; border-radius:10px; background:#1f2633; border:1px solid var(--line); box-shadow:0 10px 28px rgba(0,0,0,.45); font-size:13px; line-height:1.45; white-space:pre-line; pointer-events:none; opacity:0; transition:opacity .12s; }
.tip.rich { white-space:normal; max-width:400px; min-width:300px; padding:14px 16px; }
.ptip { display:flex; flex-direction:column; gap:12px; }
.ptip-head { display:flex; align-items:center; gap:10px; }
.ptip-big { font-size:26px; font-weight:700; line-height:1; font-variant-numeric:tabular-nums; } .ptip-sub { color:var(--muted); font-size:12px; }
.ptip-grow { flex:1; min-width:0; display:flex; flex-direction:column; gap:3px; }
.ptip-chip { padding:2px 10px; border-radius:999px; font-size:12px; font-weight:700; background:rgba(255,255,255,.08); border:1px solid var(--line); white-space:nowrap; }
.ptip-bar { height:6px; border-radius:999px; background:rgba(255,255,255,.1); overflow:hidden; } .ptip-fill { height:100%; border-radius:999px; }
.ptip-fill.good { background:#4cc38a; } .ptip-fill.ok { background:#f0b24a; } .ptip-fill.bad { background:#ef6b6b; } .ptip-fill.none { background:var(--muted); }
.ptip-low { font-size:13px; margin-top:6px; } .ptip-low b { font-weight:700; }
.ptip-steps { margin-top:6px; padding-left:12px; border-left:2px solid var(--line); display:flex; flex-direction:column; gap:2px; font-size:13px; } .ptip-step { display:flex; justify-content:space-between; gap:18px; } .ptip-step span { color:var(--muted); } .ptip-step b { font-weight:700; } .ptip-step .st-up { color:#f0b24a; } .ptip-step .st-ok { color:#4cc38a; }
.ptip-chips { display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; } .ptip-chips .ptip-chip { color:#6aa9ff; }
.ptip-pair { display:inline-flex; align-items:baseline; gap:5px; white-space:nowrap; }
.ptip-rows { display:flex; flex-direction:column; gap:9px; padding-top:10px; border-top:1px solid var(--line); }
.ptip-row { display:grid; grid-template-columns:22px minmax(0,1fr); column-gap:10px; align-items:start; }
.ptip-label { font-size:11px; letter-spacing:.06em; text-transform:uppercase; color:var(--muted); font-weight:600; }
.ptip-value { display:flex; flex-wrap:wrap; align-items:baseline; gap:2px 10px; font-size:13px; } .ptip-value b { font-weight:700; font-size:14px; } .ptip-value span { color:var(--muted); }
.ptip-value .ptip-chip { color:inherit; }
.ptip .t-size { color:#6aa9ff; } .ptip .t-mem { color:#b48bff; } .ptip .t-time { color:#f0b24a; } .ptip .t-device { color:#4cc3d9; }
.ptip .ico-perf-good { color:#4cc38a; } .ptip .ico-perf-ok { color:#f0b24a; } .ptip .ico-perf-bad { color:#ef6b6b; }
.tip.on { opacity:1; } .tip .tone-works { color:#4cc38a; } .tip .tone-offline_only { color:#f0b24a; } .tip .tone-fails { color:#ef6b6b; }
.ico-perf-good { color:#4cc38a; } .ico-perf-ok { color:#f0b24a; } .ico-perf-bad { color:#ef6b6b; } .ico-perf-none { color:var(--muted); }
.perf-badge { display:inline-flex; align-items:center; gap:8px; padding:3px 12px 3px 8px; border-radius:999px; font-size:13px; font-weight:600; background:rgba(255,255,255,.08); border:1px solid var(--line); cursor:help; }
.perf-badge .perf-fps { font-variant-numeric:tabular-nums; } .perf-badge .perf-size { color:var(--muted); font-weight:500; font-variant-numeric:tabular-nums; }
.icon-cell { text-align:center; width:1%; white-space:nowrap; } .ico-tip { display:inline-block; cursor:help; line-height:0; }
.ico-ans { stroke-width:3; } .ico-ans-works { color:#4cc38a; } .ico-ans-offline_only { color:#f0b24a; } .ico-ans-fails { color:#ef6b6b; } .ico-ans-none { color:var(--muted); }
.mk-works { color:#4cc38a; } .mk-offline_only { color:#f0b24a; } .mk-fails { color:#ef6b6b; }
.t-works { color:#4cc38a; } .t-offline_only { color:#f0b24a; } .t-fails { color:#ef6b6b; }
.vote { display:grid; grid-template-columns:1fr auto; gap:8px 16px; align-items:center; padding:12px 16px; border-radius:12px; background:rgba(255,255,255,.04); border:1px solid var(--line); border-left:4px solid transparent; }
.vote.v-works { border-left-color:#4cc38a; } .vote.v-offline_only { border-left-color:#f0b24a; } .vote.v-fails { border-left-color:#ef6b6b; }
.vote-main { display:flex; flex-direction:column; gap:8px; min-width:0; }
.vote-title { display:flex; flex-wrap:wrap; align-items:center; gap:10px; font-size:16px; }
.ver { color:var(--muted); font-weight:500; }
.vote .btn { height:32px; padding:0 14px; font-size:13px; }
.vote .more > summary { padding:4px 12px; font-size:13px; }
.vote-meta { color:var(--muted); font-size:13px; overflow-wrap:anywhere; }
.vote-edit { grid-column:1 / -1; display:flex; flex-wrap:wrap; align-items:center; gap:14px; padding-top:10px; border-top:1px solid var(--line); }
.vote-edit[hidden] { display:none; }
.vote-edit label { display:flex; align-items:center; gap:8px; color:var(--muted); font-size:13px; }
.game-link { color:var(--text); font-weight:600; text-decoration:underline; text-decoration-color:var(--line); text-underline-offset:3px; }
.game-link:hover { text-decoration-color:currentColor; }
.player-link { color:var(--text); font-weight:600; text-decoration:underline; text-decoration-color:var(--line); text-underline-offset:3px; overflow-wrap:anywhere; }
.player-link:hover { text-decoration-color:currentColor; }
.gcard { background:linear-gradient(180deg, rgba(255,255,255,.06), rgba(255,255,255,.025)); border:1px solid var(--line); border-radius:20px; padding:22px 26px; margin:0 0 20px; box-shadow:0 8px 24px rgba(0,0,0,.18); }
.gcard > h2 { margin:0 0 16px; font-size:15px; color:var(--muted); font-weight:600; letter-spacing:.03em; text-transform:uppercase; }
.gcard-head { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:12px; margin-bottom:12px; }
.gcard-head h2 { margin:0; font-size:15px; color:var(--muted); font-weight:600; letter-spacing:.03em; text-transform:uppercase; }
.seg { display:inline-flex; border:1px solid var(--line); border-radius:999px; padding:3px; }
.seg button { background:none; border:0; color:var(--muted); font:inherit; font-size:13.5px; padding:6px 16px; border-radius:999px; cursor:pointer; }
.seg button[aria-pressed="true"] { background:rgba(255,255,255,.12); color:var(--text); }
.bars { margin:4px -10px 8px; max-width:640px; }
button.bar-row { display:grid; grid-template-columns:150px 1fr 44px 48px; gap:14px; align-items:center; width:100%; margin:3px 0; padding:9px 10px; font:inherit; font-size:14.5px; color:inherit; text-align:left; background:none; border:1px solid transparent; border-radius:12px; cursor:pointer; }
button.bar-row:hover { background:rgba(255,255,255,.04); }
button.bar-row[aria-pressed="true"] { background:rgba(255,255,255,.06); border-color:var(--line); }
.bar { width:100%; height:14px; display:block; border-radius:999px; overflow:hidden; }
.defs { position:absolute; width:0; height:0; }
.filter-note { margin:10px 0 0; font-size:13.5px; color:var(--muted); }
.filter-note button { margin-left:8px; background:none; border:1px solid var(--line); border-radius:999px; color:inherit; font:inherit; font-size:12.5px; padding:2px 12px; cursor:pointer; }
.gcard .issue-list { gap:10px; }
.gcard .chg-group { padding:12px 0; border-top:1px solid var(--line); } .gcard .chg-group:first-of-type { border-top:0; padding-top:0; }
.home-head { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; margin-bottom:12px; }
.home-head h2 { margin:0; }
.seg-fine { display:inline-flex; gap:2px; padding:2px; border:1px solid var(--line); border-radius:999px; background:rgba(255,255,255,.04); }
.seg-fine button { border:0; background:none; cursor:pointer; padding:4px 14px; border-radius:999px; font-size:13px; line-height:1.4; color:var(--muted); transition:background .15s, color .15s; }
.seg-fine button:hover { color:var(--text); }
.seg-fine button[aria-pressed="true"] { background:#fff; color:#11151c; font-weight:600; }
.hero-stats { display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:16px; margin-bottom:20px; }
.stat { position:relative; overflow:hidden; padding:20px 22px; border-radius:20px; border:1px solid var(--line); background:linear-gradient(150deg, rgba(255,255,255,.09), rgba(255,255,255,.02)); box-shadow:0 8px 24px rgba(0,0,0,.2); }
.stat::after { content:""; position:absolute; right:-30px; top:-30px; width:110px; height:110px; border-radius:50%; background:rgba(88,101,242,.18); }
.stat small { display:block; color:var(--muted); font-size:12.5px; font-weight:600; letter-spacing:.04em; text-transform:uppercase; }
.stat .stat-span { display:block; margin:3px 0 0; font-size:12px; font-weight:500; color:#fff; opacity:.92; }
.stat b { display:block; margin:6px 0 4px; font-size:34px; line-height:1.1; letter-spacing:-.02em; }
.stat span { font-size:13.5px; color:var(--muted); }
.stat .up { color:#4cc38a; } .stat .down { color:#ef6b6b; }
.home-grid .wide { grid-column:1 / -1; }
.home-grid { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:20px; margin-bottom:20px; }
@media (max-width:1100px) { .home-grid { grid-template-columns:minmax(0,1fr); } }
.home-grid .gcard { margin:0; }
.stat-table { width:100%; border-collapse:collapse; } .stat-table th { color:var(--muted); font-size:12.5px; font-weight:600; text-align:right; padding:0 8px 8px; } .stat-table th:first-child { text-align:left; }
.stat-table { table-layout:fixed; } .stat-table th:first-child, .stat-table td:first-child { width:34%; }
.stat-table td { text-align:right; padding:10px 6px; border-top:1px solid var(--line); font-size:15px; } .stat-table td:first-child { text-align:left; color:var(--muted); font-size:14px; }
.stat-table b { font-size:19px; } .stat-table small { display:block; color:var(--muted); font-size:12px; }
.line-works { fill:none; stroke:#4cc38a; stroke-width:2; } .line-offline_only { fill:none; stroke:#f0b24a; stroke-width:2; } .line-fails { fill:none; stroke:#ef6b6b; stroke-width:2; }
.evo-hit { fill:transparent; } .evo-day:hover .evo-hit, .evo-day:focus .evo-hit { fill:rgba(255,255,255,.06); } .evo-day { outline:none; } .evo-dot { opacity:0; stroke:#1e2230; stroke-width:1.5; } .evo-day:hover .evo-dot, .evo-day:focus .evo-dot { opacity:1; }
.dot-pt-works { fill:#4cc38a; } .dot-pt-offline_only { fill:#f0b24a; } .dot-pt-fails { fill:#ef6b6b; }
.axis { stroke:rgba(255,255,255,.1); stroke-width:1; } .axis-text { fill:#98a2b3; font-size:9px; }
.barstack { display:flex; gap:2px; height:14px; border-radius:999px; overflow:hidden; background:rgba(255,255,255,.07); }
.barstack-part { display:flex; align-items:center; justify-content:center; flex-basis:0; min-width:18px; overflow:hidden; font-size:11px; font-weight:700; color:#10131a; text-shadow:0 1px 0 rgba(255,255,255,.25); }
.barstack-part.seg-works { background:linear-gradient(180deg,#6ee7b0,#37a972); } .barstack-part.seg-offline_only { background:linear-gradient(180deg,#f8cd75,#dc9a2f); } .barstack-part.seg-fails { background:linear-gradient(180deg,#fa9494,#dc5252); }
.device-title { max-width:100%; height:42px; padding:0 40px 0 16px; border:1px solid var(--line); border-radius:999px; background:rgba(15,19,27,.55); color:inherit; font:inherit; font-size:20px; font-weight:700; cursor:pointer; }
.device-title option, .device-title optgroup { background:#1b2130; font-size:15px; font-weight:500; }
.device-pick { height:34px; padding:0 34px 0 14px; border:1px solid var(--line); border-radius:999px; background:rgba(15,19,27,.55); color:inherit; font:inherit; font-size:13.5px; cursor:pointer; }
.device-pick option { background:#1b2130; }
.legend.key { margin:0 0 14px; } .dot-accent { background:#7f8fd4; }
.who-dev { display:flex; flex-wrap:wrap; gap:4px 8px; margin-top:3px; font-size:12px; } .who-dev .ver-link { color:var(--muted); }
.top-head { display:block; margin:14px 0 4px; font-size:12.5px; font-weight:700; letter-spacing:.04em; text-transform:uppercase; } .top-head:first-child { margin-top:0; }
.top-head.ok { color:#6ee7b0; } .top-head.bad { color:#fa9494; }
.headline { margin:12px 0 14px; font-size:15px; } .headline b { font-size:22px; margin-right:4px; }
.sort-row { margin:0 0 12px; }
.gb-row { display:grid; grid-template-columns:minmax(120px,1.4fr) 2fr minmax(74px,auto); gap:14px; align-items:center; padding:6px 0; font-size:14px; } .gb-row small { text-align:right; } .gb .top-head { margin-top:16px; } .gb:first-child .top-head { margin-top:0; }
.top-table { table-layout:fixed; } .top-table th:nth-child(1), .top-table td:nth-child(1) { width:46%; } .top-table th:nth-child(n+2), .top-table td:nth-child(n+2) { width:18%; }
.top-table tr.sec td { padding-top:16px; border-top:0; font-size:12.5px; font-weight:700; letter-spacing:.04em; text-transform:uppercase; text-align:left; } .top-table tr.sec.ok td { color:#6ee7b0; } .top-table tr.sec.bad td { color:#fa9494; }
.adopt .upd { min-width:200px; } .adopt .upd .bar { width:120px; display:inline-block; vertical-align:middle; margin-right:10px; } .adopt .upd b { vertical-align:middle; }
.rate.ongoing { opacity:.6; }
.rate { display:inline-block; min-width:52px; padding:2px 10px; border-radius:999px; font-weight:700; font-size:13.5px; text-align:center; }
.rate.hi { background:rgba(76,195,138,.18); color:#6ee7b0; } .rate.mid { background:rgba(240,178,74,.18); color:#f8cd75; } .rate.lo { background:rgba(239,107,107,.18); color:#fa9494; }
.adopt { table-layout:auto; } .adopt th, .adopt td { text-align:left !important; width:auto !important; }
.legend { display:flex; flex-wrap:wrap; gap:6px 18px; margin:10px 0 0; font-size:13.5px; } .legend i { display:inline-block; width:10px; height:10px; border-radius:50%; margin-right:6px; }
.rank { width:100%; border-collapse:collapse; } .rank td, .rank th { padding:9px 8px; border-top:1px solid var(--line); text-align:right; font-size:14px; } .rank th { color:var(--muted); font-size:12.5px; font-weight:600; border-top:0; } .rank td:first-child, .rank th:first-child { text-align:left; }
.dev-group + .dev-group { margin-top:18px; }
.dev-brand { display:block; margin:0 0 4px; font-size:12.5px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; color:var(--muted); }
.dev-row { display:grid; grid-template-columns:minmax(150px,210px) 1fr minmax(190px,auto); gap:14px; align-items:center; padding:8px 0; font-size:14px; }
.scroll-list { max-height:430px; overflow:auto; padding-right:6px; }
.chips { display:flex; flex-wrap:wrap; margin:8px 0 0; }
.chg-chip { display:inline-flex; align-items:center; gap:6px; padding:4px 12px; border-radius:999px; border:1px solid var(--line); margin:4px 8px 0 0; font-size:13.5px; }
tr.replaced td { opacity:.5; }
td.answer-cell { width:56px; white-space:nowrap; } .answer-mark { position:relative; display:inline-flex; }
.fixed-mark { position:absolute; right:-14px; bottom:-6px; font-size:13px; line-height:1; cursor:help; }
button.privacy { appearance:none; box-sizing:border-box; width:34px; height:34px; padding:0; border:1px solid rgba(255,255,255,.14); border-radius:50%; background:rgba(255,255,255,.06); color:inherit; box-shadow:none; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; flex:none; }
button.privacy:hover { background:rgba(255,255,255,.12); } button.privacy[aria-pressed="true"] { background:rgba(140,150,255,.22); border-color:rgba(140,150,255,.55); }
button.privacy .eye-off, button.privacy[aria-pressed="true"] .eye-open { display:none; } button.privacy[aria-pressed="true"] .eye-off { display:block; }
/* For a screenshot: the id of a player is painted over (a Discord name stays), with a solid block and not a blur, which can sometimes be read back. */
html.private .pii { color:transparent !important; -webkit-text-fill-color:transparent !important; text-shadow:none !important; text-decoration:none !important; background-color:#3a4050 !important; border-radius:6px; user-select:none; caret-color:transparent; }
.upd .bar-box { position:relative; display:inline-flex; vertical-align:middle; } .upd .bar-box .bar { height:20px; } .upd .bar-count { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; font-size:11px; font-weight:600; color:#fff; text-shadow:0 1px 2px rgba(0,0,0,.5); pointer-events:none; font-variant-numeric:tabular-nums; }
.fold-cell { width:44px; text-align:right; } button.fold { appearance:none; box-sizing:border-box; width:32px; height:32px; min-width:32px; min-height:0; padding:0; border:1px solid rgba(255,255,255,.14); border-radius:50%; background:rgba(255,255,255,.06); color:inherit; box-shadow:none; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; transition:background .15s ease, border-color .15s ease; } button.fold:hover { background:rgba(255,255,255,.12); border-color:rgba(255,255,255,.25); } button.fold svg { display:block; transition:transform .15s ease; } button.fold[aria-expanded="true"] svg { transform:rotate(90deg); }
.chg-chip.worse { border-color:rgba(239,107,107,.45); background:rgba(239,107,107,.09); } .chg-chip.better { border-color:rgba(76,195,138,.45); background:rgba(76,195,138,.09); }
.chg-chip .arrow-worse { color:#ef6b6b; } .chg-chip .arrow-better { color:#4cc38a; }
.vstats { display:grid; grid-template-columns:repeat(3,1fr); gap:10px; margin:6px 0 16px; }
.vstat { padding:12px 14px; border-radius:14px; border:1px solid var(--line); background:rgba(255,255,255,.04); } .vstat b { display:block; font-size:24px; line-height:1.15; } .vstat small { color:var(--muted); font-size:12px; }
.vstat.ok { border-color:rgba(76,195,138,.5); background:rgba(76,195,138,.10); } .vstat.mid { border-color:rgba(240,178,74,.5); background:rgba(240,178,74,.10); } .vstat.old { border-color:rgba(239,107,107,.5); background:rgba(239,107,107,.10); }
.tag-latest { margin-left:8px; padding:1px 9px; border-radius:999px; background:rgba(76,195,138,.18); color:#6ee7b0; font-size:11.5px; font-weight:700; letter-spacing:.04em; }
.rank { table-layout:fixed; } .rank th:nth-child(1), .rank td:nth-child(1) { width:34%; } .rank th:nth-child(2), .rank td:nth-child(2) { width:11%; } .rank th:nth-child(3), .rank td:nth-child(3) { width:27%; } .rank th:nth-child(4), .rank td:nth-child(4), .rank th:nth-child(5), .rank td:nth-child(5) { width:14%; }
.rank .bar { width:100%; } .rank .player-cell small { overflow-wrap:anywhere; }
.home-grid > * { min-width:0; } .gcard { min-width:0; }
.rank td.split { text-align:left; }
.new-list { margin:8px 0 0; padding:0; list-style:none; font-size:14px; } .new-list li { margin:5px 0; }
.bar-track { fill:rgba(255,255,255,.07); } .bar-fill.bar-accent { fill:url(#g-accent); } .dot-works { background:#4cc38a; } .dot-offline_only { background:#f0b24a; } .dot-fails { background:#ef6b6b; } .evo { width:100%; height:auto; display:block; } .ver-only { grid-template-columns:110px 1fr 44px 150px; }
.bar-fill.bar-works, .seg-works { fill:url(#g-works); } .bar-fill.bar-offline_only, .seg-offline_only { fill:url(#g-offline); } .bar-fill.bar-fails, .seg-fails { fill:url(#g-fails); }
.bars-sum { margin:2px 0 14px; font-size:13px; }
.vchart { margin:4px 0 4px; max-width:760px; }
.vrow { display:grid; grid-template-columns:110px 1fr 60px 200px; gap:14px; align-items:center; margin:9px 0; font-size:14px; }
.vrow.thin { opacity:.55; }
.up { color:#4cc38a; } .down { color:#ef6b6b; }
.trend-better { color:#4cc38a; } .trend-worse { color:#ef6b6b; }
.chg-group { margin:0; } .chg-pair { font-weight:600; margin-right:10px; }
.chg-tag { display:inline-block; padding:1px 9px; border-radius:999px; font-size:12.5px; margin-right:6px; border:1px solid var(--line); }
.chg-tag.worse { color:#ef6b6b; border-color:rgba(239,107,107,.4); } .chg-tag.better { color:#4cc38a; border-color:rgba(76,195,138,.4); }
.chg-list { margin:6px 0 2px 4px; padding:0; list-style:none; font-size:13.5px; } .chg-list li { margin:3px 0; }
.ver-link { color:inherit; text-decoration:underline; text-decoration-color:var(--line); text-underline-offset:3px; }
.ver-link:hover { text-decoration-color:currentColor; }
.player-cell small { display:block; font-size:12px; font-family:ui-monospace, SFMono-Regular, Menlo, monospace; }
.player-edit { display:flex; flex-wrap:wrap; gap:10px; align-items:center; margin:6px 0 18px; }
.player-edit .field { width:min(340px, 100%); cursor:text; }
.dev { margin-top:6px; max-width:230px; white-space:normal; line-height:1.3; }
.dev-name { font-size:13px; font-weight:600; }
.dev-code { font-size:12px; color:var(--muted); font-family:ui-monospace, SFMono-Regular, Menlo, monospace; overflow-wrap:anywhere; }
.mono { font-family:ui-monospace, SFMono-Regular, Menlo, monospace; font-size:13px; }
select.ans-works { color:#4cc38a; } select.ans-offline_only { color:#f0b24a; } select.ans-fails { color:#ff8a8a; }
.multi { position:relative; }
.multi > summary { list-style:none; cursor:pointer; height:38px; display:inline-flex; align-items:center; gap:8px; padding:0 14px; background:#0f131b; border:1px solid var(--line); border-radius:10px; min-width:220px; }
.multi > summary::after { content:"\\25BE"; margin-left:auto; color:var(--muted); }
.multi-menu { position:absolute; left:0; top:110%; z-index:6; min-width:290px; display:grid; gap:2px; padding:8px; background:#1b2130; border:1px solid var(--line); border-radius:10px; }
.multi-menu label { display:flex; align-items:center; gap:10px; padding:5px 8px; border-radius:6px; cursor:pointer; }
.multi-menu label:hover { background:rgba(255,255,255,.07); }
.more { position:relative; }
.more > summary { list-style:none; cursor:pointer; padding:7px 14px; border-radius:999px; border:1px solid var(--line); background:rgba(255,255,255,.07); font-weight:700; }
.more-menu { position:absolute; right:0; top:110%; z-index:5; background:#1b2130; border:1px solid var(--line); border-radius:10px; padding:6px; }
.add .field.wide { width:280px; }
.chip { padding:3px 12px; border-radius:999px; background:rgba(255,255,255,.08); border:1px solid var(--line); font-size:13px; }
.add .field { width:210px; height:38px; cursor:text; }
.add { display:flex; flex-wrap:wrap; gap:10px; align-items:center; padding:12px; border:1px dashed var(--line); border-radius:12px; margin-bottom:16px; }
select, .field { cursor:pointer; }
select {
  height:38px; padding:0 38px 0 12px; border:1px solid var(--line); border-radius:10px; appearance:none; -webkit-appearance:none;
  background:#0f131b url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5l5 5 5-5' fill='none' stroke='%2398a2b3' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") no-repeat right 14px center / 12px 8px;
}
select.field { padding-right:38px; }
.btn { height:38px; padding:0 16px; border-radius:var(--r-pill); border:1px solid var(--line); background:rgba(255,255,255,.07); cursor:pointer; font-weight:600; }
.btn:hover { background:rgba(255,255,255,.15); }
.btn.fill { background:#fff; color:#111; border-color:transparent; }
.btn.danger { color:#ff8a8a; }
.btn[disabled] { opacity:.4; cursor:default; }
table { width:100%; border-collapse:collapse; }
th { text-align:left; color:var(--muted); font-weight:500; font-size:13px; padding:6px 8px; }
td { padding:8px; border-top:1px solid var(--line); vertical-align:middle; }
td { white-space:nowrap; }
.actions { display:flex; gap:6px; flex-wrap:nowrap; }
.filters { display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin:12px 0; }
.filters .field { width:auto; flex:1 1 180px; min-width:150px; max-width:260px; }
.filters .count { color:var(--muted); }
.ac { position:relative; flex:1 1 180px; min-width:150px; max-width:260px; }
.filters .ac .field { width:100%; min-width:0; max-width:none; }
.ac-menu { position:absolute; top:calc(100% + 4px); left:0; min-width:100%; width:max-content; max-width:380px; max-height:320px; overflow:auto; z-index:30; padding:4px; border:1px solid var(--line); border-radius:var(--r-control); background:#1b2130; box-shadow:0 10px 30px rgba(0,0,0,.45); }
.ac-item { display:flex; align-items:center; gap:10px; width:100%; padding:5px 8px; border:0; border-radius:8px; background:none; color:inherit; font:inherit; text-align:left; cursor:pointer; }
.ac-item:hover, .ac-item.active { background:rgba(255,255,255,.1); }
.ac-item img { width:22px; height:32px; object-fit:cover; border-radius:4px; background:#0f131b; flex:none; }
.ac-mark { display:inline-flex; width:22px; justify-content:center; flex:none; }
.ac-item .discord-icon { margin:0; }
.selbar { display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin:0 0 12px; padding:8px 12px; border:1px solid var(--line); border-radius:var(--r-control); background:rgba(255,255,255,.04); }
.selbar .count { color:var(--muted); margin-right:auto; }
.check-cell { width:34px; text-align:center; }
.check-cell input { width:18px; height:18px; cursor:pointer; accent-color:#fff; }
.btn.icon { width:38px; padding:0; display:inline-flex; align-items:center; justify-content:center; }
.scroll { overflow-x:auto; }
.gap { margin-top:24px; }
.langs { display:grid; grid-template-columns:1fr 1fr; gap:16px; }
.lang { display:flex; flex-direction:column; gap:8px; min-width:0; }
.lang p { margin:0; white-space:normal; overflow-wrap:anywhere; }
.reason { border:1px solid var(--line); border-radius:12px; padding:12px 14px; margin-bottom:12px; }
.reason-head { display:flex; flex-wrap:wrap; align-items:center; gap:10px; margin-bottom:10px; }
.reason-head .spacer, .entry .spacer { flex:1; }
.entry { display:flex; flex-direction:column; gap:10px; padding:12px 0; border-top:1px solid var(--line); }
.entry-top { display:flex; align-items:baseline; gap:10px; }
.entry-controls { display:flex; flex-wrap:wrap; align-items:center; gap:10px; }
.dev-box { position:relative; display:flex; flex-wrap:wrap; align-items:center; gap:6px; min-width:260px; flex:1; max-width:560px; padding:5px 8px; background:rgba(15,19,27,.55); border:1px solid var(--line); border-radius:18px; }
.dev-box:focus-within { border-color:rgba(255,255,255,.4); }
.dev-chips { display:contents; }
.dev-chip { display:inline-flex; align-items:center; gap:4px; padding:3px 6px 3px 12px; border-radius:999px; background:#fff; color:#11151c; font-size:13px; font-weight:600; }
.dev-x { border:0; background:none; color:#11151c; cursor:pointer; font-size:16px; line-height:1; padding:0 4px; border-radius:999px; }
.dev-x:hover { background:rgba(0,0,0,.12); }
.dev-input { flex:1; min-width:150px; height:26px; border:0; background:none; outline:0; font-size:14px; }
/* The box is the only frame: the inputs of a form (.stack, .notice-field) must not draw a second one inside it. */
.dev-box input.dev-input { width:auto; padding:0 6px; border:0; border-radius:0; background:none; font-size:14px; }
.dev-menu { position:absolute; left:0; top:calc(100% + 6px); z-index:30; min-width:100%; max-height:280px; overflow:auto; padding:6px; background:#171c22; border:1px solid var(--line); border-radius:14px; box-shadow:0 14px 34px rgba(0,0,0,.45); }
.dev-menu[hidden] { display:none; }
.dev-option { display:block; width:100%; text-align:left; border:0; background:none; color:var(--text); cursor:pointer; padding:7px 10px; border-radius:9px; font-size:14px; }
.dev-option:hover { background:rgba(255,255,255,.1); }
.dev-option.is-group { font-weight:700; }
.dev-none { margin:6px 10px; font-size:13px; }
.check { display:inline-flex; align-items:center; gap:6px; cursor:pointer; }
@media (max-width:700px) { .langs { grid-template-columns:1fr; } }
.stack { flex-direction:column; align-items:stretch; }
.tabs { display:flex; gap:6px; margin:0 0 16px; border-bottom:1px solid var(--line); }
.tab { background:none; border:0; border-bottom:2px solid transparent; color:inherit; font:inherit; font-size:15px; padding:8px 14px; cursor:pointer; opacity:.65; margin-bottom:-1px; }
.tab:hover { opacity:1; }
.tab[aria-selected="true"] { opacity:1; font-weight:600; border-bottom-color:var(--text); }
details.fold > summary { cursor:pointer; list-style:none; display:flex; align-items:center; flex-wrap:wrap; gap:10px; padding:6px 0; }
details.fold > summary::-webkit-details-marker { display:none; }
details.fold > summary::before { content:"\\25B8"; display:inline-block; width:1em; opacity:.7; transition:transform .15s; }
details.fold[open] > summary::before { transform:rotate(90deg); }
details.fold[hidden] { display:none; }
details.fold.entry { display:block; padding:4px 0; }
details.fold.entry > summary { font-size:14px; }
details.fold.entry > :not(summary) { margin-top:10px; }
details.fold.entry > .entry-controls { margin-top:12px; }
details.fold.entry > .notice-field { margin-bottom:12px; }
/* The first message of a block has the block's own edge above it: no second line. */
.incompat-body > .entry:first-child, .reason > .entry:first-child { border-top:0; }
.new-message-block { display:flex; flex-direction:column; align-items:flex-start; gap:12px; margin-bottom:12px; }
.incompat-body > .new-message-block { margin-bottom:0; }
.new-message { display:flex; gap:12px; align-self:stretch; }
.new-message[hidden] { display:none; }
.perf-sum img { width:22px; height:32px; object-fit:cover; border-radius:4px; flex:none; }
.perf-steady { display:inline-flex; align-items:center; gap:10px; }
.perf-steady .pad-track { width:160px; }
.perf-steady b { min-width:46px; text-align:right; font-variant-numeric:tabular-nums; }
.smooth-row { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr) 60px; align-items:center; gap:10px; margin:6px 0; font-size:14px; } .smooth-row b { text-align:right; }
.gcard[hidden] { display:none; }
.pad-bar.perf-good { background:#4cc38a; } .pad-bar.perf-ok { background:#f0b24a; } .pad-bar.perf-bad { background:#ef6b6b; }
.perf-lines { display:flex; flex-direction:column; gap:8px; padding-left:26px; }
.perf-line { display:grid; grid-template-columns:minmax(80px,120px) 52px minmax(120px,180px) 150px auto 70px auto; align-items:center; justify-content:start; gap:12px; font-size:14px; }
.perf-line .pad-track { width:110px; } .perf-line .perf-badge { white-space:nowrap; }
.perf-players { width:80px; text-align:right; }
.perf-changed { display:inline-flex; align-items:center; gap:6px; padding:2px 10px; border-radius:999px; font-size:12px; font-weight:600; color:#6aa9ff; background:rgba(106,169,255,.12); border:1px solid rgba(106,169,255,.35); cursor:help; white-space:nowrap; }
.perf-json { margin:0; padding:10px 12px; border-radius:8px; background:rgba(255,255,255,.05); border:1px solid var(--line); font-size:12px; overflow:auto; user-select:text; }
.perf-system { color:#aab2c3; background:rgba(255,255,255,.06); border-color:var(--line); }
.perf-seg { display:inline-flex; border:1px solid var(--line); border-radius:999px; overflow:hidden; } .perf-seg button { border:0; background:transparent; color:var(--muted); padding:6px 16px; font:inherit; font-weight:600; cursor:pointer; } .perf-seg button[aria-pressed=true] { background:rgba(255,255,255,.12); color:inherit; }
.perf-group-count { color:var(--muted); font-size:13px; min-width:80px; text-align:right; white-space:nowrap; }
.perf-mid-multi > span { display:block; } .perf-mid-multi b { font-size:13px; }
.perf-mid { display:inline-flex; flex-direction:column; min-width:150px; line-height:1.25; font-variant-numeric:tabular-nums; white-space:nowrap; } .perf-mid b { font-weight:700; } .perf-mid small { color:var(--muted); font-size:12px; }
.tested-tip { display:flex; flex-direction:column; gap:4px; }
.tip .mk-works { color:#4cc38a; } .tip .mk-offline_only { color:#f0b24a; } .tip .mk-fails { color:#ef6b6b; }
.tip.rich:has(.tested-tip) { min-width:0; }
.chg-tested { text-decoration:underline dotted; text-underline-offset:4px; cursor:help; }
.pad-row { display:flex; align-items:center; border:1px solid var(--line); border-radius:12px; background:rgba(255,255,255,.04); }
.pad-row .pad-tile { flex:1; min-width:0; border-color:transparent; background:transparent; }
.pad-use { display:flex; flex:none; flex-direction:column; align-items:center; gap:4px; width:190px; padding:8px 12px 8px 0; }
.pad-use-buttons { display:flex; gap:6px; }
.btn.pad-default { height:30px; padding:0 10px; font-size:13px; }
.btn.pad-default[aria-pressed="true"] { background:rgba(122,211,155,.24); border-color:#7ad39b; color:#c4f1d6; }
@media (max-width:760px) { .pad-row { flex-direction:column; align-items:stretch; } .pad-use { width:auto; padding:0 12px 10px; } }
.pad-tile { display:flex; align-items:center; gap:10px; width:100%; padding:10px 12px; border:1px solid var(--line); border-radius:12px; background:rgba(255,255,255,.04); color:inherit; font:inherit; text-align:left; cursor:pointer; }
.pad-tile:hover, .pad-tile:focus-visible { border-color:rgba(255,255,255,.45); background:rgba(255,255,255,.1); }
.pad-name { font-weight:600; }
.pad-list { display:flex; flex-direction:column; gap:8px; }
.pad-mark { display:flex; flex:none; align-items:center; justify-content:center; width:34px; height:34px; border-radius:10px; color:#0f131b; font-weight:800; }
.pad-mark.auto { font-size:11px; }
.pad-main { flex:1; display:flex; flex-direction:column; gap:4px; min-width:0; }
.pad-track { display:block; height:8px; border-radius:999px; background:rgba(255,255,255,.08); overflow:hidden; }
.pad-bar { display:block; height:100%; border-radius:999px; }
.pad-share { display:flex; flex:none; flex-direction:column; align-items:flex-end; width:90px; }
/* The same width on every line, so the tracks of the shares start and end together and can be compared. */
.pad-tile > .counts { flex:none; width:190px; justify-content:flex-end; flex-wrap:wrap; }
.pad-pop { position:fixed; z-index:60; width:min(800px, calc(100vw - 16px)); max-height:calc(100vh - 16px); overflow:auto; display:flex; flex-direction:column; gap:10px; padding:16px; pointer-events:none; background:#171c26; border:1px solid rgba(255,255,255,.22); border-radius:18px; box-shadow:0 24px 60px rgba(0,0,0,.6); }
.pad-hands { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
.pad-hand { display:flex; flex-direction:column; align-items:center; gap:6px; }
.pad-art { width:100%; height:auto; }
.pad-nowhere { display:flex; flex-wrap:wrap; align-items:center; gap:8px; font-size:13px; }
.pad-lost { padding:3px 10px; border-radius:999px; background:rgba(255,90,90,.2); border:1px solid #ff6b6b; font-weight:600; }
details.reason.fold > summary strong { font-size:16px; }
details.reason.fold[open] > summary { border-bottom:1px solid var(--line); margin-bottom:6px; padding-bottom:10px; }
.entry-sum .spacer { flex:1; }
.list-tools { display:flex; flex-wrap:wrap; gap:8px; margin:0 0 14px; }
.list-filter { flex:1; min-width:240px; box-sizing:border-box; font:inherit; font-size:14px; color:inherit; background:rgba(255,255,255,.06); border:1px solid var(--line); border-radius:99px; padding:8px 14px; }
.chip.tone-warning { color:#ffb86b; }
.chip.tone-info { color:#8ec5ff; }
.notice-fields { display:flex; flex-direction:column; gap:12px; width:100%; }
.notice-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:12px; }
.notice-field { display:flex; flex-direction:column; gap:4px; min-width:0; font-size:13px; }
.notice-field input, .notice-field textarea, .notice-field select { width:100%; box-sizing:border-box; font:inherit; font-size:14px; color:inherit; background:rgba(255,255,255,.06); border:1px solid var(--line); border-radius:8px; padding:7px 10px; }
.notice-field textarea { resize:vertical; }
.notice-add { align-items:stretch; }
.stack input, .stack textarea { font:inherit; color:inherit; background:rgba(255,255,255,.06); border:1px solid var(--line); border-radius:8px; padding:6px 10px; }
.pill { display:inline-flex; align-items:center; gap:6px; padding:2px 10px; border-radius:999px; font-size:13px; font-weight:600; background:rgba(255,255,255,.08); border:1px solid var(--line); }
.pill.launch { font-weight:500; }
.launch-default { display:flex; flex-direction:column; gap:8px; border-top:1px solid var(--line); padding-top:8px; }
.launch-default .tgl-row { cursor:default; }
.launch-edit { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
.launch-edit .field { flex:1; min-width:220px; width:auto; }
.btn.with-icon { display:inline-flex; align-items:center; gap:8px; }
.pill.v-works { color:#4cc38a; } .pill.v-offline_only { color:#f0b24a; } .pill.v-fails { color:#ef6b6b; } .pill.v-none { color:var(--muted); font-weight:500; }
.rep-chart { display:flex; align-items:flex-end; gap:18px; overflow-x:auto; padding:6px 2px 4px; } .rep-col { display:flex; flex-direction:column; align-items:center; justify-content:flex-end; flex:none; min-width:64px; max-width:96px; } .rep-card { margin:0 0 14px; padding:14px 18px 10px; } .rep-pair { display:flex; align-items:flex-end; gap:6px; } .rep-one { display:flex; flex-direction:column; align-items:center; justify-content:flex-end; } .rep-bar { width:34px; border-radius:6px 6px 0 0; } .rep-bar.wait { background:var(--warn); } .rep-bar.done { background:rgba(255,255,255,.28); } .rep-nums { font-size:12.5px; font-weight:700; margin-bottom:4px; white-space:nowrap; } .rep-nums .todo-n { color:var(--warn); } .rep-name { font-size:12px; color:var(--muted); text-align:center; margin-top:6px; line-height:1.2; word-break:break-word; } .rep-legend { display:flex; gap:16px; font-size:12.5px; color:var(--muted); margin:0 0 4px; } .rep-legend .k-wait { background:var(--warn); } .rep-legend .k-done { background:rgba(255,255,255,.28); } .rep-legend i { display:inline-block; width:10px; height:10px; border-radius:3px; margin-right:6px; }
.todo { display:inline-flex; align-items:center; gap:6px; color:var(--warn); font-weight:600; font-size:13px; }
.todo::before { content:""; width:9px; height:9px; border-radius:50%; background:var(--warn); }
tr.waiting td:first-child { border-left:4px solid var(--warn); }
.chip[aria-pressed="true"] { background:#fff; color:#111; border-color:transparent; }
button.chip { cursor:pointer; font:inherit; color:inherit; }
.day { margin:16px 0 6px; color:var(--muted); font-size:13px; font-weight:600; }
.badge { display:inline-block; min-width:20px; padding:1px 7px; margin-left:8px; border-radius:999px; background:var(--warn); color:#10131a; font-size:12px; font-weight:800; text-align:center; }
.game .wait { width:10px; height:10px; border-radius:50%; background:var(--warn); flex:none; }
a.btn { display:inline-flex; align-items:center; text-decoration:none; }
.state { font-size:13px; color:var(--warn); }
.toast { position:fixed; right:20px; bottom:20px; padding:10px 16px; border-radius:12px; background:#1f2633; border:1px solid var(--line); opacity:0; transition:opacity .2s; pointer-events:none; }
.toast.show { opacity:1; }
.toast.bad { border-color:#d93a3a; }
</style>
</head>
<body class="test">
<svg class="defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>
  <linearGradient id="g-works" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6ee7b0"/><stop offset="1" stop-color="#37a972"/></linearGradient>
  <linearGradient id="g-offline" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8cd75"/><stop offset="1" stop-color="#dc9a2f"/></linearGradient>
  <linearGradient id="g-fails" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fa9494"/><stop offset="1" stop-color="#dc5252"/></linearGradient>
  <linearGradient id="g-accent" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9aa8ff"/><stop offset="1" stop-color="#5865f2"/></linearGradient>
</defs></svg>
<div class="banner" id="banner">
  <a class="brand" id="brand" href="/console" aria-label="GamePort console">
    <svg viewBox="0 0 512 512" width="30" height="30" aria-hidden="true"><rect width="512" height="512" rx="112" fill="#222932"/><path d="M348.2,173 A124,124 0 1 0 380,256 L272,256" fill="none" stroke="#F5F5F7" stroke-width="48" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(-12)"><path d="M206,214 L206,298 Q206,312 218,305 L284,263 Q294,256 284,249 L218,207 Q206,200 206,214 Z" fill="#F5F5F7" stroke="#F5F5F7" stroke-width="8" stroke-linejoin="round"/></g></svg>
  </a>
  <div class="switch" role="group" aria-label="Environment">
    <button type="button" id="b-test" aria-pressed="true">TEST</button>
    <button type="button" id="b-prod" aria-pressed="false">PRODUCTION</button>
  </div>
  <nav class="pages" aria-label="Pages">
    <a class="banner-btn" id="latest" href="/console/test/reports"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 12h6M9 16h6"/></svg>Reports<span class="badge" id="latest-count" hidden></span></a>
    <a class="banner-btn" id="players" href="/console/test/players"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-6 6.5-6s6.5 2.5 6.5 6"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.5 0 4.5 2 4.5 5"/></svg>Players</a>
    <a class="banner-btn" id="incompatible" href="/console/test/incompatible"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/></svg>Incompatible games</a>
    <a class="banner-btn" id="performance" href="/console/test/performance"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17a8 8 0 1116 0"/><path d="M12 17l4-5"/></svg>Performance</a>
    <a class="banner-btn" id="notices" href="/console/test/notices"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/></svg>Messages on a game</a>
    <a class="banner-btn" id="defaults" href="/console/test/defaults"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h8M18 6h2M4 12h2M12 12h8M4 18h10M20 18h0"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/></svg>Game settings</a>
  </nav>
  <button type="button" id="privacy" class="privacy" aria-pressed="false" aria-label="Hide private data" title="Hide private data">
    <svg class="eye-open" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>
    <svg class="eye-off" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.8M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18"/></svg>
  </button>
  <div class="seg-fine lang-pick" id="lang" role="group" aria-label="Language">
    <button type="button" data-lang="fr" aria-pressed="false">FR</button>
    <button type="button" data-lang="en" aria-pressed="false">EN</button>
  </div>
</div>
<main>
  <section class="panel">
    <h2>Games <small class="muted" id="gcount"></small></h2>
    <input type="search" id="q" placeholder="Search a game" autocomplete="off" aria-label="Search a game">
    <div class="filter-row">
      <select id="device" class="device-filter" aria-label="Device"><option value="all">All devices</option></select>
      <details class="sbox" id="status"><summary id="status-label" aria-label="Status of the games">All statuses</summary><div class="sbox-menu" id="status-menu"></div></details>
    </div>
    <button type="button" class="btn block" id="only" aria-pressed="false">Only games with votes</button>
    <div class="filter-row mine-row">
      <button type="button" class="btn block" id="mine" aria-pressed="false">My games <span id="mine-count"></span></button>
      <details class="sbox" id="mine-box"><summary aria-label="List of my games">My list</summary><div class="sbox-menu mine-menu"><textarea id="mine-text" rows="6" placeholder="App ids of my games, separated by spaces, commas or lines. The list is kept as soon as it is pasted." aria-label="App ids of my games"></textarea></div></details>
    </div>
    <div class="games" id="games"></div>
  </section>
  <section class="panel" id="detail"><p class="muted">Pick a game.</p></section>
</main>
<div class="toast" id="toast" role="status"></div>
<script nonce="${nonce}">
"use strict";
// ---- Language: English (as written in the page) or French, picked at the top and remembered in this browser. Everything visible is translated after it is drawn:
// the fixed texts by the dictionary below, the sentences made of a number and a word by the rules, and what the developer or a player wrote (names, labels) is left alone.
var LANG = "en";
try {
  var savedLang = localStorage.getItem("gp-console-lang");
  LANG = savedLang === "fr" || savedLang === "en" ? savedLang : String(navigator.language || "").slice(0, 2) === "fr" ? "fr" : "en";
} catch (e) { LANG = "en"; }

var FR = {
  "GamePort console": "Console GamePort", "Environment": "Environnement", "Pages": "Pages", "Language": "Langue", "Period": "Période",
  "Search a game": "Rechercher un jeu", "Device": "Appareil", "Status of the games": "Statut des jeux", "Games": "Jeux",
  "Home": "Accueil", "Reports": "Rapports", "What is new": "Nouveautés", "Incompatibility reasons": "Raisons d'incompatibilité", "Game settings": "Réglages des jeux",
  "Only games with votes": "Seulement les jeux avec des votes", "Pick a game.": "Choisir un jeu.", "All devices": "Tous les appareils", "All statuses": "Tous les statuts",
  "Works": "Marche", "Offline only": "Hors ligne seulement", "Does not work": "Ne marche pas", "Works offline only": "Marche hors ligne seulement",
  "Work": "Marchent", "Work offline only": "Marchent hors ligne seulement", "Do not work": "Ne marchent pas", "No vote": "Aucun vote", "no vote": "aucun vote",
  "Passthrough": "Passthrough", "Saved": "Enregistré", "Removed": "Retiré", "Deleted": "Supprimé", "Edit": "Modifier", "Delete": "Supprimer", "Remove": "Retirer", "Save": "Enregistrer",
  "Game": "Jeu", "Setting": "Réglage", "Since": "Depuis", "Player": "Joueur", "Day": "Jour", "Answer": "Réponse", "State": "État", "Size": "Taille", "Problems": "Problèmes", "Report": "Rapport",
  "Reopen": "Rouvrir", "Libraries": "Bibliothèques", "Older than 1 week": "Plus d'une semaine", "Older than 2 weeks": "Plus de 2 semaines", "Older than 1 month": "Plus d'un mois", "Any age": "Toutes les dates", "Type": "Type", "All types": "Tous les types", "Reports only": "Rapports seulement", "Libraries only": "Bibliothèques seulement", "Mark selection handled": "Marquer la sélection comme traitée", "Reopen selection": "Rouvrir la sélection", "Already handled": "Déjà traité", "Nothing to reopen": "Rien à rouvrir", "Age": "Ancienneté", "Search a player": "Rechercher un joueur", "Search a device": "Rechercher un appareil", "Select all": "Tout sélectionner", "Select": "Sélectionner", "Download selection": "Télécharger la sélection", "Delete selection": "Supprimer la sélection", "Mark handled": "Marquer comme traité", "Back to waiting": "Remis en attente", "Marked handled": "Marqué comme traité", "Download": "Télécharger", "To handle": "À traiter", "Unknown": "Inconnu", "Reports by device model": "Rapports par modèle d'appareil",
  "Controllers": "Manettes", "Face buttons A, B, X, Y": "Boutons A, B, X, Y", "D-pad up and down": "Croix haut et bas", "D-pad left and right": "Croix gauche et droite", "Automatic mapping": "Mapping automatique", "Chosen by players": "Choisis par les joueurs", "Partly": "En partie", "Controller feedback": "Retour manettes", "all time": "depuis le début", "Custom mapping": "Mapping personnalisé",   "Report sent": "Rapport envoyé", "The relay has the report": "Le relais a le rapport", "Report waiting": "Rapport en attente",
  "Kept on the device: no network, or the relay was busy": "Gardé sur l'appareil : pas de réseau, ou le relais était occupé",
  "Report refused": "Rapport refusé", "The relay would not take the report": "Le relais n'a pas pris le rapport", "No report": "Aucun rapport",
  "None was made: the game is not installed, or the report is too large": "Aucun n'a été fait : le jeu n'est pas installé, ou le rapport est trop gros",
  "Declared by the app, unless the player chose otherwise": "Déclaré par l'app, sauf si le joueur a choisi autrement",
  "What the app is told about each game. It reads this again within about 10 minutes, when GamePort or a game page opens, and applies it where the player left the choice on automatic. A game is added from its own page.": "Ce que l'app sait de chaque jeu. Elle le relit dans les 10 minutes environ, à l'ouverture de GamePort ou d'une page de jeu, et l'applique là où le joueur a laissé le choix sur automatique. Un jeu s'ajoute depuis sa propre page.",
  "No game has a setting.": "Aucun jeu n'a de réglage.", "Passthrough declared": "Passthrough déclaré", "Compatibility": "Compatibilité",
  "Settings sent to the app:": "Réglages envoyés à l'app :", "Workarounds": "Contournements", "Change": "Modifier", "workarounds": "contournements", "On Quest": "Sur Quest", "On Pico": "Sur Pico", "No workaround is described.": "Aucun contournement n'est décrit.", "Add or change a workaround": "Ajouter ou modifier un contournement", "Identifier (the one the app knows)": "Identifiant (celui que l'app connaît)", "Name in English": "Nom en anglais", "Name in French": "Nom en français", "Text in English": "Texte en anglais", "Text in French": "Texte en français", "Save": "Enregistrer", "none": "aucun", "passthrough declared": "passthrough déclaré", "launch arguments": "arguments de lancement",
  "Controls": "Contrôles", "controls": "contrôles", "Automatic": "Automatique", "Given by the app, unless the player chose otherwise": "Donnés par l'app, sauf choix contraire du joueur",
  "Launch arguments": "Arguments de lancement", "Arguments": "Arguments", "no argument": "aucun argument", "custom arguments": "arguments personnalisés", "unknown": "inconnu",
  "No argument": "Aucun argument", "Only for VR games on headsets, unless the player chose otherwise": "Seulement pour les jeux VR sur les casques, sauf si le joueur a choisi autrement",
  "A player counts once for each set of arguments they answered with.": "Un joueur compte une fois pour chaque jeu d'arguments avec lequel il a répondu.",
  "Chosen by the player": "Choisis par le joueur", "From GamePort's list": "Venus de la liste de GamePort", "From Steam's launch options": "Venus des options de lancement de Steam", "No argument was given": "Aucun argument n'a été donné",
  "Type arguments, or use No argument.": "Saisir des arguments, ou utiliser Aucun argument.",
  "No reason yet: add one first, then a game can be marked as incompatible.": "Aucune raison pour l'instant : en ajouter une d'abord, puis un jeu pourra être marqué comme incompatible.",
  "Add a reason": "Ajouter une raison", "Change the reason": "Changer la raison", "Mark as incompatible": "Marquer comme incompatible", "Make compatible": "Rendre compatible", "Taken off the list": "Retiré de la liste",
  "Incompatible: shown as such in the app and on the site": "Incompatible : affiché comme tel dans l'app et sur le site", "Compatibility: not marked as incompatible": "Compatibilité : non marqué comme incompatible",
  "Identifier, e.g. anti-tamper": "Identifiant, par ex. anti-tamper", "Explanation, for any reader": "Explication, pour tout lecteur", "Title": "Titre", "Save the reason": "Enregistrer la raison", "Blocks the game": "Bloque le jeu", "Warns only": "Prévient seulement",
  "New reason, or change one by its identifier": "Nouvelle raison, ou en modifier une par son identifiant", "English": "Anglais", "Français": "Français", "No reason yet.": "Aucune raison pour l'instant.",
  "Games still name this reason": "Des jeux citent encore cette raison", "The first 200 are listed": "Les 200 premiers sont listés", "not in the catalog": "pas dans le catalogue", "Not in the catalog": "Pas dans le catalogue",
  "Messages: none": "Messages : aucun", "New message": "Nouveau message", "Default mapping on Quest": "Mapping par défaut sur Quest", "Default mapping on Pico": "Mapping par défaut sur Pico", "A mapping of the players": "Un mapping des joueurs", "Default": "Par défaut", "Copy the production data": "Copier les données de production", "Smoothness": "Fluidité", "Without changing the resolution: the games that reach at least 95 % of the frame rate asked for": "Sans changer la résolution : les jeux qui atteignent au moins 95 % de la fréquence demandée", "Least smooth": "Les moins fluides", "All performances": "Toutes les performances", "No measure yet.": "Aucune mesure pour l'instant.", "Filter the games by name": "Filtrer les jeux par nom", "The same mapping counts as one whatever the device, the most used first. Hover one to see it drawn.": "Un même mapping compte pour un quel que soit l'appareil, le plus utilisé d'abord. En survoler un le dessine.", "Left controller": "Manette gauche", "Right controller": "Manette droite", "Reaches no button:": "Sans bouton :", "In colour: a button given something else than its own control.": "En couleur : un bouton qui reçoit autre chose que sa propre commande.",   "Expand all": "Tout déplier", "Collapse all": "Tout replier", "Filter the list by game name or app id": "Filtrer la liste par nom de jeu ou identifiant",
  "Filter the messages by game, identifier or title": "Filtrer les messages par jeu, identifiant ou titre", "All devices": "Tous les appareils", "Information": "Information", "Warning": "Avertissement",
  "Messages on a game": "Messages sur un jeu", "Add the message": "Ajouter le message", "Also give this message to these games": "Donner aussi ce message à ces jeux", "Add to both sets": "Ajouter aux deux environnements",
  "Identifier (lowercase letters, digits, hyphens)": "Identifiant (minuscules, chiffres, tirets)", "Tone": "Ton", "Title (français)": "Titre (français)", "Title (English)": "Titre (anglais)",
  "Text (français), starts with a lowercase letter": "Texte (français), commence par une minuscule", "Text (English), starts with a lowercase letter": "Texte (anglais), commence par une minuscule",
  "Warning: in orange, something to do or to know first": "Avertissement : en orange, quelque chose à faire ou à savoir d'abord", "Information: said without alarm": "Information : dite sans alarme",
  "No message yet.": "Aucun message pour l'instant.", "Remove": "Retirer", "Removed": "Retiré", "Choose a game first.": "Choisir d'abord un jeu.",
  "A message is shown on the page of the game and when it is started, until the player presses Understood. It never marks the game as incompatible. Changing the identifier shows the message again to everyone, changing only its words does not.": "Un message s'affiche sur la page du jeu et quand il est lancé, jusqu'à ce que le joueur appuie sur Compris. Il ne marque jamais le jeu comme incompatible. Changer l'identifiant remontre le message à tout le monde, changer seulement ses mots ne le remontre pas.",
  "The database has no table for these messages yet: run migration 0030_game_notices.sql.": "La base n'a pas encore la table de ces messages : jouer la migration 0030_game_notices.sql.",
  "Incompatible games": "Jeux incompatibles", "Add a game to a reason": "Ajouter un jeu à une raison", "Search a game by name or app id": "Rechercher un jeu par nom ou identifiant",
  "No game found.": "Aucun jeu trouvé.", "No game is marked as incompatible.": "Aucun jeu n'est marqué comme incompatible.", "No game": "Aucun jeu", "Choose a game first.": "Choisir d'abord un jeu.",
  "Limited to these devices": "Limité à ces appareils", "Add another reason": "Ajouter une autre raison", "Add a brand or a model": "Ajouter une marque ou un modèle", "No match: Enter adds what is typed.": "Aucun résultat : Entrée ajoute ce qui est saisi.", "Nothing to suggest.": "Rien à proposer.",
  "Quest (all)": "Quest (tous)", "Pico (all)": "Pico (tous)", "Phone (all)": "Téléphones (tous)", "Tablet (all)": "Tablettes (toutes)", "Other (all)": "Autres (tous)", "Limited to these devices (none chosen: every device)": "Limité à ces appareils (aucun choisi : tous les appareils)", "Nothing chosen: incompatible on every device.": "Rien de choisi : incompatible sur tous les appareils.",
  "Phone": "Téléphone", "Tablet": "Tablette",
  "Open the game": "Ouvrir le jeu", "Updated": "Mis à jour", "Chosen game": "Jeu choisi", "None yet": "Aucun pour l'instant",
  "Flat": "Plat", "Incompatible": "Incompatible", "Steady": "Stable", "Handled": "Traité",
  "Discord name": "Pseudo Discord", "Everything this player sent": "Tout ce que ce joueur a envoyé", "Every answer and report of this version": "Toutes les réponses et tous les rapports de cette version",
  "few answers": "peu de réponses", "same game build": "même version du jeu", "replaced by a later answer": "remplacée par une réponse plus récente", "the game was updated too": "le jeu a aussi été mis à jour", "game updated": "jeu mis à jour",
  "game build unknown": "version du jeu inconnue",
  "Changes between versions of GamePort": "Changements entre versions de GamePort", "No player moved between these versions.": "Aucun joueur n'a changé entre ces versions.",
  "What is counted": "Ce qui est compté", "Answers": "Réponses", "Different games": "Jeux différents",
  "Each player counts once per game, with the last answer they gave": "Chaque joueur compte une fois par jeu, avec la dernière réponse qu'il a donnée",
  "Each game counts once, as the answer most of its answers give": "Chaque jeu compte une fois, selon la réponse que donnent la plupart de ses réponses",
  "Does it work?": "Est-ce que ça marche ?", "What goes wrong": "Ce qui ne va pas", "By version of GamePort": "Par version de GamePort", "Show all": "Tout afficher",
  "No answer here.": "Aucune réponse ici.", "No report here.": "Aucun rapport ici.", "Games that work or not, day by day": "Jeux qui marchent ou non, jour par jour",
  "Today": "Aujourd'hui", "New players": "Nouveaux joueurs", "Reports received": "Rapports reçus", "New games": "Nouveaux jeux", "Reports to handle": "Rapports à traiter", "On the newest version": "Sur la version la plus récente",
  "Activity": "Activité", "Arrows: change against the period of the same length just before.": "Flèches : écart avec la période de même durée juste avant.",
  "No new game in the last 31 days.": "Aucun nouveau jeu ces 31 derniers jours.", "Top players": "Top joueurs", "By different games answered, with how their games split": "Par jeux différents notés, avec la répartition de leurs jeux",
  "No player yet.": "Aucun joueur pour l'instant.", "Nothing yet.": "Rien pour l'instant.", "Top games": "Top jeux", "Most answered": "Les plus notés", "Most “does not work”": "Les plus « ne marche pas »",
  "Work / not": "Marche / non", "NEWEST": "RÉCENTE", "Players by version of GamePort": "Joueurs par version de GamePort",
  "Seen in the last 31 days, by the version of their last answer. Click a version for everything it sent.": "Vus ces 31 derniers jours, selon la version de leur dernière réponse. Cliquer sur une version pour tout ce qu'elle a envoyé.",
  "No player seen.": "Aucun joueur vu.", "Games by device: work, work offline only, do not work": "Jeux par appareil : marchent, marchent hors ligne seulement, ne marchent pas", "No answer yet.": "Aucune réponse pour l'instant.",
  "Changes this week between versions": "Changements de la semaine entre versions", "Name of this player (a Discord name, for example)": "Nom de ce joueur (un pseudo Discord, par exemple)", "Name of this player": "Nom de ce joueur",
  "Save the name": "Enregistrer le nom", "Name saved": "Nom enregistré", "Name removed": "Nom retiré",
  "The name stays in the relay's database and in this console. The app and the site never see it.": "Le nom reste dans la base du relais et dans cette console. L'app et le site ne le voient jamais.",
  "No answer from this player.": "Aucune réponse de ce joueur.", "No report from this player.": "Aucun rapport de ce joueur.", "No new vote.": "Aucun nouveau vote.",
  "New votes": "Nouveaux votes", "Games that came to Android": "Jeux arrivés sur Android", "Yesterday": "Hier", "No game.": "Aucun jeu.", "No report.": "Aucun rapport.", "Free": "Gratuit", "SteamDB": "SteamDB",
  "View game": "Voir le jeu", "SteamDB: the full game": "SteamDB : le jeu complet", "Problems reported": "Problèmes signalés", "No vote counted": "Aucun vote compté", "GamePort version": "Version de GamePort",
  "GamePort version (empty: the newest release)": "Version de GamePort, facultatif", "Problems: none": "Problèmes : aucun", "Add a vote": "Ajouter un vote", "Vote added": "Vote ajouté", "New vote (to try the console)": "Nouveau vote (pour essayer la console)",
  "The version: letters, digits, dots, dashes only": "La version : lettres, chiffres, points, tirets seulement", "Reports of this game": "Rapports de ce jeu",
  "No vote for this game on this device.": "Aucun vote pour ce jeu sur cet appareil.", "No vote for this game.": "Aucun vote pour ce jeu.",
  "Nothing shows": "Rien ne s'affiche", "Flat window instead of VR": "Fenêtre plate au lieu de la VR", "Closes by itself": "Se ferme tout seul", "Stuck on loading": "Bloqué au chargement",
  "Controls missing or wrong": "Commandes absentes ou fausses", "Controls: nothing responds": "Commandes : rien ne répond", "Controls: a button does not work": "Commandes : un bouton ne marche pas", "Controls: hands badly placed": "Commandes : mains mal placées", "No sound": "Pas de son", "Cannot play online": "Impossible de jouer en ligne", "Slow or stuttering": "Lent ou saccadé", "No passthrough": "Pas de passthrough",
  "Wrong colors or broken image": "Couleurs fausses ou image cassée", "Something else": "Autre chose", "Not specified": "Non précisé", "Add games to a reason": "Ajouter des jeux à une raison", "Add a game: type its name": "Ajouter un jeu : taper son nom", "Add a game": "Ajouter un jeu", "My games": "Mes jeux", "My list": "Ma liste", "Add to my list": "Ajouter à ma liste", "In my list": "Dans ma liste", "Now": "Maintenant", "Lowest": "Plus bas", "Lowest price seen": "Prix le plus bas jamais vu", "Great price": "Très bon prix", "Good price": "Bon prix", "Fair price": "Prix correct", "Better to wait": "Mieux vaut attendre", "Usual price": "Prix habituel", "Search a model": "Rechercher un modèle",
  "Not fixed": "Non corrigé", "Mark fixed": "Marquer comme corrigé", "Back to the answer given": "Retour à la réponse donnée",
  "Fixed in which version? (optional, for example 0.9.0)": "Corrigé dans quelle version ? (facultatif, par exemple 0.9.0)", "Letters, digits, dots, dashes and spaces only": "Lettres, chiffres, points, tirets et espaces seulement", "Marked fixed": "Marqué comme corrigé",
  "More": "Plus", "Model": "Modèle", "Worked offline": "A marché hors ligne", "worked offline": "a marché hors ligne",
  "Version of GamePort that sent this vote: opens every answer of this version": "Version de GamePort qui a envoyé ce vote : ouvre toutes les réponses de cette version", "Every answer of this player for the game": "Toutes les réponses de ce joueur pour ce jeu",
  "The catalog could not be read": "Le catalogue n'a pas pu être lu", "Mark as incompatible: ": "Marquer comme incompatible : ",
  "Votes": "Votes", "Version": "Version", "Offline": "Hors ligne", "Fixed": "Corrigé", "Edit the vote": "Modifier le vote",
  "Every answer and report of": "Toutes les réponses et tous les rapports de",
  "No new game in this period.": "Aucun nouveau jeu sur cette période.",
  "Each game counts once, as the answer most of its answers give (a tie counts as not working). Only games with at least one answer are counted.": "Chaque jeu compte une fois, selon la réponse que donnent la plupart de ses réponses (une égalité compte comme « ne marche pas »). Seuls les jeux avec au moins une réponse sont comptés.",
  "By different games answered, with how their games split and the devices they use": "Par jeux différents notés, avec la répartition de leurs jeux et les appareils utilisés",
  "Work best": "Marchent le mieux", "Fail the most": "Échouent le plus", "Newest version seen": "Version la plus récente vue", "A little behind: same line or the one before": "Un peu en retard : même ligne ou la précédente",
  "Old version": "Version ancienne", "Not a version number (added by hand)": "Pas un numéro de version (ajouté à la main)",
  "Updates: how fast players move to a new version": "Mises à jour : à quelle vitesse les joueurs passent à une nouvelle version",
  "For each version: among the players who answered in the days after it first appeared, the share already on it (or a newer one). Only players who answer are seen.": "Pour chaque version : parmi les joueurs qui ont répondu dans les jours après son apparition, la part déjà dessus (ou sur une plus récente). Seuls les joueurs qui répondent sont vus.",
  "No version yet.": "Aucune version pour l'instant.", "No release version yet.": "Aucune version publiée pour l'instant.", "Out since": "Sortie le", "Within 3 days": "En 3 jours", "Within 7 days": "En 7 jours", "Within 14 days": "En 14 jours", "in progress": "en cours", "Nobody answered in this window": "Personne n'a répondu sur cette fenêtre",
  "Reading: among the players who answered during the first 7 days of a version, this share was already on it. Only players who answer are seen.": "Lecture : parmi les joueurs qui ont répondu pendant les 7 premiers jours d'une version, cette part était déjà dessus. Seuls les joueurs qui répondent sont vus.",
  "Players": "Joueurs", "All Quest": "Tous les Quest", "All Pico": "Tous les Pico", "All phones": "Tous les téléphones", "All tablets": "Toutes les tablettes", "All other devices": "Tous les autres appareils", "Verdict": "Verdict", "No game here.": "Aucun jeu ici.", "Phones": "Téléphones", "Tablets": "Tablettes", "Other": "Autres", "now": "en ce moment", "last 31 days": "31 derniers jours", "month": "mois", "Users of earlier versions": "Utilisateurs des versions précédentes", "Updated": "Mis à jour", "Usual wait": "Délai habituel", "the same day": "le même jour", "Do not work": "Ne marchent pas",
  "For each version: the players active in this period who were already using an earlier one before it came out, and the share of them who have moved to it (or to a newer one).": "Pour chaque version : les joueurs actifs sur cette période qui utilisaient déjà une version précédente avant sa sortie, et la part d'entre eux qui est passée dessus (ou sur une plus récente).",
  "No player seen in this period was there before this version": "Aucun joueur vu sur cette période n'était là avant cette version", "Sort": "Trier",
  "Players": "Joueurs", "The players with a name: the one you gave them, or the Discord name they typed. A name opens everything the player sent.": "Les joueurs qui ont un nom : celui que tu leur as donné, ou le pseudo Discord qu'ils ont saisi. Un nom ouvre tout ce que le joueur a envoyé.",
  "Filter by name": "Filtrer par nom", "History": "Historique", "No player matches.": "Aucun joueur ne correspond.", "No player with a name yet.": "Aucun joueur avec un nom pour l'instant."
};

// Sentences made of a number and a word, or of fixed words around a name. Each rule is tried on every text, in this order.
function plFr(n, one, many) { return n + " " + (Number(n) === 1 ? one : many); }
var FR_RULES = [
  [/^Automatic mapping (\\d+) \u00b7 chosen (\\d+)$/, "Mapping automatique $1 \u00b7 choisi $2"],
  [/^(players?) on (\\d+) games?$/, function (m, a, b) { return (a === "player" ? "joueur" : "joueurs") + " sur " + b + (b === "1" ? " jeu" : " jeux"); }],
  [/^Partly (\\d+)$/, "En partie $1"],
  [/\\bSend to (test|production)/g, "Envoyer vers $1"], [/\\bMessages: (.+)/g, "Messages : $1"], [/\\bSent to (test|production)/g, "Envoyé vers $1"],
  [/\\bMark (\\d+) games as incompatible/g, "Marquer $1 jeux comme incompatibles"],
  [/^New games \\((\\d+) in (?:the month|(\\d+) days)\\)$/, function (m, n, d) { return "Nouveaux jeux (" + n + " en " + (d ? d + " jours" : "1 mois") + ")"; }],
  [/^(\\d+) of (\\d+) players$/, "$1 joueurs sur $2"],
  [/^Updates: players seen in (the last month|the last (\\d+) days)$/, function (m, w, d) { return "Mises à jour : joueurs vus " + (d ? "ces " + d + " derniers jours" : "le dernier mois"); }],
  [/^of those players already updated to (\\S+) \\(out (.+)\\)$/, "de ces joueurs ont déjà mis à jour vers $1 (sortie le $2)"],
  [/^(\\d+) (day|days)$/, function (m, n) { return plFr(n, "jour", "jours"); }],
  [/^Sort by (version|players)$/, function (m, w) { return "Trier par " + (w === "version" ? "version" : "nombre de joueurs"); }],
  [/^(Version|Players) ([\\u25bc\\u25b2])$/, function (m, w, a) { return (w === "Version" ? "Version" : "Joueurs") + " " + a; }],
  [/^(\\d+) of (\\d+) players who answered in these (\\d+) days were on it$/, "$1 joueurs sur $2 ayant répondu pendant ces $3 jours étaient déjà dessus"],
  [/^(\\d+) % typically move to a new version within 7 days$/, "$1 % passent en général à une nouvelle version en 7 jours"],
  [/^of the players are on the newest version seen \\((.+)\\)$/, "des joueurs sont sur la version la plus récente vue ($1)"],
  [/^typically move to a new version within 7 days$/, "passent en général à une nouvelle version en 7 jours"],
  [/^([A-Za-z]+) \\(all models\\)$/, "$1 (tous modèles)"],
  [/(\\d+) games? do not work/g, function (m, n) { return plFr(n, "jeu ne marche pas", "jeux ne marchent pas"); }],
  [/(\\d+) games? work offline only/g, function (m, n) { return plFr(n, "jeu marche hors ligne seulement", "jeux marchent hors ligne seulement"); }],
  [/(\\d+) games? work\\b/g, function (m, n) { return plFr(n, "jeu marche", "jeux marchent"); }],
  [/^(Answers|New players|New games|Reports received|Reports to handle) · /, function (m, w) { return trText(w) + " \\u00b7 "; }],
  [/^(Work offline only|Work|Do not work|Works|Offline only|Does not work) (\\d+)$/, function (m, w, n) { return trText(w) + " " + n; }],
  [/from not working to working/g, "de « ne marche pas » à « marche »"],
  [/^(Works|Offline only|Does not work) \\u2192 (Works|Offline only|Does not work) \\((.+)\\)$/, function (m, a, b, c) { return trText(a) + " \\u2192 " + trText(b) + " (" + trText(c) + ")"; }],
  [/^Show only: (.+)$/, function (m, what) { return "Afficher seulement : " + trText(what); }],
  [/(\\d+) answers? from (\\d+) players?/g, function (m, n, p) { return plFr(n, "réponse", "réponses") + " de " + plFr(p, "joueur", "joueurs"); }],
  [/(\\d+) of (\\d+) players on (\\S+)/g, "$1 joueurs sur $2 sont sur $3"],
  [/(\\d+) work \\u00b7 (\\d+) offline only \\u00b7 (\\d+) do not work/g, "$1 marchent \\u00b7 $2 hors ligne seulement \\u00b7 $3 ne marchent pas"],
  [/(\\d+) games work, (\\d+) offline only, (\\d+) do not work/g, "$1 jeux marchent, $2 hors ligne seulement, $3 ne marchent pas"],
  [/(\\d+) different games?/g, function (m, n) { return plFr(n, "jeu différent", "jeux différents"); }],
  [/(\\d+) answers?/g, function (m, n) { return plFr(n, "réponse", "réponses"); }],
  [/(\\d+) players? moved/g, function (m, n) { return plFr(n, "joueur est passé", "joueurs sont passés"); }],
  [/(\\d+) players?/g, function (m, n) { return plFr(n, "joueur", "joueurs"); }],
  [/(\\d+) games?/g, function (m, n) { return plFr(n, "jeu", "jeux"); }],
  [/(\\d+) votes?/g, function (m, n) { return plFr(n, "vote", "votes"); }],
  [/^Showing (\\d+) of (\\d+)$/, "$1 sur $2 affichés"],
  [/^Deleted (\\d+)$/, "$1 supprimés"],
  [/(\\d+) reports?\\b/g, function (m, n) { return plFr(n, "rapport", "rapports"); }],
  [/(\\d+) do not work/g, "$1 ne marchent pas"], [/(\\d+) does not work/g, "$1 ne marche pas"],
  [/(\\d+) work offline only/g, "$1 marchent hors ligne seulement"], [/(\\d+) work\\b/g, "$1 marchent"],
  [/(\\d+) offline only/g, "$1 hors ligne seulement"],
  [/\\bAnswers \\((\\d+)\\)/g, "Réponses ($1)"], [/\\bReports \\((\\d+)\\)/g, "Rapports ($1)"], [/^Reports \\((production|test)\\)$/, "Rapports ($1)"], [/^(\\d+) selected$/, "$1 sélectionné(s)"], [/Delete (\\d+) selected report\\(s\\) and libraries\\?/g, "Supprimer $1 rapport(s) et bibliothèques sélectionnés ?"],
  [/\\bOverview \\((production|test)\\)/g, "Vue d'ensemble ($1)"], [/\\bWhat is new \\((production|test)\\)/g, "Nouveautés ($1)"], [/\\bGame settings \\((production|test)\\)/g, "Réglages des jeux ($1)"],
  [/\\bReasons for incompatibility \\((production|test)\\)/g, "Raisons d'incompatibilité ($1)"],
  [/\\bNew games \\((\\d+) in 31 days\\)/g, "Nouveaux jeux ($1 en 31 jours)"], [/\\bChanges between versions of GamePort \\((\\d+)\\)/g, "Changements entre versions de GamePort ($1)"],
  [/\\bChanges this week between versions \\((\\d+)\\)/g, "Changements de la semaine entre versions ($1)"],
  [/^History \\((\\d+)\\)$/, "Historique ($1)"], [/\\bArrived on (\\S+) from an older version \\((\\d+)\\)/g, "Arrivés sur $1 depuis une version plus ancienne ($2)"], [/\\bWent on from (\\S+) to a newer version \\((\\d+)\\)/g, "Partis de $1 vers une version plus récente ($2)"],
  [/\\bOnly the games that (work offline only|work|do not work)/g, function (m, w) { return "Seulement les jeux qui " + ({ "work": "marchent", "work offline only": "marchent hors ligne seulement", "do not work": "ne marchent pas" })[w]; }],
  [/\\bOnly the answers that (work offline only|work|do not work)/g, function (m, w) { return "Seulement les réponses qui " + ({ "work": "marchent", "work offline only": "marchent hors ligne seulement", "do not work": "ne marchent pas" })[w]; }],
  [/\\bShow only: /g, "Afficher seulement : "], [/\\bAgainst the version before that has enough answers: /g, "Par rapport à la version d'avant qui a assez de réponses : "],
  [/(\\d+) % do not work/g, "$1 % ne marchent pas"], [/(\\d+) % work\\b/g, "$1 % marchent"], [/(\\d+) % of players/g, "$1 % des joueurs"], [/(\\d+) on the newest version seen/g, "$1 sur la version la plus récente vue"],
  [/(\\d+) a little behind \\(same line or the one before\\)/g, "$1 un peu en retard (même ligne ou la précédente)"], [/(\\d+) on an old version/g, "$1 sur une version ancienne"],
  [/▲ better/g, "▲ mieux"], [/▼ worse/g, "▼ moins bien"], [/(\\d+) worse/g, "$1 moins bien"], [/(\\d+) better/g, "$1 mieux"], [/ with the game updated\\)/g, " avec le jeu mis à jour)"],
  [/vs the month before/g, "par rapport au mois d'avant"], [/vs the (\\d+) days before/g, "par rapport aux $1 jours d'avant"], [/(\\d+) received in the month/g, "$1 reçus ce mois"], [/(\\d+) received in the (\\d+) days/g, "$1 reçus en $2 jours"],
  [/Seen in the last (\\d+) days, by the version of their last answer\\. Click a version for everything it sent\\./g, "Vus ces $1 derniers jours, selon la version de leur dernière réponse. Cliquer sur une version pour tout ce qu'elle a envoyé."],
  [/in 31 days/g, "en 31 jours"], [/ · month\\b/g, " · mois"], [/ · (\\d+) days/g, " · $1 jours"],
  [/(\\d+) days\\b/g, "$1 jours"], [/\\b1 month\\b/g, "1 mois"],
  [/\\bQuest \\(model not sent\\)/g, "Quest (modèle non envoyé)"], [/\\bPico \\(model not sent\\)/g, "Pico (modèle non envoyé)"], [/\\(model not sent\\)/g, "(modèle non envoyé)"],
  [/\\bFrom (\\d+) to (\\d+)/g, "De $1 à $2"], [/\\bPlayer ([0-9a-f]{12})/g, "Joueur $1"], [/\\bEvery answer and report of (.+)/g, "Toutes les réponses et tous les rapports de $1"],
  [/\\bVotes since (.+) UTC/g, "Votes depuis $1 UTC"], [/\\bSince my last visit \\((.+)\\)/g, "Depuis ma dernière visite ($1)"],
  [/\\bSteady (\\d+) %/g, "Stable $1 %"], [/(\\d+) of (\\d+) measured seconds \\((\\d+) min\\) held (\\d+) frames a second without old frames shown again/g, "$1 secondes mesurées sur $2 ($3 min) à $4 images par seconde sans images répétées"],
  [/\\bHandled (\\S+)/g, "Traité $1"], [/(\\d+) report\\(s\\) to handle/g, "$1 rapport(s) à traiter"],
  [/\\bNot in the catalog\\b/g, "Pas dans le catalogue"], [/ · App (\\d+)/g, " · App $1"], [/ · not published yet/g, " · pas encore publié"], [/ · name unknown: /g, " · nom inconnu : "], [/ · soon/g, " · bientôt"],
  [/\\bDemo: /g, "Démo : "], [/\\bSteamDB: /g, "SteamDB : "], [/ tried offline/g, " essayé hors ligne"], [/\\bfixed in /g, "corrigé dans "], [/, still works in /g, ", marche encore dans "], [/\\bbroke in /g, "cassé dans "],
  [/ · build /g, " · build "], [/ · GamePort /g, " · GamePort "], [/ · game ([0-9A-Za-z._-]+)/g, " \u00b7 jeu $1"], [/^game ([0-9A-Za-z._-]+)$/g, "jeu $1"], [/([\u2713\u2248\u2717]) (Works offline only|Works|Offline only|Does not work)/g, function (m, mark, what) { return mark + " " + trText(what); }],
  [/ fixed (.+), was (.+)/g, " corrigé $1, était $2"], [/\\bFixed (.+), was (.+)/g, "Corrigé $1, était $2"],
  [/\\bDelete this vote\\?/g, "Supprimer ce vote ?"], [/\\bThis changes the real votes at once\\./g, "Cela change les vrais votes immédiatement."],
  [/\\bChange a vote of (.+): (.+) becomes (.+)\\. The problems ticked by the player are removed\\./g, "Modifier un vote de $1 : $2 devient $3. Les problèmes cochés par le joueur sont retirés."],
  [/\\bTurn on: (.+)\\. The app reads it again within about 10 minutes, when GamePort or a game page opens\\./g, "Activer : $1. L'app le relit en une dizaine de minutes, à l'ouverture de GamePort ou d'une page de jeu."],
  [/\\bTurn off: (.+)\\. The app reads it again within about 10 minutes, when GamePort or a game page opens\\./g, "Désactiver : $1. L'app le relit en une dizaine de minutes, à l'ouverture de GamePort ou d'une page de jeu."],
  [/\\bDeclare the passthrough for (.+)\\. The app reads it again within about 10 minutes, when GamePort or a game page opens\\./g, "Déclarer le passthrough pour $1. L'app le relit dans les 10 minutes environ, à l'ouverture de GamePort ou d'une page de jeu."],
  [/\\bStop declaring the passthrough for (.+)\\. The app reads it again within about 10 minutes, when GamePort or a game page opens\\./g, "Arrêter de déclarer le passthrough pour $1. L'app le relit dans les 10 minutes environ, à l'ouverture de GamePort ou d'une page de jeu."],
  [/\\bSave the workaround (\\S+)\\./g, "Enregistrer le contournement $1."],
  [/\\bRemove the workaround (\\S+) and switch it off for every game\\./g, "Supprimer le contournement $1 et le désactiver pour tous les jeux."],
  [/\\bRemove the (.+) setting of app (\\d+)/g, "Retirer le réglage $1 de l'app $2"],
  [/\\bGive (.+) these launch arguments: (.+)\\. The app reads it again within about 10 minutes, when GamePort or a game page opens\\./g, "Donner à $1 ces arguments de lancement : $2. L'app le relit dans les 10 minutes environ, à l'ouverture de GamePort ou d'une page de jeu."],
  [/\\bStart (.+) with no argument at all\\. The app reads it again within about 10 minutes, when GamePort or a game page opens\\./g, "Lancer $1 sans aucun argument. L'app le relit dans les 10 minutes environ, à l'ouverture de GamePort ou d'une page de jeu."],
  [/\\bRemove the launch arguments of (.+)\\. The app reads it again within about 10 minutes, when GamePort or a game page opens\\./g, "Retirer les arguments de lancement de $1. L'app le relit dans les 10 minutes environ, à l'ouverture de GamePort ou d'une page de jeu."], [/\\bTake (.+) off the incompatible list\\./g, "Retirer $1 de la liste des incompatibles."],
  [/\\bMark as incompatible: (.+)\\. The app and the site show it at once\\./g, "Marquer comme incompatible : $1. L'app et le site l'affichent immédiatement."],
  [/\\bOnly on: (.+)/g, "Seulement sur : $1"], [/\\bIncompatible: (.+)/g, "Incompatible : $1"], [/\\bChange the reason for (.+)/g, "Changer la raison pour $1"],
  [/\\bSave the reason (.+)\\. Every game that names it shows these texts at once\\./g, "Enregistrer la raison $1. Tous les jeux qui la citent affichent ces textes immédiatement."], [/\\bDelete the reason (.+)/g, "Supprimer la raison $1"],
  [/\\bMark as fixed, counted as works: (.+)/g, "Marquer comme corrigé, compté comme marche : $1"], [/\\bCount this vote as it was, not fixed: (.+)/g, "Compter ce vote tel qu'il était, non corrigé : $1"],
  [/\\bAdd a vote: (.+)/g, "Ajouter un vote : $1"], [/\\bProblems: (.+)/g, "Problèmes : $1"], [/ \\(admin\\)/g, " (admin)"],
  [/\\bGames \\(([0-9]+)\\)/g, "Jeux ($1)"], [/\\bEvery answer and report of ([^\\n]+)/g, "Toutes les réponses et tous les rapports de $1"]
];

function trText(text) {
  var lead = /^\\s*/.exec(text)[0];
  var tail = /\\s*$/.exec(text)[0];
  var core = text.slice(lead.length, text.length - tail.length);
  if (!core) return text;
  if (Object.prototype.hasOwnProperty.call(FR, core)) return lead + FR[core] + tail;
  var out = core;
  FR_RULES.forEach(function (rule) { out = out.replace(rule[0], rule[1]); });
  return lead + out + tail;
}

var EN_TEXT = typeof WeakMap === "function" ? new WeakMap() : null;
var EN_ATTR = typeof WeakMap === "function" ? new WeakMap() : null;
var TRANSLATED_ATTRS = ["title", "placeholder", "aria-label", "label"];

/** Draws [node] and what is under it in the language picked: a text keeps its English original, so the language can be switched back and forth. */
function localize(node) {
  if (!node) return;
  if (node.nodeType === 3) {
    var parent = node.parentNode;
    if (!parent || /^(SCRIPT|STYLE|TEXTAREA)$/.test(parent.nodeName)) return;
    if (!EN_TEXT.has(node)) EN_TEXT.set(node, node.nodeValue);
    var wanted = LANG === "fr" ? trText(EN_TEXT.get(node)) : EN_TEXT.get(node);
    if (node.nodeValue !== wanted) node.nodeValue = wanted;
    return;
  }
  if (node.nodeType !== 1 || /^(SCRIPT|STYLE)$/.test(node.nodeName)) return;
  var saved = EN_ATTR.get(node) || {};
  TRANSLATED_ATTRS.forEach(function (name) {
    if (!node.hasAttribute(name)) return;
    if (saved[name] === undefined) saved[name] = node.getAttribute(name);
    var value = LANG === "fr" ? trText(saved[name]) : saved[name];
    if (node.getAttribute(name) !== value) node.setAttribute(name, value);
  });
  EN_ATTR.set(node, saved);
  for (var child = node.firstChild; child; child = child.nextSibling) localize(child);
}

/** Switches the language: the whole page is drawn again in it, and the choice is kept for next time. */
function setLang(lang) {
  LANG = lang === "fr" ? "fr" : "en";
  try { localStorage.setItem("gp-console-lang", LANG); } catch (e) { /* not kept */ }
  document.documentElement.setAttribute("lang", LANG);
  Array.prototype.forEach.call(document.querySelectorAll("#lang button"), function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-lang") === LANG)); });
  localize(document.body);
  // What is drawn from the data (the titles of the reasons) is drawn again in the language chosen.
  if (typeof state !== "undefined" && state.ready) {
    if (state.view === "incompatible") drawIncompatibleList();
    else if (state.view === "game" && state.current) drawIncompatible();
  }
}

if (EN_TEXT && typeof MutationObserver === "function") {
  new MutationObserver(function (records) {
    if (LANG !== "fr") return;
    records.forEach(function (record) { Array.prototype.forEach.call(record.addedNodes, localize); });
  }).observe(document.body, { childList: true, subtree: true });
}
var nativeConfirm = window.confirm;
window.confirm = function (text) { return nativeConfirm.call(window, LANG === "fr" ? trText(String(text)) : text); };

var CATALOG = "https://raw.githubusercontent.com/gameport-project/gameport-catalog/main/v1/catalog.json";
var DEVICES = ["quest", "pico", "phone", "tablet", "other"];
var VERDICTS = { works: "Works", offline_only: "Offline only", fails: "Does not work" };
var state = { env: "test", games: [], current: null, votes: [], counts: {}, onlyVoted: false, mine: false, incompat: {}, reasons: [], view: "", playerId: null, statuses: {}, defaults: {}, defaultRows: [], workarounds: [], workaroundGames: [], extra: {}, unhandled: 0, waiting: {}, device: "all", ready: false };

function el(tag, attrs, children) {
  var node = document.createElement(tag);
  Object.keys(attrs || {}).forEach(function (k) {
    if (k === "text") node.textContent = attrs[k];
    else if (k === "class") node.className = attrs[k];
    else if (k.slice(0, 2) === "on") node.addEventListener(k.slice(2), attrs[k]);
    else node.setAttribute(k, attrs[k]);
  });
  (children || []).forEach(function (c) { if (c) node.appendChild(c); });
  return node;
}

function toast(text, bad) {
  var t = document.getElementById("toast");
  t.textContent = text;
  t.className = "toast show" + (bad ? " bad" : "");
  setTimeout(function () { t.className = "toast"; }, 2600);
}

function call(path, message) {
  var options = message === undefined
    ? { credentials: "same-origin" }
    : { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json", "x-gameport-console": "1" }, body: JSON.stringify(Object.assign({ env: state.env }, message)) };
  return fetch(path, options).then(function (r) {
    return r.json().then(function (data) {
      if (!r.ok) throw new Error(data.error || "error " + r.status);
      return data;
    });
  });
}

/** Every change in production asks first, with what it is about. */
function confirmWrite(text) {
  return state.env !== "prod" || window.confirm("PRODUCTION\\n\\n" + text + "\\n\\nThis changes the real votes at once.");
}

/** Removing reports cannot be undone, in production or in the test set: it always asks first, with what it is about. */
function confirmRemoval(text) {
  return window.confirm((state.env === "prod" ? "PRODUCTION\\n\\n" : "") + text + "\\n\\nThis cannot be undone.");
}

var NAV_PATHS = { latest: "/reports", players: "/players", incompatible: "/incompatible", notices: "/notices", defaults: "/defaults" };

/** A click on a link of the bar opens the page here; with a key held or the middle button, the browser opens the link as it does for any link. */
function navClick(show) {
  return function (event) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    show();
  };
}

function setEnv(env) {
  state.env = env;
  document.getElementById("brand").setAttribute("href", "/console/" + env);
  // The links of the bar open their page in a new tab from the context menu, so they point to the page of the set that is shown.
  Object.keys(NAV_PATHS).forEach(function (id) { document.getElementById(id).setAttribute("href", "/console/" + env + NAV_PATHS[id]); });
  syncUrl();
  document.body.className = env;
  document.getElementById("b-test").setAttribute("aria-pressed", String(env === "test"));
  document.getElementById("b-prod").setAttribute("aria-pressed", String(env === "prod"));
  loadWaiting();
  loadPerfRefs();
  loadIncompatible();
  loadDefaults();
  loadNotices();
  loadCounts().then(function () {
    drawGames();
    if (state.view === "reports") showLatestReports();
    else if (state.view === "defaults") showDefaults();
    else if (state.view === "performance") showPerformance();
    else if (state.view === "notices") showNotices();
    else if (state.view === "players") showPlayers();
    else if (state.view === "home") showHome();
    else if (state.view === "player" && state.playerId) showPlayer(state.playerId);
    else if (state.view === "group" && state.groupKind) showGroup(state.groupKind, state.groupValue);
    else if (state.current) loadVotes();
  });
}

function loadIncompatible() {
  return call("/console/api/incompatible?env=" + state.env).then(function (data) {
    state.incompat = {};
    // A game has a line for each reason, each with its own devices.
    data.games.forEach(function (g) { (state.incompat[g.appId] = state.incompat[g.appId] || []).push(g); });
    state.reasons = data.reasons;
    drawGames();
    if (state.view === "reasons") drawReasons();
    else if (state.view === "incompatible") drawIncompatibleList();
    else if (state.current && state.view === "game") drawIncompatible();
  }).catch(function () { state.incompat = {}; state.reasons = []; });
}

/** What the developer tells the app about each game, for this set: read again after each change, and drawn where it is open. */
function loadDefaults() {
  // The workarounds are read apart: a database without their tables still shows the other settings.
  var workarounds = call("/console/api/workarounds?env=" + state.env).catch(function () { return { workarounds: [], games: [] }; });
  return Promise.all([call("/console/api/game-defaults?env=" + state.env), workarounds]).then(function (answers) {
    var data = answers[0];
    state.workarounds = answers[1].workarounds;
    state.workaroundGames = answers[1].games;
    state.defaultRows = data.games;
    state.defaults = {};
    data.games.forEach(function (row) { (state.defaults[row.appId] = state.defaults[row.appId] || {})[row.setting] = row.value; });
    if (state.view === "defaults") drawDefaults();
    else if (state.current && state.view === "game") { drawGameDefaults(); drawControllers(); }
  }).catch(function () { state.defaults = {}; state.defaultRows = []; });
}

/** The arguments of a game as they are shown: the line itself, or the words for none, for a text the player typed (never sent) and for what is not known. */
function launchText(args) {
  return args === null || args === undefined ? "unknown" : args === "" ? "no argument" : args === "custom" ? "custom arguments" : args;
}

var LAUNCH_SOURCES = { player: "Chosen by the player", list: "From GamePort's list", steam: "From Steam's launch options", none: "No argument was given" };

/** The arguments a vote was cast with, as a short pill, where they came from in its tooltip. Nothing for a vote that does not say. */
function launchPill(launch) {
  return launch ? el("span", { class: "pill launch", text: launchText(launch.args), title: LAUNCH_SOURCES[launch.source] || "" }) : document.createTextNode("");
}

/** The answers of the open game by the arguments they were given with, for the device picked: how many work, work offline only and do not work. Nothing when no answer ever said its arguments. */
function launchCard(entries) {
  var rows = {};
  (entries || []).forEach(function (e) {
    if (state.device !== "all" && e.device !== state.device) return;
    var key = JSON.stringify(e.args);
    var row = rows[key] || (rows[key] = { args: e.args, works: 0, offline_only: 0, fails: 0 });
    row[e.verdict]++;
  });
  var total = function (r) { return r.works + r.offline_only + r.fails; };
  var list = Object.keys(rows).map(function (k) { return rows[k]; }).sort(function (a, b) { return (a.args === null) - (b.args === null) || total(b) - total(a); });
  if (!list.some(function (r) { return r.args !== null; })) return document.createTextNode("");
  var table = el("table", {}, [el("thead", {}, [el("tr", {}, ["Arguments", "Works", "Offline only", "Does not work"].map(function (h) { return el("th", { text: h }); }))])]);
  var body = el("tbody");
  list.forEach(function (r) {
    body.appendChild(el("tr", {}, [el("td", {}, [el("span", { class: "pill launch", text: launchText(r.args) })])].concat(["works", "offline_only", "fails"].map(function (verdict) {
      return el("td", {}, [el("span", { class: "count" + (r[verdict] ? "" : " zero") }, [el("span", { class: "dot d-" + verdict }), document.createTextNode(String(r[verdict]))])]);
    }))));
  });
  table.appendChild(body);
  return card("Launch arguments", [el("p", { class: "muted", text: "A player counts once for each set of arguments they answered with." }), el("div", { class: "scroll" }, [table])]);
}

/** The field of the arguments the app is told to start the open game with: a text, "no argument at all", or nothing (taken away). */
function launchDefault(g) {
  var value = (state.defaults[g.appid] || {}).launch_args;
  var input = el("input", { type: "text", class: "field", "aria-label": "Launch arguments", placeholder: "-vrmode oculus", maxlength: "120", autocomplete: "off", spellcheck: "false" });
  input.value = value || "";
  var write = function (wanted, question) {
    if (!confirmWrite(question + ". The app reads it again within about 10 minutes, when GamePort or a game page opens.")) return;
    call("/console/api/game-default-set", { appId: g.appid, setting: "launch_args", value: wanted }).then(function () { toast(wanted === null ? "Removed" : "Saved"); loadDefaults(); }).catch(function (e) { toast(e.message, true); });
  };
  var save = textButton(ICON_HANDLED, "Save", "", function () {
    var typed = input.value.trim();
    if (!typed) { toast("Type arguments, or use No argument.", true); return; }
    write(typed, "Give " + g.name + " these launch arguments: " + typed);
  });
  var none = textButton(ICON_NONE, "No argument", "", function () { write("", "Start " + g.name + " with no argument at all"); });
  var remove = value === undefined ? null : textButton(ICON_TRASH, "Remove", "danger", function () { write(null, "Remove the launch arguments of " + g.name); });
  return el("div", { class: "launch-default" }, [
    el("div", { class: "tgl-row" }, [el("span", {}, [document.createTextNode("Launch arguments"), el("small", { class: "muted", text: "Only for VR games on headsets, unless the player chose otherwise" })]), value === undefined ? null : el("span", { class: "pill launch", text: launchText(value) })]),
    el("div", { class: "launch-edit" }, [input, save, none, remove]),
  ]);
}

/** The controls the app can be told to give a game where the player left them on automatic, as the words the setting takes. */
var CONTROL_WORDS = { frame: "Steam Frame", touch: "Quest" };

/** The choice of the controls of the open game: automatic (nothing is told), or one of the words. */
function controlsDefault(g) {
  var value = (state.defaults[g.appid] || {}).controls || "";
  var labels = Object.assign({ "": "Automatic" }, CONTROL_WORDS);
  var choice = select(Object.keys(labels), value, labels);
  choice.className = "field";
  choice.setAttribute("aria-label", "Controls");
  choice.addEventListener("change", function () {
    var wanted = choice.value;
    if (!confirmWrite("Controls of " + g.name + ": " + labels[wanted] + ". The app reads it again within about 10 minutes, when GamePort or a game page opens.")) { choice.value = value; return; }
    choice.disabled = true;
    call("/console/api/game-default-set", { appId: g.appid, setting: "controls", value: wanted || null }).then(function () { toast("Saved"); loadDefaults(); }).catch(function (e) { choice.value = value; choice.disabled = false; toast(e.message, true); });
  });
  return el("label", { class: "tgl-row" }, [el("span", {}, [document.createTextNode("Controls"), el("small", { class: "muted", text: "Given by the app, unless the player chose otherwise" })]), choice]);
}

/** Names the mapping the app gives a game on one family of device, or takes it away. The app gives that family the Steam Frame's controls with it, as mappings only exist there. */
function writeMapping(appId, name, family, value, words) {
  var device = family === "quest" ? "Quest" : "Pico";
  var also = value ? L(" On " + device + ", the game is also given the Steam Frame's controls.", " Sur " + device + ", le jeu reçoit aussi les contrôles Steam Frame.") : "";
  if (!confirmWrite(L("Default mapping of ", "Mapping par défaut de ") + name + " (" + device + ") : " + words + "." + also)) return Promise.resolve(false);
  return call("/console/api/game-default-set", { appId: appId, setting: "mapping_" + family, value: value }).then(function () { toast("Saved"); loadDefaults(); return true; }).catch(function (e) { toast(e.message, true); return false; });
}

/** The choice of the default mapping of the open game for one family: none, a ready-made preset, or the one of the players named from the list of mappings. */
function mappingDefault(g, family) {
  var value = (state.defaults[g.appid] || {})["mapping_" + family] || "";
  var labels = { "": "Automatic", faces: PRESET_NAMES.faces, dpad_vertical: PRESET_NAMES.dpad_vertical, dpad_horizontal: PRESET_NAMES.dpad_horizontal };
  if (value && !labels[value]) labels[value] = "A mapping of the players";
  var choice = select(Object.keys(labels), value, labels);
  choice.className = "field";
  choice.addEventListener("change", function () {
    writeMapping(g.appid, g.name, family, choice.value || null, labels[choice.value]).then(function (done) { if (!done) choice.value = value; });
  });
  var title = family === "quest" ? "Default mapping on Quest" : "Default mapping on Pico";
  return el("label", { class: "tgl-row" }, [el("span", {}, [el("span", { text: title }), el("small", { class: "muted", text: "Given by the app, unless the player chose otherwise" })]), choice]);
}

/** The block of the open game that says what the app is told about it: that the game declares the headset's passthrough, the controls to give it and the arguments to start it with. The app applies them where the player did not choose. */
function drawGameDefaults() {
  var g = state.current;
  var holder = document.getElementById("game-defaults");
  if (!holder) return;
  var before = holder.querySelector("details");
  var wasOpen = !!before && before.open;
  holder.textContent = "";
  var on = (state.defaults[g.appid] || {}).passthrough === "on";
  // A switch at the right of its name: on, the app declares the passthrough for this game; a change is asked for in production and written at once.
  var toggle = el("input", { type: "checkbox", class: "tgl", role: "switch", "aria-label": "Passthrough" });
  toggle.checked = on;
  toggle.addEventListener("change", function () {
    var wanted = toggle.checked;
    if (!confirmWrite((wanted ? "Declare the passthrough for " : "Stop declaring the passthrough for ") + g.name + ". The app reads it again within about 10 minutes, when GamePort or a game page opens.")) { toggle.checked = !wanted; return; }
    toggle.disabled = true;
    call("/console/api/game-default-set", { appId: g.appid, setting: "passthrough", value: wanted ? "on" : null }).then(function () { toast("Saved"); loadDefaults(); }).catch(function (e) { toggle.checked = !wanted; toggle.disabled = false; toast(e.message, true); });
  });
  // Folded like the blocks around it, with the line saying where the game stands; it stays open after a change, so the result is seen.
  var mine = state.defaults[g.appid] || {};
  var told = [on ? "passthrough declared" : null, state.workaroundGames.some(function (w) { return w.appId === g.appid; }) ? "workarounds" : null, mine.controls ? "controls" : null, mine.mapping_quest ? "Default mapping on Quest" : null, mine.mapping_pico ? "Default mapping on Pico" : null, mine.launch_args === undefined ? null : "launch arguments"].filter(Boolean);
  var box = el("details", { class: "incompat" }, [
    // Each word is its own node, so each is translated whatever the others are.
    el("summary", {}, [el("span", { text: "Settings sent to the app:" })].concat((told.length ? told : ["none"]).map(function (word) { return el("span", { class: "chip", text: word }); }))),
    el("div", { class: "add stack" }, [
      el("label", { class: "tgl-row" }, [el("span", {}, [document.createTextNode("Passthrough"), el("small", { class: "muted", text: "Declared by the app, unless the player chose otherwise" })]), toggle]),
      workaroundSwitches(g),
      controlsDefault(g),
      mappingDefault(g, "quest"),
      mappingDefault(g, "pico"),
      launchDefault(g),
    ]),
  ]);
  box.open = wasOpen;
  holder.appendChild(box);
}

function showDefaults() {
  state.current = null;
  state.view = "defaults";
  drawGames();
  drawDefaults();
}

/** For the open game, one row for each workaround described, laid out like the other settings: its words, and a switch for each family of device. */
function workaroundSwitches(g) {
  return el("div", {}, state.workarounds.map(function (w) {
    var switches = ["meta", "pico"].map(function (family) {
      var name = family === "meta" ? "Quest" : "Pico";
      var was = state.workaroundGames.some(function (r) { return r.appId === g.appid && r.id === w.id && r.family === family; });
      var input = el("input", { type: "checkbox", class: "tgl", role: "switch", "aria-label": w.name_en + ", " + name });
      input.checked = was;
      input.addEventListener("change", function () {
        var wanted = input.checked;
        if (!confirmWrite((wanted ? "Turn on: " : "Turn off: ") + w.name_en + " (" + name + "), " + g.name + ". The app reads it again within about 10 minutes, when GamePort or a game page opens.")) { input.checked = !wanted; return; }
        input.disabled = true;
        call("/console/api/game-workaround-set", { appId: g.appid, id: w.id, family: family, on: wanted }).then(function () { toast("Saved"); loadDefaults(); }).catch(function (e) { input.checked = !wanted; input.disabled = false; toast(e.message, true); });
      });
      return el("label", {}, [el("span", { text: name }), input]);
    });
    return el("div", { class: "tgl-row" }, [el("span", {}, [document.createTextNode(w.name_en), el("small", { class: "muted", text: w.text_en })]), el("span", { class: "families" }, switches)]);
  }));
}

/** The workarounds that are described, each to change or remove, and the form that adds one. */
function workaroundList() {
  var fields = [["id", "Identifier (the one the app knows)", false], ["name_en", "Name in English", false], ["name_fr", "Name in French", false], ["text_en", "Text in English", true], ["text_fr", "Text in French", true]];
  var inputs = {};
  var form = el("div", { class: "add stack" }, fields.map(function (f) { inputs[f[0]] = textField(f[1], "", f[2]); return inputs[f[0]]; }).concat([textButton(ICON_PIN, "Save", "", function () {
    var message = {};
    fields.forEach(function (f) { message[f[0]] = inputs[f[0]].value.trim(); });
    if (!confirmWrite("Save the workaround " + message.id + ".")) return;
    call("/console/api/workaround-save", message).then(function () { toast("Saved"); loadDefaults(); }).catch(function (e) { toast(e.message, true); });
  })]));
  var rows = state.workarounds.map(function (w) {
    var games = state.workaroundGames.filter(function (r) { return r.id === w.id; });
    var edit = textButton(ICON_PIN, "Change", "", function () { fields.forEach(function (f) { inputs[f[0]].value = w[f[0]]; }); inputs.name_en.focus(); });
    var remove = textButton(ICON_TRASH, "Remove", "danger", function () {
      if (!confirmWrite("Remove the workaround " + w.id + " and switch it off for every game.")) return;
      call("/console/api/workaround-remove", { id: w.id }).then(function () { toast("Removed"); loadDefaults(); }).catch(function (e) { toast(e.message, true); });
    });
    var where = games.map(function (r) { return el("span", { class: "where" }, [gameLink(r.appId), el("span", { class: "chip", text: r.family === "meta" ? "Quest" : "Pico" })]); });
    return el("div", { class: "tgl-row" }, [
      el("span", {}, [document.createTextNode(w.name_en), el("small", { class: "muted", text: w.id }), el("span", { class: "families" }, where)]),
      el("span", { class: "families" }, [edit, remove]),
    ]);
  });
  return el("div", {}, [el("h3", { text: "Workarounds" })].concat(rows.length ? rows : [el("p", { class: "muted", text: "No workaround is described." })], [el("h3", { text: "Add or change a workaround" }), form]));
}

/** The list of what the app is told, game by game, to look at it and to take a setting away. */
function drawDefaults() {
  var panel = document.getElementById("detail");
  panel.textContent = "";
  panel.appendChild(el("h2", { text: "Game settings (" + (state.env === "prod" ? "production" : "test") + ")" }));
  panel.appendChild(el("p", { class: "muted", text: "What the app is told about each game. It reads this again within about 10 minutes, when GamePort or a game page opens, and applies it where the player left the choice on automatic. A game is added from its own page." }));
  panel.appendChild(workaroundList());
  if (!state.defaultRows.length) {
    panel.appendChild(el("p", { class: "muted", text: "No game has a setting." }));
    return;
  }
  var table = el("table", {}, [el("thead", {}, [el("tr", {}, ["Game", "Setting", "Since", ""].map(function (h) { return el("th", { text: h }); }))])]);
  var body = el("tbody");
  state.defaultRows.forEach(function (row) {
    var remove = textButton(ICON_TRASH, "Remove", "danger", function () {
      if (!confirmWrite("Remove the " + row.setting + " setting of app " + row.appId + ".")) return;
      call("/console/api/game-default-set", { appId: row.appId, setting: row.setting, value: null }).then(function () { toast("Removed"); loadDefaults(); }).catch(function (e) { toast(e.message, true); });
    });
    body.appendChild(el("tr", {}, [el("td", {}, [gameLink(row.appId)]), row.setting === "launch_args" ? el("td", {}, [el("span", { text: "Launch arguments" }), document.createTextNode(" "), el("span", { class: "pill launch", text: launchText(row.value) })]) : row.setting === "controls" ? el("td", {}, [el("span", { text: "Controls" }), document.createTextNode(" "), el("span", { class: "chip", text: CONTROL_WORDS[row.value] || row.value })]) : row.setting === "mapping_quest" || row.setting === "mapping_pico" ? el("td", {}, [el("span", { text: row.setting === "mapping_quest" ? "Default mapping on Quest" : "Default mapping on Pico" }), document.createTextNode(" "), el("span", { class: "chip", text: PRESET_NAMES[row.value] || "A mapping of the players" })]) : el("td", { text: row.setting === "passthrough" ? "Passthrough declared" : row.setting + ": " + row.value }), el("td", { text: formatDay(row.updated) }), el("td", {}, [remove])]));
  });
  table.appendChild(body);
  panel.appendChild(el("div", { class: "scroll" }, [table]));
}

function textField(label, value, long) {
  var input = el(long ? "textarea" : "input", { type: "text", "aria-label": label, placeholder: label, maxlength: long ? "400" : "80", rows: "2" });
  input.value = value || "";
  return input;
}

/**
 * One line of the incompatible list as a form: the reason, the devices it holds for, and save (or take off). [entry] is null for a new line. A game can have a line for
 * each reason, each limited to its own devices.
 */
function incompatibleForm(game, entry, labels, ids) {
  var reason = select(ids, entry ? entry.reason : ids[0], labels);
  var where = devicesField(entry ? entry.devices : []);
  var preview = el("div", { class: "muted reason-preview" });
  var showText = function () {
    var r = state.reasons.filter(function (x) { return x.id === reason.value; })[0];
    preview.textContent = "";
    if (!r) return;
    // Each language on its own line, the title first: the two were run together in one paragraph.
    preview.appendChild(el("p", {}, [el("b", { text: "EN" }), document.createTextNode(r.title.en + ": " + r.text.en)]));
    preview.appendChild(el("p", {}, [el("b", { text: "FR" }), document.createTextNode(r.title.fr + " : " + r.text.fr)]));
  };
  reason.addEventListener("change", showText);
  showText();
  var save = el("button", { type: "button", class: "btn fill", text: entry ? "Change the reason" : "Mark as incompatible", onclick: function () {
    var message = { env: state.env, appId: game.appid, name: game.name, reason: reason.value, devices: where.value() };
    if (entry) message.was = entry.reason;
    if (!confirmWrite((entry ? "Change the reason for " : "Mark as incompatible: ") + game.name + " (" + labels[reason.value] + "). The app and the site show it at once.")) return;
    call("/console/api/incompatible-set", message).then(function () { toast("Saved"); loadIncompatible(); }).catch(function (e) { toast(e.message, true); });
  } });
  var children = [reason, preview, el("small", { class: "muted", text: "Limited to these devices (none chosen: every device)" }), where.node, save];
  if (entry) {
    children.push(el("button", { type: "button", class: "btn danger", text: "Make compatible", onclick: function () {
      if (!confirmWrite("Take " + game.name + " off the incompatible list.")) return;
      call("/console/api/incompatible-remove", { env: state.env, appId: game.appid, reason: entry.reason }).then(function () { toast("Taken off the list"); loadIncompatible(); }).catch(function (e) { toast(e.message, true); });
    } }));
  }
  return el("div", { class: "add stack" }, children);
}

/** The block of the open game that says whether it is on the list of incompatible games: a line for each reason, chosen from the table of reasons, never typed. */
function drawIncompatible() {
  var g = state.current;
  var holder = document.getElementById("incompat");
  if (!holder) return;
  holder.textContent = "";
  var own = state.incompat[g.appid] || [];
  if (!state.reasons.length) {
    holder.appendChild(el("div", { class: "add stack" }, [el("strong", { text: "Compatibility" }), el("p", { class: "muted", text: "No reason yet: add one first, then a game can be marked as incompatible." }), el("button", { type: "button", class: "btn", text: "Add a reason", onclick: showReasons })]));
    return;
  }
  var labels = {};
  state.reasons.forEach(function (r) { labels[r.id] = r.title[LANG] || r.title.en; });
  var ids = state.reasons.map(function (r) { return r.id; });
  var children = [el("strong", { text: own.length ? "Incompatible: shown as such in the app and on the site" : "Compatibility" })];
  own.forEach(function (entry) { children.push(incompatibleForm(g, entry, labels, ids)); });
  if (own.length) children.push(el("strong", { text: "Add another reason" }));
  children.push(incompatibleForm(g, null, labels, ids));
  // Folded: it is rarely used, and it pushed the votes down the page. The line says where the game stands.
  var summary = el("summary", { text: own.length ? "Incompatible: " + own.map(function (e) { return labels[e.reason] || e.reason; }).join(", ") : "Compatibility: not marked as incompatible" });
  var box = el("details", { class: "incompat" + (own.length ? " is-incompatible" : "") }, [summary, el("div", { class: "incompat-body" }, children)]);
  holder.appendChild(box);
}

/**
 * The devices an incompatible game is limited to: a box for each kind of device, and a field for model names (Quest 3, Pico 4), comma-separated. Nothing chosen means every
 * device. value() gives the names to send.
 */
function devicesField(initial) {
  var HEADSETS = ["Meta Quest", "Meta Quest 2", "Meta Quest 3", "Meta Quest 3S", "Meta Quest Pro", "Pico 4", "Pico 4 Pro", "Pico 4 Ultra", "Pico Space Pro"];
  var KIND_LABEL = { quest: "Quest (all)", pico: "Pico (all)", phone: "Phone (all)", tablet: "Tablet (all)", other: "Other (all)" };
  var items = (initial || []).map(function (t) { return DEVICES.indexOf(t.toLowerCase()) >= 0 ? { token: t.toLowerCase(), label: KIND_LABEL[t.toLowerCase()] } : { token: t, label: t }; });
  var chips = el("span", { class: "dev-chips" });
  var input = el("input", { type: "text", class: "dev-input", "aria-label": "Add a brand or a model", placeholder: "Add a brand or a model", maxlength: "40", autocomplete: "off" });
  var menu = el("div", { class: "dev-menu", hidden: "hidden" });
  var box = el("div", { class: "dev-box" }, [chips, input, menu]);
  var asked = 0;
  var suggestions = [];

  function has(token) { return items.some(function (i) { return i.token.toLowerCase() === token.toLowerCase(); }); }
  function add(item) {
    if (!item || !item.token || has(item.token)) return;
    items.push(item);
    input.value = "";
    drawChips();
    suggest();
  }
  function drawChips() {
    chips.textContent = "";
    items.forEach(function (item, index) {
      chips.appendChild(el("span", { class: "dev-chip" }, [
        el("span", { text: item.label }),
        el("button", { type: "button", class: "dev-x", "aria-label": "Remove", text: "×", onclick: function () { items.splice(index, 1); drawChips(); } }),
      ]));
    });
  }
  function drawMenu() {
    menu.textContent = "";
    suggestions.forEach(function (item) {
      menu.appendChild(el("button", { type: "button", class: "dev-option" + (item.group ? " is-group" : ""), text: item.label, onmousedown: function (event) { event.preventDefault(); add(item); } }));
    });
    var typed = input.value.trim();
    if (!suggestions.length) menu.appendChild(el("p", { class: "muted dev-none", text: typed ? "No match: Enter adds what is typed." : "Nothing to suggest." }));
    menu.hidden = false;
  }
  function suggest() {
    var text = input.value.trim().toLowerCase();
    var local = [];
    DEVICES.forEach(function (k) { if (!text || k.indexOf(text) >= 0 || KIND_LABEL[k].toLowerCase().indexOf(text) >= 0) local.push({ token: k, label: KIND_LABEL[k], group: true }); });
    HEADSETS.forEach(function (h) { if (!text || h.toLowerCase().indexOf(text) >= 0) local.push({ token: h, label: h }); });
    suggestions = local.filter(function (i) { return !has(i.token); });
    drawMenu();
    if (text.length < 2) return;
    var mine = ++asked;
    call("/console/api/models?q=" + encodeURIComponent(text)).then(function (data) {
      if (mine !== asked) return;
      var seen = suggestions.map(function (i) { return i.label.toLowerCase(); });
      (data.models || []).forEach(function (m) {
        // A headset goes by its name (Meta Quest 3, Pico 4), another device by the code it calls itself.
        var headset = /^(Meta Quest|Pico)/.test(m.label);
        var item = headset ? { token: m.label, label: m.label } : { token: m.model, label: m.label + " (" + m.model + ")" };
        if (!has(item.token) && seen.indexOf(item.label.toLowerCase()) < 0) { seen.push(item.label.toLowerCase()); suggestions.push(item); }
      });
      drawMenu();
    }).catch(function () { /* the local suggestions stay */ });
  }
  input.addEventListener("focus", suggest);
  input.addEventListener("input", suggest);
  input.addEventListener("blur", function () { menu.hidden = true; });
  input.addEventListener("keydown", function (event) {
    if (event.key === "Enter") {
      event.preventDefault();
      var typed = input.value.trim();
      if (suggestions.length && typed) add(suggestions[0]);
      else if (typed && /^[A-Za-z0-9][A-Za-z0-9 .+-]*$/.test(typed)) add({ token: typed, label: typed });
    } else if (event.key === "Backspace" && !input.value && items.length) { items.pop(); drawChips(); }
    else if (event.key === "Escape") menu.hidden = true;
  });
  drawChips();
  return {
    node: box,
    value: function () { return items.map(function (i) { return i.token; }); },
  };
}

/**
 * A field to choose several games: what is typed filters the catalog by name (or by app id) in a menu, a click adds a game as a chip in the box and the menu stays open for the next one.
 * value() gives the games chosen; [onChange] is told at each change. The same box as the one for devices.
 */
function gamesField(onChange) {
  var items = [];
  var chips = el("span", { class: "dev-chips" });
  var input = el("input", { type: "text", class: "dev-input", "aria-label": "Add a game", placeholder: "Add a game: type its name", maxlength: "60", autocomplete: "off" });
  var menu = listMenu(function (line) { add(line.game); }, true);
  var box = el("div", { class: "dev-box games-box" }, [chips, input, menu.node]);

  function has(game) { return items.some(function (i) { return i.appid === game.appid; }); }
  function changed() { if (onChange) onChange(); }
  function add(game) {
    if (!game || has(game)) return;
    items.push(game);
    input.value = "";
    drawChips();
    suggest();
    changed();
    input.focus();
  }
  function drawChips() {
    chips.textContent = "";
    items.forEach(function (game, index) {
      chips.appendChild(el("span", { class: "dev-chip" }, [
        el("span", { text: game.name }),
        el("button", { type: "button", class: "dev-x", "aria-label": "Remove", text: "×", onclick: function () { items.splice(index, 1); drawChips(); suggest(); changed(); } }),
      ]));
    });
  }
  function suggest() {
    var text = input.value.trim().toLowerCase();
    var all = allGames();
    var matches = all.filter(function (g) { return !has(g) && (!text || g.name.toLowerCase().indexOf(text) >= 0 || String(g.appid) === text); }).slice(0, 40);
    // A number the catalog does not know can still be added as it is.
    if (/^[0-9]{3,10}$/.test(text) && !has({ appid: Number(text) }) && !all.some(function (g) { return String(g.appid) === text; })) matches.unshift({ appid: Number(text), name: "App " + text });
    menu.show(matches.map(function (game) { return { value: game.name, game: game, mark: function () { return gameCover(game); } }; }), "No game found.");
  }
  input.addEventListener("focus", suggest);
  input.addEventListener("input", suggest);
  input.addEventListener("blur", menu.close);
  input.addEventListener("keydown", function (event) {
    if (event.key === "Backspace" && !input.value && items.length) { items.pop(); drawChips(); suggest(); changed(); }
    else { if (event.key === "Enter") event.preventDefault(); menu.key(event, suggest); }
  });
  drawChips();
  return { node: box, value: function () { return items.slice(); } };
}

/** The devices of a game in a few words, or nothing when it is incompatible everywhere. */
function devicesText(devices) {
  return devices && devices.length ? "Only on: " + devices.join(", ") : "";
}

/** Opens a game of the list on its own page. */
function openGame(appId) {
  var found = allGames().filter(function (g) { return g.appid === appId; })[0];
  if (!found) { found = { appid: appId, name: "App " + appId, vr: false, installable: true, extra: true }; state.extra[appId] = found; resolveName(found); }
  state.current = found; state.view = "game"; drawGames(); loadVotes();
}

/** The page of the incompatible games: the games by reason, a game moved to another reason or taken off in place, and a game added to a reason without opening its page. */
/**
 * The bar above a list of folds: a filter that narrows the lines (by what each carries in data-find) and opens the groups that still have one, and two buttons that open or close
 * every fold. It is put in [panel] where it is called; [ready]() is called once the list is drawn, to apply what is typed.
 */
function listTools(panel, placeholder) {
  var filter = el("input", { type: "search", class: "list-filter", placeholder: placeholder, "aria-label": placeholder });
  function setAll(open) { Array.prototype.forEach.call(panel.querySelectorAll("details.fold"), function (d) { d.open = open; }); }
  panel.appendChild(el("div", { class: "list-tools" }, [
    filter,
    el("button", { type: "button", class: "btn", text: "Expand all", onclick: function () { setAll(true); } }),
    el("button", { type: "button", class: "btn", text: "Collapse all", onclick: function () { setAll(false); } }),
  ]));
  function apply() {
    var text = filter.value.trim().toLowerCase();
    Array.prototype.forEach.call(panel.querySelectorAll("[data-find]"), function (line) {
      line.hidden = !!text && (line.getAttribute("data-find") || "").indexOf(text) < 0;
    });
    // A group with no line left is hidden, and a group that still has one is opened so the match is seen.
    Array.prototype.forEach.call(panel.querySelectorAll("details.fold:not([data-find])"), function (group) {
      var inside = group.querySelectorAll("[data-find]");
      if (!inside.length) return;
      var visible = Array.prototype.filter.call(inside, function (line) { return !line.hidden; }).length;
      group.hidden = !!text && visible === 0;
      if (text && visible) group.open = true;
    });
  }
  filter.addEventListener("input", apply);
  return { ready: apply };
}

/** The two tabs of the incompatibility page: the games on the list, and the reasons they name. */
function incompatTabs(active) {
  function tab(key, text, show) { return el("button", { type: "button", class: "tab", role: "tab", "aria-selected": String(active === key), text: text, onclick: show }); }
  return el("div", { class: "tabs", role: "tablist" }, [tab("games", "Incompatible games", showIncompatible), tab("reasons", "Incompatibility reasons", showReasons)]);
}

function showIncompatible() {
  state.current = null;
  state.view = "incompatible";
  drawGames();
  drawIncompatibleList();
}

function drawIncompatibleList() {
  var panel = document.getElementById("detail");
  panel.textContent = "";
  panel.appendChild(incompatTabs("games"));
  panel.appendChild(el("h2", { text: "Incompatible games (" + (state.env === "prod" ? "production" : "test") + ")" }));
  if (!state.reasons.length) {
    panel.appendChild(el("div", { class: "add stack" }, [el("p", { class: "muted", text: "No reason yet: add one first, then a game can be marked as incompatible." }), el("button", { type: "button", class: "btn", text: "Add a reason", onclick: showReasons })]));
    return;
  }
  var title = function (r) { return r.title[LANG] || r.title.en; };
  var labels = {};
  state.reasons.forEach(function (r) { labels[r.id] = title(r); });
  var ids = state.reasons.map(function (r) { return r.id; });

  // Adding: games chosen in a dropdown by their name, then the reason and the devices. Every game chosen is marked in one go.
  var reason = select(ids, ids[0], labels);
  var where = devicesField([]);
  var mark = el("button", { type: "button", class: "btn fill", text: "Mark as incompatible" });
  var chosen = gamesField(function () {
    var count = chosen.value().length;
    mark.textContent = count > 1 ? "Mark " + count + " games as incompatible" : "Mark as incompatible";
  });
  mark.addEventListener("click", function () {
    var picked = chosen.value();
    if (!picked.length) { toast("Choose a game first.", true); return; }
    var devices = where.value();
    if (!confirmWrite("Mark as incompatible: " + picked.map(function (g) { return g.name; }).join(", ") + " (" + labels[reason.value] + "). The app and the site show it at once.")) return;
    picked.reduce(function (chain, game) {
      return chain.then(function () { return call("/console/api/incompatible-set", { env: state.env, appId: game.appid, name: game.name, reason: reason.value, devices: devices }); });
    }, Promise.resolve()).then(function () { toast("Saved"); loadIncompatible(); }).catch(function (e) { toast(e.message, true); loadIncompatible(); });
  });
  panel.appendChild(el("div", { class: "add stack" }, [el("strong", { text: "Add games to a reason" }), chosen.node, reason, el("small", { class: "muted", text: "Limited to these devices (none chosen: every device)" }), where.node, mark]));

  // The list, by reason: each reason folds, each game is one line that opens to its form. A filter narrows the lines, and the folds can be opened or closed at once.
  state.folds = state.folds || {};
  var tools = listTools(panel, "Filter the list by game name or app id");
  var any = false;
  state.reasons.forEach(function (r) {
    var games = [].concat.apply([], Object.keys(state.incompat).map(function (id) { return state.incompat[id]; })).filter(function (g) { return g.reason === r.id; }).sort(function (a, b) { return a.name.localeCompare(b.name); });
    any = any || games.length > 0;
    var key = "reason:" + r.id;
    var box = el("details", { class: "reason fold" }, [
      el("summary", {}, [el("strong", { text: title(r) }), el("span", { class: "chip", text: games.length + (games.length === 1 ? " game" : " games") }), r.kind === "warns" ? el("span", { class: "chip", text: "Warns only" }) : null]),
    ]);
    box.open = state.folds[key] === undefined ? games.length > 0 && games.length <= 6 : state.folds[key];
    box.addEventListener("toggle", function () { state.folds[key] = box.open; });
    var rows = games.length ? games.map(function (g) {
      var move = select(ids, g.reason, labels);
      var where = devicesField(g.devices);
      var open = el("a", { href: "/console/" + state.env + "/" + g.appId, class: "game-link", text: g.name, onclick: function (event) { event.preventDefault(); event.stopPropagation(); openGame(g.appId); } });
      var save = el("button", { type: "button", class: "btn fill", text: "Save", onclick: function () {
        if (!confirmWrite("Change the reason for " + g.name + " (" + labels[move.value] + "). The app and the site show it at once.")) return;
        call("/console/api/incompatible-set", { env: state.env, appId: g.appId, name: g.name, reason: move.value, devices: where.value(), was: g.reason }).then(function () { toast("Saved"); loadIncompatible(); }).catch(function (e) { toast(e.message, true); });
      } });
      var off = el("button", { type: "button", class: "btn danger", text: "Make compatible", onclick: function () {
        if (!confirmWrite("Take " + g.name + " off the incompatible list.")) return;
        call("/console/api/incompatible-remove", { env: state.env, appId: g.appId, reason: g.reason }).then(function () { toast("Taken off the list"); loadIncompatible(); }).catch(function (e) { toast(e.message, true); });
      } });
      var row = el("details", { class: "entry fold" }, [
        el("summary", { class: "entry-sum" }, [el("b", {}, [open]), el("span", { class: "muted", text: String(g.appId) }), el("span", { class: "chip", text: g.devices.length ? g.devices.join(", ") : "All devices" })]),
        el("div", { class: "entry-controls" }, [move, where.node, el("span", { class: "spacer" }), save, off]),
      ]);
      row.setAttribute("data-find", (g.name + " " + g.appId).toLowerCase());
      return row;
    }) : [el("p", { class: "muted", text: "None yet" })];
    rows.forEach(function (row) { box.appendChild(row); });
    panel.appendChild(box);
  });
  tools.ready();
  if (!any) panel.appendChild(el("p", { class: "muted", text: "No game is marked as incompatible." }));
}

/** The messages shown on the page of a game, apart from its compatibility: a form to add one and the list of those that exist, each line editable. */
function showNotices() {
  state.current = null;
  state.view = "notices";
  drawGames();
  loadNotices();
}

/** Reads the messages of the set again, and draws them where they are open: their page, or the block of the open game. */
function loadNotices() {
  return call("/console/api/notices?env=" + state.env).then(function (data) {
    state.notices = data.notices;
    state.noticesMissing = !!data.missingTable;
  }).catch(function (e) {
    state.notices = [];
    state.noticesMissing = false;
    toast(e.message, true);
  }).then(function () {
    if (state.view === "notices") drawNotices();
    else if (state.current && state.view === "game") drawGameNotices();
  });
}

/** The fields of one message: its identifier, tone, title and text in each language and the devices it holds for, each with its label. [initial] is the message to change, none for a new one. */
function noticeFields(initial) {
  var n = initial || { id: "", tone: "warning", title: { en: "", fr: "" }, text: { en: "", fr: "" }, devices: [] };
  function labelled(caption, control) { return el("label", { class: "notice-field" }, [el("span", { class: "muted", text: caption }), control]); }
  var id = el("input", { type: "text", maxlength: "40", placeholder: "post-processing", value: n.id });
  var tone = select(["warning", "info"], n.tone, { warning: "Warning: in orange, something to do or to know first", info: "Information: said without alarm" });
  var titleFr = el("input", { type: "text", maxlength: "80", value: n.title.fr });
  var titleEn = el("input", { type: "text", maxlength: "80", value: n.title.en });
  var textFr = el("textarea", { rows: "4", maxlength: "400", text: n.text.fr });
  var textEn = el("textarea", { rows: "4", maxlength: "400", text: n.text.en });
  var where = devicesField(n.devices);
  return {
    node: el("div", { class: "notice-fields" }, [
      el("div", { class: "notice-grid" }, [labelled("Identifier (lowercase letters, digits, hyphens)", id), labelled("Tone", tone)]),
      el("div", { class: "notice-grid" }, [labelled("Title (français)", titleFr), labelled("Title (English)", titleEn)]),
      el("div", { class: "notice-grid" }, [labelled("Text (français), starts with a lowercase letter", textFr), labelled("Text (English), starts with a lowercase letter", textEn)]),
      labelled("Limited to these devices (none chosen: every device)", where.node),
    ]),
    value: function () {
      return { id: id.value.trim(), tone: tone.value, title: { fr: titleFr.value.trim(), en: titleEn.value.trim() }, text: { fr: textFr.value.trim(), en: textEn.value.trim() }, devices: where.value() };
    },
  };
}

/** The confirmation before a write in [env], which may not be the set that is shown (a message sent to the other one). */
function confirmWriteIn(env, text) {
  return window.confirm((env === "prod" ? "PRODUCTION\\n\\n" : "") + text + "\\n\\nThis cannot be undone.");
}

/** Saves a message for a game in [env]; [was] is the identifier it had before when it changes. */
function saveNotice(env, appId, name, message, was) {
  return call("/console/api/notice-set", Object.assign({ env: env, appId: appId, name: name }, message, was ? { was: was } : {}));
}

/** One message of a game, folded to a line (game, identifier, tone, title) that opens to its form: save, send to the other set as it is typed now, remove. */
function noticeRow(n, withGame) {
  var other = state.env === "prod" ? "test" : "prod";
  var otherName = other === "prod" ? "production" : "test";
  var fields = noticeFields(n);
  // Other games the same message is given to, chosen like when it is created.
  var others = gamesField(function () {});
  function more() { return others.value().filter(function (g) { return g.appid !== n.appId; }); }
  function also(games) { return games.length ? " Also add it to " + games.map(function (g) { return g.name; }).join(", ") + "." : ""; }
  function saveOthers(env, games, message) {
    return games.reduce(function (chain, g) { return chain.then(function () { return saveNotice(env, g.appid, g.name, message); }); }, Promise.resolve());
  }
  var save = el("button", { type: "button", class: "btn fill", text: "Save", onclick: function () {
    var message = fields.value();
    var games = more();
    if (!confirmWrite("Change the message " + n.id + " of " + n.name + "." + also(games) + " The app shows it at once.")) return;
    saveNotice(state.env, n.appId, n.name, message, n.id).then(function () { return saveOthers(state.env, games, message); })
      .then(function () { toast("Saved"); loadNotices(); }).catch(function (e) { toast(e.message, true); loadNotices(); });
  } });
  // The same message, as it is typed now, in the other set: the words are not typed twice.
  var send = el("button", { type: "button", class: "btn", text: "Send to " + otherName, onclick: function () {
    var message = fields.value();
    var games = more();
    if (!confirmWriteIn(other, "Put the message " + message.id + " of " + n.name + " in " + otherName + " as it is now." + also(games) + " The app shows it at once.")) return;
    saveNotice(other, n.appId, n.name, message).then(function () { return saveOthers(other, games, message); })
      .then(function () { toast("Sent to " + otherName); }).catch(function (e) { toast(e.message, true); });
  } });
  var off = el("button", { type: "button", class: "btn danger", text: "Remove", onclick: function () {
    if (!confirmWrite("Take the message " + n.id + " off " + n.name + ".")) return;
    call("/console/api/notice-remove", { env: state.env, appId: n.appId, id: n.id }).then(function () { toast("Removed"); loadNotices(); }).catch(function (e) { toast(e.message, true); });
  } });
  var summary = [];
  if (withGame) summary.push(el("b", {}, [el("a", { href: "/console/" + state.env + "/" + n.appId, class: "game-link", text: n.name, onclick: function (event) { event.preventDefault(); event.stopPropagation(); openGame(n.appId); } })]));
  summary.push(el("span", { class: "chip", text: n.id }));
  summary.push(el("span", { class: "chip tone-" + n.tone, text: n.tone === "info" ? "Information" : "Warning" }));
  summary.push(el("span", { class: "muted", text: n.title[LANG] || n.title.en }));
  summary.push(el("span", { class: "spacer" }));
  summary.push(el("span", { class: "muted", text: n.updated }));
  var key = "notice:" + n.appId + ":" + n.id;
  state.folds = state.folds || {};
  var box = el("details", { class: "entry fold" }, [
    el("summary", { class: "entry-sum" }, summary),
    // The games first, as in the creation of a message.
    el("div", { class: "notice-field" }, [el("span", { class: "muted", text: "Also give this message to these games" }), others.node]),
    fields.node,
    el("div", { class: "entry-controls" }, [el("span", { class: "spacer" }), save, send, off]),
  ]);
  box.open = !!state.folds[key];
  box.addEventListener("toggle", function () { state.folds[key] = box.open; });
  box.setAttribute("data-find", (n.name + " " + n.appId + " " + n.id + " " + (n.title.fr || "") + " " + (n.title.en || "")).toLowerCase());
  return box;
}

/** The buttons that add the message typed in [fresh] to the games [getGames] gives: in the set that is shown, or in both. */
function noticeAdder(fresh, getGames) {
  function addTo(envs) {
    var picked = getGames();
    if (!picked.length) { toast("Choose a game first.", true); return; }
    var message = fresh.value();
    var where = envs.map(function (e) { return e === "prod" ? "production" : "test"; }).join(" and ");
    if (!confirmWriteIn(envs.indexOf("prod") >= 0 ? "prod" : "test", "Add the message " + message.id + " to " + picked.map(function (g) { return g.name; }).join(", ") + " in " + where + ". The app shows it at once.")) return;
    var jobs = [];
    envs.forEach(function (e) { picked.forEach(function (game) { jobs.push({ env: e, game: game }); }); });
    jobs.reduce(function (chain, job) { return chain.then(function () { return saveNotice(job.env, job.game.appid, job.game.name, message); }); }, Promise.resolve())
      .then(function () { toast("Saved"); loadNotices(); }).catch(function (e) { toast(e.message, true); loadNotices(); });
  }
  var add = el("button", { type: "button", class: "btn fill", text: "Add the message", onclick: function () { addTo([state.env]); } });
  var both = el("button", { type: "button", class: "btn", text: "Add to both sets", onclick: function () { addTo(["test", "prod"]); } });
  return el("div", { class: "entry-controls" }, [add, both]);
}

/** A button "New message" that shows the form made of [children] under it, and puts it away again. */
function newMessage(children) {
  var form = el("div", { class: "stack new-message", hidden: "" }, children);
  var open = textButton(ICON_PLUS, "New message", "", function () { form.hidden = !form.hidden; });
  return el("div", { class: "new-message-block" }, [open, form]);
}

function drawNotices() {
  var panel = document.getElementById("detail");
  panel.textContent = "";
  panel.appendChild(el("h2", { text: "Messages on a game (" + (state.env === "prod" ? "production" : "test") + ")" }));
  panel.appendChild(el("p", { class: "muted", text: "A message is shown on the page of the game and when it is started, until the player presses Understood. It never marks the game as incompatible. Changing the identifier shows the message again to everyone, changing only its words does not." }));
  if (state.noticesMissing) {
    panel.appendChild(el("p", { class: "muted", text: "The database has no table for these messages yet: run migration 0030_game_notices.sql." }));
    return;
  }
  // Adding: the games chosen by their name, then the message. Every game chosen gets the same message, here or here and in the other set.
  var fresh = noticeFields(null);
  var chosen = gamesField(function () {});
  var any = !!(state.notices && state.notices.length);
  panel.appendChild(newMessage([chosen.node, fresh.node, noticeAdder(fresh, function () { return chosen.value(); })]));
  if (!any) {
    panel.appendChild(el("p", { class: "muted", text: "No message yet." }));
    return;
  }
  var tools = listTools(panel, "Filter the messages by game, identifier or title");
  var list = el("div", { class: "reason" }, []);
  state.notices.forEach(function (n) { list.appendChild(noticeRow(n, true)); });
  panel.appendChild(list);
  tools.ready();
}

/** The messages of the open game, in a folded block like the compatibility one: the line says where the game stands, then its messages and a form to add one. */
function drawGameNotices() {
  var g = state.current;
  var holder = document.getElementById("game-notices");
  if (!holder || !g) return;
  var before = holder.querySelector("details");
  var wasOpen = !!before && before.open;
  holder.textContent = "";
  if (state.noticesMissing) return;
  var own = (state.notices || []).filter(function (n) { return n.appId === g.appid; });
  var fresh = noticeFields(null);
  var children = [];
  own.forEach(function (n) { children.push(noticeRow(n, false)); });
  children.push(newMessage([fresh.node, noticeAdder(fresh, function () { return [{ appid: g.appid, name: g.name }]; })]));
  var summary = el("summary", { text: own.length ? "Messages: " + own.map(function (n) { return n.id; }).join(", ") : "Messages: none" });
  var box = el("details", { class: "incompat" }, [summary, el("div", { class: "incompat-body" }, children)]);
  box.open = wasOpen;
  holder.appendChild(box);
}

/** The table of reasons: a form to add one (or change one, its texts reach every game that names it) and the list of those that exist. */
function showReasons() {
  state.current = null;
  state.view = "reasons";
  drawGames();
  drawReasons();
}

function drawReasons() {
  var panel = document.getElementById("detail");
  panel.textContent = "";
  panel.appendChild(incompatTabs("reasons"));
  panel.appendChild(el("h2", { text: "Reasons for incompatibility (" + (state.env === "prod" ? "production" : "test") + ")" }));
  var id = textField("Identifier, e.g. anti-tamper");
  var titleEn = textField("Title");
  var titleFr = textField("Titre");
  var textEn = textField("Explanation, for any reader", "", true);
  var textFr = textField("Explication, pour tout lecteur", "", true);
  // What the reason does to a game that names it: it cannot run (hidden from the home), or it runs and its page carries the message.
  var kind = el("select", {}, [el("option", { value: "blocks", text: "Blocks the game" }), el("option", { value: "warns", text: "Warns only" })]);
  var save = el("button", { type: "button", class: "btn fill", text: "Save the reason", onclick: function () {
    var message = { env: state.env, id: id.value.trim(), kind: kind.value, title: { en: titleEn.value, fr: titleFr.value }, text: { en: textEn.value, fr: textFr.value } };
    if (!confirmWrite("Save the reason " + message.id + ". Every game that names it shows these texts at once.")) return;
    call("/console/api/reason-set", message).then(function () { toast("Saved"); loadIncompatible(); }).catch(function (e) { toast(e.message, true); });
  } });
  var column = function (name, fields) { return el("div", { class: "lang" }, [el("strong", { text: name })].concat(fields)); };
  panel.appendChild(el("div", { class: "add stack" }, [
    el("strong", { text: "New reason, or change one by its identifier" }),
    id,
    kind,
    el("div", { class: "langs" }, [column("English", [titleEn, textEn]), column("Français", [titleFr, textFr])]),
    save,
  ]));
  if (!state.reasons.length) { panel.appendChild(el("p", { class: "muted", text: "No reason yet." })); return; }
  state.reasons.forEach(function (r) {
    var edit = el("button", { type: "button", class: "btn", text: "Edit", onclick: function () {
      id.value = r.id; kind.value = r.kind || "blocks"; titleEn.value = r.title.en; titleFr.value = r.title.fr; textEn.value = r.text.en; textFr.value = r.text.fr;
      window.scrollTo(0, 0);
    } });
    var del = el("button", { type: "button", class: "btn danger", text: "Delete", onclick: function () {
      if (!confirmWrite("Delete the reason " + r.id + ".")) return;
      call("/console/api/reason-remove", { env: state.env, id: r.id }).then(function () { toast("Deleted"); loadIncompatible(); }).catch(function (e) { toast(e.message, true); });
    } });
    if (r.uses) { del.setAttribute("disabled", "disabled"); del.title = "Games still name this reason"; }
    var shown = function (name, lang) { return el("div", { class: "lang" }, [el("small", { class: "muted", text: name }), el("b", { text: r.title[lang] }), el("p", { text: r.text[lang] })]); };
    panel.appendChild(el("div", { class: "reason" }, [
      el("div", { class: "reason-head" }, [
        el("strong", { text: r.id }),
        el("span", { class: "chip", text: r.kind === "warns" ? "Warns only" : "Blocks the game" }),
        el("span", { class: "chip", text: r.uses + (r.uses === 1 ? " game" : " games") }),
        el("span", { class: "spacer" }), edit, del,
      ]),
      el("div", { class: "langs" }, [shown("English", "en"), shown("Français", "fr")]),
    ]));
  });
}

function loadCounts() {
  var path = state.env === "prod" ? "/summary" : "/test/summary";
  // Never from the browser's memory: the summary is kept five minutes for the public, and a vote just changed has to show at once.
  return fetch(path, { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : { games: [] }; }).then(function (data) {
    state.counts = {};
    (data.games || []).forEach(function (g) { state.counts[g.appId] = { total: g.works + g.offlineOnly + g.fails, works: g.works, offline_only: g.offlineOnly, fails: g.fails, devices: g.devices || {} }; });
    // The votes of an app that is not in the catalog (a demo, a game without an Android version) still have to be reachable: the name comes from Steam.
    Object.keys(state.counts).forEach(function (id) {
      var n = Number(id);
      if (state.games.some(function (g) { return g.appid === n; }) || state.extra[n]) return;
      state.extra[n] = { appid: n, name: "App " + n, vr: false, installable: true, extra: true };
      resolveName(state.extra[n]);
    });
    drawDeviceOptions();
  }).catch(function () { state.counts = {}; drawDeviceOptions(); });
}

/** The votes of a game for the device chosen in the filter (all of them for "All devices"), or null when there is none. */
function deviceCounts(c) {
  if (!c || !c.total) return null;
  if (state.device === "all") return c;
  var d = c.devices && c.devices[state.device];
  if (!d) return null;
  var total = d.works + d.offlineOnly + d.fails;
  return total ? { total: total, works: d.works, offline_only: d.offlineOnly, fails: d.fails } : null;
}

/** The filter lists "All devices" and each device that has at least one vote in this set; a choice that has no vote any more goes back to all. */
function drawDeviceOptions() {
  var select = document.getElementById("device");
  var present = {};
  Object.keys(state.counts).forEach(function (id) {
    var devices = state.counts[id].devices || {};
    Object.keys(devices).forEach(function (d) { var v = devices[d]; if (v.works + v.offlineOnly + v.fails > 0) present[d] = true; });
  });
  if (state.device !== "all" && !present[state.device]) state.device = "all";
  select.textContent = "";
  select.appendChild(el("option", { value: "all", text: "All devices" }));
  DEVICES.forEach(function (d) { if (present[d]) select.appendChild(el("option", { value: d, text: d.charAt(0).toUpperCase() + d.slice(1) })); });
  select.value = state.device;
}

/** Asks the relay for the name Steam gives an app, and puts it in the game and everywhere the game is shown. */
function resolveName(game) {
  game.pending = call("/console/api/app?id=" + game.appid).then(function (info) {
    if (info.name) { game.name = info.name; game.type = info.type; game.why = null; } else if (info.why) game.why = info.why;
    if (info.image) game.banner = info.image;
    drawGames();
    if (state.current && state.current.appid === game.appid && state.view !== "reports") drawDetail();
    return game;
  }).catch(function () { return game; });
  return game.pending;
}

function allGames() {
  return state.games.concat(Object.keys(state.extra).map(function (id) { return state.extra[id]; })).sort(function (a, b) { return a.name.localeCompare(b.name); });
}

/** How many reports wait in this set, and for which games: the badge of the button and the dots of the list. */
function loadWaiting() {
  return call("/console/api/reports?env=" + state.env + "&limit=1").then(function (data) {
    state.unhandled = data.unhandled;
    state.waiting = {};
    Object.keys(data.waiting || {}).forEach(function (id) { state.waiting[Number(id)] = data.waiting[id]; });
    var badge = document.getElementById("latest-count");
    badge.textContent = String(state.unhandled);
    badge.hidden = !state.unhandled;
    drawGames();
  }).catch(function () {});
}

/** The answer most votes of a game give: the colour of its badge. When two answers are equal, the more careful one wins. */
function majority(c) {
  if (c.fails >= c.works && c.fails >= c.offline_only) return "fails";
  if (c.offline_only >= c.works) return "offline_only";
  return "works";
}

/** The address says the set and what is open (/console/prod/1125240, /console/test/reports): a refresh, a copied link or a bookmark comes back to the same place. */
function syncUrl() {
  document.body.setAttribute("data-view", state.view || "");
  if (!state.ready) return;
  var tail = state.view === "player" && state.playerId ? "/player/" + state.playerId : state.view === "group" && state.groupKind ? "/" + state.groupKind + "/" + encodeURIComponent(state.groupValue) : state.view === "game" && state.current ? "/" + state.current.appid : state.view === "reports" || state.view === "reasons" || state.view === "incompatible" || state.view === "notices" || state.view === "defaults" || state.view === "players" || state.view === "performance" ? "/" + state.view : "";
  var path = "/console/" + state.env + tail + (state.onlyVoted ? "?voted" : "");
  if (location.pathname + location.search !== path) history.pushState(null, "", path);
}

/** The games the developer owns, kept in this browser only (never sent anywhere, never in the repository): the app ids pasted in the list, for the filter "My games". */
var MINE_KEY = "gp-console-my-games";
var mineSet = {};
function readMine() {
  try { var raw = JSON.parse(localStorage.getItem(MINE_KEY) || "[]"); return Array.isArray(raw) ? raw.filter(function (n) { return Number.isInteger(n) && n > 0; }) : []; } catch (e) { return []; }
}
/** Keeps [list] as the list of my games; [keepText] leaves the box as typed (the list is kept while it is being pasted). */
function setMine(list, keepText) {
  mineSet = {};
  list.forEach(function (n) { mineSet[n] = true; });
  try { localStorage.setItem(MINE_KEY, JSON.stringify(list)); } catch (e) {}
  document.getElementById("mine-count").textContent = list.length ? "(" + list.length + ")" : "";
  if (!keepText) document.getElementById("mine-text").value = list.join(" ");
  if (!list.length && state.mine) { state.mine = false; document.getElementById("mine").setAttribute("aria-pressed", "false"); }
}
/** Adds a game to the list of my games, or takes it off: the button on the image of the game. */
function toggleMine(appid) {
  var list = readMine();
  var at = list.indexOf(appid);
  if (at === -1) list.push(appid); else list.splice(at, 1);
  setMine(list);
  if (state.mine) drawGames();
}
function drawGames() {
  syncUrl();
  var q = document.getElementById("q").value.trim().toLowerCase();
  if (/^\\d{1,10}$/.test(q) && Number(q) >= 1 && Number(q) <= 2000000000 && !allGames().some(function (g) { return g.appid === Number(q); })) {
    state.extra[Number(q)] = { appid: Number(q), name: "App " + q, vr: false, installable: true, extra: true };
    resolveName(state.extra[Number(q)]);
  }
  var box = document.getElementById("games");
  box.textContent = "";
  var shown = allGames().filter(function (g) {
    if ((state.onlyVoted || state.device !== "all") && !deviceCounts(state.counts[g.appid])) return false;
    if (state.mine && !mineSet[g.appid]) return false;
    // The status a game shows (the colour of its badge, for the chosen device): only the games whose status is ticked, none that has no vote.
    var ticked = Object.keys(state.statuses).filter(function (k) { return state.statuses[k]; });
    if (ticked.length) {
      var own = deviceCounts(state.counts[g.appid]);
      if (!own || ticked.indexOf(majority(own)) === -1) return false;
    }
    return !q || g.name.toLowerCase().indexOf(q) !== -1 || String(g.appid) === q;
  });
  // The number follows every filter (search, device, status, only the voted); the list itself shows the first 200.
  var gcount = document.getElementById("gcount");
  gcount.textContent = "\u00b7 " + shown.length;
  gcount.title = shown.length > 200 ? "The first 200 are listed" : "";
  shown.slice(0, 200).forEach(function (g) {
    var n = deviceCounts(state.counts[g.appid]);
    var thumb = g.cover ? el("img", { src: g.cover, alt: "", loading: "lazy" }) : el("span");
    box.appendChild(el("button", { type: "button", class: "game", "aria-pressed": String(state.current && state.current.appid === g.appid), onclick: function () { state.current = g; state.view = "game"; drawGames(); loadVotes(); } }, [
      thumb,
      el("span", { class: "t" }, [el("b", { text: g.name }), el("small", { text: g.extra ? (g.type || "not in the catalog") : (g.vr ? "VR" : "Flat") + (g.installable ? "" : " · soon") })]),
      state.incompat[g.appid] ? el("span", { class: "n n-fails", text: "✕", title: "Incompatible" }) : null,
      state.waiting[g.appid] ? el("span", { class: "wait", title: state.waiting[g.appid] + " report(s) to handle" }) : null,
      n ? el("span", { class: "n n-" + majority(n), text: String(n.total) }) : null,
    ]));
  });
}

/** The newest release of GamePort, asked of the relay once a day and kept in this browser (one per environment), to fill in the version of a vote added by hand. */
function loadNewestRelease() {
  var key = "gp-console-newest-release-" + state.env;
  var today = new Date().toISOString().slice(0, 10);
  try {
    var kept = JSON.parse(localStorage.getItem(key) || "null");
    if (kept && kept.day === today && kept.version) return Promise.resolve(kept.version);
  } catch (e) { /* asked again */ }
  return call("/console/api/newest-release?env=" + state.env).then(function (data) {
    try { if (data.version) localStorage.setItem(key, JSON.stringify({ day: today, version: data.version })); } catch (e) { /* not kept */ }
    return data.version;
  });
}

/** The button on the image of a game: adds it to the list "My games", or takes it off. */
function mineButton(appid) {
  var button = el("button", { type: "button", class: "btn glass" });
  var paint = function () {
    var on = !!mineSet[appid];
    button.setAttribute("aria-pressed", String(on));
    button.textContent = on ? "In my list" : "Add to my list";
  };
  button.addEventListener("click", function () { toggleMine(appid); paint(); });
  paint();
  return button;
}

/** The history of the price of a game, in euros, from the catalog repository like in the app: on the image, what it is worth now, the price curve, and the lowest price with its day. */
var PRICES = CATALOG.replace("catalog.json", "prices");
function money(cents) {
  try { return new Intl.NumberFormat(LANG === "fr" ? "fr-FR" : "en-GB", { style: "currency", currency: "EUR" }).format(cents / 100); } catch (e) { return (cents / 100).toFixed(2) + " €"; }
}
var PRICE_VERDICTS = { lowest: "Lowest price seen", great: "Great price", good: "Good price", fair: "Fair price", wait: "Better to wait", usual: "Usual price" };
/** Whether the price now is worth it, by what the history has seen (the same thresholds as the app): null when there is too little history. */
function priceVerdict(rows, now, lowestCents) {
  if (rows.length < 2) return null;
  var price = now[1];
  var onSale = now[2] !== null && now[2] !== undefined && now[2] > price;
  var sales = rows.some(function (r) { return r[1] !== null && r[1] !== undefined && r[2] !== null && r[2] !== undefined && r[2] > r[1]; });
  if (price <= lowestCents) return "lowest";
  if (!onSale && !sales) return "usual";
  if (price * 100 <= lowestCents * 115) return "great";
  if (onSale && price * 100 <= lowestCents * 135) return "good";
  if (onSale) return "fair";
  return sales ? "wait" : "usual";
}
function drawPrice(hero, appid, game) {
  fetch(PRICES + "/history/" + appid + ".json").then(function (r) { if (!r.ok) throw new Error("no history"); return r.json(); }).then(function (data) {
    if (state.current !== game) return;
    var rows = ((data && data.lines) || {}).fr || [];
    var priced = rows.filter(function (r) { return r[1] !== null && r[1] !== undefined; });
    if (!priced.length || priced.every(function (r) { return r[1] === 0; })) return;
    var lowest = priced.reduce(function (m, r) { return r[1] < m[1] ? r : m; }, priced[0]);
    var now = priced[priced.length - 1];
    var nowOff = now[2] !== null && now[2] !== undefined && now[2] > now[1] ? Math.floor((now[2] - now[1]) * 100 / now[2]) : 0;
    var lowOff = lowest[2] !== null && lowest[2] !== undefined && lowest[2] > lowest[1] ? Math.floor((lowest[2] - lowest[1]) * 100 / lowest[2]) : 0;
    var verdict = priceVerdict(rows, now, lowest[1]);
    // One discreet line under the title, on the image: the price now, the lowest price seen with its day, and what the history says of it.
    hero.firstChild.appendChild(el("div", { class: "hero-price" + (verdict ? " pv-" + verdict : "") }, [
      el("small", { text: "Now" }),
      document.createTextNode(" " + money(now[1]) + (nowOff ? " (-" + nowOff + " %)" : "") + " · "),
      el("small", { text: "Lowest" }),
      document.createTextNode(" " + money(lowest[1]) + (lowOff ? " (-" + lowOff + " %)" : "") + " · " + formatDay(lowest[0])),
      verdict ? document.createTextNode(" · ") : null,
      verdict ? el("span", { class: "hp-chip", text: PRICE_VERDICTS[verdict] }) : null,
    ]));
  }).catch(function () {});
}

// What players said about the controllers of the game, for each kind of device: the players whose last answer is works, partly or not (a player counts once, with the current mapping), the
// votes "the game works, but not the controls" (still a "works" for the game), and the mappings most confirmed. Nothing is drawn when nobody said anything.
var PRESET_NAMES = { auto: "Automatic mapping", faces: "Face buttons A, B, X, Y", dpad_vertical: "D-pad up and down", dpad_horizontal: "D-pad left and right" };
// The drawing of a mapping: the two controllers of the device, and beside each of their buttons, in its colour, the controls of the Steam Frame it receives.
var PAD_ROWS = [
  { group: ["trigger"], y: 30, x: 292, shape: "pill", color: "#ff9f45", name: ["Trigger", "Trigger"] },
  { group: ["squeeze"], y: 82, x: 250, shape: "pill", color: "#b98cff", name: ["Grip", "Grip"] },
  { group: ["y", "b"], y: 134, x: 306, shape: "round", color: "#ffd84d", name: ["Y", "B"] },
  { group: ["x", "a"], y: 186, x: 270, shape: "round", color: "#52b7ff", name: ["X", "A"] },
  { group: ["thumbstick"], y: 238, x: 310, shape: "stick", color: "#4fd68b", name: ["Stick", "Stick"] },
  { group: ["menu"], y: 290, x: 266, shape: "dot", color: "#ff6f9c", name: ["\u2630", "\u2630"] },
];
var SOURCE_NAMES = { dpad_up: "D-pad \u2191", dpad_down: "D-pad \u2193", dpad_left: "D-pad \u2190", dpad_right: "D-pad \u2192", thumbstick: "Stick", squeeze: "Grip", trigger: "Trigger", menu: "Menu", view: "View", bumper: "Bumper", shoulder: "Bumper" };

/** "left:dpad_down>left:x+left:y;..." as, for each button of the device, the controls of the Steam Frame it receives; and apart, those that reach no button (the system's left out). */
function padLinks(mapping) {
  var received = {};
  var nowhere = [];
  mapping.split(";").forEach(function (binding) {
    var sides = binding.split(">");
    if (!sides[1] || sides[0].split(":")[1] === "system") return;
    if (sides[1] === "none") { nowhere.push(sides[0]); return; }
    sides[1].split("+").forEach(function (target) { (received[target] = received[target] || []).push(sides[0]); });
  });
  return { received: received, nowhere: nowhere };
}

/** A control of the Steam Frame in a few characters; its hand is said only when it is not the hand [hand] it is drawn on. */
function sourceName(ref, hand) {
  var parts = ref.split(":");
  var group = parts[1] || "";
  var name = SOURCE_NAMES[group] || (/^[a-z]$/.test(group) ? group.toUpperCase() : group.replace(/_/g, " "));
  return parts[0] === hand ? name : (parts[0] === "left" ? "L " : "R ") + name;
}

/** One controller of the device. A button that keeps its own control is drawn quietly, one that was given something else in full colour. */
function padDrawing(hand, received) {
  var right = hand === "right";
  var at = function (x) { return right ? 380 - x : x; };
  var svg = svgNode("svg", { viewBox: "0 0 380 320", class: "pad-art" });
  svg.appendChild(svgNode("path", { d: right ? "M150 62C150 24 32 12 22 92C14 150 40 170 44 214L52 296C56 322 118 322 122 296L138 190C144 150 150 122 150 62Z" : "M230 62C230 24 348 12 358 92C366 150 340 170 336 214L328 296C324 322 262 322 258 296L242 190C236 150 230 122 230 62Z", fill: "#2b3446", stroke: "#56627a", "stroke-width": "2" }));
  var write = function (x, y, text, attrs) {
    var node = svgNode("text", Object.assign({ x: x, y: y, "text-anchor": "middle", "dominant-baseline": "central", "font-size": "13", "font-weight": "700" }, attrs));
    node.textContent = text;
    svg.appendChild(node);
  };
  PAD_ROWS.forEach(function (row) {
    var group = row.group[right && row.group.length > 1 ? 1 : 0];
    var sources = received[hand + ":" + group] || [];
    // The right controller has no menu button of the player's: it is drawn only if something goes there.
    if (right && group === "menu" && !sources.length) return;
    var moved = sources.some(function (ref) { return ref !== hand + ":" + group; });
    var color = sources.length ? row.color : "#6b7486";
    svg.appendChild(svgNode("line", { x1: at(186), y1: row.y, x2: at(row.x), y2: row.y, stroke: color, "stroke-width": moved ? "2.5" : "1.5", opacity: moved ? "1" : ".45" }));
    svg.appendChild(svgNode("rect", { x: right ? 194 : 6, y: row.y - 22, width: 180, height: 44, rx: 12, fill: color, "fill-opacity": moved ? ".28" : ".08", stroke: color, "stroke-opacity": moved ? "1" : ".4" }));
    var names = sources.map(function (ref) { return sourceName(ref, hand); });
    var lines = names.length > 2 ? [names.slice(0, 2).join(" \u00b7 "), names.slice(2).join(" \u00b7 ")] : [names.join(" \u00b7 ") || "\u2014"];
    lines.forEach(function (line, i) { write(at(96), row.y + (i - (lines.length - 1) / 2) * 17, line, { fill: moved ? "#ffffff" : "#aab4c4" }); });
    var x = at(row.x);
    if (row.shape === "pill") svg.appendChild(svgNode("rect", { x: x - 30, y: row.y - 13, width: 60, height: 26, rx: 13, fill: color }));
    else svg.appendChild(svgNode("circle", { cx: x, cy: row.y, r: row.shape === "stick" ? 23 : row.shape === "dot" ? 12 : 18, fill: color }));
    if (row.shape === "stick") svg.appendChild(svgNode("circle", { cx: x, cy: row.y, r: 14, fill: "none", stroke: "#0f131b", "stroke-opacity": ".45", "stroke-width": "3" }));
    if (row.shape !== "stick") write(x, row.y, row.name[right ? 1 : 0], { fill: "#0f131b", "font-size": "12" });
  });
  return svg;
}

/** The popover of a mapping, drawn on the page itself so no card cuts it. One at a time. */
var padPopover = null;
function hidePads() {
  if (padPopover) padPopover.remove();
  padPopover = null;
}
function showPads(anchor, title, mapping) {
  hidePads();
  var links = padLinks(mapping);
  var hands = ["left", "right"].map(function (hand) {
    return el("div", { class: "pad-hand" }, [el("b", { text: hand === "left" ? "Left controller" : "Right controller" }), padDrawing(hand, links.received)]);
  });
  var lost = links.nowhere.map(function (ref) { return el("span", { class: "pad-lost", text: sourceName(ref, "") }); });
  padPopover = el("div", { class: "pad-pop", role: "tooltip" }, [
    el("strong", { text: title }),
    el("div", { class: "pad-hands" }, hands),
    lost.length ? el("div", { class: "pad-nowhere" }, [el("span", { text: "Reaches no button:" })].concat(lost)) : null,
    el("small", { class: "muted", text: "In colour: a button given something else than its own control." }),
  ]);
  document.body.appendChild(padPopover);
  // Under the tile when it fits, else above, and never past an edge of the window.
  var from = anchor.getBoundingClientRect();
  var size = padPopover.getBoundingClientRect();
  var top = from.bottom + 8 + size.height <= window.innerHeight ? from.bottom + 8 : Math.max(8, from.top - 8 - size.height);
  padPopover.style.top = top + "px";
  padPopover.style.left = Math.max(8, Math.min(from.left, window.innerWidth - size.width - 8)) + "px";
}
window.addEventListener("scroll", hidePads, true);

/** The answers given on a mapping, each with its colour, its words and its count; an answer nobody gave is not shown. */
function padCounts(c) {
  var row = el("span", { class: "counts" });
  [["works", "Works", c.works], ["offline_only", "Partly", c.partial], ["fails", "Does not work", c.fails]].forEach(function (one) {
    if (one[2]) row.appendChild(el("span", { class: "count" }, [el("span", { class: "dot d-" + one[0] }), el("span", { text: one[1] }), document.createTextNode(" " + one[2])]));
  });
  return row;
}

/**
 * The same mapping answered on several families of device is one line: [devices] is what the relay gives for each. Each line says how many players have it, where, and what they answered,
 * the most used first (then the most found working). The custom ones are told apart by a letter, in that order.
 */
function rankMappings(devices) {
  var byText = {};
  var all = [];
  DEVICES.forEach(function (d) {
    ((devices[d] || {}).mappings || []).forEach(function (m) {
      var one = byText[m.mapping];
      if (!one) { one = byText[m.mapping] = { mapping: m.mapping, preset: null, works: 0, partial: 0, fails: 0, players: 0, on: [] }; all.push(one); }
      // A named preset says more than "auto", which says more than nothing.
      if (m.preset && (!one.preset || one.preset === "auto")) one.preset = m.preset;
      var players = m.works + m.partial + m.fails;
      one.works += m.works;
      one.partial += m.partial;
      one.fails += m.fails;
      one.players += players;
      one.on.push({ device: d, players: players });
    });
  });
  all.sort(function (a, b) { return b.players - a.players || b.works - a.works || a.fails - b.fails || (a.mapping < b.mapping ? -1 : 1); });
  var customs = 0;
  all.forEach(function (one) {
    one.letter = one.preset ? "" : String.fromCharCode(65 + (customs % 26));
    if (!one.preset) customs++;
  });
  return all;
}

var PAD_COLORS = ["#52b7ff", "#ffd84d", "#4fd68b", "#ff6f9c", "#b98cff", "#ff9f45"];

/** One mapping as a line: its mark, its name, the share of the players who have it, and their answers. The links themselves are drawn when it is hovered or focused. */
function padTile(m, rank, total) {
  var name = m.preset ? PRESET_NAMES[m.preset] : "Custom mapping";
  var share = total ? Math.round(100 * m.players / total) : 0;
  var color = PAD_COLORS[rank % PAD_COLORS.length];
  // The letter of a custom mapping; "Auto" for GamePort's own, a star for a ready-made preset.
  var mark = el("span", { class: "pad-mark" + (m.preset === "auto" ? " auto" : ""), text: m.letter || (m.preset === "auto" ? "Auto" : "\u2605") });
  mark.style.background = color;
  var bar = el("span", { class: "pad-bar" });
  bar.style.width = share + "%";
  bar.style.background = color;
  var where = m.on.map(function (o) { return o.device.charAt(0).toUpperCase() + o.device.slice(1) + " " + o.players; }).join(" \u00b7 ");
  var title = el("span", { class: "pad-name" }, [el("span", { text: name }), m.letter ? el("span", { text: " " + m.letter }) : null]);
  var tile = el("button", { type: "button", class: "pad-tile" }, [
    mark,
    el("span", { class: "pad-main" }, [title, el("span", { class: "pad-track" }, [bar]), el("small", { class: "muted", text: where })]),
    el("span", { class: "pad-share" }, [el("b", { text: share + " %" }), el("small", { class: "muted", text: m.players + (m.players === 1 ? " player" : " players") })]),
    padCounts(m),
  ]);
  var show = function () { showPads(tile, name + (m.letter ? " " + m.letter : ""), m.mapping); };
  if (m.mapping) ["mouseenter", "focus", "click"].forEach(function (type) { tile.addEventListener(type, show); });
  ["mouseleave", "blur"].forEach(function (type) { tile.addEventListener(type, hidePads); });
  return tile;
}

/** Per family of device, whether this mapping is the one the app gives, and the button that makes it so. With nothing named, GamePort's own mapping is. */
function padDefaults(m) {
  var g = state.current;
  var name = (m.preset ? PRESET_NAMES[m.preset] : "Custom mapping") + (m.letter ? " " + m.letter : "");
  var buttons = ["quest", "pico"].map(function (family) {
    var device = family === "quest" ? "Quest" : "Pico";
    var named = (state.defaults[g.appid] || {})["mapping_" + family] || "";
    var original = m.preset === "auto";
    var on = original ? !named : named === (m.preset || m.mapping);
    var tip = on ? (original ? L("The default on " + device + ", the original value", "Par défaut sur " + device + ", valeur d'origine") : L("The default on " + device + ". Press to go back to the original value", "Par défaut sur " + device + ". Appuyer pour revenir à la valeur d'origine")) : L("Make it the default on " + device, "Mettre par défaut sur " + device);
    var button = textButton(on ? ICON_HANDLED : ICON_PIN, device, "pad-default", function () {
      if (on && original) return;
      var back = on || original;
      writeMapping(g.appid, g.name, family, back ? null : (m.preset || m.mapping), back ? L("Automatic mapping", "Mapping automatique") : name);
    });
    button.setAttribute("aria-pressed", on ? "true" : "false");
    button.title = tip;
    button.setAttribute("aria-label", tip);
    return button;
  });
  return el("div", { class: "pad-use" }, [el("small", { class: "muted", text: "Default" }), el("div", { class: "pad-use-buttons" }, buttons)]);
}

function drawControllers() {
  var holder = document.getElementById("controllers-card");
  var asked = state.current && state.current.appid;
  if (!holder || !asked) return;
  call("/console/api/controllers?env=" + state.env + "&appId=" + asked).then(function (data) {
    if (!state.current || state.current.appid !== asked || !document.getElementById("controllers-card")) return;
    holder.textContent = "";
    hidePads();
    // The votes "the game works, but not the controls" are with the problems of the game, above: only the mappings are shown here.
    var ranked = rankMappings(data.devices);
    if (!ranked.length) return;
    var total = ranked.reduce(function (n, m) { return n + m.players; }, 0);
    // The original value is always listed, even when no player has it, so that it can be seen and taken back.
    var auto = ranked.filter(function (m) { return m.preset === "auto"; })[0];
    var lines = ranked;
    if (!auto) { auto = { mapping: "", preset: "auto", letter: "", works: 0, partial: 0, fails: 0, players: 0, on: [] }; lines = ranked.concat([auto]); }
    holder.appendChild(card("Controllers", [
      el("p", { class: "muted", text: "The same mapping counts as one whatever the device, the most used first. Hover one to see it drawn." }),
      el("div", { class: "pad-list" }, lines.map(function (m, rank) {
        // The first line of GamePort's own mapping stands for the original value: choosing it takes the named one away.
        var usable = m.preset !== "auto" || m === auto;
        return el("div", { class: "pad-row" }, [padTile(m, rank, total), usable ? padDefaults(m) : null]);
      })),
    ]));
  }).catch(function () {});
}

function loadVotes() {
  call("/console/api/votes?env=" + state.env + "&appId=" + state.current.appid).then(function (data) {
    state.votes = data.votes;
    state.synth = data.synth;
    state.launches = data.launches || [];
    state.deviceChoices = data.deviceChoices || [];
    drawDetail();
  }).catch(function (e) { toast(e.message, true); });
}

function select(options, value, labels) {
  var node = el("select");
  options.forEach(function (o) { node.appendChild(el("option", { value: o, text: labels ? labels[o] : o })); });
  node.value = value;
  return node;
}

function size(bytes) { return bytes < 1024 ? bytes + " B" : Math.round(bytes / 1024) + " KB"; }

var ANSWERS = { works: "Works", offline_only: "Works offline only", fails: "Does not work" };

/** What became of the report the app sent just before an answer, in the colour of what it means: nothing for an answer that has no state (it worked, or an older app). */
var REPORT_STATES = { sent: ["Report sent", "v-works", "The relay has the report"], waiting: ["Report waiting", "v-offline_only", "Kept on the device: no network, or the relay was busy"], refused: ["Report refused", "v-fails", "The relay would not take the report"], none: ["No report", "v-none", "None was made: the game is not installed, or the report is too large"] };
function reportPill(state) {
  var info = REPORT_STATES[state];
  return info ? el("span", { class: "pill " + info[1], text: info[0], title: info[2] }) : document.createTextNode("");
}

var ICON_GAUGE = ["M4 17a8 8 0 1116 0", "M12 17l4-5", "M12 17h.01"];
var ICON_IMAGE = ["M3 5h18v14H3z", "M3 16l5-5 4 4 3-3 6 6"];
var ICON_CHIP = ["M7 7h10v10H7z", "M9 3v4", "M15 3v4", "M9 17v4", "M15 17v4", "M3 9h4", "M3 15h4", "M17 9h4", "M17 15h4"];
var ICON_CLOCK = ["M12 3a9 9 0 100 18 9 9 0 000-18", "M12 7v5l3 2"];
var ICON_HEADSET = ["M4 9c0-1 1-2 2-2h12c1 0 2 1 2 2v6c0 1-1 2-2 2h-3l-2-3h-2l-2 3H6c-1 0-2-1-2-2z"];

/** A text in the language of the page: the English one, or the French one when the console is read in French. */
function L(en, fr) { return LANG === "fr" ? fr : en; }

/** A size in megabytes, in gigabytes from one of them (3.1 GB), as the figures of a memory are read. */
function memoryText(mb) { return mb >= 1024 ? (Math.round(mb / 102.4) / 10) + " " + L("GB", "Go") : mb + " " + L("MB", "Mo"); }

/** One line of the laid-out tooltip: an icon in a colour, a small name, and the values after it (each a bold figure or a muted word). */
function perfRow(paths, tone, name, values) {
  return el("div", { class: "ptip-row" }, [
    iconSvg(paths, 20, tone),
    el("div", {}, [el("div", { class: "ptip-label", text: name }), el("div", { class: "ptip-value" }, pairUp(values))]),
  ]);
}
/** Keeps each bold figure with the word that follows it, so a figure never ends up next to the wrong word when the tooltip wraps. Only that one word: the rest wraps on its own. */
function pairUp(values) {
  var groups = [];
  values.forEach(function (node) {
    var last = groups[groups.length - 1];
    if (node.tagName === "SPAN" && !node.className && last && last.length === 1 && last[0].tagName === "B") last.push(node);
    else groups.push([node]);
  });
  return groups.map(function (nodes) { return el("span", { class: "ptip-pair" }, nodes); });
}
// The versions of the builds answered before the app sent the version itself: a Pico's as players' reports paired them, a Quest's as the unofficial firmware archive of cocaine.trade lists them.
var OS_BUILDS = { "smartcm.1725898221": "5.9.9.0", "smartcm.1725912062": "5.9.9.0", "smartcm.1761755159": "5.13.7", "smartcm.1788350898": "5.13.8", "1786140970": "5.15.7", "3814840024700610": "2.7", "3814840036500610": "2.7", "4183210011300610": "2.10", "4183210015200610": "2.10", "4183210021300610": "2.10", "49845030443200410": "50", "52242990035800150": "2.7", "52345320035400520": "2.6", "52371960014100150": "2.10", "52371960014500150": "2.10", "52641960034500520": "2.9", "53145330016600520": "2.10", "53145330025800520": "2.10", "53145330026600520": "2.10", "53145330033300520": "2.10" };
var OS_NAMES = { quest: "Horizon OS", pico: "PICO OS" };

/** The system of an answer: its version, as sent or as known for the build sent, after the name the device's family gives it; else the build. */
function systemText(osBuild, family) {
  var version = OS_BUILDS[osBuild] || (/^\\d{1,3}\\./.test(osBuild) ? osBuild : "");
  return version ? (OS_NAMES[family] || "OS") + " " + version : "OS build " + osBuild;
}
function strong(text) { return el("b", { text: text }); }
function muted(text) { return el("span", { text: text }); }

/** A signed share, from a ratio: "+ 8 %", "- 10 %". */
function signedPercent(ratio) {
  var delta = Math.round(100 * ratio - 100);
  return (delta > 0 ? "+ " : "- ") + Math.abs(delta) + " %";
}

/** One step of the stack of the image: who decided it, and what they did (green when nothing, orange when they changed it). */
function imageStep(who, what, changed) {
  return el("div", { class: "ptip-step" }, [el("span", { text: who }), el("b", { class: changed ? "st-up" : "st-ok", text: what })]);
}

/**
 * The image of a run, as a stack read from the top: the size the device gives a game by default, what the optimizer or the system did to it, what the player chose, what the game added itself,
 * and under the line what the game finally showed. A step the run does not tell is left out. The player's choice is told as GamePort made it (the size it gave the game), so it is never
 * mistaken for what the developer decided: the game's own part is its image over the size it was given.
 */
function perfImageRow(run, v) {
  var size = sizeOf(run, v.deviceName);
  var recW = run.recommendedW || 0;
  var steps = [];
  if (recW) {
    var base = size.ref || { w: run.recommendedW, h: run.recommendedH };
    steps.push(el("div", { class: "ptip-step" }, [el("span", { text: L("Device", "Appareil") }), el("b", { text: base.w + " × " + base.h })]));
    if (size.ref && Math.abs(recW / size.ref.w - 1) >= 0.03) steps.push(imageStep(size.mode === "optimizer" ? L("Optimizer (QGO)", "Optimiseur (QGO)") : L("System", "Système"), signedPercent(recW / size.ref.w), true));
    else if (size.mode === "unverified") steps.push(imageStep(L("Optimizer (QGO)", "Optimiseur (QGO)"), L("effect unknown", "effet inconnu"), true));
    var given = run.givenW > 0 ? run.givenW : recW;
    steps.push(size.mode === "custom" || Math.abs(given / recW - 1) >= 0.03
      ? imageStep(L("Player", "Joueur"), L("chosen: ", "choisi : ") + (run.givenW > 0 ? Math.round(100 * given / recW) : size.percent) + " %", true)
      : imageStep(L("Player", "Joueur"), L("unchanged", "inchangé"), false));
    steps.push(Math.abs(run.drawnW / given - 1) >= 0.03 ? imageStep(L("Game", "Jeu"), signedPercent(run.drawnW / given), true) : imageStep(L("Game", "Jeu"), L("nothing added", "rien ajouté"), false));
  }
  var chips = [];
  if (size.mode === "custom") chips.push(L("Resolution changed by the player", "Résolution modifiée par le joueur"));
  else if (size.mode === "optimizer") chips.push(L("Resolution changed by the optimizer", "Résolution modifiée par l'optimiseur"));
  else if (size.mode === "unverified") chips.push(L("Optimizer (QGO) active, effect on the resolution unknown", "Optimiseur (QGO) actif, effet sur la résolution inconnu"));
  else if (size.optimizerActive) chips.push(L("Optimizer (QGO) active", "Optimiseur (QGO) actif"));
  if (run.sharpening) chips.push(sharpeningText(run.sharpening, run.sharpenArea));
  var body = [el("div", { class: "ptip-label", text: L("Image", "Image") }), el("div", { class: "ptip-value" }, [strong(run.drawnW + " × " + run.drawnH), muted(L("shown by the game", "affichée par le jeu"))])];
  if (steps.length) body.push(el("div", { class: "ptip-steps" }, steps));
  if (chips.length) body.push(el("div", { class: "ptip-chips" }, chips.map(function (text) { return el("span", { class: "ptip-chip t-size", text: text }); })));
  return el("div", { class: "ptip-row" }, [iconSvg(ICON_IMAGE, 20, "t-size"), el("div", {}, body)]);
}

/**
 * The tooltip of the performance badge, laid out: the frame rate and how near it was to the one asked for on top (colour, chip and bar), the slowest tenth and the time spent at the rate under
 * it, then one line each for the image, the memory, the time and the device. [ratio] is the share of the rate asked for, [held] the share of seconds that held it.
 */
function perfTip(v, run, ratio, held, target, level) {
  var fromRate = !!(run.fpsMedian && target);
  var head = [iconSvg(ICON_GAUGE, 30, "ico-perf-" + level)];
  var main = [];
  if (run.fpsMedian) {
    main.push(el("div", { class: "ptip-big ico-perf-" + level, text: shownFps(run, run.fpsMedian) + " fps" }));
    if (target) main.push(el("div", { class: "ptip-sub", text: L("of ", "sur ") + target + L(" asked", " demandés") }));
    if (run.spaceWarp === 1) main.push(el("div", { class: "ptip-sub", text: "Space Warp : " + L("the game hands over ", "le jeu fournit ") + run.fpsMedian + L(" frames, the system makes the others", " images, le système fait les autres") }));
  } else if (ratio !== null) {
    main.push(el("div", { class: "ptip-big ico-perf-" + level, text: ratio + " %" }));
  }
  head.push(el("div", { class: "ptip-grow" }, main));
  if (ratio !== null) head.push(el("span", { class: "ptip-chip ico-perf-" + level, text: ratio + " % " + (fromRate ? L("of the target", "de la cible") : L("of the time at target", "du temps à la cible")) }));
  var parts = [el("div", { class: "ptip-head" }, head)];
  if (ratio !== null) {
    var fill = el("div", { class: "ptip-fill " + level });
    fill.style.width = Math.max(2, ratio) + "%";
    var under = [el("div", { class: "ptip-bar" }, [fill])];
    if (fromRate && run.fpsLow) under.push(el("div", { class: "ptip-low" }, [document.createTextNode(L("slowest 10 %: ", "10 % les plus lents : ")), strong(shownFps(run, run.fpsLow) + " fps")]));
    if (held !== null) {
      under.push(el("div", { class: "ptip-sub", text: fromRate
        ? L("Time at target: ", "Temps à la cible : ") + held + " % (" + v.perfHeld + L(" s of ", " s sur ") + v.perfSeconds + ")"
        : v.perfHeld + L(" of ", " sur ") + v.perfSeconds + L(" measured seconds held ", " secondes mesurées tenaient ") + v.perfTarget + " fps" }));
    }
    parts.push(el("div", {}, under));
  }
  var rows = [];
  if (run.drawnW) {
    rows.push(perfImageRow(run, v));
  } else if (run.sharpening) rows.push(perfRow(ICON_IMAGE, "t-size", L("Image", "Image"), [strong(sharpeningText(run.sharpening, run.sharpenArea))]));
  if (run.peakMb || run.minFreeMb) {
    var memory = [];
    if (run.peakMb) memory.push(strong(memoryText(run.peakMb)), muted(L("peak", "pic")));
    if (run.minFreeMb) memory.push(strong(memoryText(run.minFreeMb)), muted(L("least free", "libre au plus bas")));
    rows.push(perfRow(ICON_CHIP, "t-mem", L("Memory", "Mémoire"), memory));
  }
  var time = [];
  if (run.startupS !== undefined) time.push(strong(run.startupS + " s"), muted(L("to the first frame", "avant la première image")));
  if (run.slowestStretch) time.push(strong(run.slowestStretch + " s"), muted(L("longest slow stretch", "plus long passage lent")));
  var minutes = Math.round((run.runSeconds || v.perfSeconds || 0) / 60);
  if (minutes) time.push(strong(minutes + " min"), muted(L("counted", "comptées")));
  if (time.length) rows.push(perfRow(ICON_CLOCK, "t-time", L("Time", "Durée"), time));
  var device = [];
  if (run.soc) device.push(strong(run.soc));
  if (run.ramMb) device.push(muted(Math.round(run.ramMb / 1024) + " " + L("GB RAM", "Go de RAM")));
  if (run.osBuild) device.push(muted(systemText(run.osBuild, v.device)));
  if (device.length) rows.push(perfRow(ICON_HEADSET, "t-device", L("Device", "Appareil"), device));
  if (rows.length) parts.push(el("div", { class: "ptip-rows" }, rows));
  return el("div", { class: "ptip" }, parts);
}

/** The sharpening a player had asked for a game, in words. */
function sharpeningText(value, area) {
  var words = { off: L("off", "désactivée"), on: L("on", "activée"), low: L("low", "faible"), medium: L("medium", "moyenne"), high: L("high", "élevée"), stopped: L("stopped automatically", "coupée automatiquement") };
  return L("Sharpening ", "Netteté ") + (words[value] || value) + (area ? L(", area ", ", zone ") + area + " %" : "");
}

/**
 * How the game ran for the player who sent it, as one badge: a gauge icon in the colour of how near the frame rate asked for it was (green from 95 %, orange from 80 %), the frame rate and the size of the image
 * next to it. The tooltip lays out everything measured (see [perfTip]). Nothing when the player sent neither.
 */
/**
 * The measures of every game, put together only when they can be compared: a combination is one headset, one frame rate to hold and one setting of the image (default, a percentage
 * chosen, forced by an optimizer, or not said). Each game has its combinations, and [main] is the one it is ranked by: the default image with the most players, none when it was
 * only measured with another setting. [device] keeps one headset only ("" for all).
 */
function perfGames(lines, device, all) {
  perfRefs = perfReferences(all || lines, perfFile);
  var games = {};
  lines.forEach(function (line) {
    if (!perfMatches(device, line)) return;
    var run = line.run || {};
    var size = sizeOf(run, line.deviceName);
    var mode = size.mode;
    var percent = size.percent;
    var game = games[line.appId] || (games[line.appId] = { appId: line.appId, combos: {}, latest: line.updated });
    if (line.updated > game.latest) game.latest = line.updated;
    // A sharpened game is not compared with one that is not.
    var sharp = run.sharpening && run.sharpening !== "off" ? run.sharpening : "";
    var area = sharp ? run.sharpenArea || 0 : 0;
    var key = [line.deviceName, line.perfTarget, mode, percent, sharp, area].join("|");
    var combo = game.combos[key] || (game.combos[key] = { device: line.deviceName, target: line.perfTarget, mode: mode, percent: percent, sharp: sharp, area: area, players: 0, seconds: 0, held: 0, ratios: [], fps: [], lows: [], last: line });
    combo.players++;
    combo.ratios.push(lineRatio(line));
    if (run.fpsMedian) combo.fps.push(shownFps(run, run.fpsMedian));
    if (run.fpsLow) combo.lows.push(shownFps(run, run.fpsLow));
    combo.seconds += line.perfSeconds;
    combo.held += line.perfHeld;
    if (line.updated >= combo.last.updated) combo.last = line;
  });
  return Object.keys(games).map(function (id) {
    var game = games[id];
    // A combination is read by the median of its players' shares of the rate asked for, the figures it shows are the medians of their runs, and the share of seconds is kept for the tooltip.
    var combos = Object.keys(game.combos).map(function (key) {
      var c = game.combos[key];
      c.share = Math.round(median(c.ratios));
      c.fpsMedian = c.fps.length ? Math.round(median(c.fps)) : 0;
      c.fpsLow = c.lows.length ? Math.round(median(c.lows)) : 0;
      return c;
    });
    combos.sort(function (a, b) { return (a.mode === "default" ? 0 : 1) - (b.mode === "default" ? 0 : 1) || (a.sharp ? 1 : 0) - (b.sharp ? 1 : 0) || b.players - a.players || b.seconds - a.seconds; });
    var main = combos[0].mode === "default" ? combos[0] : null;
    var out = { appId: game.appId, combos: combos, latest: game.latest, main: main, changed: !main };
    // The game is read over every player measured with the same image setting as the main combination, whatever their headset and frame rate: each is brought back to his own rate asked for first.
    // A game measured only with a changed resolution is read over all its players, and marked [changed]: it is shown, but kept out of the ranking of the games with the image as it comes.
    var same = main ? combos.filter(function (c) { return c.mode === "default" && c.sharp === main.sharp && c.area === main.area; }) : combos;
    var ratios = [];
    out.players = 0; out.devices = []; out.targets = [];
    same.forEach(function (c) {
      ratios = ratios.concat(c.ratios);
      out.players += c.players;
      if (out.devices.indexOf(c.device) < 0) out.devices.push(c.device);
      if (out.targets.indexOf(c.target) < 0) out.targets.push(c.target);
    });
    // The frame rates the game was measured at, each with the median and the slowest tenth of the runs made at it, whatever the headset.
    var rates = {};
    same.forEach(function (c) {
      var r = rates[c.target] || (rates[c.target] = { target: c.target, fps: [], lows: [] });
      r.fps = r.fps.concat(c.fps);
      r.lows = r.lows.concat(c.lows);
    });
    out.byTarget = Object.keys(rates).map(function (k) { return rates[k]; }).sort(function (a, b) { return a.target - b.target; }).map(function (r) {
      return { target: r.target, fpsMedian: r.fps.length ? Math.round(median(r.fps)) : 0, fpsLow: r.lows.length ? Math.round(median(r.lows)) : 0 };
    });
    out.ratios = ratios;
    out.share = Math.round(median(ratios));
    out.low = Math.min.apply(null, ratios);
    out.high = Math.max.apply(null, ratios);
    out.single = same.length === 1 ? same[0] : null;
    return out;
  });
}

function perfSetting(c) {
  return perfResolution(c) + (c.sharp ? " · " + sharpeningText(c.sharp, c.area) : "");
}

function perfResolution(c) {
  if (c.mode === "default") return L("Resolution unchanged", "Résolution inchangée");
  if (c.mode === "custom") return L("Resolution at ", "Résolution à ") + c.percent + L(" % (player)", " % (joueur)");
  if (c.mode === "optimizer") return c.percent ? L("Resolution at ", "Résolution à ") + c.percent + L(" % (optimizer)", " % (optimiseur)") : L("Resolution forced by an optimizer", "Résolution imposée par un optimiseur");
  if (c.mode === "modified") return L("Resolution at ", "Résolution à ") + c.percent + L(" % (system)", " % (système)");
  if (c.mode === "unverified") return L("Resolution unknown under an optimizer", "Résolution inconnue sous optimiseur");
  return L("Resolution setting unknown", "Réglage de résolution inconnu");
}

/** The colour of a share of the frame rate asked for, as the app colours it: green (an experience with nothing to notice) from 95 %, orange from 80 %, red under. */
function perfLevel(share) { return share >= 95 ? "good" : share >= 80 ? "ok" : "bad"; }

/** The share of the frame rate asked for that a run reached, from 0 to 100: its median over the rate asked for, else (no median sent) the share of seconds that held the rate. Null when neither is known. */
/** A frame rate of a run as the screen showed it: a game with space warp hands over half of the frames, the system makes the others. */
function shownFps(run, value) { return run && run.spaceWarp === 1 ? value * 2 : value; }

function lineRatio(line) {
  var run = line.run || {};
  var target = line.perfTarget || run.fpsTarget || 0;
  if (run.fpsMedian && target) return Math.min(100, Math.round(100 * shownFps(run, run.fpsMedian) / target));
  return line.perfSeconds ? Math.round(100 * line.perfHeld / line.perfSeconds) : null;
}

function median(values) {
  var sorted = values.slice().sort(function (a, b) { return a - b; });
  var mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** A figure with a lighter line under it, to sit in a column of its own. */
function perfMid(text, sub) {
  return el("span", { class: "perf-mid" }, text ? [el("b", { text: text }), sub ? el("small", { text: sub }) : null] : []);
}

/** The slowest tenth of a run or of a combination, in words. */
function lowText(fps) { return fps ? L("slowest 10 %: ", "10 % les plus lents : ") + fps + " fps" : ""; }

/**
 * The frame rate column of a game: at one rate, its figure with the slowest tenth under it; at several rates (headsets that do not run at the same one), a smaller line for each, so that no rate
 * is averaged into another. A game with no median sent shows how far apart its players are, if they are.
 */
function perfRates(g) {
  var known = g.byTarget.filter(function (r) { return r.fpsMedian; });
  if (known.length > 1) {
    return el("span", { class: "perf-mid perf-mid-multi" }, known.map(function (r) {
      return el("span", {}, [strong(r.fpsMedian + " / " + r.target + " fps"), el("small", { text: r.fpsLow ? " \u00b7 " + L("slowest 10 %: ", "10 % lents : ") + r.fpsLow + " fps" : "" })]);
    }));
  }
  if (known.length === 1) return perfMid(known[0].fpsMedian + " / " + known[0].target + " fps", lowText(known[0].fpsLow));
  return perfMid(g.low < g.high ? L("from ", "de ") + g.low + " % " + L("to ", "à ") + g.high + " %" : "", "");
}

/**
 * The image a device asks for when nothing touches it, by the name of the device: the size the system recommends to the games, read from the runs sent with the image as it comes (the most
 * common one of each device, with how many runs say it), and the ones the file device_resolutions.json gives, which win. A tool such as QGO changes the size the system recommends, so a run
 * is compared to this reference, never to its own recommendation.
 */
var perfRefs = {};
var perfFile = {};
function perfReferences(lines, file) {
  var counts = {};
  lines.forEach(function (l) {
    var r = l.run;
    if (!r || r.sizeMode !== "default" || !r.recommendedW || !r.recommendedH) return;
    var sizes = counts[l.deviceName] || (counts[l.deviceName] = {});
    var key = r.recommendedW + "x" + r.recommendedH;
    sizes[key] = (sizes[key] || 0) + 1;
  });
  var refs = {};
  Object.keys(counts).forEach(function (name) {
    var sizes = counts[name];
    var total = 0, best = "";
    Object.keys(sizes).forEach(function (key) { total += sizes[key]; if (!best || sizes[key] > sizes[best]) best = key; });
    var wh = best.split("x");
    refs[name] = { w: Number(wh[0]), h: Number(wh[1]), runs: sizes[best], of: total, source: "runs" };
  });
  Object.keys(file || {}).forEach(function (name) {
    var f = file[name];
    if (f && f.width > 0 && f.height > 0) refs[name] = { w: f.width, h: f.height, runs: 0, of: 0, source: "file" };
  });
  return refs;
}

/**
 * How the image of a run was set, checked against the reference of its device: the size the system recommended within 3 % (in pixels) of the reference is the original, whatever was
 * declared (an optimizer that is there may not have changed it). Further from it, the declared tool changed it (optimizer) or the system did ("modified"), and [percent] says by how much, to the
 * nearest 5, as a share of the width. Without a reference, an optimizer cannot be judged ("unverified"). A size chosen in GamePort stays as chosen. [ref] is the reference used, if any.
 */
function sizeOf(run, device) {
  var mode = run.sizeMode || "unknown";
  // A size chosen at 100 % is the size the device gives: nothing was changed.
  if (mode === "custom" && run.sizePercent && Math.abs(run.sizePercent - 100) < 3) mode = "default";
  var ref = perfRefs[device] || null;
  var pixels = run.recommendedW && run.recommendedH ? run.recommendedW * run.recommendedH : 0;
  if (mode === "custom") return { mode: mode, percent: run.sizePercent || 0, ref: ref };
  if (ref && pixels) {
    var ratio = pixels / (ref.w * ref.h);
    if (ratio < 0.97 || ratio > 1.03) return { mode: mode === "optimizer" ? "optimizer" : "modified", percent: Math.round(100 * run.recommendedW / ref.w / 5) * 5, ref: ref };
    if (mode === "optimizer") return { mode: "default", percent: 0, ref: ref, optimizerActive: true };
  } else if (mode === "optimizer") return { mode: "unverified", percent: 0, ref: ref };
  return { mode: mode, percent: 0, ref: ref };
}

/** Reads the references of the set that is shown, whatever the page, so the tooltip of a run says the same thing everywhere (a hover builds it from the references read by then). */
function loadPerfRefs() {
  var env = state.env;
  perfRefs = {};
  perfFile = {};
  return call("/console/api/performance?env=" + env).then(function (data) {
    if (state.env !== env) return;
    perfFile = data.resolutions || {};
    perfRefs = perfReferences(data.lines || [], perfFile);
  }).catch(function () {});
}

/** The card of the page about the images the devices ask for: each device with its reference size, where it comes from, and the same as a JSON to copy into device_resolutions.json. */
function perfReferenceCard() {
  var names = Object.keys(perfRefs).sort();
  var file = {};
  var rows = names.map(function (name) {
    var r = perfRefs[name];
    file[name] = { width: r.w, height: r.h };
    var source = r.source === "file" ? L("from the file", "du fichier") : r.runs + L(" of ", " sur ") + r.of + L(r.of === 1 ? " run" : " runs", r.of === 1 ? " mesure" : " mesures");
    return el("div", { class: "perf-line" }, [el("span", { text: name }), el("b", { text: r.w + " × " + r.h }), el("span", { class: "muted", text: source })]);
  });
  var json = el("pre", { class: "perf-json", text: JSON.stringify(file, null, 2) });
  return el("details", { class: "entry fold" }, [
    el("summary", { class: "entry-sum" }, [el("b", { text: L("Default render sizes", "Tailles de rendu par défaut") }), el("span", { class: "muted", text: names.length + L(" devices", " appareils") })]),
    el("div", { class: "perf-lines" }, rows.concat([
      el("small", { class: "muted", text: L("The size the system recommends to a game on each device at its default render scale (not the size of the screen, which is larger). A device_resolutions.json entry wins over the runs; the JSON below is what is used now.", "La taille que le système recommande à un jeu sur chaque appareil à son échelle de rendu par défaut (pas la taille de l'écran, qui est plus grande). Une entrée de device_resolutions.json passe avant les mesures ; le JSON ci-dessous est ce qui est utilisé maintenant.") }),
      json,
    ])),
  ]);
}

/** Whether a line belongs to what the filter says: "" for everything, "kind:quest" for a whole kind of device, else the name of one device. */
function perfMatches(filter, line) {
  if (!filter) return true;
  return filter.indexOf("kind:") === 0 ? line.device === filter.slice(5) : line.deviceName === filter;
}
var PERF_KIND_FR = { quest: "Tous les Quest", pico: "Tous les Pico", phone: "Tous les téléphones", tablet: "Toutes les tablettes", other: "Tous les autres appareils" };
function perfKindName(kind) { return L(KIND_ALL[kind] || "All " + kind, PERF_KIND_FR[kind] || "Tous les " + kind); }

/**
 * What was done to the resolution of a game measured only with a changed one, as a mark that names who did it: blue for the player ("Player 85 %") or an optimizer ("Optimizer + 30 %"), grey for
 * the system alone ("System - 10 %"), none for the image as it comes. Several kinds of change in one game say "Resolution changed".
 */
function perfChangedChip(g) {
  var c = g.single;
  var shift = function (percent) { return (percent >= 100 ? "+ " : "- ") + Math.abs(percent - 100) + " %"; };
  var text = L("Resolution changed", "Résolution modifiée"), tip = L("Measured with a resolution other than the original one", "Mesuré avec une résolution autre que celle d'origine"), tone = "";
  if (c && c.mode === "custom") { text = L("Player ", "Joueur ") + c.percent + " %"; tip = L("A resolution chosen by the player", "Une résolution choisie par le joueur"); }
  else if (c && c.mode === "optimizer") { text = L("Optimizer ", "Optimiseur ") + (c.percent ? shift(c.percent) : ""); tip = L("A resolution changed by an optimizer", "Une résolution modifiée par un optimiseur"); }
  else if (c && c.mode === "modified") { text = L("System ", "Système ") + shift(c.percent); tip = L("The system recommended another size than the default one of the device (a dynamic resolution, for one)", "Le système a recommandé une autre taille que celle par défaut de l'appareil (une résolution dynamique, par exemple)"); tone = " perf-system"; }
  else if (c && c.mode === "unverified") { text = L("Optimizer (QGO), effect unknown", "Optimiseur (QGO), effet inconnu"); tip = L("An optimizer is active and the default size of this device is not known", "Un optimiseur est actif et la taille par défaut de cet appareil n'est pas connue"); tone = " perf-system"; }
  return el("span", { class: "perf-changed" + tone, tabindex: "0", "data-tip": tip, "aria-label": tip }, [iconSvg(ICON_IMAGE, 16, "t-size"), el("span", { text: text.trim() })]);
}

/** Where a game was measured: its headset and frame rate, or how many headsets and which range of rates when the answers differ. */
function perfWhere(g) {
  var rates = g.targets.slice().sort(function (a, b) { return a - b; });
  var hz = rates.length > 1 ? rates[0] + "–" + rates[rates.length - 1] + " Hz" : rates[0] + " Hz";
  return (g.devices.length > 1 ? g.devices.length + L(" devices", " appareils") : g.devices[0]) + " \u00b7 " + hz;
}

/** How a combination or a game reached the frame rate asked for, as a bar in the colour of how good it is, with its figure. */
function perfBar(share) {
  var fill = el("span", { class: "pad-bar perf-" + perfLevel(share) });
  fill.style.width = Math.max(2, share) + "%";
  return el("span", { class: "perf-steady" }, [el("span", { class: "pad-track" }, [fill]), el("b", { text: share + " %" })]);
}

/** One combination on a line: the headset, the frame rate to hold, the image, how steady, how many players, and the badge whose hover lays out the latest run. */
function perfLine(c) {
  return el("div", { class: "perf-line" }, [
    el("span", { text: c.device }), el("span", { text: c.target + " Hz" }), el("span", { class: "muted", text: perfSetting(c) }),
    perfMid(c.fpsMedian ? c.fpsMedian + " / " + c.target + " fps" : "", lowText(c.fpsLow)), perfBar(c.share), el("span", { class: "muted", text: c.players + (c.players === 1 ? " player" : " players") }), perfPill(c.last),
  ]);
}

/**
 * The card of the home about how smooth the games run, with the default image only: for each headset how many of its measured games reach at least 95 % of the frame rate asked for,
 * and the three least smooth games. It stays hidden while nothing was measured.
 */
function smoothnessCard(asked) {
  var box = card("Smoothness", []);
  box.hidden = true;
  var env = state.env;
  call("/console/api/performance?env=" + env).then(function (data) {
    if (asked !== homeAsked || state.view !== "home" || state.env !== env) return;
    perfFile = data.resolutions || {};
    var ranked = function (device) { return perfGames(data.lines, device).filter(function (g) { return g.main; }); };
    if (!ranked("").length) return;
    box.appendChild(el("small", { class: "muted", text: "Without changing the resolution: the games that reach at least 95 % of the frame rate asked for" }));
    var names = data.lines.map(function (l) { return l.deviceName; }).filter(function (n, i, all) { return all.indexOf(n) === i; });
    names.map(function (name) {
      var games = ranked(name);
      return { name: name, total: games.length, smooth: games.filter(function (g) { return perfLevel(g.share) === "good"; }).length };
    }).filter(function (d) { return d.total; }).sort(function (a, b) { return b.total - a.total; }).forEach(function (d) {
      var fill = el("span", { class: "pad-bar perf-good" });
      fill.style.width = Math.round(100 * d.smooth / d.total) + "%";
      box.appendChild(el("div", { class: "smooth-row" }, [el("span", { text: d.name }), el("span", { class: "pad-track" }, [fill]), el("b", { text: d.smooth + " / " + d.total })]));
    });
    var least = ranked("").filter(function (g) { return perfLevel(g.share) !== "good"; }).sort(function (a, b) { return a.share - b.share; }).slice(0, 3);
    if (least.length) {
      box.appendChild(el("div", { class: "issues-label", text: "Least smooth" }));
      least.forEach(function (g) {
        box.appendChild(el("div", { class: "smooth-row" }, [gameLink(g.appId), el("span", { class: "muted", text: perfWhere(g) }), el("b", { text: g.share + " %" })]));
      });
    }
    box.appendChild(el("div", {}, [textButton(ICON_GAUGE, "All performances", "", showPerformance)]));
    box.hidden = false;
  }).catch(function () {});
  return box;
}

function showPerformance() {
  state.current = null;
  state.view = "performance";
  drawGames();
  var panel = document.getElementById("detail");
  panel.textContent = "";
  var env = state.env;
  call("/console/api/performance?env=" + env).then(function (data) {
    if (state.view !== "performance" || state.env !== env) return;
    state.performance = data.lines;
    perfFile = data.resolutions || {};
    drawPerformance();
  }).catch(function (e) { toast(e.message, true); });
}

/** One game as a line to open on its combinations of headset, frame rate and image. */
function perfGameRow(g) {
  var game = allGames().filter(function (x) { return x.appid === g.appId; })[0];
  if (!game) { game = { appid: g.appId, name: "App " + g.appId, vr: false, installable: true, extra: true }; state.extra[g.appId] = game; resolveName(game); }
  var box = el("details", { class: "entry fold" }, [
    el("summary", { class: "entry-sum perf-sum" }, [
      gameCover(game), el("b", {}, [gameLink(g.appId)]),
      el("span", { class: "muted", text: perfWhere(g) }),
      g.changed ? perfChangedChip(g) : null,
      el("span", { class: "spacer" }),
      perfRates(g),
      perfBar(g.share),
      el("span", { class: "muted perf-players", text: g.players + (g.players === 1 ? " player" : " players") }),
    ]),
    el("div", { class: "perf-lines" }, g.combos.map(perfLine)),
  ]);
  box.setAttribute("data-find", (game.name + " " + g.appId).toLowerCase());
  return box;
}

/**
 * A set of games read together, for the view by headset: how many games were measured with the image as it comes, and the share of the frame rate asked for that the players of those games
 * reached (the median over every player, so a game played by ten weighs more than one measured once), with its latest answer.
 */
function perfAggregate(games) {
  var ranked = games.filter(function (g) { return g.main; });
  var ratios = [];
  var players = 0;
  var latest = "";
  games.forEach(function (g) { if (g.latest > latest) latest = g.latest; });
  ranked.forEach(function (g) { ratios = ratios.concat(g.ratios); players += g.players; });
  return { games: games, count: ranked.length, changed: games.length - ranked.length, share: ratios.length ? Math.round(median(ratios)) : null, players: players, latest: latest };
}

/** A headset (or a whole kind of headsets) as a line to open on what it contains. */
function perfGroupRow(title, agg, children, open) {
  var box = el("details", { class: "entry fold" }, [
    el("summary", { class: "entry-sum perf-sum" }, [
      el("b", { text: title }),
      el("span", { class: "spacer" }),
      el("span", { class: "perf-group-count", text: agg.count === 0 && agg.changed > 0
        ? agg.changed + L(agg.changed === 1 ? " game, resolution changed" : " games, resolution changed", agg.changed === 1 ? " jeu, résolution modifiée" : " jeux, résolution modifiée")
        : agg.count + L(agg.count === 1 ? " game" : " games", agg.count === 1 ? " jeu" : " jeux") }),
      agg.share === null ? el("span", { class: "muted", text: "" }) : perfBar(agg.share),
      el("span", { class: "muted perf-players", text: agg.players + (agg.players === 1 ? " player" : " players") }),
    ]),
    el("div", { class: "perf-lines" }, children),
  ]);
  if (open) box.open = true;
  box.setAttribute("data-find", title.toLowerCase());
  return box;
}

function drawPerformance() {
  var panel = document.getElementById("detail");
  panel.textContent = "";
  panel.appendChild(el("h2", { text: "Performance (" + (state.env === "prod" ? "production" : "test") + ")" }));
  var lines = state.performance || [];
  if (!lines.length) { panel.appendChild(el("p", { class: "muted", text: "No measure yet." })); return; }
  // The filter lists what the other pages do: every device, each kind of device, then each model.
  var kinds = lines.map(function (l) { return l.device; }).filter(function (k, i, all) { return k && all.indexOf(k) === i; }).sort(function (a, b) { return (a === "quest" ? 0 : a === "pico" ? 1 : 2) - (b === "quest" ? 0 : b === "pico" ? 1 : 2) || (a < b ? -1 : 1); });
  var names = lines.map(function (l) { return l.deviceName; }).filter(function (n, i, all) { return all.indexOf(n) === i; }).sort();
  var choices = [""].concat(kinds.map(function (k) { return "kind:" + k; }), names);
  if (choices.indexOf(state.perfDevice) < 0) state.perfDevice = "";
  var labels = { "": L("All headsets", "Tous les casques") };
  kinds.forEach(function (k) { labels["kind:" + k] = perfKindName(k); });
  names.forEach(function (n) { labels[n] = n; });
  var device = select(choices, state.perfDevice, labels);
  device.className = "field";
  device.addEventListener("change", function () { state.perfDevice = device.value; drawPerformance(); });
  // The page opens with the latest answers first; the order chosen stays while the page is open.
  if (!state.perfOrder) state.perfOrder = "newest";
  var order = select(["newest", "oldest", "best", "worst"], state.perfOrder, { best: L("Smoothest first", "Les plus fluides d'abord"), worst: L("Least smooth first", "Les moins fluides d'abord"), newest: L("Most recent first", "Les plus récents d'abord"), oldest: L("Oldest first", "Les plus anciens d'abord") });
  order.className = "field";
  order.addEventListener("change", function () { state.perfOrder = order.value; drawPerformance(); });
  var byDevice = state.perfGroup === "device";
  var seg = el("span", { class: "perf-seg" }, [["game", L("By game", "Par jeu")], ["device", L("By headset", "Par casque")]].map(function (way) {
    var button = el("button", { type: "button", "aria-pressed": String((way[0] === "device") === byDevice), text: way[1] });
    button.addEventListener("click", function () { state.perfGroup = way[0]; drawPerformance(); });
    return button;
  }));
  var games = perfGames(lines, state.perfDevice, lines);
  var way = state.perfOrder === "worst" ? -1 : 1;
  var newest = state.perfOrder === "newest" || state.perfOrder === "oldest";
  var sign = state.perfOrder === "newest" ? 1 : -1;
  // By date, the latest answer decides; else the share of the rate reached. A game measured only with a changed resolution, and a headset with no game with the image as it comes, come last.
  var rank = function (x) { return x.count !== undefined ? (x.share === null ? 1 : 0) : (x.main ? 0 : 1); };
  var sorter = function (a, b) {
    if (newest) return sign * (a.latest < b.latest ? 1 : a.latest > b.latest ? -1 : 0) || (a.appId || 0) - (b.appId || 0);
    return rank(a) - rank(b) || way * ((b.share || 0) - (a.share || 0)) || (b.players || 0) - (a.players || 0);
  };
  games.sort(sorter);
  var ranked = games.filter(function (g) { return g.main; });
  var smooth = ranked.filter(function (g) { return perfLevel(g.share) === "good"; }).length;
  panel.appendChild(el("div", { class: "filters" }, [seg, device, order]));
  panel.appendChild(el("p", { class: "muted", text: L(smooth + " of " + ranked.length + " games reach at least 95 % of the frame rate asked for, without changing the resolution.", smooth + (smooth > 1 ? " jeux sur " : " jeu sur ") + ranked.length + (smooth > 1 ? " atteignent" : " atteint") + " au moins 95 % de la fréquence demandée, sans changer la résolution.") }));
  var tools = listTools(panel, byDevice ? "Filter the headsets by name" : "Filter the games by name");
  var list = el("div", { class: "reason" }, []);
  if (!byDevice) games.forEach(function (g) { list.appendChild(perfGameRow(g)); });
  else {
    // The headsets as the filter lists them: each kind, then its models, each opening on its games.
    var groups = kinds.map(function (kind) {
      var ofKind = lines.filter(function (l) { return l.device === kind && perfMatches(state.perfDevice, l); });
      if (!ofKind.length) return null;
      var modelNames = ofKind.map(function (l) { return l.deviceName; }).filter(function (n, i, all) { return all.indexOf(n) === i; });
      var models = modelNames.map(function (name) {
        var own = perfGames(ofKind.filter(function (l) { return l.deviceName === name; }), "", lines).sort(sorter);
        var agg = perfAggregate(own);
        return { title: name, agg: agg, games: own, count: agg.count, share: agg.share, players: agg.players, latest: agg.latest, main: null };
      }).sort(sorter);
      var all = perfGames(ofKind, "", lines).sort(sorter);
      var kindAgg = perfAggregate(all);
      return { title: perfKindName(kind), agg: kindAgg, models: models, count: kindAgg.count, share: kindAgg.share, players: kindAgg.players, latest: kindAgg.latest, main: null };
    }).filter(Boolean).sort(sorter);
    groups.forEach(function (kind) {
      list.appendChild(perfGroupRow(kind.title, kind.agg, kind.models.map(function (m) {
        return perfGroupRow(m.title, m.agg, m.games.map(perfGameRow), false);
      }), true));
    });
  }
  panel.appendChild(list);
  panel.appendChild(perfReferenceCard());
  tools.ready();
}

function perfPill(v) {
  var run = v.run || {};
  if (!v.perfSeconds && !run.fpsMedian && !run.drawnW) return document.createTextNode("");
  var held = v.perfSeconds ? Math.round(100 * v.perfHeld / v.perfSeconds) : null;
  var target = v.perfTarget || run.fpsTarget || 0;
  var share = lineRatio(v);
  var level = share === null ? "none" : perfLevel(share);
  var shown = run.fpsMedian ? shownFps(run, run.fpsMedian) + " fps" : held !== null ? held + " %" : "";
  var parts = [iconSvg(ICON_GAUGE, 22, "ico-perf-" + level), el("span", { class: "perf-fps", text: shown })];
  if (run.drawnW) parts.push(el("span", { class: "perf-size", text: run.drawnW + "×" + run.drawnH }));
  var summary = [shown, run.drawnW ? run.drawnW + " x " + run.drawnH : "", share === null ? "" : share + " % " + (run.fpsMedian && target ? L("of the target", "de la cible") : L("of the time at target", "du temps à la cible"))].filter(Boolean).join(", ");
  var badge = el("span", { class: "perf-badge", tabindex: "0", "data-tip": summary, "aria-label": summary }, parts);
  badge.tipRich = function () { return perfTip(v, run, share, held, target, level); };
  return badge;
}

/** What the player answered for the game the report is about: the colour says which answer, "no vote" when there is none. */
function answerPill(r) {
  var key = r.verdict || "none";
  var text = r.verdict ? ANSWERS[r.verdict] + (r.verdict === "works" && r.offline ? " (offline mode)" : "") : "No vote";
  // A large check (works), wave (works offline only) or cross (does not work) in the colour of the answer, the words in its tooltip, so the column stays narrow.
  return el("span", { class: "ico-tip", tabindex: "0", "data-tip": text, "aria-label": text }, [iconSvg(ANSWER_ICONS[key], 30, "ico-ans ico-ans-" + key)]);
}

/** The reports as a table. Each has what the player answered, whether it waits or was handled, a link that saves the zip and a button to mark it. A game name is shown when the reports are of several games. */
function reportsTable(reports, withGame, refresh, hidePlayer, selection) {
  var head = ["Answer"].concat(withGame ? ["Game"] : [], hidePlayer ? [] : ["Player"], ["Device", "GamePort", "Date", "State", "Size", ""]);
  var headCells = head.map(function (h) { return el("th", h === "Answer" ? { text: h, class: "icon-cell" } : { text: h }); });
  // With a [selection] (the page of all reports) a first column of check boxes, with no title, picks the lines the action bar acts on; the one in the head picks them all.
  if (selection) headCells.unshift(el("th", { class: "check-cell" }, [el("input", { type: "checkbox", "aria-label": "Select all", onchange: function (event) { selection.toggleAll(event.target.checked); } })]));
  var table = el("table", {}, [el("thead", {}, [el("tr", {}, headCells)])]);
  var body = el("tbody");
  reports.forEach(function (r) {
    var game = allGames().filter(function (g) { return g.appid === r.appId; })[0];
    // With the games of several apps in the table, the name opens the page of the game in this console.
    var nameText = el("a", {
      class: "game-link", href: "/console/" + state.env + "/" + r.appId, text: game ? game.name : "App " + r.appId,
      onclick: function (event) { event.preventDefault(); var g = game || { appid: r.appId, name: nameText.textContent, vr: false, installable: true, extra: true }; state.current = g; state.view = "game"; drawGames(); loadVotes(); },
    });
    var nameCell = withGame ? el("td", {}, [nameText]) : el("td", { text: game ? game.name : "App " + r.appId });
    var setName = function (text) { if (withGame) nameText.textContent = text; else nameCell.textContent = text; };
    if (!game && withGame) {
      game = { appid: r.appId, name: "App " + r.appId, vr: false, installable: true, extra: true };
      state.extra[r.appId] = game;
      // The name comes from Steam a moment later: it is written in the cell, the table is not drawn again.
      resolveName(game).then(function () { setName(game.name); });
    }
    // A game whose name is still being asked: the cell is written when the answer comes.
    if (game && game.pending) game.pending.then(function () { setName(game.name); });
    // The three actions of a line are icons, the words are in their tooltip.
    var toggle = iconButton(r.handled ? ICON_REOPEN : ICON_HANDLED, r.handled ? "Reopen" : "Mark handled", "", function () {
      call("/console/api/report-handled", { id: r.id, kind: r.kind, handled: !r.handled })
        .then(function () { toast(r.handled ? "Back to waiting" : "Marked handled"); loadWaiting(); refresh(); }).catch(function (e) { toast(e.message, true); });
    });
    // Taking the zip handles the report (the relay does it), so the line is drawn again a moment later.
    var download = el("a", { class: "btn icon fill", title: "Download", "aria-label": "Download", onclick: function () { setTimeout(function () { loadWaiting(); refresh(); }, 1500); }, href: "/console/api/report?env=" + state.env + "&kind=" + r.kind + "&id=" + r.id, download: "gameport-" + (r.kind === "libraries" ? "libraries" : "report") + "-" + r.appId + "-" + r.id + ".zip" }, [iconSvg(ICON_DOWNLOAD, 18, "")]);
    var remove = iconButton(ICON_TRASH, "Delete", "danger", function () {
      if (!confirmRemoval("Delete this " + (r.kind === "libraries" ? "set of libraries" : "report") + " (" + (game ? game.name : "App " + r.appId) + ", " + r.updated + ")?")) return;
      call("/console/api/report-remove", { id: r.id, kind: r.kind })
        .then(function () { toast("Deleted"); loadWaiting(); refresh(); }).catch(function (e) { toast(e.message, true); });
    });
    var cells = [el("td", { class: "icon-cell" }, [answerPill(r)])].concat(withGame ? [nameCell] : [], hidePlayer ? [] : [el("td", {}, [playerLink(r.voter, r.label, true)])], [
      el("td", {}, [document.createTextNode(r.device), modelLine(r)]), el("td", { text: r.app }), el("td", { text: formatDay(r.updated) }),
      el("td", {}, [r.handled ? el("span", { class: "muted", text: "Handled " + r.handled }) : el("span", { class: "todo", text: "To handle" })]),
      el("td", {}, [document.createTextNode(size(r.size)), r.kind === "libraries" ? el("div", {}, [el("span", { class: "chip", text: "Libraries" })]) : null]),
      el("td", {}, [el("div", { class: "actions" }, [download, toggle, remove])]),
    ]);
    if (selection) {
      var key = r.kind + ":" + r.id;
      var box = el("input", { type: "checkbox", class: "row-check", "aria-label": "Select", onchange: function (event) { selection.toggle(key, event.target.checked); } });
      box.checked = !!selection.keys[key];
      cells.unshift(el("td", { class: "check-cell" }, [box]));
    }
    body.appendChild(el("tr", { class: r.handled ? "" : "waiting" }, cells));
  });
  table.appendChild(body);
  return el("div", { class: "scroll" }, [table]);
}

var reportsAsked = 0;

/** The small Discord mark, drawn from attributes only (the page's policy allows no style attribute). It stands before a name that is a Discord name. */
var DISCORD_PATH = "M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z";
function discordIcon(size) {
  var ns = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size || 14));
  svg.setAttribute("height", String(size || 14));
  svg.setAttribute("class", "discord-icon");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Discord name");
  var title = document.createElementNS(ns, "title");
  title.textContent = "Discord name";
  svg.appendChild(title);
  var path = document.createElementNS(ns, "path");
  path.setAttribute("fill", "currentColor");
  path.setAttribute("d", DISCORD_PATH);
  svg.appendChild(path);
  return svg;
}

/** A player as a link to everything they sent: the name given to them (a Discord name, say) when there is one, with the short hash beside it. */
function playerLink(hash, label, stacked, nameOnly) {
  var link = el("a", { class: label ? "player-link" : "player-link pii", href: "/console/" + state.env + "/player/" + hash, title: "Everything this player sent",
    onclick: function (event) { event.preventDefault(); showPlayer(hash); } });
  link.appendChild(document.createTextNode(label || hash));
  if (!label) return link;
  // With [nameOnly] the name stands alone (the hash is still in the link's address).
  if (nameOnly) return el("span", {}, [discordIcon(), link]);
  // In a table the hash goes under the name, so the column stays narrow; in a line of text it follows the name. The mark says the name is a Discord name.
  return stacked ? el("div", { class: "player-cell" }, [el("span", {}, [discordIcon(), link]), el("small", { class: "muted pii", text: hash })]) : el("span", {}, [discordIcon(), link, el("small", { class: "muted pii", text: " " + hash })]);
}

/** The name of a game as a link that opens it in this console. A game that is not in the catalog is asked from Steam, and the link is written when the name comes. */
function gameLink(appId) {
  var game = allGames().filter(function (g) { return g.appid === appId; })[0];
  if (!game) {
    game = { appid: appId, name: "App " + appId, vr: false, installable: true, extra: true };
    state.extra[appId] = game;
    resolveName(game);
  }
  var link = el("a", { class: "game-link", href: "/console/" + state.env + "/" + appId, text: game.name,
    onclick: function (event) { event.preventDefault(); state.current = game; state.view = "game"; drawGames(); loadVotes(); } });
  if (game.pending) game.pending.then(function () { link.textContent = game.name; });
  return link;
}

/** The version of GamePort as a link to every answer and report that came from it; a version that is not a number (an "admin" vote) stays plain text. */
function versionLink(version) {
  if (!/^\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}(-alpha\\.\\d{1,5})?$/.test(version || "")) return document.createTextNode(version || "");
  return el("a", { class: "ver-link", href: "/console/" + state.env + "/version/" + version, text: version, title: "Every answer and report of this version",
    onclick: function (event) { event.preventDefault(); showGroup("version", version); } });
}

/** What the page of a device is named after: the name when the list knows the device, else its model, else the kind of device (the relay groups the same way). */
function deviceKey(v) {
  return v.deviceName || v.model || v.device || "";
}

/** A device (a headset, say) as a link to every answer and report that came from it. [plain] draws it as the strong title of a vote rather than as a small link. */
function deviceLink(v, text, tip, plain) {
  var key = deviceKey(v);
  // The tooltip of a title is the popover of the page, one line per line of the text.
  var label = plain ? el("strong", tip ? { text: text, tabindex: "0", "data-tip": tip, "aria-label": tip.split("\\n").join(", ") } : { text: text }) : document.createTextNode(text);
  if (!key || key.length > 80 || !/^[\\w %.\\-:]+$/.test(key)) return label;
  return el("a", { class: "ver-link", href: "/console/" + state.env + "/device/" + encodeURIComponent(key), title: "Every answer and report of " + key,
    onclick: function (event) { event.preventDefault(); showGroup("device", key); } }, [label]);
}

/** How long, in words: "5 min 12 s", "1 h 3 min". */
function lengthText(seconds) {
  if (seconds < 60) return seconds + " s";
  if (seconds < 3600) return Math.floor(seconds / 60) + " min" + (seconds % 60 ? " " + (seconds % 60) + " s" : "");
  return Math.floor(seconds / 3600) + " h" + (Math.floor(seconds % 3600 / 60) ? " " + Math.floor(seconds % 3600 / 60) + " min" : "");
}

/** What the vote knows of the device and the game, one line each, for the tooltip of the device's name: the model, the system, the versions, the patch, the space, the settings and the run. */
function deviceTip(v) {
  var c = v.context || {};
  var lines = [];
  var raw = [v.model, v.codename].filter(Boolean).join(" / ");
  if (raw) lines.push(raw);
  var system = [c.os ? "Android " + c.os + (c.sdk ? " (SDK " + c.sdk + ")" : "") : (c.sdk ? "SDK " + c.sdk : ""), c.osBuild].filter(Boolean).join(" \u00b7 ");
  if (system) lines.push(L("System: ", "Système : ") + system);
  var versions = ["GamePort " + v.app, v.game ? L("game ", "jeu ") + v.game : ""].filter(Boolean).join(" \u00b7 ");
  if (versions) lines.push(versions);
  if (c.patch !== undefined) {
    var gen = Math.floor(c.patch / 1000), rev = c.patch % 1000;
    lines.push(L("Patch: generation ", "Patch : génération ") + gen + (rev ? " (" + L("revision ", "révision ") + rev + ")" : "") + (c.upToDate === true ? L(", up to date", ", à jour") : c.upToDate === false ? L(", older than GamePort", ", plus ancien que GamePort") : ""));
  }
  var space = [c.freeMb !== undefined ? L("free space ", "espace libre ") + memoryText(c.freeMb) : "", c.ramMb ? L("memory ", "mémoire ") + memoryText(c.ramMb) : ""].filter(Boolean).join(" \u00b7 ");
  if (space) lines.push(space.charAt(0).toUpperCase() + space.slice(1));
  var changed = [c.hz ? c.hz + " Hz" : "", c.cpu !== undefined && c.cpu >= 0 ? "CPU " + c.cpu : "", c.gpu !== undefined && c.gpu >= 0 ? "GPU " + c.gpu : ""].filter(Boolean).join(", ");
  if (c.hz !== undefined || c.cpu !== undefined || c.gpu !== undefined) lines.push(L("Settings changed: ", "Réglages modifiés : ") + (changed || L("none", "aucun")));
  if (c.runSeconds) lines.push(L("Last run: ", "Dernière partie : ") + lengthText(c.runSeconds));
  if (v.launch) lines.push(L("Arguments: ", "Arguments : ") + (v.launch.args || L("none", "aucun")));
  if (v.offline) lines.push(L("Worked offline", "A marché hors ligne"));
  return lines.join("\\n");
}

/**
 * The popover of an icon: a small dark box above it (below when there is no room), in place of the browser's tooltip. One box for the whole page, filled and placed when the pointer
 * or the focus comes to an element with a data-tip, one line per line of the text, each drawn in the language picked. Its place is set through the style object: the page's
 * policy allows no style attribute, but the properties of an element may be set from the script.
 */
var tipBox = null;
function tipShow(target) {
  var text = target.getAttribute("data-tip");
  if (!text) return;
  if (!tipBox) { tipBox = el("div", { class: "tip", role: "tooltip" }); document.body.appendChild(tipBox); }
  // A tooltip may be laid out: the element carries a function that draws it (the performance badge does), and the text stays what is read aloud.
  tipBox.classList.toggle("rich", typeof target.tipRich === "function");
  if (typeof target.tipRich === "function") {
    tipBox.textContent = "";
    tipBox.appendChild(target.tipRich());
  } else {
  var tones = (target.getAttribute("data-tip-tones") || "").split(",");
  if (tones.length > 1 || tones[0]) {
    // A line may take the colour of its answer: data-tip-tones names one tone per line (empty for none), drawn by the classes tone-works, tone-offline_only and tone-fails.
    tipBox.textContent = "";
    text.split("\\n").forEach(function (line, i) {
      var shown = LANG === "fr" ? trText(line) : line;
      var cut = shown.indexOf(" : ");
      // Only the name of the answer takes the colour, the figure after it stays plain.
      if (tones[i] && cut > 0) tipBox.appendChild(el("div", {}, [el("span", { class: "tone-" + tones[i], text: shown.slice(0, cut) }), document.createTextNode(shown.slice(cut))]));
      else tipBox.appendChild(el("div", { text: shown }));
    });
  } else {
    tipBox.textContent = text.split("\\n").map(function (line) { return LANG === "fr" ? trText(line) : line; }).join("\\n");
  }
  }
  tipBox.style.left = "0px";
  tipBox.style.top = "0px";
  var anchor = target.getBoundingClientRect();
  var box = tipBox.getBoundingClientRect();
  var left = Math.min(Math.max(8, anchor.left + anchor.width / 2 - box.width / 2), window.innerWidth - box.width - 8);
  var top = anchor.top - box.height - 8;
  if (top < 8) top = anchor.bottom + 8;
  tipBox.style.left = left + "px";
  tipBox.style.top = top + "px";
  tipBox.className = "tip on";
}
function tipHide() { if (tipBox) tipBox.className = "tip"; }
function tipTarget(event) { return event.target && event.target.closest ? event.target.closest("[data-tip]") : null; }
document.addEventListener("mouseover", function (event) { var t = tipTarget(event); if (t) tipShow(t); });
document.addEventListener("mouseout", function (event) { if (tipTarget(event)) tipHide(); });
document.addEventListener("focusin", function (event) { var t = tipTarget(event); if (t) tipShow(t); });
document.addEventListener("focusout", function (event) { if (tipTarget(event)) tipHide(); });
window.addEventListener("scroll", tipHide, true);

/** An icon drawn from paths (24 by 24, a line in the current colour); the page's policy allows no style attribute, so the colour comes from a class. */
function iconSvg(paths, size, cls) {
  var svg = svgNode("svg", { viewBox: "0 0 24 24", width: String(size), height: String(size), "aria-hidden": "true", class: "ico " + cls });
  paths.forEach(function (d) { svg.appendChild(svgNode("path", { d: d })); });
  return svg;
}
var ANSWER_ICONS = { works: ["M4 12.5l5 5L20 6.5"], offline_only: ["M3 9c3-3 6 3 9 0s6 3 9 0", "M3 15c3-3 6 3 9 0s6 3 9 0"], fails: ["M6 6l12 12", "M18 6L6 18"], none: ["M6 12h12"] };
var ICON_WARN = ["M12 3l10 18H2z", "M12 10v5", "M12 18h.01"];
var ICON_REPORT = ["M6 3h9l4 4v14H6z", "M15 3v4h4", "M9 12h6", "M9 16h4"];
var ICON_DOWNLOAD = ["M12 4v11", "M7 11l5 5 5-5", "M5 20h14"];
var ICON_TRASH = ["M4 7h16", "M9 7V4h6v3", "M6 7l1 13h10l1-13", "M10 11v6", "M14 11v6"];
var ICON_HANDLED = ["M4 12.5l5 5L20 6.5"];
var ICON_REOPEN = ["M3 12a9 9 0 109-9", "M3 4v5h5"];
var ICON_PIN = ["M9 4h6l-1 6 3 3H7l3-3z", "M12 13v7"];
var ICON_PLUS = ["M12 5v14", "M5 12h14"];
var ICON_NONE = ["M12 3a9 9 0 100 18 9 9 0 000-18", "M5.6 5.6l12.8 12.8"];

/** An outlined button with an icon before its words. [kind] is a variant of the button ("danger") or empty. */
function textButton(paths, label, kind, onclick) {
  return el("button", { type: "button", class: "btn with-icon" + (kind ? " " + kind : ""), onclick: onclick }, [iconSvg(paths, 16, ""), el("span", { text: label })]);
}

/** A round button that holds an icon alone: its words are the tooltip and the label read aloud. [kind] is a variant of the button ("fill", "danger") or empty. */
function iconButton(paths, label, kind, onclick) {
  var button = el("button", { type: "button", class: "btn icon" + (kind ? " " + kind : ""), title: label, "aria-label": label, onclick: onclick });
  button.appendChild(iconSvg(paths, 18, ""));
  return button;
}

/** What the player ticked as going wrong, as one icon: the problems are in its tooltip, so the column stays narrow. */
function problemIcon(codes) {
  var text = codes.map(function (c) { return ISSUE_LABELS[c] || c; }).join("\\n");
  return el("span", { class: "ico-tip", tabindex: "0", "data-tip": text, "aria-label": text.replace(/\\n/g, ", ") }, [iconSvg(ICON_WARN, 22, "ico-warn")]);
}

/** What became of the report, as a large icon in the colour of its state (green when the relay has it), the state in its tooltip. */
function reportIcon(state) {
  var info = REPORT_STATES[state];
  if (!info) return document.createTextNode("");
  return el("span", { class: "ico-tip", tabindex: "0", "data-tip": info[0] + "\\n" + info[2], "aria-label": info[0] }, [iconSvg(ICON_REPORT, 30, "ico-report-" + state)]);
}

/** The mark of an answer set as fixed by the developer: a wrench on the answer, what it was and since when in its tooltip, so that no sentence widens the column. */
function fixedMark(v) {
  var was = { works: ["it worked", "ça marchait"], offline_only: ["offline only", "hors ligne seulement"], fails: ["it did not work", "ça ne marchait pas"] }[v.verdict] || [v.verdict, v.verdict];
  var text = L("Fixed on " + formatDay(v.fixed) + ", before: " + was[0], "Corrigé le " + formatDay(v.fixed) + ", avant : " + was[1]);
  return el("span", { class: "fixed-mark", tabindex: "0", "data-tip": text, "aria-label": text, text: "\\ud83d\\udd27" });
}

/** The answers as a table, for the page of a player (the version of each), of a version (the player and the device of each) and of a device (the player and the version of each): the rest is the same. */
function answersTable(votes, kind, replaced) {
  // The answers a player then gave again for the same game, by player and game: they unfold under the answer that counts, from an arrow at the end of its line.
  var older = {};
  (replaced || []).forEach(function (v) { var key = v.appId + " " + v.voter; (older[key] = older[key] || []).push(v); });
  var folds = Object.keys(older).length > 0;
  var head = ["Answer", "Game"].concat(kind === "player" ? [] : ["Player"], kind === "device" ? [] : ["Device"], kind === "version" ? [] : ["GamePort"], ["Day", "Problems", "Report"], folds ? [""] : []);
  // On the page of a player the two last columns are icons, to keep the width: the header is the same icon, small, with its name in the tooltip.
  var table = el("table", {}, [el("thead", {}, [el("tr", {}, head.map(function (h) {
    if (kind === "player" && h === "Problems") return el("th", { class: "icon-cell", "data-tip": h, "aria-label": h }, [iconSvg(ICON_WARN, 16, "ico-warn")]);
    if (kind === "player" && h === "Report") return el("th", { class: "icon-cell", "data-tip": h, "aria-label": h }, [iconSvg(ICON_REPORT, 16, "ico-report-none")]);
    return el("th", h === "Answer" ? { text: h, class: "icon-cell" } : { text: h });
  }))])]);
  var body = el("tbody");
  var lineOf = function (v) {
    var codes = (v.issues || "").split(",").filter(Boolean);
    var shown = v.fixed ? { verdict: "works", offline: false } : v;
    return el("tr", v.replaced ? { class: "replaced" } : {}, [
      el("td", { class: "icon-cell answer-cell" }, [el("span", { class: "answer-mark" }, [answerPill(shown), v.fixed ? fixedMark(v) : null])]),
      el("td", {}, [gameLink(v.appId), kind === "version" && v.game ? el("div", {}, [el("small", { class: "muted", text: v.game })]) : null, v.replaced ? el("div", {}, [el("small", { class: "muted", text: "replaced by a later answer" })]) : null, v.launch ? el("div", {}, [launchPill(v.launch)]) : null]),
      kind === "player" ? null : el("td", {}, [playerLink(v.voter, v.label, true)]),
      kind === "device" ? null : el("td", {}, [document.createTextNode(v.device), modelLine(v)]),
      // On the page of a player, a game they answered more than once shows the transition (✗ 0.9.1 → ✓ 0.9.4-alpha.13) in place of the version of the last answer, which it ends with.
      kind === "version" ? null : el("td", {}, [kind === "player" && v.trail ? trailLine(v, true) : versionLink(v.app)]),
      el("td", { text: formatDay(v.updated) }),
      kind === "player" ? el("td", { class: "icon-cell" }, [codes.length ? problemIcon(codes) : null]) : el("td", {}, [codes.length ? issuePills(codes) : document.createTextNode("")]),
      kind === "player" ? el("td", { class: "icon-cell" }, [reportIcon(v.reportState)]) : el("td", {}, [reportPill(v.reportState)]),
    ]);
  };
  votes.forEach(function (v) {
    var line = lineOf(v);
    body.appendChild(line);
    if (!folds) return;
    var past = older[v.appId + " " + v.voter];
    var cell = el("td", { class: "fold-cell" });
    line.appendChild(cell);
    if (!past) return;
    var rows = past.map(function (old) {
      var row = lineOf(old);
      row.appendChild(el("td", {}));
      row.hidden = true;
      body.appendChild(row);
      return row;
    });
    var label = "History (" + past.length + ")";
    var button = el("button", { type: "button", class: "fold", "aria-expanded": "false", "aria-label": label, title: label, onclick: function () {
      var open = button.getAttribute("aria-expanded") !== "true";
      button.setAttribute("aria-expanded", String(open));
      rows.forEach(function (row) { row.hidden = !open; });
    } });
    var chevron = svgNode("svg", { viewBox: "0 0 24 24", width: "16", height: "16", fill: "none", stroke: "currentColor", "stroke-width": "2.5", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" });
    chevron.appendChild(svgNode("path", { d: "M9 6l6 6-6 6" }));
    button.appendChild(chevron);
    cell.appendChild(button);
  });
  table.appendChild(body);
  return el("div", { class: "scroll" }, [table]);
}

/** An element of an SVG, drawn from attributes only (the page's policy allows no style attribute). */
function svgNode(tag, attrs) {
  var node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  Object.keys(attrs).forEach(function (name) { node.setAttribute(name, attrs[name]); });
  return node;
}

/** The three answers as three bars in the colours of the answers, each with its count and its share; each bar is a button: [onPick] is called with the answer it stands for (or null for the same one again). */
function answerBars(count, picked, onPick) {
  var total = count.works + count.offline_only + count.fails;
  var box = el("div", { class: "bars" });
  [["works", "Works"], ["offline_only", "Works offline only"], ["fails", "Does not work"]].forEach(function (row) {
    var n = count[row[0]];
    var share = total ? (n * 100) / total : 0;
    var svg = svgNode("svg", { class: "bar", viewBox: "0 0 100 12", preserveAspectRatio: "none", role: "img", "aria-hidden": "true" });
    svg.appendChild(svgNode("rect", { x: "0", y: "0", width: "100", height: "12", rx: "3", class: "bar-track" }));
    if (n) svg.appendChild(svgNode("rect", { x: "0", y: "0", width: String(Math.max(share, 1.5)), height: "12", rx: "3", class: "bar-fill bar-" + row[0] }));
    box.appendChild(el("button", Object.assign({ type: "button", class: "bar-row", "aria-pressed": String(picked === row[0]), title: n ? "Show only: " + row[1] : "",
      onclick: function () { onPick(picked === row[0] ? null : row[0]); } }, n ? {} : { disabled: "disabled" }), [el("span", { text: row[1] }), svg, el("b", { text: String(n) }), el("small", { class: "muted", text: total ? Math.round(share) + " %" : "" })]));
  });
  return box;
}

/** A version of GamePort as numbers to sort by, or null when it is not one; a test build (0.9.2-alpha.3) comes before its release. */
function versionParts(text) {
  var found = /^(\\d{1,3})\\.(\\d{1,3})\\.(\\d{1,3})(?:-alpha\\.(\\d{1,5}))?$/.exec(text || "");
  return found ? [Number(found[1]), Number(found[2]), Number(found[3]), found[4] === undefined ? Infinity : Number(found[4])] : null;
}
function byVersion(a, b) {
  var x = versionParts(a), y = versionParts(b);
  if (!x || !y) return x ? -1 : y ? 1 : 0;
  for (var i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  return 0;
}

var THIN_VERSION = 5;
var TREND_POINTS = 10;

/** One line per version of GamePort, oldest first: the three answers as one bar, the number of answers, and whether the share that does not work went up or down since the version before. A version with few answers is dimmed and not compared. */
function versionChart(votes) {
  var rows = {};
  votes.forEach(function (v) {
    var row = rows[v.app] || (rows[v.app] = { app: v.app, works: 0, offline_only: 0, fails: 0 });
    row[v.fixed ? "works" : v.verdict]++;
  });
  var list = Object.keys(rows).map(function (k) { return rows[k]; }).sort(function (a, b) { return byVersion(a.app, b.app); });
  var box = el("div", { class: "vchart" });
  var before = null;
  list.forEach(function (row) {
    var total = row.works + row.offline_only + row.fails;
    var thin = total < THIN_VERSION;
    var share = (row.fails * 100) / total;
    var svg = svgNode("svg", { class: "bar", viewBox: "0 0 100 12", preserveAspectRatio: "none", role: "img", "aria-label": row.app + ": " + row.works + " work, " + row.offline_only + " offline only, " + row.fails + " do not work" });
    var x = 0;
    ["works", "offline_only", "fails"].forEach(function (key) {
      if (!row[key]) return;
      var width = (row[key] * 100) / total;
      svg.appendChild(svgNode("rect", { x: String(x), y: "0", width: String(width), height: "12", class: "seg-" + key }));
      x += width;
    });
    var note = el("small", { class: "muted" });
    if (thin) note.textContent = "few answers";
    else {
      note.textContent = Math.round(share) + " % do not work";
      if (before !== null && Math.abs(share - before) >= TREND_POINTS) {
        note.appendChild(el("span", { class: share < before ? "trend-better" : "trend-worse", text: share < before ? " \u25b2 better" : " \u25bc worse", title: "Against the version before that has enough answers: " + Math.round(before) + " %" }));
      }
      before = share;
    }
    box.appendChild(el("div", { class: "vrow" + (thin ? " thin" : "") }, [versionLink(row.app), svg, el("b", { text: String(total) }), note]));
  });
  return box;
}

var WAS_NOW = { works: "Works", offline_only: "Offline only", fails: "Does not work" };
var GAME_NOTE = { same: "same game build", changed: "the game was updated too", unknown: "game build unknown" };

/** The moves of the players from a version of GamePort to a newer one, grouped by pair of versions: how many got worse, how many got better, and the games. */
function changesBlocks(panel, changes, version) {
  if (version) {
    changesGroup(panel, "Arrived on " + version + " from an older version", changes.filter(function (c) { return c.to === version; }));
    changesGroup(panel, "Went on from " + version + " to a newer version", changes.filter(function (c) { return c.from === version; }));
  } else changesGroup(panel, "Changes between versions of GamePort", changes);
}
/** The release a version belongs to: a test build (0.9.5-alpha.22) is for a few testers, so what it brought is counted with the release that follows it (0.9.5). */
function releaseOf(app) { return String(app).split("-alpha.")[0]; }

/** An answer in the marks and colours of the trails, before its version. */
function markedVersion(verdict, version) {
  return el("span", {}, [el("span", { class: "mk mk-" + verdict, text: MARKS[verdict] || "?" }), document.createTextNode(" " + version)]);
}

/**
 * A release underlined because test builds are counted in it. Its tooltip draws [lines] (each a list of nodes) under a short title; [lines] is asked when it is shown, so that
 * the marks are those of the page.
 */
function testedVersion(release, lines) {
  var title = L("Test builds of ", "Versions de test de la ") + release;
  var node = el("span", { class: "chg-tested", tabindex: "0", text: release, "data-tip": title, "aria-label": title });
  node.tipRich = function () {
    return el("div", { class: "tested-tip" }, [el("b", { text: title })].concat(lines().map(function (parts) { return el("div", {}, parts); })));
  };
  return node;
}

/**
 * The release at one end of a group of changes. When test builds of it are counted there, it is underlined and its tooltip is their trail, as on a player's answers: the answer on the
 * build and, at the end the change arrived at, the one before it on another build of the release and the one then given on the release itself. The game is named only when the group
 * has several, which would otherwise not be told apart.
 */
function releaseLabel(release, items, end) {
  var tested = items.filter(function (c) { return c[end] !== release && releaseOf(c[end]) === release; });
  if (!tested.length) return el("span", { text: release });
  var several = items.some(function (c) { return c.appId !== items[0].appId; });
  var short = function (app) { return app === release ? release : app.slice(release.length + 1); };
  return testedVersion(release, function () {
    return tested.map(function (c) {
      var steps = [markedVersion(end === "to" ? c.now : c.was, short(c[end]))];
      if (end === "to" && releaseOf(c.from) === release) steps.unshift(markedVersion(c.was, short(c.from)));
      if (end === "to" && c.stable) steps.push(markedVersion(c.stable, release));
      var parts = [];
      if (several) {
        var game = allGames().filter(function (g) { return g.appid === c.appId; })[0];
        parts.push(el("span", { class: "muted", text: (game ? game.name : "App " + c.appId) + "  " }));
      }
      steps.forEach(function (step, i) {
        if (i) parts.push(document.createTextNode(" \u2192 "));
        parts.push(step);
      });
      return parts;
    });
  });
}

function changesGroup(panel, title, list) {
  var rows = [];
  if (!list.length) rows.push(el("p", { class: "muted", text: "No player moved between these versions." }));
  var pairs = {};
  // By release: a move between two builds of the same release keeps only the release it brought, with nothing before it.
  list.forEach(function (c) {
    var from = releaseOf(c.from), to = releaseOf(c.to);
    var key = (from === to ? "" : from) + "|" + to;
    (pairs[key] = pairs[key] || []).push(c);
  });
  Object.keys(pairs).sort(function (a, b) {
    var x = a.split("|"), y = b.split("|");
    return byVersion(y[1], x[1]) || byVersion(y[0] || y[1], x[0] || x[1]);
  }).forEach(function (key) {
    var items = pairs[key];
    var worse = items.filter(function (c) { return c.kind === "regression"; });
    var better = items.filter(function (c) { return c.kind === "improvement"; });
    var from = key.split("|")[0], to = key.split("|")[1];
    var tags = el("div", {}, [el("span", { class: "chg-pair" }, [
      from ? releaseLabel(from, items, "from") : null, document.createTextNode(from ? " \u2192 " : "\u2192 "), releaseLabel(to, items, "to"),
    ])]);
    if (worse.length) tags.appendChild(el("span", { class: "chg-tag worse", text: "\u25bc " + worse.length + " worse" + (worse.some(function (c) { return c.game === "changed"; }) ? " (" + worse.filter(function (c) { return c.game === "changed"; }).length + " with the game updated)" : "") }));
    if (better.length) tags.appendChild(el("span", { class: "chg-tag better", text: "\u25b2 " + better.length + " better" }));
    var chips = el("div", { class: "chips" });
    worse.concat(better).forEach(function (c) {
      chips.appendChild(el("span", { class: "chg-chip " + (c.kind === "regression" ? "worse" : "better"), title: WAS_NOW[c.was] + " \u2192 " + WAS_NOW[c.now] + " (" + GAME_NOTE[c.game] + "), " + c.from + " \u2192 " + c.to }, [
        el("span", { class: c.kind === "regression" ? "arrow-worse" : "arrow-better", text: c.kind === "regression" ? "\u25bc" : "\u25b2" }), gameLink(c.appId),
        c.game === "changed" ? el("small", { class: "muted", text: "game updated" }) : null,
      ]));
    });
    rows.push(el("div", { class: "chg-group" }, [tags, chips]));
  });
  panel.appendChild(card(title + " (" + list.length + ")", rows));
}

/** The games of a page of a version or of a device, one line each: the answer most of their answers give, and how those answers split. [ids] are the apps, in the order to show. */
function gamesTable(ids, perGame, classOfGame) {
  var table = el("table", {}, [el("thead", {}, [el("tr", {}, ["Verdict", "Game", "Work", "Work offline only", "Do not work", "Answers"].map(function (h) { return el("th", h === "Verdict" ? { text: h, class: "icon-cell" } : { text: h }); }))])]);
  var body = el("tbody");
  ids.forEach(function (id) {
    var c = perGame[id];
    body.appendChild(el("tr", { class: "v-" + classOfGame[id] }, [
      el("td", { class: "icon-cell" }, [answerPill({ verdict: classOfGame[id], offline: false })]), el("td", {}, [gameLink(Number(id))]),
      el("td", { class: c.works ? "up" : "muted", text: String(c.works) }), el("td", { class: c.offline_only ? "" : "muted", text: String(c.offline_only) }), el("td", { class: c.fails ? "down" : "muted", text: String(c.fails) }),
      el("td", { text: String(c.works + c.offline_only + c.fails) }),
    ]));
  });
  table.appendChild(body);
  return el("div", { class: "scroll" }, [table]);
}

var KIND_ORDER = ["quest", "pico", "phone", "tablet", "other"];
var KIND_ALL = { quest: "All Quest", pico: "All Pico", phone: "All phones", tablet: "All tablets", other: "All other devices" };

/** What a device page is called: the name, or "All Quest" for the page of a whole kind. */
function deviceTitle(value) {
  return value.indexOf("kind:") === 0 ? (KIND_ALL[value.slice(5)] || "All " + value.slice(5)) : deviceShown(value);
}

/**
 * The list that stands for the title of a device page: all the devices of a kind, or one model at a time, grouped by brand. Choosing another opens its page. [choices] are the kinds and
 * the devices the relay knows in this set; the one shown is kept in the list even if the relay does not name it.
 */
function devicePicker(current, choices) {
  var select = el("select", { class: "device-title", "aria-label": "Device" });
  var listed = {};
  var brandOf = { quest: "Meta", pico: "Pico", phone: "Phones", tablet: "Tablets", other: "Other" };
  KIND_ORDER.filter(function (k) { return choices.kinds.indexOf(k) !== -1; }).forEach(function (kind) {
    var group = el("optgroup", { label: brandOf[kind] }, [el("option", { value: "kind:" + kind, text: KIND_ALL[kind] })]);
    listed["kind:" + kind] = true;
    choices.devices.filter(function (d) { return d.kind === kind; }).sort(function (x, y) { return x.name < y.name ? -1 : 1; }).forEach(function (d) {
      listed[d.name] = true;
      group.appendChild(el("option", { value: d.name, text: deviceShown(d.name) }));
    });
    select.appendChild(group);
  });
  if (!listed[current]) select.insertBefore(el("option", { value: current, text: deviceTitle(current) }), select.firstChild);
  select.value = current;
  select.addEventListener("change", function () { showGroup("device", select.value); });
  return select;
}

var groupAsked = 0;

/** A card with a title: the page of a version, of a device and the home are made of them. */
function card(title, children) {
  return el("section", { class: "gcard" }, (title ? [el("h2", { text: title })] : []).concat(children));
}

/** Every answer and every report of one version of GamePort, or of one device: the page of a player, for what many players have in common. */
function showGroup(kind, value) {
  state.current = null;
  state.view = "group";
  state.groupKind = kind;
  state.groupValue = value;
  state.playerId = null;
  var mine = ++groupAsked;
  drawGames();
  var panel = document.getElementById("detail");
  panel.textContent = "";
  var heading = el("h2", { text: kind === "version" ? "GamePort " + value : deviceTitle(value) });
  panel.appendChild(heading);
  call("/console/api/" + kind + "?env=" + state.env + "&" + (kind === "version" ? "app" : "name") + "=" + encodeURIComponent(value)).then(function (data) {
    // Only the last request draws, as for a player.
    if (mine !== groupAsked || state.view !== "group") return;
    // For a device the title becomes a list to go to another device, or to a whole kind of device.
    if (kind === "device" && data.choices) { heading.textContent = ""; heading.appendChild(devicePicker(value, data.choices)); }
    var wholeKind = kind === "device" && value.indexOf("kind:") === 0;
    var body = el("div");
    panel.appendChild(body);
    var mode = "answers";
    var picked = null;
    var paint = function () {
      body.textContent = "";
      // What each answer is, and what each game is (the answer most of its answers give): the two ways to count.
      var perGame = {};
      data.votes.forEach(function (v) { var c = perGame[v.appId] || (perGame[v.appId] = { works: 0, offline_only: 0, fails: 0 }); c[v.fixed ? "works" : v.verdict]++; });
      var classOfGame = {};
      Object.keys(perGame).forEach(function (id) { classOfGame[id] = majority(perGame[id]); });
      var classOf = function (v) { return mode === "games" ? classOfGame[v.appId] : (v.fixed ? "works" : v.verdict); };
      var count = { works: 0, offline_only: 0, fails: 0 };
      var players = {};
      if (mode === "games") Object.keys(classOfGame).forEach(function (id) { count[classOfGame[id]]++; });
      data.votes.forEach(function (v) { if (mode === "answers") count[classOf(v)]++; players[v.voter] = true; });
      var many = Object.keys(players).length;
      var gamesCount = Object.keys(perGame).length;
      var seg = el("div", { class: "seg", role: "group", "aria-label": "What is counted" }, [
        el("button", { type: "button", text: "Answers", "aria-pressed": String(mode === "answers"), title: "Each player counts once per game, with the last answer they gave", onclick: function () { mode = "answers"; picked = null; paint(); } }),
        el("button", { type: "button", text: "Different games", "aria-pressed": String(mode === "games"), title: "Each game counts once, as the answer most of its answers give", onclick: function () { mode = "games"; picked = null; paint(); } }),
      ]);
      var sum = mode === "games" ? gamesCount + (gamesCount === 1 ? " different game" : " different games") + " \u00b7 " + data.votes.length + (data.votes.length === 1 ? " answer" : " answers") : data.votes.length + (data.votes.length === 1 ? " answer" : " answers") + " from " + many + (many === 1 ? " player" : " players") + " \u00b7 " + gamesCount + (gamesCount === 1 ? " game" : " games");
      body.appendChild(card("", [
        el("div", { class: "gcard-head" }, [el("h2", { text: "Does it work?" }), seg]),
        answerBars(count, picked, function (answer) { picked = answer; paint(); }),
        el("p", { class: "muted bars-sum", text: sum }),
      ]));
      var problems = {};
      data.votes.forEach(function (v) { if (!v.fixed && v.verdict !== "works") (v.issues || "").split(",").filter(Boolean).forEach(function (code) { problems[code] = (problems[code] || 0) + 1; }); });
      var ticked = Object.keys(problems).sort(function (x, y) { return problems[y] - problems[x]; }).map(function (code) { return [code, problems[code]]; });
      if (ticked.length) body.appendChild(card("What goes wrong", [issuePills(ticked)]));
      // The move from one version to the next, version by version, for the page of a device.
      if (kind === "device" && data.votes.length) body.appendChild(card("By version of GamePort", [versionChart(data.votes)]));
      var changes = el("div");
      changesBlocks(changes, data.changes || [], kind === "version" ? value : null);
      body.appendChild(changes);
      // Counting answers, the table lists the answers; counting different games, it lists the games (one line each, with how their answers split), so a game that mostly works never shows up
      // with a "does not work" line of its own under "works".
      var shown = picked ? data.votes.filter(function (v) { return classOf(v) === picked; }) : data.votes;
      // The answers a player then gave again on the same version: not in the counts, folded under the answer that counts.
      var replaced = data.replaced || [];
      var shownGames = Object.keys(perGame).filter(function (id) { return !picked || classOfGame[id] === picked; }).sort(function (x, y) {
        var a = perGame[x], b = perGame[y];
        return (b.works + b.offline_only + b.fails) - (a.works + a.offline_only + a.fails);
      });
      var list = [el("h2", { text: (mode === "games" ? "Games (" + shownGames.length : "Answers (" + shown.length) + ")" })];
      if (picked) list.push(el("p", { class: "filter-note" }, [document.createTextNode("Only " + (mode === "games" ? "the games that " : "the answers that ") + { works: "work", offline_only: "work offline only", fails: "do not work" }[picked]), el("button", { type: "button", text: "Show all", onclick: function () { picked = null; paint(); } })]));
      if (mode === "games") list.push(shownGames.length ? gamesTable(shownGames, perGame, classOfGame) : el("p", { class: "muted", text: "No game here." }));
      else list.push(shown.length ? answersTable(shown, wholeKind ? "all" : kind, replaced) : el("p", { class: "muted", text: "No answer here." }));
      body.appendChild(el("div", { class: "answers-block" }, list));
      body.appendChild(el("h2", { text: "Reports (" + data.reports.length + ")" }));
      body.appendChild(data.reports.length ? reportsTable(data.reports, true, function () { showGroup(kind, value); }, false) : el("p", { class: "muted", text: "No report here." }));
    };
    paint();
  }).catch(function (e) { toast(e.message, true); });
}

/**
 * A stacked bar with its numbers inside it: one block per answer that has games, as wide as its share, rounded at both ends (the box clips it). [parts] are [class, count, label];
 * every block holds its number, and is never narrower than a digit needs (18 px), so a small block is a little wider than its exact share. The widths are set from script (a style attribute in the markup is not allowed by the page's policy).
 */
function stackBar(parts, total) {
  var box = el("div", { class: "barstack", role: "img", "aria-label": parts.map(function (p) { return p[1] + " " + p[2]; }).join(", ") });
  parts.forEach(function (part) {
    if (!part[1]) return;
    var block = el("span", { class: "barstack-part " + part[0], title: part[1] + " " + part[2], text: String(part[1]) });
    block.style.flexGrow = String(part[1]);
    box.appendChild(block);
  });
  return box;
}

var homeAsked = 0;

/** The sum of one field over the days of [list] from index [from] (included) to [to] (excluded), counted from the end when negative. */
function sumOf(list, field, from, to) {
  return list.slice(from, to).reduce(function (total, row) { return total + row[field]; }, 0);
}

/** A number with how it moved against the period before: "+4" or "-2" in the colour of the move, nothing when both are zero. */
function deltaNote(now, before, label) {
  var tail = label ? " " + label : "";
  if (!now && !before) return el("span", { class: "muted", text: label || "\u2013" });
  var diff = now - before;
  return el("span", { class: diff > 0 ? "up" : diff < 0 ? "down" : "muted", text: (diff > 0 ? "\u25b2 +" : diff < 0 ? "\u25bc " : "= ") + diff + tail });
}

/** "1 answer", "2 answers". */
function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }

/** The kind of device a console name stands for when the app did not say the model ("quest", "pico"): shown with a note, linked under its own name. */
function deviceShown(name) { return /^[a-z]+$/.test(name) ? name.charAt(0).toUpperCase() + name.slice(1) + " (model not sent)" : name; }

/** The games the catalog says became installable on Android in [from, to) (days written YYYY-MM-DD; a missing bound is open). */
function newGamesBetween(from, to) {
  return state.games.filter(function (g) { return g.androidSince && (!from || g.androidSince >= from) && (!to || g.androidSince < to); });
}

/** A line chart of the number of games that work, work offline only and do not work, day by day, drawn from attributes only. */
function evolutionChart(series) {
  var width = 640, height = 190, left = 30, right = 8, top = 8, bottom = 22;
  var max = 1;
  series.forEach(function (d) { max = Math.max(max, d.works, d.offline_only, d.fails); });
  var svg = svgNode("svg", { viewBox: "0 0 " + width + " " + height, class: "evo", role: "img", "aria-label": "Games that work or not, day by day" });
  [0, 0.5, 1].forEach(function (f) {
    var y = top + (1 - f) * (height - top - bottom);
    svg.appendChild(svgNode("line", { x1: String(left), x2: String(width - right), y1: String(y), y2: String(y), class: "axis" }));
    var label = svgNode("text", { x: "0", y: String(y + 3), class: "axis-text" });
    label.textContent = String(Math.round(max * f));
    svg.appendChild(label);
  });
  ["works", "offline_only", "fails"].forEach(function (key) {
    var points = series.map(function (d, i) {
      var x = left + (series.length === 1 ? 0 : (i * (width - left - right)) / (series.length - 1));
      var y = top + (1 - d[key] / max) * (height - top - bottom);
      return x.toFixed(1) + "," + y.toFixed(1);
    }).join(" ");
    svg.appendChild(svgNode("polyline", { points: points, class: "line-" + key, "stroke-linejoin": "round", "stroke-linecap": "round" }));
  });
  // One column per day, over the whole height: the pointer on it shows the day and the three counts in the popover, and a dot marks each line at that day.
  var step = series.length > 1 ? (width - left - right) / (series.length - 1) : width - left - right;
  var names = LANG === "fr" ? { works: "Marchent", offline_only: "Marchent hors ligne seulement", fails: "Ne marchent pas" } : { works: "Work", offline_only: "Work offline only", fails: "Do not work" };
  series.forEach(function (d, i) {
    var x = left + (series.length === 1 ? 0 : i * step);
    // The share is of the games counted that day (the three counts together).
    var dayTotal = d.works + d.offline_only + d.fails;
    var countLine = function (name, count, total) { return name + " : " + count + " (" + (total ? Math.round((count / total) * 100) : 0) + (LANG === "fr" ? " %)" : "%)"); };
    var day = svgNode("g", { class: "evo-day", tabindex: "0", "data-tip-tones": ",works,offline_only,fails", "data-tip": formatDay(d.day) + "\\n" + countLine(names.works, d.works, dayTotal) + "\\n" + countLine(names.offline_only, d.offline_only, dayTotal) + "\\n" + countLine(names.fails, d.fails, dayTotal) });
    var from = Math.max(left, x - step / 2), to = Math.min(width - right, x + step / 2);
    day.appendChild(svgNode("rect", { x: from.toFixed(1), y: String(top), width: Math.max(1, to - from).toFixed(1), height: String(height - top - bottom), class: "evo-hit" }));
    ["works", "offline_only", "fails"].forEach(function (key) {
      var y = top + (1 - d[key] / max) * (height - top - bottom);
      day.appendChild(svgNode("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: "3.5", class: "evo-dot dot-pt-" + key }));
    });
    svg.appendChild(day);
  });
  [0, series.length - 1].forEach(function (i, n) {
    var t = svgNode("text", { x: String(n ? width - right : left), y: String(height - 5), class: "axis-text", "text-anchor": n ? "end" : "start" });
    t.textContent = series[i] ? formatDay(series[i].day) : "";
    svg.appendChild(t);
  });
  return svg;
}

/** The home: what the last days look like, and how the games, the players, the versions and the devices stand. */
function showHome() {
  state.current = null;
  state.view = "home";
  state.playerId = null;
  var mine = ++homeAsked;
  drawGames();
  var panel = document.getElementById("detail");
  panel.textContent = "";
  var head = el("div", { class: "home-head" }, [el("h2", { text: "Overview (" + (state.env === "prod" ? "production" : "test") + ")" })]);
  panel.appendChild(head);
  call("/console/api/home?env=" + state.env).then(function (data) {
    if (mine !== homeAsked || state.view !== "home") return;
    var daily = data.daily;
    var n = daily.length;
    var day = function (back) { return daily[n - 1 - back].day; };
    // The periods are the last days, not the calendar: today, the last 7 days and the last 31, each against the period of the same length just before it.
    var periods = [["Today", 1], ["7 days", 7], ["31 days", 31]];
    var count = function (field, length) {
      return [sumOf(daily, field, n - length, n), sumOf(daily, field, n - 2 * length, n - length)];
    };
    var fresh = function (length) {
      return [newGamesBetween(daily[n - length].day, null).length, newGamesBetween(daily[n - 2 * length].day, daily[n - length].day).length];
    };
    var rows = [["Answers", function (len) { return count("answers", len); }], ["New players", function (len) { return count("newPlayers", len); }], ["Reports received", function (len) { return count("reports", len); }], ["New games", fresh]];
    var hero = el("div", { class: "hero-stats" });
    var heroVersions = data.versions.filter(function (v) { return versionParts(v.app); }).sort(function (x, y) { return byVersion(y.app, x.app); });
    var heroTotal = data.versions.reduce(function (t, v) { return t + v.players; }, 0);
    // The four tiles follow the period picked at the top (7 days, 14 days or a month), each against the period of the same length just before it.
    var periodPick = state.homePeriod || 7;
    var paintPeriod = function () {};
    var paintHero = function () {
      hero.textContent = "";
      var span = periodPick === 31 ? "month" : periodPick + " days";
      var before = periodPick === 31 ? "the month before" : "the " + periodPick + " days before";
      [["Answers", rows[0][1](periodPick)], ["New players", rows[1][1](periodPick)], ["New games", rows[3][1](periodPick)]].forEach(function (t) {
        hero.appendChild(el("div", { class: "stat" }, [el("small", { text: t[0] }), el("span", { class: "stat-span", text: span }), el("b", { text: String(t[1][0]) }), deltaNote(t[1][0], t[1][1], "vs " + before)]));
      });
      hero.appendChild(el("div", { class: "stat" }, [el("small", { text: "Reports to handle" }), el("span", { class: "stat-span", text: "now" }), el("b", { text: String(data.waiting) }), el("span", { class: "muted", text: rows[2][1](periodPick)[0] + " received in the " + (periodPick === 31 ? "month" : periodPick + " days") })]));
      if (data.controllers && data.controllers.players) hero.appendChild(el("div", { class: "stat" }, [el("small", { text: "Controller feedback" }), el("span", { class: "stat-span", text: "all time" }), el("b", { text: String(data.controllers.players) }), el("div", { class: "muted", text: (data.controllers.players === 1 ? "player" : "players") + " on " + data.controllers.games + (data.controllers.games === 1 ? " game" : " games") }), el("div", { class: "muted", text: "Automatic mapping " + data.controllers.auto + " \u00b7 chosen " + data.controllers.chosen })]));
      if (heroVersions.length && heroTotal) hero.appendChild(el("div", { class: "stat" }, [el("small", { text: "On the newest version" }), el("span", { class: "stat-span", text: "last 31 days" }), el("b", { text: Math.round((heroVersions[0].players * 100) / heroTotal) + " %" }), el("span", { class: "muted", text: heroVersions[0].players + " of " + heroTotal + " players on " + heroVersions[0].app })]));
    };
    var pick = el("div", { class: "seg-fine", role: "group", "aria-label": "Period" });
    [[7, "7 days"], [14, "14 days"], [31, "1 month"]].forEach(function (choice) {
      pick.appendChild(el("button", { type: "button", text: choice[1], "aria-pressed": String(periodPick === choice[0]), onclick: function () {
        periodPick = choice[0];
        state.homePeriod = choice[0];
        Array.prototype.forEach.call(pick.children, function (b, i) { b.setAttribute("aria-pressed", String([7, 14, 31][i] === periodPick)); });
        paintHero();
        paintPeriod();
      } }));
    });
    head.appendChild(pick);
    // The test set can be given a copy of what production holds, to try the console on real figures. Only there, and it only adds.
    if (state.env === "test") head.appendChild(textButton(ICON_DOWNLOAD, "Copy the production data", "", function () {
      if (!window.confirm(L("Add to the test set a copy of everything production holds (votes, mappings, measures, messages, settings; not the reports). Nothing of the test set is removed.", "Ajouter au jeu de test une copie de tout ce que contient la production (votes, mappings, mesures, messages, réglages ; pas les rapports). Rien du test n'est supprimé."))) return;
      call("/console/api/copy-to-test", { env: "test" }).then(function (done) {
        var total = Object.keys(done.added).reduce(function (n, key) { return n + done.added[key]; }, 0);
        toast(L(total + " lines added", total + " lignes ajoutées") + (done.skipped.length ? L(", not copied: ", ", non copiées : ") + done.skipped.join(", ") : ""));
        showHome();
      }).catch(function (e) { toast(e.message, true); });
    }));
    paintHero();
    panel.appendChild(hero);

    var table = el("table", { class: "stat-table" }, [el("thead", {}, [el("tr", {}, [el("th", { text: "" })].concat(periods.map(function (p) { return el("th", { text: p[0] }); })))])]);
    var body = el("tbody");
    rows.forEach(function (row) {
      body.appendChild(el("tr", {}, [el("td", { text: row[0] })].concat(periods.map(function (p) {
        var v = row[1](p[1]);
        return el("td", {}, [el("b", { text: String(v[0]) }), el("small", {}, [deltaNote(v[0], v[1], "")])]);
      }))));
    });
    table.appendChild(body);

    var grid = el("div", { class: "home-grid" });
    grid.appendChild(card("Activity", [table, el("p", { class: "muted bars-sum", text: "Arrows: change against the period of the same length just before." })]));

    // The new games of the period picked at the top, newest first, each a link to its page: the card is drawn again when the period changes.
    var newBody = el("div");
    var newTitle = el("h2");
    var paintNew = function () {
      var since = daily[n - periodPick].day;
      var newest = newGamesBetween(since, null).sort(function (a, b) { return a.androidSince < b.androidSince ? 1 : -1; });
      newTitle.textContent = "New games (" + newest.length + " in " + (periodPick === 31 ? "the month" : periodPick + " days") + ")";
      newBody.textContent = "";
      if (!newest.length) { newBody.appendChild(el("p", { class: "muted", text: "No new game in this period." })); return; }
      var list = el("ul", { class: "new-list" });
      newest.forEach(function (g) { list.appendChild(el("li", {}, [gameLink(g.appid), el("small", { class: "muted", text: "  " + formatDay(g.androidSince) })])); });
      newBody.appendChild(el("div", { class: "scroll-list" }, [list]));
    };
    grid.appendChild(el("section", { class: "gcard" }, [newTitle, newBody]));
    paintNew();
    paintPeriod = paintNew;

    // The games that work or not, day by day: all devices, or one picked in the list.
    var evoHost = el("div");
    var legendHost = el("div");
    var chosenDevice = "";
    var paintEvolution = function () {
      var series = chosenDevice ? data.evolutionByDevice[chosenDevice] : data.evolution;
      var last = series[series.length - 1];
      var first = series[0];
      evoHost.textContent = "";
      evoHost.appendChild(evolutionChart(series));
      legendHost.textContent = "";
      legendHost.appendChild(el("div", { class: "legend" }, [["works", "Work", "#4cc38a"], ["offline_only", "Work offline only", "#f0b24a"], ["fails", "Do not work", "#ef6b6b"]].map(function (k) {
        var dot = el("i"); dot.setAttribute("class", "dot-" + k[0]);
        return el("span", {}, [dot, document.createTextNode(k[1] + " " + last[k[0]] + " "), deltaNote(last[k[0]], first[k[0]], "in 31 days")]);
      })));
    };
    var pickKeys = Object.keys(data.evolutionByDevice);
    var pickKinds = pickKeys.filter(function (k) { return k.indexOf("kind:") === 0; });
    var pickModels = pickKeys.filter(function (k) { return k.indexOf("kind:") !== 0; });
    var kindWord = function (k) { var w = k.slice(5); return w.charAt(0).toUpperCase() + w.slice(1) + " (all models)"; };
    var deviceSelect = el("select", { class: "device-pick", "aria-label": "Device" }, [el("option", { value: "", text: "All devices" })]
      .concat(pickKinds.map(function (k) { return el("option", { value: k, text: kindWord(k) }); }))
      .concat(pickModels.map(function (name) { return el("option", { value: name, text: deviceShown(name) }); })));
    deviceSelect.addEventListener("change", function () { chosenDevice = deviceSelect.value; paintEvolution(); });
    grid.appendChild(el("section", { class: "gcard wide" }, [
      el("div", { class: "gcard-head" }, [el("h2", { text: "Games that work or not, day by day" }), deviceSelect]),
      evoHost, legendHost,
      el("p", { class: "muted bars-sum", text: "Each game counts once, as the answer most of its answers give (a tie counts as not working). Only games with at least one answer are counted." }),
    ]));
    paintEvolution();

    var players = el("table", { class: "rank" }, [el("thead", {}, [el("tr", {}, ["Player", "Games", "Work / not", "Answers", "Reports"].map(function (h) { return el("th", { text: h }); }))])]);
    var pbody = el("tbody");
    data.topPlayers.forEach(function (p) {
      var who = el("div", { class: "who" }, [playerLink(p.voter, p.label, true, true)]);
      if (p.devices && p.devices.length) who.appendChild(el("div", { class: "who-dev" }, p.devices.slice(0, 3).map(function (name) { return deviceLink({ deviceName: name }, deviceShown(name)); })));
      var parts = [["seg-works", p.works, "work"], ["seg-offline_only", p.offline_only, "work offline only"], ["seg-fails", p.fails, "do not work"]];
      pbody.appendChild(el("tr", {}, [el("td", {}, [who]), el("td", { text: String(p.games) }), el("td", { class: "split" }, [stackBar(parts, p.games)]), el("td", { text: String(p.answers) }), el("td", { text: String(p.reports) })]));
    });
    players.appendChild(pbody);
    grid.appendChild(card("Top players", [el("small", { class: "muted", text: "By different games answered, with how their games split and the devices they use" }), data.topPlayers.length ? players : el("p", { class: "muted", text: "No player yet." })]));

    // The games that work best and the games that fail the most: a line per game with a bar of how its answers split, the counts inside it, and no table lines.
    var gameBars = function (title, level, items) {
      var box = el("div", { class: "gb" }, [el("small", { class: "top-head " + level, text: title })]);
      if (!items.length) box.appendChild(el("p", { class: "muted", text: "Nothing yet." }));
      items.forEach(function (g) {
        var parts = [["seg-works", g.works, "work"], ["seg-offline_only", g.offline_only, "work offline only"], ["seg-fails", g.fails, "do not work"]];
        box.appendChild(el("div", { class: "gb-row" }, [gameLink(g.appId), stackBar(parts, g.answers), el("small", { class: "muted", text: plural(g.answers, "answer") })]));
      });
      return box;
    };
    grid.appendChild(card("Top games", [gameBars("Work best", "ok", data.topGames.working), gameBars("Fail the most", "bad", data.topGames.failing)]));
    grid.appendChild(smoothnessCard(mine));

    var vcard = el("section", { class: "gcard wide" });
    grid.appendChild(vcard);
    var drawVersions = function () {
    var vwindow = state.versionWindow || 31;
    var vlist = (data.versionsByWindow || {})[vwindow] || data.versions;
    // The players by version of GamePort: the share of the players seen lately on each, newest first. One colour: the length of the bar is the only thing to read.
    var real = vlist.filter(function (v) { return versionParts(v.app); }).sort(function (x, y) { return byVersion(y.app, x.app); });
    var other = vlist.filter(function (v) { return !versionParts(v.app); });
    var allPlayers = vlist.reduce(function (t, v) { return t + v.players; }, 0);
    var percent = function (n) { return allPlayers ? Math.round((n * 100) / allPlayers) + " %" : "0 %"; };
    var versions = el("div", { class: "vchart" });
    var biggest = 1;
    vlist.forEach(function (v) { biggest = Math.max(biggest, v.players); });
    var newestApp = real.length ? real[0].app : null;
    var versionRow = function (v) {
      var svg = svgNode("svg", { class: "bar", viewBox: "0 0 100 12", preserveAspectRatio: "none", role: "img", "aria-hidden": "true" });
      svg.appendChild(svgNode("rect", { x: "0", y: "0", width: "100", height: "12", class: "bar-track" }));
      svg.appendChild(svgNode("rect", { x: "0", y: "0", width: String(Math.max((v.players * 100) / biggest, 2)), height: "12", class: "bar-fill bar-accent" }));
      var name = el("span", {}, [versionLink(v.app)]);
      if (v.app === newestApp) name.appendChild(el("span", { class: "tag-latest", text: "NEWEST" }));
      return el("div", { class: "vrow ver-only" }, [name, svg, el("b", { text: String(v.players) }), el("small", { class: "muted", text: percent(v.players) + " of players" })]);
    };
    // Sorted by the number of players or by the version, each way: a click on the sort already in use flips it.
    var vsort = state.versionSort || { by: "players", dir: "desc" };
    var sortButtons = el("div", { class: "seg-fine", role: "group", "aria-label": "Sort" });
    var paintVersions = function () {
      state.versionSort = vsort;
      // A line that is not a version number (added by hand) always comes last, whatever the sort.
      var numbered = vlist.filter(function (v) { return versionParts(v.app); }).sort(function (x, y) {
        var order = vsort.by === "players" ? x.players - y.players || byVersion(x.app, y.app) : byVersion(x.app, y.app);
        return vsort.dir === "desc" ? -order : order;
      });
      var rows = numbered.concat(vlist.filter(function (v) { return !versionParts(v.app); }));
      versions.textContent = "";
      rows.forEach(function (v) { versions.appendChild(versionRow(v)); });
      sortButtons.textContent = "";
      [["version", "Version"], ["players", "Players"]].forEach(function (choice) {
        var on = vsort.by === choice[0];
        sortButtons.appendChild(el("button", { type: "button", "aria-pressed": String(on), title: "Sort by " + choice[1].toLowerCase(), text: choice[1] + (on ? (vsort.dir === "desc" ? " \u25bc" : " \u25b2") : ""), onclick: function () {
          vsort = on ? { by: vsort.by, dir: vsort.dir === "desc" ? "asc" : "desc" } : { by: choice[0], dir: "desc" };
          paintVersions();
        } }));
      });
    };
    paintVersions();
    var headline = real.length ? el("p", { class: "headline" }, [el("b", { text: percent(real[0].players) }), document.createTextNode(" of the players are on the newest version seen (" + real[0].app + ")")]) : null;
        var windowPick = el("div", { class: "seg-fine", role: "group", "aria-label": "Period" });
    [[7, "7 days"], [14, "14 days"], [31, "1 month"]].forEach(function (choice) {
      windowPick.appendChild(el("button", { type: "button", text: choice[1], "aria-pressed": String(vwindow === choice[0]), onclick: function () { state.versionWindow = choice[0]; drawVersions(); } }));
    });
    vcard.textContent = "";
    vcard.appendChild(el("h2", { text: "Players by version of GamePort" }));
    vcard.appendChild(el("small", { class: "muted", text: "Seen in the last " + vwindow + " days, by the version of their last answer. Click a version for everything it sent." }));
    vcard.appendChild(el("div", { class: "sort-row" }, [windowPick]));
    vcard.appendChild(vlist.length ? el("div", {}, [headline, el("div", { class: "sort-row" }, [sortButtons]), versions]) : el("p", { class: "muted", text: "No player seen." }));
    };
    drawVersions();

    // The updates: of the players seen in the period picked at the top (a player not seen since may have stopped using GamePort), who were already there before a release came out, the share
    // now on it or on a newer one, and the usual wait. Release versions only. The card is drawn again when the period changes.
    var adoptTitle = el("h2");
    var adoptBody = el("div");
    var paintAdopt = function () {
      var span = periodPick === 31 ? "the last month" : "the last " + periodPick + " days";
      adoptTitle.textContent = "Updates: players seen in " + span;
      adoptBody.textContent = "";
      var releases = ((data.adoption || {})[periodPick] || []).filter(function (v) { return v.app.indexOf("-alpha") === -1; }).slice(0, 8);
      var lead = releases.filter(function (v) { return v.eligible > 0; })[0];
      adoptBody.appendChild(el("p", { class: "muted bars-sum", text: "For each version: the players active in this period who were already using an earlier one before it came out, and the share of them who have moved to it (or to a newer one)." }));
      if (lead) adoptBody.appendChild(el("p", { class: "headline" }, [el("b", { text: Math.round((lead.moved * 100) / lead.eligible) + " %" }), document.createTextNode(" of those players already updated to " + lead.app + " (out " + formatDay(lead.firstSeen) + ")")]));
      if (!releases.length) { adoptBody.appendChild(el("p", { class: "muted", text: "No release version yet." })); return; }
      var table = el("table", { class: "rank adopt" }, [el("thead", {}, [el("tr", {}, ["Version", "Out since", "Users of earlier versions", "Updated", "Usual wait"].map(function (h) { return el("th", { text: h }); }))])]);
      var tbody = el("tbody");
      releases.forEach(function (v) {
        var share = v.eligible ? Math.round((v.moved * 100) / v.eligible) : null;
        var bar = svgNode("svg", { class: "bar", viewBox: "0 0 100 12", preserveAspectRatio: "none", role: "img", "aria-hidden": "true" });
        bar.appendChild(svgNode("rect", { x: "0", y: "0", width: "100", height: "12", class: "bar-track" }));
        if (share) bar.appendChild(svgNode("rect", { x: "0", y: "0", width: String(Math.max(share, 2)), height: "12", class: "bar-fill bar-accent" }));
        var updated = share === null ? el("td", { class: "muted", text: "\u2013", title: "No player seen in this period was there before this version" })
          : el("td", { class: "upd", title: v.moved + " of " + v.eligible + " players" }, [el("span", { class: "bar-box" }, [bar, el("span", { class: "bar-count", text: String(v.moved) })]), el("b", { text: share + " %" })]);
        var wait = v.medianDays === null ? el("td", { class: "muted", text: "\u2013" }) : el("td", { text: v.medianDays === 0 ? "the same day" : v.medianDays + (v.medianDays === 1 ? " day" : " days") });
        tbody.appendChild(el("tr", {}, [el("td", {}, [versionLink(v.app)]), el("td", { text: formatDay(v.firstSeen) }), el("td", { text: String(v.eligible) }), updated, wait]));
      });
      table.appendChild(tbody);
      adoptBody.appendChild(el("div", { class: "scroll" }, [table]));
    };
    grid.appendChild(el("section", { class: "gcard wide" }, [adoptTitle, adoptBody]));
    paintAdopt();
    var paintNewGames = paintPeriod;
    paintPeriod = function () { paintNewGames(); paintAdopt(); };

    // The devices grouped by brand (Meta, Pico, the others), the brand with the most answers first and the biggest device first inside it.
    var devices = el("div");
    var brandOf = { quest: "Meta", pico: "Pico", phone: "Phones", tablet: "Tablets", other: "Other" };
    var brands = {};
    data.devices.forEach(function (d) {
      var brand = brandOf[d.kind] || "Other";
      var group = brands[brand] || (brands[brand] = { brand: brand, answers: 0, items: [] });
      group.answers += d.answers;
      group.items.push(d);
    });
    Object.keys(brands).map(function (k) { return brands[k]; }).sort(function (x, y) { return y.answers - x.answers; }).forEach(function (group) {
      var section = el("div", { class: "dev-group" }, [el("small", { class: "dev-brand", text: group.brand })]);
      group.items.sort(function (x, y) { return y.answers - x.answers; }).forEach(function (d) {
        var total = d.works + d.offline_only + d.fails;
        var okShare = total ? Math.round((d.works * 100) / total) : 0;
        var parts = [["seg-works", d.works, "games work"], ["seg-offline_only", d.offline_only, "games work offline only"], ["seg-fails", d.fails, "games do not work"]];
        section.appendChild(el("div", { class: "dev-row" }, [deviceLink({ deviceName: d.name }, deviceShown(d.name)), stackBar(parts, total), el("small", { class: "muted" }, [el("b", { class: okShare >= 80 ? "up" : okShare >= 60 ? "" : "down", text: okShare + " % work" }), document.createTextNode(" \u00b7 " + plural(d.answers, "answer"))])]));
      });
      devices.appendChild(section);
    });
    grid.appendChild(el("section", { class: "gcard wide" }, [el("h2", { text: "Games by device: work, work offline only, do not work" }), data.devices.length ? devices : el("p", { class: "muted", text: "No answer yet." })]));
    panel.appendChild(grid);

    var changes = el("div");
    changesGroup(changes, "Changes this week between versions", data.changes);
    panel.appendChild(changes);
  }).catch(function (e) { toast(e.message, true); });
}

var playerAsked = 0;

/** Everything one player sent: the name given to them, their answers on every game, and their reports. */
function showPlayer(hash) {
  state.current = null;
  state.view = "player";
  state.playerId = hash;
  var mine = ++playerAsked;
  drawGames();
  var panel = document.getElementById("detail");
  panel.textContent = "";
  var heading = el("h2", {}, [document.createTextNode("Player "), el("span", { class: "pii", text: hash })]);
  panel.appendChild(heading);
  call("/console/api/player?env=" + state.env + "&voter=" + hash).then(function (data) {
    // Only the last request draws: a second click, or a switch of environment, must not add a second page.
    if (mine !== playerAsked || state.view !== "player") return;
    if (data.label) {
      heading.textContent = "";
      heading.appendChild(discordIcon(18));
      heading.appendChild(document.createTextNode(data.label));
      heading.appendChild(document.createTextNode(" "));
      heading.appendChild(el("small", { class: "muted pii", text: hash }));
    }
    var name = el("input", { type: "text", class: "field", maxlength: "40", value: data.label || "", placeholder: "Name of this player (a Discord name, for example)", "aria-label": "Name of this player" });
    var save = el("button", { type: "button", class: "btn fill", text: "Save the name", onclick: function () {
      var typed = name.value.trim();
      call("/console/api/player-label", { voter: hash, label: typed }).then(function () { toast(typed ? "Name saved" : "Name removed"); loadWaiting(); showPlayer(hash); }).catch(function (e) { toast(e.message, true); });
    } });
    panel.appendChild(el("div", { class: "player-edit" }, [name, save]));
    panel.appendChild(el("p", { class: "muted", text: "The name stays in the relay's database and in this console. The app and the site never see it." }));

    panel.appendChild(el("h2", { text: "Answers (" + data.votes.length + ")" }));
    panel.appendChild(data.votes.length ? answersTable(data.votes, "player") : el("p", { class: "muted", text: "No answer from this player." }));

    panel.appendChild(el("h2", { text: "Reports (" + data.reports.length + ")" }));
    panel.appendChild(data.reports.length ? reportsTable(data.reports, true, function () { showPlayer(hash); }, true) : el("p", { class: "muted", text: "No report from this player." }));
  }).catch(function (e) { toast(e.message, true); });
}

/** The players the developer can name, one row each: the name (a link to everything the player sent), the devices, the games answered and how they split. */
function showPlayers() {
  state.current = null;
  state.view = "players";
  drawGames();
  var panel = document.getElementById("detail");
  panel.textContent = "";
  panel.appendChild(el("h2", { text: "Players (" + (state.env === "prod" ? "production" : "test") + ")" }));
  panel.appendChild(el("p", { class: "muted", text: "The players with a name: the one you gave them, or the Discord name they typed. A name opens everything the player sent." }));
  var filter = el("input", { class: "field", type: "search", placeholder: "Filter by name", "aria-label": "Filter by name" });
  panel.appendChild(el("div", { class: "player-edit" }, [filter]));
  var host = el("div");
  panel.appendChild(host);
  call("/console/api/players?env=" + state.env).then(function (data) {
    if (state.view !== "players") return;
    var paint = function () {
      var wanted = filter.value.trim().toLowerCase();
      var shown = data.players.filter(function (p) { return !wanted || p.label.toLowerCase().indexOf(wanted) >= 0; });
      host.textContent = "";
      if (!shown.length) { host.appendChild(el("p", { class: "muted", text: data.players.length ? "No player matches." : "No player with a name yet." })); return; }
      var table = el("table", { class: "rank" }, [el("thead", {}, [el("tr", {}, ["Player", "Games", "Work / not", "Answers", "Reports"].map(function (h) { return el("th", { text: h }); }))])]);
      var body = el("tbody");
      shown.forEach(function (p) {
        var who = el("div", { class: "who" }, [playerLink(p.voter, p.label, true, true)]);
        if (p.devices && p.devices.length) who.appendChild(el("div", { class: "who-dev" }, p.devices.slice(0, 3).map(function (name) { return deviceLink({ deviceName: name }, deviceShown(name)); })));
        var parts = [["seg-works", p.works, "work"], ["seg-offline_only", p.offline_only, "work offline only"], ["seg-fails", p.fails, "do not work"]];
        body.appendChild(el("tr", {}, [el("td", {}, [who]), el("td", { text: String(p.games) }), el("td", { class: "split" }, [stackBar(parts, p.games)]), el("td", { text: String(p.answers) }), el("td", { text: String(p.reports) })]));
      });
      table.appendChild(body);
      host.appendChild(table);
      host.appendChild(el("p", { class: "muted", text: shown.length + (shown.length === 1 ? " player" : " players") }));
    };
    filter.addEventListener("input", paint);
    paint();
  }).catch(function (e) { toast(e.message, true); });
}

/** The cover of a game before its name in a list, or an empty place when it has none. */
function gameCover(g) {
  return g.cover ? el("img", { src: g.cover, alt: "", loading: "lazy" }) : el("span", { class: "ac-mark" });
}

/**
 * The list drawn under a search field (a native list cannot show a picture). A line is { value, mark }: [mark] makes the node drawn before the text, or is null.
 * [onChoose] gets the line clicked or taken with Enter. The arrows move, Escape closes. With [enterTakesFirst], Enter takes the first line when none is lit.
 */
function listMenu(onChoose, enterTakesFirst) {
  var node = el("div", { class: "ac-menu", hidden: "" });
  var lines = [];
  var buttons = [];
  var active = -1;
  function close() { node.hidden = true; active = -1; }
  /** Draws [next]; [empty] is said when there is no line, and without it the list stays closed. */
  function show(next, empty) {
    lines = next;
    active = -1;
    node.textContent = "";
    buttons = lines.map(function (line) {
      var button = el("button", { type: "button", class: "ac-item", tabindex: "-1", onmousedown: function (event) { event.preventDefault(); onChoose(line); } },
        [line.mark ? line.mark() : null, el("span", { class: "ac-text", text: line.value })]);
      node.appendChild(button);
      return button;
    });
    if (!lines.length && empty) node.appendChild(el("p", { class: "muted dev-none", text: empty }));
    node.hidden = !lines.length && !empty;
  }
  /** The keys of the field; [reopen] draws the list again when an arrow finds it closed. */
  function key(event, reopen) {
    if (event.key === "Escape") close();
    else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (node.hidden) reopen();
      if (!buttons.length) return;
      event.preventDefault();
      active = (active + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
      buttons.forEach(function (button, i) { button.classList.toggle("active", i === active); });
      buttons[active].scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter") {
      var at = active >= 0 ? active : enterTakesFirst && !node.hidden ? 0 : -1;
      if (at >= 0 && lines[at]) { event.preventDefault(); onChoose(lines[at]); }
    }
  }
  return { node: node, show: show, close: close, key: key };
}

/**
 * A search field that completes from [options], read when the list opens; typing filters them. What is typed stays a value: [onPick] gets what the field holds, at every change.
 */
function completer(placeholder, options, onPick) {
  var input = el("input", { type: "search", class: "field", placeholder: placeholder, "aria-label": placeholder, autocomplete: "off" });
  var menu = listMenu(function (line) { input.value = line.value; menu.close(); onPick(line.value); });
  function open() {
    var typed = input.value.trim().toLowerCase();
    menu.show(options().filter(function (o) { return !typed || o.value.toLowerCase().indexOf(typed) >= 0; }).slice(0, 60));
  }
  input.addEventListener("input", function () { onPick(input.value); open(); });
  input.addEventListener("focus", open);
  input.addEventListener("blur", menu.close);
  input.addEventListener("keydown", function (event) { menu.key(event, open); });
  return el("div", { class: "ac" }, [input, menu.node]);
}

/**
 * The reports by device model, as bars: one yellow bar per model, as high as the number of its reports still to handle, with "N of M" above it (N to handle, M in all). The model with the
 * most to handle comes first.
 */
function reportsByModel(rows, deviceOf) {
  var models = Object.create(null);
  rows.forEach(function (r) {
    var name = deviceOf(r) || "Unknown";
    var m = models[name] || (models[name] = { name: name, total: 0, waiting: 0 });
    m.total++;
    if (!r.handled) m.waiting++;
  });
  var list = Object.keys(models).map(function (k) { return models[k]; }).sort(function (a, b) { return b.waiting - a.waiting || b.total - a.total || a.name.localeCompare(b.name); });
  if (!list.length) return el("div");
  var box = el("div", { class: "panel rep-card" });
  var tallest = Math.max.apply(null, list.map(function (m) { return m.waiting; })) || 1;
  var room = 90;
  // The policy of the page refuses a style attribute written as text: the height goes through the style object.
  var sized = function (node, height) { node.style.height = height + "px"; return node; };
  // One bar by model: what is still to handle, written "10 of 27" (of all its reports).
  var chart = el("div", { class: "rep-chart", role: "img", "aria-label": L("Reports still to handle by device model", "Rapports à traiter par modèle d'appareil") });
  list.forEach(function (m) {
    var high = m.waiting ? Math.max(4, Math.round(m.waiting / tallest * room)) : 0;
    chart.appendChild(el("div", { class: "rep-col", title: m.name + ": " + m.waiting + L(" of ", " sur ") + m.total + L(" reports to handle", " rapports à traiter") }, [
      el("div", { class: "rep-nums" }, [el("span", { class: "todo-n", text: String(m.waiting) }), document.createTextNode(L(" of ", " sur ") + m.total)]),
      sized(el("div", { class: "rep-bar wait" }), high),
      el("div", { class: "rep-name", text: m.name }),
    ]));
  });
  box.appendChild(chart);
  return box;
}

/**
 * The page of all the reports and libraries. Every one is loaded (200 at a time), then filtered here: by game, by player and by device (each a field that completes from the values that
 * have a report, nothing else), and by age. A column of check boxes picks lines, and the bar above the table downloads or deletes what is picked.
 */
function showLatestReports() {
  state.current = null;
  state.view = "reports";
  var mine = ++reportsAsked;
  drawGames();
  var panel = document.getElementById("detail");
  panel.textContent = "";
  panel.appendChild(el("h2", { text: "Reports (" + (state.env === "prod" ? "production" : "test") + ")" }));
  var all = [];
  var filter = { game: "", player: "", device: "", age: "", kind: "" };
  var selected = {};
  var keyOf = function (r) { return r.kind + ":" + r.id; };
  var gameOf = function (r) {
    var g = allGames().filter(function (x) { return x.appid === r.appId; })[0];
    if (!g) { g = { appid: r.appId, name: "App " + r.appId, vr: false, installable: true, extra: true }; state.extra[r.appId] = g; resolveName(g); }
    return g;
  };
  var playerOf = function (r) { return r.label || r.voter; };
  var deviceOf = function (r) { return r.deviceName || r.model || r.codename || r.device; };
  var has = function (text, typed) { return !typed || String(text || "").toLowerCase().indexOf(typed.toLowerCase()) >= 0; };
  var visible = function () {
    var cutoff = filter.age ? new Date(Date.now() - Number(filter.age) * 86400000).toISOString().slice(0, 10) : "";
    return all.filter(function (r) {
      return has(gameOf(r).name, filter.game) && has(playerOf(r) + " " + r.voter, filter.player)
        && has([r.deviceName, r.model, r.codename, r.device].join(" "), filter.device) && (!cutoff || r.updated < cutoff) && (!filter.kind || r.kind === filter.kind);
    });
  };
  var picked = function () { return all.filter(function (r) { return selected[keyOf(r)]; }); };

  // Each field completes from what has a report: the games with their cover, the players with a Discord name first (with the mark of Discord), the devices.
  var pick = function (name) { return function (value) { filter[name] = value.trim(); selected = {}; drawTable(); }; };
  var gameOptions = function () {
    var seen = {};
    var games = [];
    all.forEach(function (r) { var g = gameOf(r); if (!seen[g.appid]) { seen[g.appid] = true; games.push(g); } });
    return games.sort(function (x, y) { return x.name.localeCompare(y.name); }).map(function (g) {
      return { value: g.name, mark: function () { return gameCover(g); } };
    });
  };
  var playerOptions = function () {
    var named = {};
    var plain = {};
    all.forEach(function (r) { if (r.label) named[r.label] = true; else plain[r.voter] = true; });
    var sorted = function (set) { return Object.keys(set).sort(function (x, y) { return x.localeCompare(y); }); };
    return sorted(named).map(function (name) { return { value: name, mark: function () { return el("span", { class: "ac-mark" }, [discordIcon(16)]); } }; })
      .concat(sorted(plain).map(function (hash) { return { value: hash, mark: null }; }));
  };
  var deviceOptions = function () {
    var seen = {};
    all.forEach(function (r) { var name = deviceOf(r); if (name) seen[name] = true; });
    return Object.keys(seen).sort(function (x, y) { return x.localeCompare(y); }).map(function (name) { return { value: name, mark: null }; });
  };
  var age = el("select", { class: "field", "aria-label": "Age", onchange: function (event) { filter.age = event.target.value; selected = {}; drawTable(); } }, [
    el("option", { value: "", text: "Any age" }), el("option", { value: "7", text: "Older than 1 week" }),
    el("option", { value: "14", text: "Older than 2 weeks" }), el("option", { value: "30", text: "Older than 1 month" }),
  ]);
  var kind = el("select", { class: "field", "aria-label": "Type", onchange: function (event) { filter.kind = event.target.value; selected = {}; drawTable(); } }, [
    el("option", { value: "", text: "All types" }), el("option", { value: "report", text: "Reports only" }), el("option", { value: "libraries", text: "Libraries only" }),
  ]);
  var count = el("span", { class: "count" });
  var filters = el("div", { class: "filters" }, [
    completer("Search a game", gameOptions, pick("game")), completer("Search a player", playerOptions, pick("player")), completer("Search a device", deviceOptions, pick("device")),
    kind, age, count,
  ]);
  var selbar = el("div", { class: "selbar" });
  var holder = el("div");
  var chartHolder = el("div");
  panel.appendChild(chartHolder);
  panel.appendChild(filters);
  panel.appendChild(selbar);
  panel.appendChild(holder);

  var downloadPicked = function () {
    // One download after the other: a browser asks once to allow several, and refuses a burst.
    picked().forEach(function (r, i) {
      setTimeout(function () {
        var link = el("a", { href: "/console/api/report?env=" + state.env + "&kind=" + r.kind + "&id=" + r.id, download: "gameport-" + (r.kind === "libraries" ? "libraries" : "report") + "-" + r.appId + "-" + r.id + ".zip" });
        document.body.appendChild(link);
        link.click();
        link.remove();
      }, i * 400);
    });
    // The relay handles each report it gives: the list is drawn again once the last one is taken.
    setTimeout(function () { selected = {}; loadWaiting(); fetchAll(); }, picked().length * 400 + 1500);
  };
  var removePicked = function () {
    var rows = picked();
    if (!rows.length || !confirmRemoval("Delete " + rows.length + " selected report(s) and libraries?")) return;
    rows.reduce(function (chain, r) { return chain.then(function () { return call("/console/api/report-remove", { id: r.id, kind: r.kind }); }); }, Promise.resolve())
      .then(function () { toast("Deleted " + rows.length); })
      .catch(function (e) { toast(e.message, true); })
      .then(function () { selected = {}; loadWaiting(); fetchAll(); });
  };
  var markPicked = function (handled) {
    var rows = picked().filter(function (r) { return handled ? !r.handled : !!r.handled; });
    if (!rows.length) { toast(handled ? "Already handled" : "Nothing to reopen"); return; }
    rows.reduce(function (chain, r) { return chain.then(function () { return call("/console/api/report-handled", { id: r.id, kind: r.kind, handled: handled }); }); }, Promise.resolve())
      .then(function () { toast(handled ? "Marked handled" : "Back to waiting"); })
      .catch(function (e) { toast(e.message, true); })
      .then(function () { loadWaiting(); fetchAll(); });
  };
  var drawBar = function () {
    var n = picked().length;
    selbar.textContent = "";
    selbar.appendChild(el("span", { class: "count", text: n + " selected" }));
    var buttons = [
      iconButton(ICON_DOWNLOAD, "Download selection", "fill", downloadPicked),
      iconButton(ICON_HANDLED, "Mark selection handled", "", function () { markPicked(true); }),
      iconButton(ICON_REOPEN, "Reopen selection", "", function () { markPicked(false); }),
      iconButton(ICON_TRASH, "Delete selection", "danger", removePicked),
    ];
    buttons.forEach(function (button) { button.disabled = !n; selbar.appendChild(button); });
  };
  var drawTable = function () {
    var rows = visible();
    count.textContent = "Showing " + rows.length + " of " + all.length;
    chartHolder.textContent = "";
    chartHolder.appendChild(reportsByModel(rows, deviceOf));
    holder.textContent = "";
    var selection = {
      keys: selected,
      toggle: function (key, on) { if (on) selected[key] = true; else delete selected[key]; drawBar(); },
      toggleAll: function (on) {
        rows.forEach(function (r) { if (on) selected[keyOf(r)] = true; else delete selected[keyOf(r)]; });
        Array.prototype.forEach.call(holder.querySelectorAll("input.row-check"), function (box) { box.checked = on; });
        drawBar();
      },
    };
    holder.appendChild(rows.length ? reportsTable(rows, true, fetchAll, false, selection) : el("p", { class: "muted", text: "No report." }));
    drawBar();
  };
  var fetchAll = function () {
    var list = [];
    var next = function (offset) {
      return call("/console/api/reports?env=" + state.env + "&limit=200&offset=" + offset).then(function (data) {
        list = list.concat(data.reports);
        return data.hasMore && data.reports.length ? next(list.length) : null;
      });
    };
    return next(0).then(function () {
      // Only the last request draws: a switch of environment, or a second click, must not add a second table.
      if (mine !== reportsAsked || state.view !== "reports") return;
      all = list;
      drawTable();
    }).catch(function (e) { toast(e.message, true); });
  };
  drawBar();
  fetchAll();
}

/** Writes the price of an app after the text of a button: free, or what it costs and, on sale, the discount. */
function addPrice(link, appId, game, skipFree) {
  call("/console/api/price?id=" + appId).then(function (p) {
    if (state.current !== game) return;
    var text = p.free ? (skipFree ? "" : "Free") : p.price ? (p.discount ? "-" + p.discount + "% " : "") + p.price : "";
    if (text) link.appendChild(document.createTextNode(" · " + text));
  }).catch(function () {});
}

/** The Steam logo, drawn as an element: no image to load, so nothing for the page's policy to refuse. */
function steamLogo() {
  var ns = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("aria-hidden", "true");
  var path = document.createElementNS(ns, "path");
  path.setAttribute("fill", "currentColor");
  path.setAttribute("d", "M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.605 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.5 1.009 2.455-.397.957-1.497 1.41-2.454 1.012H7.54zm11.415-9.303c0-1.662-1.353-3.015-3.015-3.015-1.665 0-3.015 1.353-3.015 3.015 0 1.665 1.35 3.015 3.015 3.015 1.663 0 3.015-1.35 3.015-3.015zm-5.273-.005c0-1.252 1.013-2.266 2.265-2.266 1.249 0 2.266 1.014 2.266 2.266 0 1.251-1.017 2.265-2.266 2.265-1.253 0-2.265-1.014-2.265-2.265z");
  svg.appendChild(path);
  return svg;
}

/** The SteamDB page of an app, as a pill with a small database icon. */
function steamdbLink(appId, title) {
  var ns = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  var top = document.createElementNS(ns, "ellipse");
  top.setAttribute("cx", "12"); top.setAttribute("cy", "6"); top.setAttribute("rx", "7"); top.setAttribute("ry", "3");
  var middle = document.createElementNS(ns, "path");
  middle.setAttribute("d", "M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6");
  var bottom = document.createElementNS(ns, "path");
  bottom.setAttribute("d", "M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6");
  svg.appendChild(top); svg.appendChild(middle); svg.appendChild(bottom);
  var link = el("a", { class: "pill", href: "https://steamdb.info/app/" + appId + "/", target: "_blank", rel: "noopener", title: title });
  link.appendChild(svg);
  link.appendChild(document.createTextNode("SteamDB"));
  return link;
}

function drawDetail() {
  var g = state.current;
  var panel = document.getElementById("detail");
  panel.textContent = "";
  var hero = el("div", { class: "hero" }, [el("div", {}, [
    el("h2", { text: g.name }),
    el("div", { class: "meta", text: (g.extra ? "Not in the catalog" + (g.type ? " · " + g.type : "") : (g.vr ? "VR" : "Flat")) + " · App " + g.appid + (g.installable || g.extra ? "" : " · not published yet") + (g.why ? " · name unknown: " + g.why : "") }),
  ])]);
  // On the image: the button of the list "My games", and the history of the price (in euros, for the developer).
  hero.appendChild(mineButton(g.appid));
  drawPrice(hero, g.appid, g);
  // The demos of this game (apps of the catalog whose parent it is), or the game a demo belongs to: a link opens each in the console, another goes to Steam.
  var demos = state.games.filter(function (d) { return d.parent === g.appid && d.type === "demo"; });
  var parentGame = g.parent ? state.games.filter(function (d) { return d.appid === g.parent; })[0] : null;
  var links = el("div", { class: "related" });
  var steamLink = el("a", { class: "pill", href: "https://store.steampowered.com/app/" + g.appid, target: "_blank", rel: "noopener" });
  steamLink.appendChild(steamLogo());
  steamLink.appendChild(document.createTextNode("Steam"));
  links.appendChild(steamLink);
  // The price, as the store shows it, inside the button: free, or what it costs and, on sale, the discount. "Free" says nothing of a demo or a playtest.
  addPrice(steamLink, g.appid, g, g.type === "demo" || g.type === "playtest");
  links.appendChild(steamdbLink(g.appid, "SteamDB: " + g.name));
  {
    demos.forEach(function (d) {
      links.appendChild(el("a", { class: "pill", href: "/console/" + state.env + "/" + d.appid, text: "Demo: " + d.name }));
      links.appendChild(el("a", { class: "pill", href: "https://store.steampowered.com/app/" + d.appid, target: "_blank", rel: "noopener", text: "Steam" }));
    });
    if (g.parent) {
      // The full game of a demo or a playtest, on Steam, with its price.
      var parentLink = el("a", { class: "pill", href: "https://store.steampowered.com/app/" + g.parent, target: "_blank", rel: "noopener", title: parentGame ? parentGame.name : "App " + g.parent });
      parentLink.appendChild(steamLogo());
      parentLink.appendChild(document.createTextNode("View game"));
      links.appendChild(parentLink);
      addPrice(parentLink, g.parent, g, false);
      links.appendChild(steamdbLink(g.parent, "SteamDB: the full game"));
    }
  }
  hero.querySelector("div").appendChild(links);
  // Set through the style object: a style attribute would be refused by the page's policy.
  if (g.banner || g.header) hero.style.backgroundImage = "url('" + (g.banner || g.header) + "')";
  panel.appendChild(hero);

  // One card per kind of device: the three answers, and under them what the players ticked as going wrong (the votes that still are a problem).
  var overview = el("div", { class: "overview" });
  var counted = state.votes.map(function (v) { return Object.assign({}, v, { verdict: v.fixed ? "works" : v.verdict }); });
  DEVICES.forEach(function (d) {
    var own = counted.filter(function (v) { return v.device === d; });
    if (!own.length) return;
    var number = function (verdict) { return own.filter(function (v) { return v.verdict === verdict; }).length; };
    var counts = el("div", { class: "counts" });
    [["works", "Works"], ["offline_only", "Offline only"], ["fails", "Does not work"]].forEach(function (pair) {
      var n = number(pair[0]);
      counts.appendChild(el("span", { class: "count" + (n ? "" : " zero") }, [el("span", { class: "dot d-" + pair[0] }), document.createTextNode(pair[1] + " " + n)]));
    });
    var card = el("div", { class: "dev-card" }, [el("h3", { text: d }), counts]);
    var tally = {};
    state.votes.filter(function (v) { return !v.fixed && v.device === d; }).forEach(function (v) {
      (v.issues || "").split(",").filter(Boolean).forEach(function (code) { tally[code] = (tally[code] || 0) + 1; });
    });
    var codes = Object.keys(tally).sort(function (a, b) { return tally[b] - tally[a]; });
    if (codes.length) {
      card.appendChild(el("div", { class: "issues-label", text: "Problems reported" }));
      card.appendChild(issuePills(codes.map(function (c) { return [c, tally[c]]; })));
    }
    overview.appendChild(card);
  });
  if (!overview.childNodes.length) overview.appendChild(el("span", { class: "chip", text: "No vote counted" }));
  panel.appendChild(overview);
  panel.appendChild(el("div", { id: "controllers-card" }));
  drawControllers();
  panel.appendChild(launchCard(state.launches));

  panel.appendChild(el("div", { id: "incompat" }));
  drawIncompatible();
  panel.appendChild(el("div", { id: "game-notices" }));
  drawGameNotices();
  panel.appendChild(el("div", { id: "game-defaults" }));
  drawGameDefaults();

  var device = select(DEVICES, "quest");
  // The precise device, by the kind picked: the headsets of that brand for a Quest or a Pico, a search in the list of devices for the others (the same choices as when a vote is changed).
  var addModel = "";
  var addFound = {};
  var addModelBox = el("span", { class: "model-box" });
  var drawAddModel = function () {
    addModelBox.textContent = "";
    var kind = device.value;
    if (kind === "quest" || kind === "pico") {
      var labels = { "": "Not specified" };
      (state.deviceChoices || []).filter(function (c) { return c.kind === kind; }).forEach(function (c) { labels[c.model] = c.label; });
      var menu = select(Object.keys(labels), addModel, labels);
      menu.addEventListener("change", function () { addModel = menu.value; });
      addModelBox.appendChild(menu);
    } else {
      var list = el("datalist", { id: "add-models" });
      var typed = el("input", { type: "text", list: "add-models", placeholder: "Search a model" });
      typed.addEventListener("input", function () {
        var text = typed.value.trim();
        if (text === "") { addModel = ""; return; }
        if (addFound[text]) { addModel = addFound[text]; return; }
        if (text.length < 2) return;
        call("/console/api/models?q=" + encodeURIComponent(text)).then(function (data) {
          list.textContent = "";
          addFound = {};
          data.models.forEach(function (m) { var name = m.label + " (" + m.model + ")"; addFound[name] = m.model; list.appendChild(el("option", { value: name })); });
        }).catch(function () {});
      });
      addModelBox.appendChild(typed);
      addModelBox.appendChild(list);
    }
  };
  device.addEventListener("change", function () { addModel = ""; drawAddModel(); });
  drawAddModel();
  var verdict = select(Object.keys(VERDICTS), "works", VERDICTS);
  var offline = el("input", { type: "checkbox", id: "add-offline" });
  var offlineLabel = el("label", { class: "muted" }, [offline, document.createTextNode(" tried offline")]);
  var version = el("input", { type: "text", class: "field wide", "aria-label": "GamePort version", placeholder: "GamePort version (empty: the newest release)", maxlength: "32" });
  // Filled in with the newest release, so a vote added by hand comes from it unless another is typed.
  loadNewestRelease().then(function (newest) { if (newest && !version.value) version.value = newest; }).catch(function () {});
  // What went wrong, to tick (several) for a vote that says something did: a dropdown with a box for each.
  var pressed = {};
  var multiSummary = el("summary", { text: "Problems: none" });
  var multiMenu = el("div", { class: "multi-menu" });
  Object.keys(ISSUE_LABELS).forEach(function (code) {
    var box = el("input", { type: "checkbox" });
    box.addEventListener("change", function () {
      pressed[code] = box.checked;
      var names = Object.keys(ISSUE_LABELS).filter(function (c) { return pressed[c]; }).map(function (c) { return ISSUE_LABELS[c]; });
      multiSummary.textContent = names.length ? "Problems: " + names.length + " (" + names.join(", ") + ")" : "Problems: none";
    });
    multiMenu.appendChild(el("label", {}, [box, document.createTextNode(ISSUE_LABELS[code])]));
  });
  var ticks = el("details", { class: "multi" }, [multiSummary, multiMenu]);
  var showTicks = function () { ticks.hidden = verdict.value === "works"; };
  verdict.addEventListener("change", showTicks);
  showTicks();
  var add = el("button", { type: "button", class: "btn fill", text: "Add a vote", onclick: function () {
    var message = { appId: g.appid, device: device.value, verdict: verdict.value, offline: offline.checked };
    var typed = version.value.trim();
    if (typed && !/^[0-9A-Za-z._-]{1,32}$/.test(typed)) { toast("The version: letters, digits, dots, dashes only", true); return; }
    if (typed) message.app = typed;
    if (addModel) message.model = addModel;
    var ticked = Object.keys(ISSUE_LABELS).filter(function (code) { return pressed[code]; });
    if (verdict.value !== "works" && ticked.length) message.issues = ticked;
    if (!confirmWrite("Add a vote: " + g.name + ", " + device.value + (addModel ? " (" + addModel + ")" : "") + ", " + VERDICTS[verdict.value] + ".")) return;
    call("/console/api/add", message).then(function () { toast("Vote added"); loadVotes(); loadCounts().then(drawGames); }).catch(function (e) { toast(e.message, true); });
  } });
  // Folded: it is a testing tool, and an open form invites a vote nobody meant to add.
  panel.appendChild(el("details", { class: "incompat" }, [
    el("summary", { text: "New vote (to try the console)" }),
    el("div", { class: "add" }, [device, addModelBox, verdict, ticks, version, offlineLabel, add]),
  ]));

  var reports = el("div");
  call("/console/api/reports?env=" + state.env + "&appId=" + g.appid + "&limit=200").then(function (data) {
    if (!data.reports.length) return;
    reports.appendChild(el("h2", { text: "Reports of this game" }));
    reports.appendChild(reportsTable(data.reports, false, drawDetail));
  }).catch(function () {});
  var shown = state.votes.filter(function (v) { return state.device === "all" || v.device === state.device; });
  if (!shown.length) { panel.appendChild(el("p", { class: "muted", text: state.votes.length ? "No vote for this game on this device." : "No vote for this game." })); panel.appendChild(reports); return; }
  panel.appendChild(synthLine());
  var list = el("div", { class: "votes" });
  shown.forEach(function (v) { list.appendChild(row(v)); });
  panel.appendChild(list);
  panel.appendChild(el("div", { class: "gap" }, [reports]));
}

var ISSUE_LABELS = { no_image: "Nothing shows", flat_window: "Flat window instead of VR", closes: "Closes by itself", stuck_loading: "Stuck on loading", no_controls: "Controls missing or wrong", controls_nothing: "Controls: nothing responds", controls_button: "Controls: a button does not work", controls_hands: "Controls: hands badly placed", no_sound: "No sound", no_online: "Cannot play online", slow: "Slow or stuttering", no_passthrough: "No passthrough", visual: "Wrong colors or broken image", other: "Something else" };

/** What the device calls itself under the kind of device: its name when the list knows it, with the model, or the raw model and codename. Nothing for a vote that has none. */
function modelLine(v) {
  if (!v.model && !v.codename) return document.createTextNode("");
  var raw = [v.model, v.codename].filter(Boolean).join(" / ");
  var box = el("div", { class: "dev", title: raw });
  if (v.deviceName) box.appendChild(el("div", { class: "dev-name" }, [deviceLink(v, v.deviceName)]));
  // With a name, the model is enough (the codename is in the tooltip); without one, everything the device said, one code per line.
  (v.deviceName ? [v.model || v.codename] : [v.model, v.codename].filter(Boolean)).forEach(function (code) { box.appendChild(el("div", { class: "dev-code", text: code })); });
  return box;
}

/** A day written YYYY-MM-DD, shown the way the browser of whoever reads the console writes dates. Anything else is shown as it is. */
function formatDay(day) {
  // A report keeps the minute it arrived (UTC): it is written in the hour of France, whatever the time zone of the reader.
  var stamp = /^(\\d{4}-\\d{2}-\\d{2})T(\\d{2}:\\d{2}):\\d{2}Z$/.exec(day || "");
  if (stamp) return new Date(stamp[1] + "T" + stamp[2] + ":00Z").toLocaleString(LANG === "fr" ? "fr-FR" : "en-GB", { timeZone: "Europe/Paris", year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  var m = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(day || "");
  if (!m) return day || "";
  var date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return date.toLocaleDateString(LANG === "fr" ? "fr-FR" : "en-GB", { year: "numeric", month: "short", day: "numeric" });
}

/** When a vote arrived: the day and the hour (the relay keeps no finer time than the hour, UTC) in the time of whoever reads the console; the day alone for a vote from before it kept the hour. */
function whenText(v) {
  var at = v.votedAt ? new Date(v.votedAt) : null;
  if (at && !isNaN(at.getTime())) return at.toLocaleString(undefined, { timeZone: "Europe/Paris", year: "numeric", month: "short", day: "numeric", hour: "2-digit" });
  return v.updated ? formatDay(v.updated) : "";
}

/** The problems as small red pills, each with its count when there is one. [counts] is a list of [code, count] or of codes. */
function issuePills(items) {
  var list = el("div", { class: "issue-list" });
  items.forEach(function (item) {
    var code = Array.isArray(item) ? item[0] : item;
    var pill = el("span", { class: "issue" }, [document.createTextNode(ISSUE_LABELS[code] || code)]);
    if (Array.isArray(item)) pill.appendChild(el("b", { text: String(item[1]) }));
    list.appendChild(pill);
  });
  return list;
}

function row(v) {
  var g = state.current;
  var device = select(DEVICES, v.device);
  // A vote marked fixed counts, and shows, as "works".
  var answer = v.fixed ? "works" : v.verdict;
  var verdict = select(Object.keys(VERDICTS), answer, VERDICTS);
  var offline = el("input", { type: "checkbox" });
  offline.checked = v.offline;
  // The precise device, by the kind picked: the headsets of that brand for a Quest or a Pico, a search in the list of devices for the others.
  var picked = v.model || "";
  var modelBox = el("span", { class: "model-box" });
  var found = {};
  var refresh = function () { verdict.className = "ans-" + verdict.value; save.hidden = !dirty(); };
  var drawModel = function () {
    modelBox.textContent = "";
    var kind = device.value;
    var headsets = (state.deviceChoices || []).filter(function (c) { return c.kind === kind; });
    if (kind === "quest" || kind === "pico") {
      var labels = { "": "Not specified" };
      headsets.forEach(function (c) { labels[c.model] = c.label; });
      // A model the player's app sent that is not in the list stays as it is, so saving another change never wipes it.
      if (picked && !(picked in labels)) labels[picked] = v.deviceName || picked;
      var menu = select(Object.keys(labels), picked, labels);
      menu.addEventListener("change", function () { picked = menu.value; refresh(); });
      modelBox.appendChild(menu);
    } else {
      var list = el("datalist", { id: "models-" + v.voter });
      var typed = el("input", { type: "text", list: "models-" + v.voter, placeholder: "Search a model", value: picked ? (v.deviceName || picked) : "" });
      typed.addEventListener("input", function () {
        var text = typed.value.trim();
        if (text === "") { picked = ""; refresh(); return; }
        if (found[text]) { picked = found[text]; refresh(); return; }
        if (text.length < 2) return;
        call("/console/api/models?q=" + encodeURIComponent(text)).then(function (data) {
          list.textContent = "";
          found = {};
          data.models.forEach(function (m) { var name = m.label + " (" + m.model + ")"; found[name] = m.model; list.appendChild(el("option", { value: name })); });
        }).catch(function () {});
      });
      modelBox.appendChild(typed);
      modelBox.appendChild(list);
    }
  };
  var dirty = function () { return device.value !== v.device || verdict.value !== answer || offline.checked !== v.offline || picked !== (v.model || ""); };
  var save = el("button", { type: "button", class: "btn", text: "Save", onclick: function () {
    if (!confirmWrite("Change a vote of " + g.name + ": " + v.device + ", " + VERDICTS[answer] + " becomes " + device.value + ", " + VERDICTS[verdict.value] + "." + (verdict.value === "works" && answer !== "works" ? " The problems ticked by the player are removed." : ""))) return;
    var message = { appId: g.appid, voter: v.voter, device: device.value, verdict: verdict.value, offline: offline.checked };
    if (picked !== (v.model || "")) message.model = picked === "" ? null : picked;
    call("/console/api/change", message)
      .then(function () { toast("Saved"); loadVotes(); loadCounts().then(drawGames); }).catch(function (e) { toast(e.message, true); });
  } });
  // The answer shows its colour, and Save only appears once something is changed.
  verdict.className = "ans-" + verdict.value;
  save.hidden = true;
  [verdict, offline].forEach(function (n) { n.addEventListener("change", refresh); });
  // Another kind of device offers other models: the one picked goes when it does not belong to it.
  device.addEventListener("change", function () { picked = (v.model && device.value === v.device) ? v.model : ""; drawModel(); refresh(); });
  drawModel();

  var fixedBtn = el("button", { type: "button", class: "btn", text: v.fixed ? "Not fixed" : "Mark fixed", onclick: function () {
    if (v.fixed) {
      if (!confirmWrite("Count this vote as it was, not fixed: " + g.name + ", " + v.device + ", " + VERDICTS[v.verdict] + ".")) return;
      call("/console/api/change", { appId: g.appid, voter: v.voter, fixed: false }).then(function () { toast("Back to the answer given"); loadVotes(); loadCounts().then(drawGames); }).catch(function (e) { toast(e.message, true); });
      return;
    }
    var where = window.prompt("Fixed in which version? (optional, for example 0.9.0)", "");
    if (where === null) return;
    where = where.trim();
    if (where && !/^[0-9A-Za-z._ -]{1,32}$/.test(where)) { toast("Letters, digits, dots, dashes and spaces only", true); return; }
    if (!confirmWrite("Mark as fixed, counted as works: " + g.name + ", " + v.device + ", " + VERDICTS[v.verdict] + ".")) return;
    var message = { appId: g.appid, voter: v.voter, fixed: true };
    if (where) message.fixedIn = where;
    call("/console/api/change", message).then(function () { toast("Marked fixed"); loadVotes(); loadCounts().then(drawGames); }).catch(function (e) { toast(e.message, true); });
  } });
  var del = el("button", { type: "button", class: "btn danger", text: "Delete", onclick: function () {
    if (!window.confirm((state.env === "prod" ? "PRODUCTION\\n\\n" : "") + "Delete this vote?\\n" + g.name + ", " + v.device + ", " + VERDICTS[v.verdict] + ", " + v.updated)) return;
    call("/console/api/remove", { appId: g.appid, voter: v.voter }).then(function () { toast("Deleted"); loadVotes(); loadCounts().then(drawGames); }).catch(function (e) { toast(e.message, true); });
  } });

  // The rare, destructive action goes behind a menu: "Mark fixed" is the one that is used.
  var more = el("details", { class: "more" }, [el("summary", { text: "\u2026", title: "More" }), el("div", { class: "more-menu" }, [del])]);
  var codes = (v.issues || "").split(",").filter(Boolean);
  var state2 = v.fixed ? "Fixed " + formatDay(v.fixed) + (v.fixedIn ? " in " + v.fixedIn : "") + ", was " + VERDICTS[v.verdict] : "";

  // Changing a vote is rare too: its fields stay folded until "Edit" is pressed.
  var editor = el("div", { class: "vote-edit", hidden: "hidden" }, [
    el("label", {}, [document.createTextNode("Device "), device]), el("label", {}, [document.createTextNode("Model "), modelBox]), el("label", {}, [document.createTextNode("Answer "), verdict]),
    el("label", { class: "check" }, [offline, document.createTextNode(" Worked offline")]), save,
  ]);
  var edit = el("button", { type: "button", class: "btn", text: "Edit", onclick: function () { editor.hidden = !editor.hidden; } });

  // The title is what the device is: its name when the list knows it, the kind of device otherwise, the model and the codename in its tooltip.
  var title = v.deviceName || (v.model ? v.model : v.device);
  // What the title already says is not repeated: with a name, neither the kind of device nor the model; with a raw model as the title, the kind of device only.
  var details = [v.deviceName || title === v.device ? null : v.device, whenText(v) || null, v.game ? "game " + v.game : null, v.voter, v.offline ? "worked offline" : null, state2 || null].filter(Boolean);
  return el("div", { class: "vote v-" + answer, title: VERDICTS[answer] }, [
    el("div", { class: "vote-main" }, [
      el("div", { class: "vote-title" }, [deviceLink(v, title, deviceTip(v), true), v.trail
        // The answers one after the other next to the device (✗ 0.9.1 → ✓ 0.9.4-alpha.13), where the version of the vote alone is when it answered once.
        ? el("span", { class: "ver", title: "Every answer of this player for the game, oldest first" }, [document.createTextNode("- "), transitionMarks(v.trail)])
        : el("span", { class: "ver", title: "Version of GamePort that sent this vote: opens every answer of this version" }, [document.createTextNode("- "), versionLink(v.app)])]),
      codes.length ? issuePills(codes) : document.createTextNode(""),
      v.reportState ? el("div", { class: "report-state" }, [reportPill(v.reportState)]) : document.createTextNode(""),
      v.launch ? el("div", { class: "report-state" }, [launchPill(v.launch)]) : document.createTextNode(""),
      (v.perfSeconds || v.run) ? el("div", { class: "report-state" }, [perfPill(v)]) : document.createTextNode(""),
      trailLine(v),
      el("div", { class: "vote-meta" }, details.map(function (piece, i) {
        var part = piece === v.voter ? el("span", {}, [playerLink(v.voter, v.label), document.createTextNode(v.app === "admin" ? " (admin)" : "")]) : document.createTextNode(piece);
        return i ? el("span", {}, [document.createTextNode(" \u00b7 "), part]) : part;
      })),
    ]),
    el("div", { class: "actions" }, [fixedBtn, edit, more]),
    editor,
  ]);
}

/** The answers of a player for the game, oldest first, as marks and versions of GamePort (✗ 0.8.2 → ✓ 0.9.0 → ✓ 0.9.3); opened, each one with its day. */
var MARKS = { works: "✓", offline_only: "≈", fails: "✗" };
/**
 * The component of a transition: the marks of the answers in their colours (green for works, orange for offline only, red for does not work), each followed by the version of GamePort,
 * joined by arrows (✗ 0.9.1 → ✓ 0.9.4-alpha.13). [steps] are objects with a verdict and an app, oldest first; one step is just the answer and its version. The colour comes from a class:
 * the page's policy allows no style attribute. Used wherever an answer or a change of answer is shown.
 */
function transitionMarks(steps) {
  var box = el("span", { class: "marks" });
  // The answers in a row of one release are one step, with the last of them: test builds count with the release that follows them, and the underlined version lists them.
  var groups = [];
  steps.forEach(function (t) {
    var release = releaseOf(t.app);
    var last = groups[groups.length - 1];
    if (last && last.release === release) last.steps.push(t);
    else groups.push({ release: release, steps: [t] });
  });
  groups.forEach(function (g, i) {
    var t = g.steps[g.steps.length - 1];
    if (i) box.appendChild(document.createTextNode(" \u2192 "));
    box.appendChild(el("span", { class: "mk mk-" + t.verdict, text: MARKS[t.verdict] || "?" }));
    box.appendChild(document.createTextNode(" "));
    box.appendChild(testedLabel(g));
  });
  return box;
}

/** The release of a step of a trail, underlined when test builds are counted in it: its tooltip is the trail of those builds, and of the release itself when it was answered on. */
function testedLabel(group) {
  if (group.steps.every(function (t) { return t.app === group.release; })) return el("span", { text: group.release });
  return testedVersion(group.release, function () {
    return group.steps.map(function (t) { return [markedVersion(t.verdict, t.app === group.release ? group.release : t.app.slice(group.release.length + 1))]; });
  });
}

/**
 * The list of the answers of a player for a game, each one with its day and what was ticked, to open. With [withMarks] the closed line is the transition itself (in a table, where
 * it has no place of its own); without, it only says "History", the transition being next to the name of the device. Nothing for an answer given once.
 */
function trailLine(v, withMarks) {
  if (!v.trail) return document.createTextNode("");
  var box = el("details", { class: "trail" });
  box.appendChild(el("summary", { title: "Every answer of this player for the game" }, [withMarks ? transitionMarks(v.trail) : document.createTextNode("History")]));
  v.trail.forEach(function (t) {
    var ticked = t.issues ? " · " + t.issues.split(",").map(function (c) { return ISSUE_LABELS[c] || c; }).join(", ") : "";
    // Only the mark and the answer are in the colour of the answer; the day, the version and what was ticked keep the colour of the text.
    box.appendChild(el("div", { class: "trail-line" }, [
      document.createTextNode(whenText(t) + " · "),
      el("span", { class: "mk mk-" + t.verdict, text: (MARKS[t.verdict] || "?") + " " + VERDICTS[t.verdict] }),
      document.createTextNode(" · GamePort " + t.app + (t.game ? " · build " + t.game : "") + ticked),
    ]));
  });
  return box;
}

/** What the history says of the game: how many players went from not working to working, and the turns of the kinds of device in view. */
function synthLine() {
  var s = state.synth;
  if (!s) return document.createTextNode("");
  var parts = [];
  if (s.moved) parts.push(s.moved + (s.moved === 1 ? " player moved" : " players moved") + " from not working to working");
  Object.keys(s.turns || {}).forEach(function (d) {
    if (state.device !== "all" && d !== state.device) return;
    var t = s.turns[d];
    var bits = [];
    if (t.fixedIn) bits.push("fixed in " + t.fixedIn + (t.stillIn ? ", still works in " + t.stillIn : ""));
    if (t.brokeIn) bits.push("broke in " + t.brokeIn);
    if (bits.length) parts.push((state.device === "all" ? d + ": " : "") + bits.join(", "));
  });
  return parts.length ? el("p", { class: "synth", text: parts.join(" · ") }) : document.createTextNode("");
}

/** The menu of the status filter: one box per status, any number ticked; the closed box says what is ticked. */
var STATUS_CHOICES = [["works", "Works", "#4cc38a"], ["offline_only", "Works offline only", "#f0b24a"], ["fails", "Does not work", "#ef6b6b"]];
function drawStatusMenu() {
  var menu = document.getElementById("status-menu");
  STATUS_CHOICES.forEach(function (choice) {
    var box = el("input", { type: "checkbox", value: choice[0], "aria-label": choice[1] });
    box.addEventListener("change", function () {
      state.statuses[choice[0]] = box.checked;
      var names = STATUS_CHOICES.filter(function (c) { return state.statuses[c[0]]; }).map(function (c) { return c[1]; });
      document.getElementById("status-label").textContent = names.length ? names.join(", ") : "All statuses";
      drawGames();
    });
    // The colour comes from a class: the page's policy allows no style attribute.
    var dot = el("span", { class: "sdot sdot-" + choice[2].slice(1) });
    menu.appendChild(el("label", {}, [box, dot, document.createTextNode(choice[1])]));
  });
}
drawStatusMenu();
document.addEventListener("click", function (event) { var box = document.getElementById("status"); if (box.open && !box.contains(event.target)) box.open = false; });
document.addEventListener("keydown", function (event) { if (event.key === "Escape") document.getElementById("status").open = false; });
document.getElementById("b-test").addEventListener("click", function () { setEnv("test"); });
document.getElementById("b-prod").addEventListener("click", function () { setEnv("prod"); });
document.getElementById("q").addEventListener("input", drawGames);
document.getElementById("device").addEventListener("change", function () {
  state.device = this.value;
  drawGames();
  if (state.view === "game" && state.current) drawDetail();
});
document.getElementById("latest").addEventListener("click", navClick(showLatestReports));
document.getElementById("incompatible").addEventListener("click", navClick(showIncompatible));
document.getElementById("performance").addEventListener("click", navClick(showPerformance));
document.getElementById("notices").addEventListener("click", navClick(showNotices));
document.getElementById("defaults").addEventListener("click", navClick(showDefaults));
document.getElementById("players").addEventListener("click", navClick(showPlayers));
Array.prototype.forEach.call(document.querySelectorAll("#lang button"), function (b) { b.addEventListener("click", function () { setLang(b.getAttribute("data-lang")); }); });
/**
 * Whether the console is set for a screenshot: the ids of the players are painted over and the page is in English. Kept by the browser, so a reload does not show them again; the language
 * the page was in comes back when it is turned off.
 */
function setPrivate(on) {
  var was = document.documentElement.classList.contains("private");
  try {
    var kept = "gameport-console-lang-before";
    if (on && !was && localStorage.getItem("gameport-console-private") !== "1") localStorage.setItem(kept, LANG);
    if (on && LANG !== "en") setLang("en");
    if (!on && was && localStorage.getItem(kept)) { setLang(localStorage.getItem(kept)); localStorage.removeItem(kept); }
  } catch (e) {}
  document.documentElement.classList.toggle("private", on);
  document.getElementById("privacy").setAttribute("aria-pressed", String(on));
  try { localStorage.setItem("gameport-console-private", on ? "1" : "0"); } catch (e) {}
}
document.getElementById("privacy").addEventListener("click", function () { setPrivate(!document.documentElement.classList.contains("private")); });

document.getElementById("brand").addEventListener("click", function (event) { event.preventDefault(); showHome(); });
document.getElementById("mine").addEventListener("click", function () {
  // With no list yet the button opens it, rather than doing nothing.
  if (!Object.keys(mineSet).length) { document.getElementById("mine-box").open = true; document.getElementById("mine-text").focus(); return; }
  state.mine = !state.mine;
  this.setAttribute("aria-pressed", String(state.mine));
  drawGames();
});
var mineTimer = null;
document.getElementById("mine-text").addEventListener("input", function () {
  var text = this.value;
  clearTimeout(mineTimer);
  mineTimer = setTimeout(function () {
    var ids = (text.match(/[0-9]{3,10}/g) || []).map(Number).filter(function (n, i, all) { return all.indexOf(n) === i; });
    setMine(ids, true);
    drawGames();
  }, 300);
});
(function () { setMine(readMine()); })();
document.getElementById("only").addEventListener("click", function () {
  state.onlyVoted = !state.onlyVoted;
  this.setAttribute("aria-pressed", String(state.onlyVoted));
  drawGames();
});

fetch(CATALOG).then(function (r) { return r.json(); }).then(function (data) {
  state.games = data.apps.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
  // The address says what to open: /console/prod/1125240 a game in production, /console/test/reports or /reasons a page, ?voted only the games with votes.
  // The old addresses (#1125240/prod, #reports, #voted) still open the same thing, and are rewritten.
  var route = location.pathname.match(/^\\/console\\/(test|prod)(?:\\/(\\d+|reports|reasons|incompatible|notices|defaults|players|performance|player\\/[0-9a-f]{12}|version\\/\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}(?:-alpha\\.\\d{1,5})?|device\\/[\\w%.\\-:]{1,80}))?\\/?$/);
  var env = route ? route[1] : "test";
  var section = route ? route[2] : null;
  var old = location.hash.match(/^#(?:(\\d+)|(reports))(\\/prod)?$/);
  if (!route && old) { env = old[3] ? "prod" : "test"; section = old[1] || old[2]; }
  if (location.search === "?voted" || location.hash === "#voted") { state.onlyVoted = true; document.getElementById("only").setAttribute("aria-pressed", "true"); }
  setEnv(env);
  if (section === "reports") showLatestReports();
  else if (section === "reasons") showReasons();
  else if (section === "incompatible") showIncompatible();
  else if (section === "notices") showNotices();
  else if (section === "defaults") showDefaults();
  else if (section === "performance") showPerformance();
  else if (section === "players") showPlayers();
  else if (!section) showHome();
  else if (section && section.indexOf("player/") === 0) showPlayer(section.slice(7));
  else if (section && section.indexOf("version/") === 0) showGroup("version", section.slice(8));
  else if (section && section.indexOf("device/") === 0) showGroup("device", decodeURIComponent(section.slice(7)));
  else if (section) {
    var id = Number(section);
    var found = state.games.filter(function (g) { return g.appid === id; })[0];
    if (!found) { found = { appid: id, name: "App " + id, vr: false, installable: true, extra: true }; state.extra[id] = found; resolveName(found); }
    state.current = found; state.view = "game"; drawGames(); loadVotes();
  }
  state.ready = true;
  history.replaceState(null, "", "/console/" + state.env + (section ? "/" + section : "") + (state.onlyVoted ? "?voted" : ""));
}).catch(function () { toast("The catalog could not be read", true); setEnv("test"); });
window.addEventListener("popstate", function () { location.reload(); });
setLang(LANG);
setPrivate((function () { try { return localStorage.getItem("gameport-console-private") === "1"; } catch (e) { return false; } })());
</script>
</body>
</html>`;
}
