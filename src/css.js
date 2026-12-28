// Ember look: dark warm crimson, after spacedesign.art "Animated Analytics Dashboard Shell". Structure from the Ledger design.
export const CSS = `
*{box-sizing:border-box}html,body{margin:0}body{background:var(--bg);color:var(--ink);font:14px/1.5 var(--sans);-webkit-font-smoothing:antialiased;letter-spacing:normal;min-height:100vh}
a{color:inherit;text-decoration:none}button{font:inherit;color:inherit;cursor:pointer;background:none;border:0}.i{flex-shrink:0}
.skip-link{position:absolute;left:-9999px;top:0;z-index:100;padding:10px 14px;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:var(--rbar);font:600 13px var(--sans)}.skip-link:focus{left:12px;top:12px;outline:2px solid var(--acc);outline-offset:2px}
.fav{display:inline-grid;place-items:center;width:20px;height:20px;font:600 11px var(--sans);font-style:normal;background:var(--favbg);color:var(--favfg);border-radius:var(--favr)}
.ch{display:block;width:100%;height:auto;overflow:visible}.grid{stroke:var(--line);stroke-width:1}.ax{fill:var(--dim);font:11px var(--mono)}
.ln{fill:none;stroke:var(--acc);stroke-width:2;stroke-linejoin:round}.pv{fill:none;stroke:var(--dim);stroke-dasharray:3 4;opacity:.55}.dot{fill:var(--acc);stroke:var(--panel);stroke-width:2}
.s1{stop-color:var(--acc);stop-opacity:var(--ao,.14)}.s2{stop-color:var(--acc);stop-opacity:0}
rect.bar{fill:var(--acc);opacity:.35}rect.bar.last{opacity:1}
.r{position:relative;display:flex;justify-content:space-between;align-items:center;height:34px;padding:0 10px;margin:2px 0;font-size:13.5px}
.r .fill{position:absolute;left:0;top:0;bottom:0;background:var(--barbg);border-radius:var(--rbar)}
.ol{margin-left:2px;padding:1px 5px;border-radius:4px;color:var(--dim);text-decoration:none;font-size:13px;line-height:1;opacity:.55}.r:hover .ol,.ol:focus-visible{opacity:1}.ol:hover{background:var(--icbg);color:var(--ink,inherit);opacity:1}.rl,.rv{position:relative;z-index:1;display:flex;align-items:center;gap:9px}.rv{font-variant-numeric:tabular-nums}
.ic{display:inline-grid;place-items:center;width:16px;height:16px;font:600 9px var(--sans);font-style:normal;background:var(--icbg);color:var(--dim);border-radius:3px}
.tabs{display:flex;gap:18px;align-items:center}.tabs a{color:var(--dim);padding-bottom:10px;margin-bottom:-1px;border-bottom:2px solid transparent}.tabs a.on{color:var(--ink);border-bottom-color:var(--ink)}.exp{margin-left:auto;color:var(--dim)}
.th{display:flex;justify-content:space-between;color:var(--dim);font-size:12px;padding:14px 10px 6px}
.kl,.kv{display:block}.kd{font-style:normal;font-size:12px}.kd.up{color:var(--up)}.kd.dn{color:var(--dn)}
.live{display:inline-flex;align-items:center;gap:8px;color:var(--dim)}.live i{width:7px;height:7px;border-radius:50%;background:var(--up)}
.seg{display:inline-flex}.seg a{padding:6px 12px;color:var(--dim)}.seg a.on{color:var(--ink)}
.ctl{display:inline-flex;align-items:center;gap:7px;padding:7px 12px;color:var(--ink)}
.sw{display:inline-flex;align-items:center;gap:9px;font-weight:600;font-size:15px;padding:6px 10px}
.dh{display:flex;justify-content:space-between;align-items:center}.dl,.dr{display:flex;align-items:center;gap:16px}
.sc{display:block}.sch{display:flex;align-items:center;gap:9px;font-weight:600}.scn b{font-size:30px;font-weight:600}.scn{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.scn span{color:var(--dim);font-size:12.5px}.scb{margin-top:4px;color:var(--dim)}.scb b{color:var(--ink)}.kl a{color:inherit;text-decoration:underline}
pre{margin:0;white-space:pre-wrap;word-break:break-all;font:12.5px/1.65 var(--mono)}
.gbtn{display:flex;align-items:center;justify-content:center;gap:10px;font-weight:600;padding:13px 18px}
.pulse{display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--up);box-shadow:0 0 0 5px color-mix(in srgb,var(--up) 22%,transparent)}
.spk svg{width:100%}

:root{color-scheme:dark;--bg:#0d0a09;--panel:#171210;--panel2:#1f1714;--ink:#f7ede8;--dim:#c4b2aa;--line:#2e221e;--rule:#2e221e;--acc:#ff5a36;--acc2:#ff8a5c;--crim:#9e2414;--up:#7fe0a6;--dn:#ff8a7a;--barbg:rgba(255,90,54,.14);--icbg:#2a1f1b;--favbg:#f7ede8;--favfg:#170c09;--favr:6px;--rbar:8px;--r:18px;--oi-dim:#4a3a34;--oi-mute:#5a4740;--oi-hi:#140a08;--oi-line:#e2d3cc;--oi-up:#0f7a43;--oi-dn:#b42318;--ao:.22;--sans:'Flisk Sans',system-ui,sans-serif;--mono:'JetBrains Mono',monospace;--serif:'Flisk Sans',system-ui,sans-serif;--hero:radial-gradient(120% 150% at 88% -10%,#c2381d 0%,#7d1b10 32%,#3a0f0a 62%,#1a0c0a 100%)}
.m,.kl,.th,.tabs,.seg,.ctl,.btn,.ctabs a,.sc.add{font-family:var(--mono);text-transform:uppercase;letter-spacing:.06em;font-size:11.5px}
.frame{max-width:1240px;margin:0 auto;border-left:1px solid var(--rule);border-right:1px solid var(--rule);min-height:100vh}
.top{display:flex;justify-content:space-between;align-items:stretch;height:48px;border-bottom:1px solid var(--rule)}
.logo{display:inline-flex;align-items:center;gap:9px;padding:0 20px;font:800 24px var(--serif);letter-spacing:-.03em;border-right:1px solid var(--rule)}
.mk{display:inline-grid;place-items:center;width:24px;height:24px;background:var(--acc);color:#1a0705;font:500 11px var(--mono)}
.logo small{font:11.5px var(--mono);letter-spacing:.06em;text-transform:uppercase;color:var(--dim);font-weight:400;margin-left:6px}
.top nav{display:flex;margin-right:auto;align-items:stretch}.top nav a{padding:0 20px;display:flex;align-items:center;font:11.5px var(--mono);text-transform:uppercase;letter-spacing:.06em;border-right:1px solid var(--rule)}.top nav a.on{background:var(--ink);color:var(--bg)}
.me{display:flex;align-items:center;gap:10px;padding:0 20px;border-left:1px solid var(--rule)}.av{width:24px;height:24px;background:var(--ink);color:var(--bg);display:grid;place-items:center;font:600 11px var(--sans)}
.dh{border-bottom:1px solid var(--rule);height:56px}.dl{padding-left:14px}.dr{height:100%;gap:0}.dr>*{height:100%;display:flex;align-items:center;border-left:1px solid var(--rule)}
.seg a{padding:0 14px;height:100%;display:flex;align-items:center;border-left:1px solid var(--line)}.seg a:first-child{border:0}.seg a.on{background:var(--ink);color:var(--bg)}.ctl{padding:0 18px}.sw{font:800 16px var(--serif);border:1px solid var(--rule);padding:6px 12px}
.ins{padding:16px 20px;border-bottom:1px solid var(--rule)}.ins ul{margin:8px 0 0;padding-left:18px}.ins li{margin:4px 0}.ins p{margin:8px 0 0}.kpis{display:grid;grid-template-columns:repeat(6,1fr);border-bottom:1px solid var(--rule)}.k{padding:18px 20px 16px;border-right:1px solid var(--rule)}.k:last-child{border:0}.k.on{background:var(--ink);color:var(--bg)}.k.on .kl{color:var(--oi-dim)}.k.on .kd.up{color:var(--oi-up)}.k.on .kd.dn{color:var(--oi-dn)}
.kv{font:800 34px/1.1 var(--serif);letter-spacing:-.03em;margin:8px 0 4px}
.cbox{padding:22px 24px 8px;border-bottom:1px solid var(--rule);position:relative}.cbox .s1{stop-color:var(--acc);stop-opacity:.22}.cbox .s2{stop-color:var(--acc);stop-opacity:0}.dot{fill:var(--acc)}
.cbox .tag{position:absolute;right:24px;top:20px;display:flex;gap:18px}.tag span{display:flex;align-items:center;gap:8px}.tag i{width:18px;height:0;border-top:2px solid var(--rule)}.tag i.d{border-top:2px dotted var(--dim)}
.panels{display:grid;grid-template-columns:1fr 1fr}.panel{padding:18px 22px;border-right:1px solid var(--rule);border-bottom:1px solid var(--rule);min-height:300px}.panel:nth-child(2n){border-right:0}
.tabs{border-bottom:1px solid var(--line)}.tabs a{padding-bottom:11px}.th{padding-left:0;padding-right:0}.r{margin:3px 0}.r .fill{border-right:2px solid var(--acc)}
.ph{display:flex;justify-content:space-between;align-items:flex-end;padding:30px 24px 24px;border-bottom:1px solid var(--rule)}.ph h1{font:800 44px/1 var(--serif);letter-spacing:-.035em;margin:0}.sub{margin:8px 0 0;color:var(--dim)}
.btn{display:inline-flex;align-items:center;gap:8px;border:1px solid var(--rule);padding:11px 18px;background:transparent}.btn.p{background:var(--ink);color:var(--bg)}
.tools{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--rule);height:52px}.srch{display:flex;align-items:center;gap:10px;padding:0 22px;color:var(--dim);height:100%;border-right:1px solid var(--rule);width:360px}.tools .btn{height:100%;border:0;border-left:1px solid var(--rule)}
.sgrid{display:grid;grid-template-columns:repeat(3,1fr)}.sc{padding:22px 24px;border-right:1px solid var(--rule);border-bottom:1px solid var(--rule);background:var(--panel)}.sc:nth-child(3n){border-right:0}.spk{margin:18px 0 12px}.spk .ln{stroke:var(--ink);stroke-width:1.6}.spk .s1{stop-color:var(--acc);stop-opacity:.2}
.sc.add{display:grid;place-items:center;background:repeating-linear-gradient(135deg,transparent 0 6px,color-mix(in srgb,var(--ink) 6%,transparent) 6px 7px);color:var(--dim);text-align:center}
.scn b{font:800 34px var(--serif);letter-spacing:-.03em}
.inst{display:grid;grid-template-columns:260px 1fr;min-height:700px}.steps{border-right:1px solid var(--rule)}.st{display:flex;gap:14px;align-items:center;padding:20px 22px;border-bottom:1px solid var(--rule);font-weight:500}.st b{display:grid;place-items:center;width:26px;height:26px;border:1px solid var(--rule);font:500 12px var(--mono)}.st.done b{background:var(--acc);border-color:var(--acc);color:#fff}.st.on{background:var(--ink);color:var(--bg)}.st.on b{border-color:var(--bg)}.st span{margin-left:auto;font:11px var(--mono);color:var(--dim)}
.cwrap{padding:26px 28px}.card{border:1px solid var(--rule);background:var(--panel)}.ctabs{display:flex;border-bottom:1px solid var(--rule)}.ctabs a{padding:12px 18px;border-right:1px solid var(--rule)}.ctabs a.on{background:var(--ink);color:var(--bg)}
.cbody{padding:20px 22px}.cbody h3{margin:0 0 6px;font:800 20px var(--serif);letter-spacing:-.02em}.cbody p{margin:0 0 12px;color:var(--dim)}
.code{background:#171715;color:#f7f5e4;padding:14px 16px;position:relative;margin-bottom:18px}.code .cp{position:absolute;right:10px;top:10px;color:#cfcdb6;display:flex;gap:6px;align-items:center;font:11px var(--mono);text-transform:uppercase}.code .c{color:#8a8870}.code .g{color:#7de39b}.code .s{color:#f3d58a}
.wait{margin-top:22px;border:1px solid var(--rule);padding:18px 22px;display:flex;align-items:center;gap:16px;background:repeating-linear-gradient(135deg,transparent 0 6px,rgba(255,90,54,.1) 6px 7px)}.wait b{font:800 18px var(--serif)}.wait small{display:block;color:var(--dim)}.wait .btn{margin-left:auto;background:var(--panel)}
.login{display:grid;grid-template-columns:1fr 1fr;min-height:760px}.lc{padding:60px;border-right:1px solid var(--rule);display:flex;flex-direction:column;justify-content:center}.lc .logo{border:0;padding:0}.lc h1{font:800 54px/1.02 var(--serif);letter-spacing:-.04em;margin:26px 0 14px}.lc p{color:var(--dim);font-size:16px;margin:0 0 30px;max-width:420px}.gbtn{background:var(--ink);color:var(--bg);border:1px solid var(--rule);max-width:380px;font:12px var(--mono);text-transform:uppercase;letter-spacing:.06em}.lc small{margin-top:18px;color:var(--dim);max-width:380px}
.lside{padding:60px;background:repeating-linear-gradient(135deg,transparent 0 7px,rgba(255,90,54,.1) 7px 8px);display:flex;flex-direction:column;justify-content:center;gap:22px}.lside .big{font:800 96px/.9 var(--serif);letter-spacing:-.05em}.lside .li{display:flex;gap:14px;padding:14px 0;border-top:1px solid var(--rule)}.lside .li b{font:500 12px var(--mono);color:var(--acc)}.lside .mini{background:var(--panel);border:1px solid var(--rule);padding:14px 14px 4px}.lside .mini .s1{stop-color:var(--acc);stop-opacity:.2}

.err{padding:60px 24px;max-width:560px}.err h1{font:800 40px/1.05 var(--serif);letter-spacing:-.03em;margin:0 0 10px}.err p{color:var(--dim)}
.empty{padding:26px 24px;color:var(--dim)}.form{display:flex;gap:0;border:1px solid var(--rule);max-width:520px;margin-top:20px}.form input{flex:1;border:0;background:var(--panel);padding:0 16px;height:46px;font:14px var(--mono);outline:0}.form button{border:0;border-left:1px solid var(--rule);background:var(--ink);color:var(--bg);padding:0 22px;font:11.5px var(--mono);text-transform:uppercase;letter-spacing:.06em;cursor:pointer}

.ctool{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding-bottom:12px;min-height:36px}.ctool .cg{display:flex;align-items:center;gap:14px}.ctool .hint{color:var(--dim);text-transform:none;letter-spacing:0}
.seg.iv{border:1px solid var(--rule)}.seg.iv a{padding:5px 11px;height:auto}.rz{font:11.5px var(--mono);text-transform:uppercase;letter-spacing:.06em;border:1px solid var(--rule);padding:5px 11px;cursor:pointer;background:var(--ink);color:var(--bg)}
.k.pick{cursor:pointer}.k.pick:not(.on):hover{background:var(--panel)}
#svg{touch-action:pan-y;cursor:crosshair;user-select:none}.xh{stroke:var(--ink);stroke-dasharray:3 3;opacity:.55;pointer-events:none}.sel{fill:var(--acc);fill-opacity:.16;stroke:var(--acc);pointer-events:none}#xd{pointer-events:none}
.tip{position:absolute;display:none;pointer-events:none;z-index:5;min-width:190px;background:var(--ink);color:var(--bg);padding:10px 12px;font:12px/1.5 var(--mono);box-shadow:0 4px 18px rgba(0,0,0,.25)}
.tip .tt{font-weight:500;margin-bottom:6px;padding-bottom:6px;border-bottom:1px solid var(--oi-line)}.tip .tr{display:flex;justify-content:space-between;gap:18px;color:var(--oi-dim)}.tip .tr.on{color:var(--oi-hi)}.tip .th2{margin-top:6px;color:var(--oi-mute);font-size:11px}
.hmb{padding:16px 22px}.hmm{color:var(--dim);margin-bottom:12px}.hmw{margin:0 auto 0 0}.hmp{position:relative;height:0;background:var(--panel);border:1px solid var(--line)}.hc{position:absolute}.hmt{padding:0 22px 16px}.logs select{margin-left:12px;margin-bottom:8px;padding:4px 8px;font:inherit;background:var(--panel);color:var(--ink);border:1px solid var(--line);max-width:40%}.bd.dead{background:var(--icbg);color:var(--dim)}.exp .seg{margin-left:6px}
.ht{margin:0;font:inherit;font-weight:600;color:var(--ink);padding-bottom:10px;border-bottom:2px solid var(--rule);margin-bottom:-1px}.hl{color:var(--dim);margin-left:12px;padding-bottom:8px}.logs .hl+select{margin-left:6px}.seg button{padding:6px 12px;color:var(--dim)}.seg button.on{color:var(--ink);font-weight:600;text-decoration:underline;text-underline-offset:4px}.seg button:focus-visible,.logs select:focus-visible{outline:2px solid var(--ink);outline-offset:2px}.hc{outline:1px solid transparent}.hc:hover{outline-color:rgba(120,20,25,.7)}.hmn{margin:12px 0 0;color:var(--dim);font-size:12.5px}.hmh{margin:16px 0 6px;font:600 13px var(--sans)}.hml{margin:0;padding-left:20px;font-size:13px}
.hmf{position:absolute;left:0;top:0;border:0;background:#fff;transform-origin:0 0;pointer-events:none}.hcv{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:1}.hc{z-index:2}.hbg{color:var(--dim);margin-right:10px}
.logs{border-bottom:1px solid var(--rule)}.logs>.tabs{padding:16px 22px 0}.ltabs .exp{margin-left:auto;padding-bottom:10px}.lgw{overflow-x:auto}
.lg{display:grid;grid-template-columns:200px 80px minmax(220px,2fr) 1fr 1fr 1.1fr;gap:14px;align-items:center;padding:9px 22px;border-bottom:1px solid var(--line);font-size:13px;min-width:900px}
.lg.lh{font:11.5px var(--mono);text-transform:uppercase;letter-spacing:.06em;color:var(--dim)}.lg small{color:var(--dim);font:11px var(--mono);margin-left:6px}.lg .lw{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.lt{font-family:var(--mono);font-size:12.5px;white-space:nowrap}.stk{border-top:1px solid var(--line)}.stk summary{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;padding:12px 22px;cursor:pointer}.stk summary small{color:var(--dim);margin-left:auto}.stb{padding:0 22px 16px;font-size:13px;overflow-wrap:anywhere}.stb ul,.stb ol{padding-left:20px;margin:8px 0}.stb ol{max-height:320px;overflow:auto}#stuck .exp{margin-left:auto;padding-bottom:10px}#stuck[hidden]{display:none}
.bd{font:600 10.5px var(--mono);font-style:normal;text-transform:uppercase;letter-spacing:.06em;padding:2px 7px;border:1px solid var(--rule)}.bd.click{background:var(--acc);border-color:var(--acc);color:#fff}
a.sc,.sca{cursor:pointer}.sca{display:block;color:inherit;text-decoration:none}.sl{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:14px;padding-top:12px;border-top:1px dashed var(--rule)}.sl .m{color:var(--dim)}.lng{border:1px solid var(--rule);padding:3px 8px;font-size:13px;color:inherit;text-decoration:none;cursor:pointer}.lng:hover{background:var(--ink);color:var(--panel)}.lng small{color:var(--dim);margin-left:2px}.lng b{font-weight:400}.sc:hover{background:var(--icbg)}.tabs a{cursor:pointer}.seg a{cursor:pointer}.skel{opacity:.45}
@media (max-width:900px){.frame{border:0}.kpis{grid-template-columns:repeat(2,1fr)}.panels,.sgrid{grid-template-columns:1fr}.panel,.sc{border-right:0!important}.inst,.login{display:block}.ctabs{flex-wrap:wrap}.steps{border-right:0;display:flex;flex-wrap:wrap}.lc{padding:40px 24px;border-right:0}.lc h1{font-size:38px}.lside{display:none}.ph{flex-direction:column;align-items:flex-start;gap:16px}.dh{height:auto;flex-direction:column;align-items:stretch;gap:0}.dr{height:46px;border-top:1px solid var(--rule)}.dl{height:56px}.top nav a{padding:0 12px}.logo{padding:0 12px}.logo small{display:none}.me{padding:0 12px}.me .m{display:none}.tools{height:auto;flex-direction:column;align-items:stretch}.srch{width:auto;border-right:0;height:48px}.panel{min-height:0}.tabs{flex-wrap:wrap;gap:12px}.form input{min-width:0}}
.top nav a{white-space:nowrap}
.lang{position:relative;flex-shrink:0;display:flex;align-items:center;padding:0 16px;border-left:1px solid var(--rule);white-space:nowrap}
.lang>summary{list-style:none;display:inline-flex;align-items:center;gap:7px;padding:5px 12px;border:1px solid var(--rule);border-radius:999px;background:color-mix(in srgb,var(--ink) 4%,transparent);color:var(--ink);font:500 11.5px var(--mono);text-transform:uppercase;letter-spacing:.06em;cursor:pointer}
.lang>summary::-webkit-details-marker{display:none}
.lang>summary:hover,.lang[open]>summary{background:color-mix(in srgb,var(--ink) 10%,transparent)}
.lang>summary:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.lang-menu{position:absolute;right:0;top:calc(100% + 4px);z-index:20;display:flex;flex-direction:column;min-width:11rem;padding:6px 0;background:var(--panel);border:1px solid var(--rule);box-shadow:0 8px 24px rgba(0,0,0,.12)}
.lang-menu a{padding:7px 14px;font-size:14px}
.lang-menu a:hover,.lang-menu a:focus-visible{background:var(--icbg)}
.lang-menu a[aria-current="true"]{font-weight:600}
.lang-menu a[aria-current="true"]::after{content:" \\2713";color:var(--acc)}
@media (max-width:900px){.lang{padding:0 12px}}
@media (max-width:420px){.lang{padding:0 8px}.lang>summary{padding:5px 9px}.me{padding:0 8px}}
.top>*{flex-shrink:0}.logo{white-space:nowrap}
.login{position:relative}.login-lang{position:absolute;top:12px;right:16px;z-index:10}.login-lang .lang{padding:0;border-left:0}
/* Ember: dark warm crimson, after spacedesign.art "Animated Analytics Dashboard Shell" (@ShadcnStudio). Icon rail with a goal meter, a centred Ask bar, a crimson hero with a tick gauge, mini charts, a live ticker. */
body{background:radial-gradient(1100px 600px at 65% -260px,rgba(158,36,20,.30),transparent 70%),var(--bg);background-attachment:fixed}
.frame{border:0;padding:0 20px 40px;max-width:1320px}
.app{display:grid;grid-template-columns:64px minmax(0,1fr);gap:18px;max-width:1480px;padding:14px 18px 0}
.mainw{min-width:0}
/* The Flisk side menu says this while it stands beside the page: then it has these links, and the narrow column here goes. */
[data-flisk-side=column] .app{grid-template-columns:minmax(0,1fr)}[data-flisk-side=column] .rail{display:none}
.rail{position:sticky;top:14px;height:calc(100vh - 28px);display:flex;flex-direction:column;align-items:center;gap:12px;z-index:20}
.rmk{display:grid;place-items:center;width:46px;height:46px;border-radius:14px;background:linear-gradient(140deg,#ff7a4f,var(--acc) 45%,#c8301a);color:#fff;box-shadow:0 8px 26px -6px rgba(255,90,54,.7),inset 0 1px 0 rgba(255,255,255,.35)}
.rgp{display:flex;flex-direction:column;align-items:center;gap:4px;padding:7px;border-radius:999px;background:var(--panel);border:1px solid var(--line)}
.rsep{width:22px;height:1px;background:var(--line);margin:4px 0}
.ri{position:relative;display:grid;place-items:center;width:42px;height:42px;border-radius:50%;color:var(--dim);transition:background .2s,color .2s}
.ri:hover{background:var(--icbg);color:var(--ink)}.ri.on{background:var(--acc);color:#1a0705;box-shadow:0 6px 20px -4px rgba(255,90,54,.7)}
.ri::after{content:attr(data-tip);position:absolute;left:calc(100% + 12px);top:50%;transform:translate(-4px,-50%);white-space:nowrap;padding:6px 10px;border-radius:8px;background:var(--ink);color:var(--favfg);font:500 12px var(--sans);opacity:0;pointer-events:none;transition:opacity .15s,transform .15s}
.ri:hover::after,.ri:focus-visible::after{opacity:1;transform:translate(0,-50%)}
.meter{margin-top:auto;display:flex;flex-direction:column;align-items:center;gap:8px;width:58px;padding:12px 0;border-radius:999px;background:var(--panel);border:1px solid var(--line);font:10.5px/1.25 var(--sans);color:var(--dim);text-align:center}
.meter[hidden]{display:none}.mgl b{display:block;color:var(--ink);font:600 12px var(--sans)}
.mgp{padding:2px 7px;border-radius:999px;background:var(--ink);color:var(--favfg);font:600 10.5px var(--mono)}
.mgt{display:flex;flex-direction:column;gap:3px}.mgt i{display:block;width:24px;height:3px;border-radius:2px;background:#3a2a25}.mgt i.on{background:var(--acc);box-shadow:0 0 8px rgba(255,90,54,.6);animation:mgo .5s calc(var(--i)*45ms) both}
@keyframes mgo{from{background:#3a2a25;box-shadow:none}}
.top{border:0;height:58px;align-items:center;gap:10px;margin-bottom:8px}
.top .mk{display:none}.logo{border:0;padding:0 2px;font:700 21px var(--sans);letter-spacing:-.03em}.logo small{display:none}
.crumb{display:inline-flex;align-items:center;gap:10px;color:var(--dim);font-weight:500;white-space:nowrap;min-width:0}.crumb a{display:inline-flex;align-items:center;gap:8px;padding:6px 12px 6px 8px;border-radius:999px;color:var(--ink)}.crumb a:hover{background:var(--panel)}
.ask{flex:1 1 auto;max-width:520px;margin:0 auto;display:flex;align-items:center;gap:10px;height:42px;padding:0 8px 0 16px;border-radius:999px;background:var(--panel);border:1px solid var(--line);color:var(--dim);font:13.5px var(--sans);text-align:left;transition:border-color .2s,box-shadow .2s;min-width:0}
.ask .ico{color:var(--acc);flex-shrink:0}.ask:hover{border-color:rgba(255,90,54,.5);box-shadow:0 0 0 4px rgba(255,90,54,.08)}
.askt{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.askt q{color:var(--ink)}
kbd{font:11px var(--mono);padding:3px 7px;border-radius:7px;border:1px solid var(--line);background:var(--bg);color:var(--dim);white-space:nowrap}
.top nav{display:flex;align-items:center;gap:2px;margin:0;padding:4px;border-radius:999px;background:var(--panel);border:1px solid var(--line)}.top nav a{border:0;height:32px;padding:0 12px;border-radius:999px;color:var(--dim)}.top nav a:hover{color:var(--ink)}.top nav a.on{background:var(--ink);color:var(--favfg)}
.me{border:0;padding:0 2px}.me .swa{font-size:13px;white-space:nowrap;color:var(--dim)}.me .swa:hover{color:var(--ink)}.me .m{display:none}.av{width:34px;height:34px;border-radius:50%;background:linear-gradient(135deg,var(--acc),var(--crim));color:#fff}
.lang{border:0;padding:0}.lang>summary{border-color:var(--line);background:var(--panel);height:34px}.lang-menu{border-color:var(--line);border-radius:12px;overflow:hidden;box-shadow:0 14px 40px rgba(0,0,0,.5)}.lang-menu a[aria-current="true"]::after{color:var(--acc)}
.mk{border-radius:8px;box-shadow:0 0 18px rgba(255,90,54,.45)}
@keyframes up{from{opacity:0;transform:translateY(10px)}}
.hero{position:relative;overflow:hidden;margin:0 0 16px;padding:20px 22px 18px;border-radius:28px;background:var(--hero);border:1px solid rgba(255,120,90,.2);box-shadow:0 40px 90px -40px rgba(190,50,25,.7),inset 0 1px 0 rgba(255,200,180,.12);animation:up .6s both}
.hero::after{content:"";position:absolute;inset:-40%;background:radial-gradient(closest-side,rgba(255,120,70,.25),transparent 70%);transform:translate(28%,-30%);animation:drift 14s ease-in-out infinite alternate;pointer-events:none}
@keyframes drift{to{transform:translate(8%,-12%) scale(1.15)}}
.hero>*{position:relative;z-index:1}
.htop{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.eye{color:#f2d5cc;font-size:14px;font-weight:500}
.hacts{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.pill{display:inline-flex;align-items:center;gap:8px;height:34px;padding:0 14px;border-radius:999px;background:rgba(20,8,6,.32);border:1px solid rgba(255,220,210,.18);color:#f7e3dc;font:500 12.5px var(--sans);backdrop-filter:blur(6px);transition:background .2s}a.pill:hover{background:rgba(20,8,6,.58)}
.live{color:#f7e3dc}.live i{width:7px;height:7px;border-radius:50%;background:var(--up);box-shadow:0 0 0 0 rgba(127,224,166,.6);animation:ping 1.8s infinite}
@keyframes ping{70%{box-shadow:0 0 0 7px rgba(127,224,166,0)}100%{box-shadow:0 0 0 0 rgba(127,224,166,0)}}
.seg.rg{display:inline-flex;height:34px;align-items:center;background:rgba(20,8,6,.42);border:1px solid rgba(255,220,210,.18);border-radius:999px;padding:3px}.seg.rg a{border:0;height:26px;border-radius:999px;padding:0 12px;color:#e7c9bf;display:flex;align-items:center;font:500 12.5px var(--sans);text-transform:none;letter-spacing:0}.seg.rg a.on{background:var(--ink);color:var(--favfg)}
.hx{display:grid;grid-template-columns:minmax(0,1fr) minmax(300px,430px);gap:28px;align-items:end;padding:26px 6px 22px}
.hh{margin:0 0 14px;font:600 clamp(40px,5vw,66px)/1.02 var(--sans);letter-spacing:-.045em;color:#fff;overflow-wrap:anywhere}.hh span{color:#ffe4da}
.hp{margin:0 0 18px;max-width:470px;color:#f2d5cc;font-size:15.5px;line-height:1.5}
.chips{display:flex;flex-wrap:wrap;gap:8px}.chip{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 13px;border-radius:999px;background:rgba(255,240,235,.10);border:1px solid rgba(255,220,210,.22);color:#f7e3dc;font-size:12.5px;animation:up .5s .3s both}.chip b{color:#fff;font-weight:600}.chip.dk{background:rgba(20,6,4,.45)}
.gauge{position:relative;min-height:150px}.gsv{display:block;width:100%;height:auto;overflow:visible}
.gt{stroke:rgba(255,225,215,.16);stroke-width:4.5;stroke-linecap:round}.gt.on{stroke:#fff4ef;animation:gon .45s calc(var(--i)*16ms) both}.gt.mk{stroke:#ffb08f;stroke-width:5}
@keyframes gon{from{stroke:rgba(255,225,215,.16)}}
.gc{position:absolute;left:50%;bottom:0;transform:translateX(-50%);width:70%;padding:12px 12px 11px;border-radius:22px 22px 18px 18px;text-align:center;background:linear-gradient(rgba(255,235,228,.14),rgba(255,235,228,.04));border:1px solid rgba(255,220,210,.2);backdrop-filter:blur(10px);box-shadow:inset 0 1px 0 rgba(255,255,255,.12)}
.gl,.gs{display:block;color:#f2d5cc;font-size:12px}.gv{display:block;margin:2px 0;color:#fff;font:600 clamp(36px,3.8vw,52px)/1.05 var(--sans);letter-spacing:-.045em;font-variant-numeric:tabular-nums}
.kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;border:0;padding:0}
.k{display:flex;align-items:center;gap:10px;min-width:0;padding:11px 12px;border:1px solid rgba(255,220,210,.16)!important;border-radius:18px;background:rgba(255,240,235,.07);color:#fff;transition:background .2s,transform .2s;animation:up .5s calc(var(--n,0)*60ms + .15s) both}
.k:nth-child(2){--n:1}.k:nth-child(3){--n:2}.k:nth-child(4){--n:3}.k:nth-child(5){--n:4}.k:nth-child(6){--n:5}
.k.pick:not(.on):hover{background:rgba(255,240,235,.14);transform:translateY(-2px)}
.kc{display:grid;place-items:center;flex-shrink:0;width:32px;height:32px;border-radius:50%;border:1px solid rgba(255,220,210,.35);font:600 10.5px var(--sans);font-style:normal;letter-spacing:.02em}
.kt{display:flex;flex-direction:column;min-width:0}.kt>*{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kpis .kl{font:600 13px var(--sans);text-transform:none;letter-spacing:0;color:inherit}.kd{font-style:normal;font-size:11.5px;color:#e7c9bf}.kd.up{color:#aef0c8}.kd.dn{color:#ffb4a6}
.kpis .kv{margin:0 0 0 auto;font:600 17px var(--sans);letter-spacing:-.02em;white-space:nowrap;font-variant-numeric:tabular-nums}
.k.on{background:#fff7f3;color:var(--favfg);box-shadow:0 12px 30px -12px rgba(0,0,0,.6)}.k.on .kc{border-color:rgba(20,10,8,.2)}.k.on .kd{color:var(--oi-mute)}.k.on .kd.up{color:var(--oi-up)}.k.on .kd.dn{color:var(--oi-dn)}
.trio{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin-bottom:16px}
.mc,.side,.cbox,.panel,.logs{background:var(--panel);border:1px solid var(--line);border-radius:24px}
.mc{padding:18px 20px 16px;animation:up .6s both}.mc:nth-child(2){animation-delay:.08s}.mc:nth-child(3){animation-delay:.16s}
.mh{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}.mh h2{margin:0;font:600 15px var(--sans)}.mh p{margin:3px 0 0;color:var(--dim);font-size:12.5px}
.mx{display:grid;place-items:center;flex-shrink:0;width:32px;height:32px;border-radius:50%;border:1px solid var(--line);color:var(--dim);font-size:13px}a.mx:hover{color:var(--ink);border-color:var(--dim)}
.mvr{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin:14px 0 14px}.mv{font:500 40px/1 var(--sans);letter-spacing:-.045em;font-variant-numeric:tabular-nums}
.bdg{padding:3px 9px;border-radius:999px;font-size:11.5px;font-weight:500}.bdg.g{background:rgba(127,224,166,.12);color:var(--up)}.bdg.b{background:rgba(255,90,54,.16);color:#ff9d84}.bdg.n{background:var(--icbg);color:var(--ink)}
.mbars,.mline{display:block;width:100%;height:96px;overflow:visible}
.mb{fill:var(--acc);opacity:.85;transform-box:fill-box;transform-origin:50% 100%;animation:grow .7s cubic-bezier(.2,.8,.2,1) calc(var(--i)*14ms) both}.mb.last{opacity:1;fill:#ff8a5c}
@keyframes grow{from{transform:scaleY(0)}}
.mln{fill:none;stroke:var(--acc);stroke-width:2;stroke-linejoin:round;stroke-dasharray:1;animation:draw 1.6s cubic-bezier(.3,.7,.3,1) both}.mar{animation:fade 1.2s .4s both}
@keyframes draw{from{stroke-dashoffset:1}}@keyframes fade{from{opacity:0}}
.mdo{fill:var(--panel);stroke:var(--ink);stroke-width:1.5;animation:fade .4s 1.2s both}.mde{fill:var(--acc);stroke:var(--panel);stroke-width:2;animation:fade .4s 1.5s both}
.mf{display:flex;justify-content:space-between;margin-top:8px;color:var(--dim);font:11px var(--mono)}
.mdots{display:grid;grid-template-columns:repeat(20,minmax(0,1fr));gap:5px}.mdots i{display:block;aspect-ratio:1;border-radius:50%;animation:pop .35s calc(var(--i)*7ms) both}
@keyframes pop{from{transform:scale(0);opacity:0}}
.d0{background:#2f2420}.d1{background:var(--acc);box-shadow:0 0 6px rgba(255,90,54,.45)}.d2{background:#ffb08f}.d3{background:#9a3a26}
.mleg{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:12px;color:var(--dim);font-size:12px}.mleg i{display:inline-block;width:8px;height:8px;margin-right:6px;border-radius:50%;box-shadow:none}
.duo{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:16px;align-items:start;margin-bottom:16px}.duo:has(#insights[hidden]){grid-template-columns:minmax(0,1fr)}
.cbox{margin:0;padding:20px 22px 10px;border-bottom:1px solid var(--line)}.cbox .s1{stop-color:var(--acc);stop-opacity:.32}.cbox .s2{stop-color:var(--acc);stop-opacity:0}.dot{fill:var(--acc);stroke:var(--panel)}
.ln{stroke:var(--acc);filter:drop-shadow(0 0 6px rgba(255,90,54,.45))}rect.bar{fill:var(--acc);opacity:.45}rect.bar.last{opacity:1}.xh{stroke:var(--ink)}.sel{fill:var(--acc);stroke:var(--acc)}
.side{padding:18px 20px;animation:up .6s .1s both}.side .mh h2{font-size:15px}
.il{list-style:none;margin:14px 0 0;padding:0}.il li{display:flex;gap:12px;padding:12px 0;border-top:1px solid var(--line);font-size:13.5px;line-height:1.45}.il em{display:grid;place-items:center;flex-shrink:0;width:30px;height:30px;border-radius:50%;background:rgba(255,90,54,.14);color:#ffb08f;font:600 12px var(--sans);font-style:normal}.iln{color:var(--dim)}
.panels{gap:16px;margin-bottom:16px;border:0}.panel{border:1px solid var(--line)!important;padding:18px 22px;scroll-margin-top:16px}
.logs{margin-bottom:16px;overflow:hidden;scroll-margin-top:16px}.logs>.tabs{padding:16px 22px 0}
.tabs{border-bottom:1px solid var(--line);gap:6px}.tabs a{padding:6px 12px 10px;border-bottom:2px solid transparent}.tabs a.on{color:var(--ink);border-bottom-color:var(--acc)}.ht{border-bottom-color:var(--acc)}
.r .fill{background:linear-gradient(90deg,rgba(255,90,54,.26),rgba(255,90,54,.06));border-right:2px solid var(--acc);border-radius:var(--rbar)}
.ic{border-radius:5px}
.seg.iv{border:1px solid var(--line);border-radius:999px;padding:2px}.seg.iv a{border:0;border-radius:999px}.seg.iv a.on{background:var(--ink);color:var(--favfg)}
.seg button.on{color:var(--favfg);background:var(--ink);text-decoration:none;border-radius:999px}.seg button{border-radius:999px}
.rz{border-radius:999px;border-color:var(--acc);background:var(--acc);color:#1a0705}
.tip{background:var(--ink);color:var(--favfg);border-radius:12px;box-shadow:0 14px 40px rgba(0,0,0,.55)}
.lg{border-bottom:1px solid var(--line)}.lg:hover:not(.lh){background:var(--panel2)}
.bd{border-radius:999px;border-color:var(--line);background:var(--icbg)}.bd.click{background:var(--acc);border-color:var(--acc);color:#1a0705}.bd.event{background:var(--ink);border-color:var(--ink);color:var(--favfg)}
.logs select,.hmp{border-radius:10px;border-color:var(--line)}.hmp{overflow:hidden}.hmb .empty,.logs>.empty{padding:22px}
.tick{position:sticky;bottom:12px;z-index:30;display:flex;align-items:center;gap:14px;height:46px;margin:16px 0 12px;padding:0 6px 0 16px;border-radius:999px;background:rgba(23,18,16,.86);border:1px solid var(--line);backdrop-filter:blur(12px);box-shadow:0 18px 40px -16px rgba(0,0,0,.8);font-size:13px}
.tick[hidden]{display:none}.tl{display:flex;align-items:center;gap:8px;font-weight:600;white-space:nowrap}.tl i{width:8px;height:8px;border-radius:50%;background:var(--acc);animation:pinga 1.6s infinite}
@keyframes pinga{0%{box-shadow:0 0 0 0 rgba(255,90,54,.6)}70%{box-shadow:0 0 0 8px rgba(255,90,54,0)}100%{box-shadow:0 0 0 0 rgba(255,90,54,0)}}
.tw{flex:1;min-width:0;overflow:hidden;-webkit-mask:linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent);mask:linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent)}
.tkr{display:flex;gap:34px;width:max-content;animation:mq 80s linear infinite}.tick:hover .tkr,.tick:focus-within .tkr{animation-play-state:paused}.tdup{display:flex;gap:34px}
@keyframes mq{to{transform:translateX(-50%)}}
.ti{display:inline-flex;align-items:center;gap:7px;white-space:nowrap;color:var(--dim)}.ti b{color:var(--ink);font-weight:500}.ti small{color:var(--oi-mute)}.ti .bd{font-size:9.5px;padding:1px 6px}
.tm{display:inline-flex;align-items:center;height:34px;padding:0 14px;border-radius:999px;background:var(--icbg);white-space:nowrap}.tm:hover{background:var(--ink);color:var(--favfg)}
.pal{position:fixed;inset:0;z-index:200;display:flex;justify-content:center;align-items:flex-start;padding-top:12vh}.pal[hidden]{display:none}
.pbk{position:absolute;inset:0;background:rgba(6,3,2,.6);backdrop-filter:blur(5px);animation:fade .18s both}
.pbox{position:relative;width:min(580px,92vw);border-radius:20px;background:#1b1412;border:1px solid #3a2a25;box-shadow:0 40px 100px rgba(0,0,0,.65);overflow:hidden;animation:pin .2s cubic-bezier(.2,.8,.2,1) both}
@keyframes pin{from{opacity:0;transform:translateY(-10px) scale(.98)}}
.pin{display:flex;align-items:center;gap:10px;padding:15px 16px;border-bottom:1px solid var(--line);color:var(--acc)}.pin input{flex:1;min-width:0;border:0;background:none;color:var(--ink);font:15px var(--sans)}.pin input:focus-visible{outline:0}.pin:focus-within{box-shadow:inset 0 -2px 0 var(--acc)}
.pls{max-height:min(440px,62vh);overflow:auto;padding:6px}.pg{padding:10px 12px 5px;color:var(--dim);font-size:12px}.pg[hidden],.pi[hidden]{display:none}
.pi{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:12px;font-size:14px}.pi .ico{color:var(--acc);flex-shrink:0}.pi.on{background:#2a1f1b}.pi .pe{margin-left:auto;opacity:0}.pi.on .pe{opacity:1}.pv>span{min-width:0;flex:1}.pv b,.pv small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pv b{font-weight:500}.pv small{color:var(--dim);font-size:12.5px;margin-top:2px}.iss{border-color:var(--acc)!important}.iss .exp{margin-left:auto;padding-bottom:10px}.isn{display:inline-block;min-width:20px;padding:1px 6px;border-radius:10px;background:var(--acc);color:#1a0d09;font-size:12px;text-align:center}.isl{list-style:none;margin:0;padding:0}.isp{margin:0;padding:18px 22px 10px;border-top:1px solid var(--line);font-size:13px;font-weight:500;color:var(--dim)}.is{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;padding:14px 22px;border-top:1px solid var(--line);box-shadow:inset 3px 0 var(--line)}.is.r1{box-shadow:inset 3px 0 var(--acc)}.is>div{flex:1;min-width:min(260px,100%)}.is p{margin:6px 0 2px;font-size:14.5px;overflow-wrap:anywhere}.is small{color:var(--dim)}.gl{border-color:var(--acc)!important;color:var(--acc);display:inline-flex;align-items:center}.isa{display:flex;gap:8px;flex-wrap:wrap}.vl{color:inherit;text-decoration:underline;text-decoration-color:var(--line);text-underline-offset:3px}.vl:hover{color:var(--acc)}.vst{list-style:none;padding-left:0!important}.vst .vd{margin:14px 0 4px;color:var(--dim)}.pv time{color:var(--dim);font-size:12.5px;flex-shrink:0}
.ph{position:relative;overflow:hidden;margin:0 0 16px;padding:34px 30px 30px;border:1px solid rgba(255,120,90,.2);border-radius:28px;background:var(--hero);box-shadow:0 40px 90px -40px rgba(190,50,25,.7);animation:up .6s both}
.ph::before{content:"";position:absolute;right:-60px;top:-170px;width:380px;height:380px;border-radius:50%;background:repeating-conic-gradient(from -90deg,rgba(255,236,228,.55) 0 1.1deg,transparent 1.1deg 4deg);-webkit-mask:radial-gradient(closest-side,transparent 72%,#000 73%,#000 92%,transparent 93%);mask:radial-gradient(closest-side,transparent 72%,#000 73%,#000 92%,transparent 93%);opacity:.45;pointer-events:none;animation:spin 90s linear infinite}.ph>*{position:relative}
@keyframes spin{to{transform:rotate(360deg)}}
.ph h1{font:600 48px/1 var(--sans);letter-spacing:-.045em}.ph .m,.ph .sub{color:#f2d5cc!important}
.btn{border-radius:999px;border-color:var(--line);background:var(--panel)}.btn:hover{border-color:var(--dim)}.btn.p{background:var(--ink);color:var(--favfg);border-color:var(--ink)}.btn.p:hover{background:#fff}
.tools{border:0;height:auto;margin-bottom:16px}.srch{border:1px solid var(--line);border-radius:999px;background:var(--panel);height:46px;width:420px;max-width:100%}.srch:focus-within{border-color:var(--acc)}
.sgrid{gap:16px}.sc{border:1px solid var(--line)!important;border-radius:24px;background:var(--panel);transition:border-color .2s,transform .2s,background .2s;animation:up .5s both}.sc:hover{background:var(--panel2);border-color:rgba(255,90,54,.45)!important;transform:translateY(-2px)}
.sc:nth-child(2){animation-delay:.06s}.sc:nth-child(3){animation-delay:.12s}.sc:nth-child(4){animation-delay:.18s}.sc:nth-child(n+5){animation-delay:.24s}
.spk .ln{stroke:var(--acc)}.spk .s1{stop-color:var(--acc);stop-opacity:.3}.spk .ar{fill:var(--acc)}.scn b{font:600 36px var(--sans);letter-spacing:-.045em}
.sc.add{background:repeating-linear-gradient(135deg,transparent 0 7px,rgba(255,90,54,.07) 7px 8px),var(--panel);border-style:dashed!important}
.sl{border-top:1px dashed var(--line)}.lng{border-color:var(--line);border-radius:999px}.lng:hover{background:var(--ink);color:var(--favfg)}
.inst{gap:16px;min-height:0}.steps{border:1px solid var(--line);border-radius:24px;background:var(--panel);overflow:hidden;align-self:start}.st{border-bottom:1px solid var(--line)}.st:last-child{border:0}.st b{border-radius:50%;border-color:var(--line)}.st.on{background:var(--panel2);color:var(--ink)}.st.on b{border-color:var(--acc);color:var(--acc)}.st.done b{color:#1a0705}
.cwrap{padding:0}.card{border:1px solid var(--line);border-radius:24px;overflow:hidden}.ctabs{border-bottom:1px solid var(--line)}.ctabs a{border-right:1px solid var(--line)}.ctabs a.on{background:var(--ink);color:var(--favfg)}.cbody h3{font:700 20px var(--sans)}
.code{background:#080605;color:#f7ede8;border:1px solid var(--line);border-radius:14px}.code .g{color:var(--acc2)}
.wait{border:1px solid rgba(255,120,90,.25);border-radius:24px;background:var(--hero)}.wait b{font:700 18px var(--sans)}.wait small{color:#f2d5cc}.wait .btn{background:rgba(20,8,6,.5);border-color:rgba(255,220,210,.2)}
.pulse{background:var(--acc);box-shadow:0 0 0 5px rgba(255,90,54,.25)}
.form{border:1px solid var(--line);border-radius:999px;overflow:hidden;background:var(--panel)}.form button{background:var(--ink);color:var(--favfg);border:0}
.login{gap:16px;padding:20px 0;min-height:calc(100vh - 40px)}.lc{border:1px solid var(--line);border-radius:28px;background:var(--panel)}.lc h1{font:600 58px/1.02 var(--sans);letter-spacing:-.05em}.gbtn{border-radius:999px;background:var(--ink);color:var(--favfg);border:0}
.lside{position:relative;overflow:hidden;border-radius:28px;background:var(--hero);border:1px solid rgba(255,120,90,.2)}.lside::before{content:"";position:absolute;right:-120px;top:-120px;width:460px;height:460px;border-radius:50%;background:repeating-conic-gradient(from -90deg,rgba(255,236,228,.6) 0 1.1deg,transparent 1.1deg 4deg);-webkit-mask:radial-gradient(closest-side,transparent 72%,#000 73%,#000 92%,transparent 93%);mask:radial-gradient(closest-side,transparent 72%,#000 73%,#000 92%,transparent 93%);opacity:.5;animation:spin 120s linear infinite}.lside>*{position:relative}.lside .big{font:600 120px/.9 var(--sans);letter-spacing:-.06em}.lside .li{border-top:1px solid rgba(255,220,210,.18)}.lside .li b{color:#ffb08f}.lside .mini{border-color:var(--line);border-radius:14px}
.err h1{font:600 42px/1.05 var(--sans)}
::selection{background:rgba(255,90,54,.4)}
@media (max-width:1180px){.kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.duo{grid-template-columns:minmax(0,1fr)}.top nav,.me .swa{display:none}}
@media (max-width:900px){.frame{padding:0 10px 30px}.app{display:block;padding:8px 10px 84px}.rail{position:fixed;left:10px;right:10px;bottom:10px;top:auto;height:auto;flex-direction:row;z-index:60}.rmk,.meter,.rsep{display:none!important}.rgp{flex-direction:row;width:100%;justify-content:space-between;overflow-x:auto;background:rgba(23,18,16,.92);backdrop-filter:blur(12px)}.ri{width:40px;height:40px;flex-shrink:0}.ri::after{display:none}
.top{height:auto;min-height:54px;flex-wrap:wrap;gap:8px}.crumb{order:5;width:100%}.ask{flex:0 0 auto;margin:0 0 0 auto;padding:0 12px}.askt,.ask kbd{display:none}
.hero{padding:16px 14px 14px;border-radius:24px}.htop{flex-direction:column;align-items:flex-start}.hx{grid-template-columns:minmax(0,1fr);padding:18px 2px 14px;gap:18px}.hh{font-size:40px}.gauge{max-width:420px;width:100%;margin:0 auto}
.kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.trio{grid-template-columns:minmax(0,1fr)}.tick{position:static}.ph{padding:26px 20px}.ph h1{font-size:36px}.login{display:block}.lc{padding:36px 22px}.srch{width:auto;border-right:1px solid var(--line)}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}.tw{overflow-x:auto}}
html,body{overflow-x:clip}
[role=button][tabindex]:focus-visible,.cp:focus-visible,.mx:focus-visible,.ri:focus-visible,.ask:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.k[role=button]:focus-visible{outline-offset:3px;border-radius:18px}
button.cp{border:1px solid var(--line);border-radius:999px;padding:3px 10px;background:var(--panel);cursor:pointer}button.cp:hover{color:var(--ink)}
.pnone{margin:0;padding:18px 14px;color:var(--dim);font-size:13.5px}.pnone[hidden]{display:none}.pnone q{color:var(--ink)}
@media (max-width:900px){.ri[href="/new"]{display:none}.rgp{padding:5px;gap:0}.ri{width:36px;height:36px}}
/* Flags in the country and language rows take the place of the letter tile. */
.ic.fl{background:none;font:13px/1 system-ui,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif;width:18px}
/* Phones: two KPI tiles per row leave no room for the label beside the number, so the number goes under it and the label wraps. */
@media (max-width:640px){.k{flex-direction:column;align-items:flex-start;gap:6px}.kc{display:none}.kt>*{white-space:normal;overflow:visible}.kpis .kv{margin:0;font-size:20px}}
/* Tap targets: the visible look stays the same; the extra reach is an invisible ::after (or padding on the field). */
.skip-link{min-height:40px}
.av{position:relative}.av::after{content:"";position:absolute;inset:-8px}
.lang>summary{position:relative}.lang>summary::after{content:"";position:absolute;inset:-7px -6px}
@media (max-width:760px){.lang-menu a{padding-top:10px;padding-bottom:10px}}
.srch input{padding-top:11px;padding-bottom:11px}
.ol{position:relative}.ol::after{content:"";position:absolute;inset:-13px -11px}
.seg a,.seg button{position:relative;z-index:1}.seg a::after,.seg button::after{content:"";position:absolute;inset:-7px 0}
@media (max-width:760px){.seg a,.seg button{min-width:40px}}
.sw{position:relative}.sw::after{content:"";position:absolute;inset:-4px 0}
.hbg{display:inline-flex;align-items:center;min-height:32px}
@media (max-width:760px){.hbg{min-height:40px}}
/* Segmented buttons extend 7px above their boxes. Keep wrapped rows clear of the checkbox label. */
@media (pointer:coarse){
  #heat .exp{display:flex;flex-wrap:wrap;align-items:center;gap:8px 4px}
  .hbg{min-width:44px;min-height:44px}
}
.logs select{min-height:32px}
@media (max-width:760px){.logs select{min-height:40px}}
/* Devanagari has no glyphs in the mono font, and letter-spacing cuts the line that joins its letters. */
:lang(hi) :is(.m,.kl,.th,.tabs,.seg,.ctl,.btn,.ctabs a,.gbtn,.lang>summary){font-family:var(--sans);letter-spacing:0;text-transform:none}
/* Flisk Sans: text is weight 400 with normal letter-spacing, headlines weight 450 with -0.016em. Buttons and labels keep their weight. */
.logo,.sw,.kv,.ph h1,.scn b,.cbody h3,.wait b,.lc h1,.lside .big,.err h1,.hh,.gv,.mv,.mh h2,.ht{font-weight:450;letter-spacing:-.016em}
/* The remove and Your data pages, and the note about your own visits. */
.acts{display:flex;flex-wrap:wrap;gap:12px;margin-top:22px}.acts .btn{cursor:pointer;color:var(--ink)}.acts .btn.p{color:var(--favfg)}.err h1{overflow-wrap:anywhere}
.dcard{margin-bottom:16px}.dcard ul{margin:0 0 12px;padding-left:18px;color:var(--dim)}.dcard li{margin:6px 0;overflow-wrap:anywhere}.dcard a:not(.btn){color:var(--ink);text-decoration:underline}
.lim{display:flex;justify-content:space-between;gap:16px;padding:10px 0;border-top:1px solid var(--line)}.lim:first-of-type{border-top:0}.lim span{color:var(--dim)}.lim b{white-space:nowrap}.cbody .note{margin:12px 0 0}
.own{margin:18px 4px;color:var(--dim);max-width:640px}.own b{color:var(--ink)}
select:focus-visible,textarea:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
input:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
`;
