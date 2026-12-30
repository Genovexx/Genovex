const $=id=>document.getElementById(id);
let currentPage="overview", tokenCache=[], activeAddress="", activeGenome=null;
const WATCH_KEY="genovex.watchlist.v2";
const fmtMoney=v=>{if(v===null||v===undefined)return "—";let n=Number(v);if(!Number.isFinite(n))return "—";if(n>=1e6)return "$"+(n/1e6).toFixed(2)+"M";if(n>=1e3)return "$"+(n/1e3).toFixed(1)+"K";if(n>=1)return "$"+n.toFixed(3);return "$"+n.toFixed(8).replace(/0+$/,"")};
const fmtNum=v=>v==null?"—":Intl.NumberFormat("en",{notation:"compact",maximumFractionDigits:1}).format(v);
const shortAddr=s=>s?s.slice(0,5)+"…"+s.slice(-5):"—";
const time=s=>s?new Date(s).toLocaleString():"—";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function api(path,opts={}){const r=await fetch(path,{...opts,headers:{"Content-Type":"application/json",...(opts.headers||{})}});if(!r.ok){let d={};try{d=await r.json()}catch{}throw new Error(d.detail||"Request failed ("+r.status+")")}return r.json()}
function toast(msg){const t=$("toast");t.textContent=msg;t.classList.add("show");clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>t.classList.remove("show"),3200)}
function getWatch(){try{return JSON.parse(localStorage.getItem(WATCH_KEY)||"[]")}catch{return []}}
function saveWatch(list){localStorage.setItem(WATCH_KEY,JSON.stringify(list));updateWatchCount()}
function isWatched(addr){return getWatch().some(x=>x.address===addr)}
function updateWatchCount(){$("watchCount").textContent=getWatch().length}
function toggleWatch(t){let list=getWatch();if(list.some(x=>x.address===t.token_address)){list=list.filter(x=>x.address!==t.token_address);toast("Removed from your watchlist")}else{list.unshift({address:t.token_address,name:t.token_name||"Unknown",symbol:t.symbol||"—",savedAt:new Date().toISOString()});toast("Added to your watchlist")}saveWatch(list);if(currentPage==="scanner")loadScanner();if(currentPage==="watchlist")loadWatchlist()}
function showPage(name){currentPage=name;document.querySelectorAll(".page").forEach(p=>p.classList.toggle("active",p.id==="page-"+name));document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.page===name));$("crumb").textContent=name.replace("-"," ").toUpperCase();$("sidebar").classList.remove("open");if(name==="scanner")loadScanner();if(name==="compare")loadCompareOptions();if(name==="risk")loadRisk();if(name==="evolution")loadEvolution();if(name==="vault")loadVault();if(name==="watchlist")loadWatchlist()}
function tokenRow(t,mode="latest"){const tr=document.createElement("tr");let activity=t.genome?.activity_index;tr.innerHTML=`<td class="token-cell">${esc(t.token_name||"Unknown")} <span style="color:var(--muted);font-weight:400">(${esc(t.symbol||"—")})</span></td>${mode==="latest"?`<td>${fmtMoney(t.price_usd)}</td><td>${fmtMoney(t.liquidity_usd)}</td><td>${fmtMoney(t.volume_24h)}</td><td>${activity==null?"—":Number(activity).toFixed(1)}</td>`:`<td>${fmtMoney(t.price_usd)}</td><td>${fmtMoney(t.liquidity_usd)}</td><td>${fmtMoney(t.volume_24h)}</td><td>${fmtNum(t.buys_24h)}</td><td>${fmtNum(t.sells_24h)}</td><td>${activity==null?"—":Number(activity).toFixed(1)}</td><td><button class="watch-btn ${isWatched(t.token_address)?"saved":""}" data-watch="${esc(t.token_address)}">${isWatched(t.token_address)?"★ SAVED":"☆ SAVE"}</button></td>`}`;tr.addEventListener("click",e=>{if(e.target.closest("[data-watch]"))return;openGenome(t.token_address,t.chain_id||"solana")});const w=tr.querySelector("[data-watch]");if(w)w.addEventListener("click",e=>{e.stopPropagation();toggleWatch(t)});return tr}
async function loadDashboard(){try{const d=await api("/api/dashboard");$("observations").textContent=fmtNum(d.observations);$("unique").textContent=fmtNum(d.unique_tokens);$("avgLiq").textContent=fmtMoney(d.average_liquidity);$("vaultCount").textContent=fmtNum(d.observations);$("vaultUnique").textContent=fmtNum(d.unique_tokens);$("lastUpdated").textContent=d.latest.length?"Latest saved observation · "+time(d.latest[0].observed_at):"Waiting for first scan";const tb=$("latestRows");tb.innerHTML="";if(!d.latest.length)tb.innerHTML='<tr><td colspan="5" class="empty">Run a scan to discover tokens.</td></tr>';else d.latest.forEach(t=>tb.appendChild(tokenRow(t)));$("apiStatus").textContent="CONNECTED"}catch(e){$("apiStatus").textContent="OFFLINE";toast(e.message)}}
async function loadScanner(){try{const q=$("search").value||"",sort=$("sort").value;const d=await api(`/api/tokens?q=${encodeURIComponent(q)}&sort=${sort}&limit=500`);tokenCache=d.tokens;$("resultCount").textContent=`${d.tokens.length} TOKENS FOUND`;const tb=$("scannerRows");tb.innerHTML="";if(!d.tokens.length)tb.innerHTML='<tr><td colspan="8" class="empty">No matching tokens. Try a different search or run a fresh scan.</td></tr>';else d.tokens.forEach(t=>tb.appendChild(tokenRow(t,"wide")))}catch(e){toast(e.message)}}
async function loadRisk(){try{const d=await api("/api/risk"),tb=$("riskRows");tb.innerHTML="";if(!d.flags.length)tb.innerHTML='<tr><td colspan="4" class="empty">No observations to screen yet.</td></tr>';d.flags.forEach(f=>{const tr=document.createElement("tr");tr.innerHTML=`<td class="token-cell">${esc(f.token_name)} <span style="color:var(--muted)">(${esc(f.symbol)})</span></td><td><span class="severity ${f.severity}">${f.severity}</span></td><td>${esc(f.flag)}</td><td>${esc(f.reason)}</td>`;tr.addEventListener("click",()=>openGenome(f.token_address,f.chain_id||"solana"));tb.appendChild(tr)})}catch(e){toast(e.message)}}
async function loadEvolution(){try{const d=await api("/api/evolution"),tb=$("evolutionRows");tb.innerHTML="";if(!d.tokens.length)tb.innerHTML='<tr><td colspan="6" class="empty">Repeated observations will appear here after scans.</td></tr>';d.tokens.forEach(t=>{const change=t.price_change_pct;const tr=document.createElement("tr");tr.innerHTML=`<td class="token-cell">${esc(t.token_name)} (${esc(t.symbol)})</td><td>${t.observations}</td><td>${time(t.first_seen)}</td><td>${fmtMoney(t.latest_price)}</td><td>${fmtMoney(t.latest_liquidity)}</td><td style="color:${change==null?"var(--muted)":change>=0?"var(--green)":"var(--red)"}">${change==null?"—":change.toFixed(2)+"%"}</td>`;tr.addEventListener("click",()=>openGenome(t.token_address,t.chain_id||"solana"));tb.appendChild(tr)})}catch(e){toast(e.message)}}
async function loadVault(){try{const d=await api("/api/tokens?limit=500&sort=newest"),tb=$("vaultRows");tb.innerHTML="";if(!d.tokens.length)tb.innerHTML='<tr><td colspan="6" class="empty">No saved observations yet.</td></tr>';d.tokens.forEach(t=>{const tr=document.createElement("tr");tr.innerHTML=`<td class="token-cell">${esc(t.token_name)} (${esc(t.symbol)})</td><td>${shortAddr(t.token_address)}</td><td>${fmtMoney(t.price_usd)}</td><td>${fmtMoney(t.liquidity_usd)}</td><td>${fmtMoney(t.volume_24h)}</td><td>${time(t.observed_at)}</td>`;tr.addEventListener("click",()=>openGenome(t.token_address,t.chain_id||"solana"));tb.appendChild(tr)})}catch(e){toast(e.message)}}
async function loadWatchlist(){const list=getWatch();$("watchHeading").textContent=`Your shortlist · ${list.length}`;const tb=$("watchRows");tb.innerHTML="";if(!list.length){tb.innerHTML='<tr><td colspan="6" class="empty">No saved tokens yet. Use ☆ SAVE in the explorer to add one.</td></tr>';return}let latest={};try{const d=await api("/api/tokens?limit=1000&sort=newest");d.tokens.forEach(t=>latest[t.token_address]=t)}catch{}list.forEach(item=>{const t=latest[item.address];const tr=document.createElement("tr");tr.innerHTML=`<td class="token-cell">${esc(t?.token_name||item.name)} (${esc(t?.symbol||item.symbol)})</td><td>${shortAddr(item.address)}</td><td>${fmtMoney(t?.price_usd)}</td><td>${fmtMoney(t?.liquidity_usd)}</td><td>${t?time(t.observed_at):"Not scanned yet"}</td><td><button class="remove-btn">REMOVE ×</button></td>`;tr.children[0].addEventListener("click",()=>openGenome(item.address));tr.querySelector("button").addEventListener("click",()=>{saveWatch(getWatch().filter(x=>x.address!==item.address));loadWatchlist()});tb.appendChild(tr)})}
async function openGenome(address,chain="solana"){
 try{
  const d=await api("/api/token/"+encodeURIComponent(address)+"?chain="+encodeURIComponent(chain));
  activeAddress=address; activeGenome=d; showPage("genome");
  $("genomeEmpty").hidden=true; $("genomeDetail").hidden=false;
  $("gName").textContent=(d.token_name||"Unknown")+" / "+(d.symbol||"—");
  $("gAddress").textContent=d.token_address; $("gCoverage").textContent=d.genome.coverage+"%";
  const grid=$("geneGrid"); grid.innerHTML="";
  d.genome.genes.forEach((g,i)=>{
   const el=document.createElement("article"); el.className="gene gene-clickable"; el.tabIndex=0;
   el.setAttribute("role","button"); el.setAttribute("aria-label","More about "+g.name);
   el.innerHTML=`<div class="gene-topline"><h4>${esc(g.name)}</h4><span class="gene-open">DETAIL ↗</span></div>${g.score==null?'<div class="missing">NOT CONNECTED</div>':`<div class="score">${g.score.toFixed(1)}<small style="font-size:10px;color:var(--muted)"> / 100</small></div><div class="gene-meter"><span style="width:${Math.max(0,Math.min(100,g.score))}%"></span></div>`}<p>${esc(g.meaning)}</p>`;
   const show=()=>showGeneDetail(g);
   el.addEventListener("click",show); el.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();show()}});
   grid.appendChild(el);
  });
  renderRadar(d.genome.genes); renderHistory(d.history||[]);
  const noteKey="genovex.notes."+address; $("tokenNotes").value=localStorage.getItem(noteKey)||"";
  $("saveNotes").onclick=()=>{localStorage.setItem(noteKey,$("tokenNotes").value);toast("Research notes saved in this browser")};
 }catch(e){toast(e.message)}
}
function showGeneDetail(g){
 const overlay=document.createElement("div"); overlay.className="detail-overlay";
 overlay.innerHTML=`<div class="detail-modal" role="dialog" aria-modal="true"><button class="modal-close" aria-label="Close">×</button><div class="eyebrow">GENOME TRAIT / EXPLAINED</div><h2>${esc(g.name)}</h2><div class="modal-score">${g.score==null?"NOT CONNECTED":g.score.toFixed(1)+" / 100"}</div><p>${esc(g.meaning)}</p><div class="method-note"><b>How to read this</b><br>${g.score==null?"GENOVEX does not currently have a connected source for this trait. It is intentionally left unavailable rather than shown as zero.":"This is a descriptive transformation of provider-reported market data, not a probability of success or a safety rating. Compare it with the underlying market context."}</div><button class="primary-btn modal-done">GOT IT</button></div>`;
 document.body.appendChild(overlay);
 const close=()=>overlay.remove(); overlay.querySelector(".modal-close").onclick=close; overlay.querySelector(".modal-done").onclick=close;
 overlay.addEventListener("click",e=>{if(e.target===overlay)close()});
}
function renderRadar(genes){
 const el=$("radarChart"); if(!el)return;
 const known=genes.filter(g=>g.score!=null);
 if(!known.length){el.innerHTML='<div class="chart-empty">No measurable traits available yet.</div>';return}
 const cx=180,cy=150,r=112,n=genes.length;
 const point=(i,v)=>{const a=(-Math.PI/2)+(Math.PI*2*i/n);const rr=r*v/100;return [cx+Math.cos(a)*rr,cy+Math.sin(a)*rr]};
 let rings=[25,50,75,100].map(v=>`<polygon points="${genes.map((g,i)=>point(i,v).join(",")).join(" ")}" class="radar-ring"/>`).join("");
 let axes=genes.map((g,i)=>{const p=point(i,100),label=point(i,124);return `<line x1="${cx}" y1="${cy}" x2="${p[0]}" y2="${p[1]}" class="radar-axis"/><text x="${label[0]}" y="${label[1]}" class="radar-label" text-anchor="middle">${esc(g.name.replace("24h ",""))}</text>`}).join("");
 let dots=genes.map((g,i)=>g.score==null?"":`<circle cx="${point(i,g.score)[0]}" cy="${point(i,g.score)[1]}" r="4" class="radar-dot"><title>${esc(g.name)}: ${g.score.toFixed(1)}</title></circle>`).join("");
 el.innerHTML=`<svg viewBox="0 0 360 310" role="img" aria-label="Radar chart of observed token genome traits">${rings}${axes}${dots}<circle cx="${cx}" cy="${cy}" r="2" class="radar-center"/></svg><p class="chart-caption">${known.length} of ${genes.length} traits plotted. Unavailable traits are not scored.</p>`;
}
function renderHistory(history){
 const el=$("tokenHistoryChart"); if(!el)return;
 const valid=history.filter(x=>x.price_usd!=null||x.liquidity_usd!=null);
 $("historyCount").textContent=`${valid.length} observation${valid.length===1?"":"s"}`;
 if(valid.length<2){el.innerHTML='<div class="chart-empty">Run additional scans over time to build an interactive history.</div>';return}
 const w=760,h=190,pad=28;
 const series=(key)=>{
  const vals=valid.map(x=>Number(x[key])).filter(Number.isFinite);
  if(!vals.length)return null;
  const min=Math.min(...vals),max=Math.max(...vals),lo=min===max?min*.9:min,hi=min===max?max*1.1:max;
  const pts=valid.map((x,i)=>{const v=Number(x[key]);if(!Number.isFinite(v))return null;return [pad+i*(w-2*pad)/(valid.length-1),h-pad-((v-lo)/(hi-lo||1))*(h-2*pad)]}).filter(Boolean);
  return {pts,min,max,path:pts.map((p,i)=>(i?"L":"M")+p.join(" ")).join(" ")};
 };
 const price=series("price_usd"),liq=series("liquidity_usd");
 const pricePath=price?`<path d="${price.path}" class="history-line"/>${price.pts.map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="3" class="history-point"/>`).join("")}`:"";
 const liqPath=liq?`<path d="${liq.path}" class="history-liquidity"/>`:"";
 el.innerHTML=`<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Historical token price and liquidity observations"><line x1="${pad}" y1="${pad}" x2="${pad}" y2="${h-pad}" class="history-axis"/><line x1="${pad}" y1="${h-pad}" x2="${w-pad}" y2="${h-pad}" class="history-axis"/>${pricePath}${liqPath}<text x="${pad}" y="15" class="history-label">Price: ${esc(fmtMoney(price?.max))}</text><text x="${w-pad}" y="15" text-anchor="end" class="history-label">Liquidity: ${esc(fmtMoney(liq?.max))}</text></svg>`;
}
async function loadCompareOptions(){
 try{
  const d=await api("/api/tokens?limit=500&sort=newest"); tokenCache=d.tokens;
  ["compareA","compareB","compareC"].forEach(id=>{
   const sel=$(id),keep=sel.value;sel.innerHTML='<option value="">Choose a token…</option>';
   d.tokens.forEach(t=>{const o=document.createElement("option");o.value=t.token_address;o.textContent=`${t.token_name||"Unknown"} (${t.symbol||"—"}) · ${shortAddr(t.token_address)}`;sel.appendChild(o)});
   sel.value=keep;
  });
 }catch(e){toast(e.message)}
}
async function runCompare(){
 const ids=["compareA","compareB","compareC"].map(id=>$(id).value).filter(Boolean);
 if(ids.length<2){toast("Choose at least two tokens to compare");return}
 if(new Set(ids).size!==ids.length){toast("Choose different tokens for each column");return}
 const results=$("compareResults");results.innerHTML='<article class="panel"><div class="chart-empty">Loading token profiles…</div></article>';
 try{
  const tokens=await Promise.all(ids.map(async id=>api("/api/token/"+encodeURIComponent(id))));
  const genes=tokens[0].genome.genes;
  const rows=genes.map((g,i)=>`<tr><th>${esc(g.name)}</th>${tokens.map(t=>{const x=t.genome.genes[i];return `<td>${x.score==null?'<span class="missing">NOT CONNECTED</span>':x.score.toFixed(1)+" / 100"}</td>`}).join("")}</tr>`).join("");
  results.innerHTML=`<article class="panel compare-table-panel"><div class="panel-head"><div><div class="eyebrow">COMPARISON RESULTS</div><h3>${tokens.length} token profiles</h3></div><span class="muted">Latest stored observations</span></div><div class="table-wrap"><table class="compare-table"><thead><tr><th>TRAIT</th>${tokens.map(t=>`<th>${esc(t.token_name||"Unknown")}<small>${esc(t.symbol||"—")}</small></th>`).join("")}</tr></thead><tbody>${rows}<tr><th>Data coverage</th>${tokens.map(t=>`<td class="coverage-cell">${t.genome.coverage}%</td>`).join("")}</tr><tr><th>Price</th>${tokens.map(t=>`<td>${fmtMoney(t.price_usd)}</td>`).join("")}</tr><tr><th>Liquidity</th>${tokens.map(t=>`<td>${fmtMoney(t.liquidity_usd)}</td>`).join("")}</tr><tr><th>24h volume</th>${tokens.map(t=>`<td>${fmtMoney(t.volume_24h)}</td>`).join("")}</tr></tbody></table></div><p class="footnote">Scores are descriptive indicators. This comparison does not rank tokens or assess safety.</p></article>`;
 }catch(e){results.innerHTML=`<article class="panel"><p class="chart-empty">${esc(e.message)}</p></article>`}
}

async function scan(){const b=$("scanBtn");b.disabled=true;$("scanState").textContent="SCANNING";$("scanSub").textContent="Fetching Solana profiles";$("scanProgress").classList.add("show");try{const d=await api("/api/scan",{method:"POST"});$("scanState").textContent="COMPLETE";$("scanSub").textContent=`Saved ${d.saved} token snapshots`;toast(`Scan complete · ${d.saved} observations saved`);await loadDashboard();if(currentPage==="scanner")await loadScanner();if(currentPage==="risk")await loadRisk();if(currentPage==="evolution")await loadEvolution();if(currentPage==="watchlist")await loadWatchlist()}catch(e){$("scanState").textContent="ERROR";$("scanSub").textContent="Scan could not complete";toast(e.message)}finally{b.disabled=false;$("scanProgress").classList.remove("show")}}
document.querySelectorAll(".nav-item").forEach(b=>b.addEventListener("click",()=>showPage(b.dataset.page)));
document.querySelectorAll("[data-goto]").forEach(b=>b.addEventListener("click",()=>showPage(b.dataset.goto)));
$("scanBtn").addEventListener("click",scan);$("heroScan").addEventListener("click",scan);
$("search").addEventListener("input",()=>{clearTimeout(window.searchTimer);window.searchTimer=setTimeout(loadScanner,220)});$("sort").addEventListener("change",loadScanner);
$("clearSearch").addEventListener("click",()=>{$("search").value="";loadScanner()});
$("menuBtn").addEventListener("click",()=>$("sidebar").classList.toggle("open"));
$("copyAddress").addEventListener("click",async()=>{if(!activeAddress)return;try{await navigator.clipboard.writeText(activeAddress);toast("Contract address copied")}catch{toast("Clipboard access is unavailable in this browser")}});
$("exportWatch").addEventListener("click",()=>{const list=getWatch();if(!list.length){toast("Your watchlist is empty");return}const blob=new Blob([list.map(x=>x.address).join("\n")],{type:"text/plain"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="genovex-watchlist.txt";a.click();URL.revokeObjectURL(url)});
updateWatchCount();
(async()=>{try{await api("/api/health");$("apiStatus").textContent="CONNECTED";await loadDashboard()}catch(e){$("apiStatus").textContent="OFFLINE";toast("GENOVEX API is currently unavailable")}})();

$("runCompare").addEventListener("click",runCompare);


// GENOVEX 2.2 — X Layer research workflow
async function loadXLayerFeed(){
 const body=$("xlayerRows"); if(!body)return;
 try{
  const d=await api("/api/tokens?q=&sort=newest&limit=250");
  const rows=(d.tokens||[]).filter(t=>String(t.chain_id||"").toLowerCase()==="xlayer");
  $("xlayerCount").textContent=rows.length+" OBSERVED TOKENS";
  body.innerHTML=rows.length?rows.map(t=>`<tr><td><b class="xlayer-token">${esc(t.token_name||"Unknown")}</b><small>${esc(t.symbol||"—")}</small></td><td class="mono">${esc(shortAddr(t.token_address))}</td><td>${fmtMoney(t.price_usd)}</td><td>${fmtMoney(t.liquidity_usd)}</td><td>${fmtMoney(t.volume_24h)}</td><td>${esc(time(t.observed_at))}</td></tr>`).join(""):`<tr><td colspan="6" class="empty">No X Layer observations yet. Run discovery or look up a contract.</td></tr>`;
 }catch(e){body.innerHTML=`<tr><td colspan="6" class="empty">${esc(e.message)}</td></tr>`}
}
async function checkXLayer(){
 const el=$("xlayerStatus");if(!el)return;
 try{const d=await api("/api/xlayer/health");el.textContent=d.status==="connected"?"CONNECTED · CHAIN ID 196":d.status==="unexpected_chain"?"UNEXPECTED NETWORK · RECEIVED CHAIN "+d.chain_id:"RPC UNAVAILABLE · "+(d.detail||"Try again later");}
 catch(e){el.textContent="NETWORK CHECK FAILED · "+e.message}
}
async function runXLayerScan(){
 const b=$("xlayerScan");b.disabled=true;b.textContent="DISCOVERING…";
 try{const d=await api("/api/xlayer/scan",{method:"POST"});toast(`X Layer discovery finished · ${d.saved} saved, ${d.failed_or_empty} unavailable`);await loadXLayerFeed();}
 catch(e){toast("X Layer discovery: "+e.message)}
 finally{b.disabled=false;b.textContent="DISCOVER LATEST TOKENS ↻"}
}
async function lookupXLayer(){
 const address=$("xlayerAddress").value.trim(),b=$("xlayerLookup");
 if(!address){toast("Paste an X Layer contract address first");return}
 b.disabled=true;b.textContent="LOOKING UP…";
 try{const d=await api("/api/xlayer/lookup/"+encodeURIComponent(address),{method:"POST"});toast("Token observed and saved · "+(d.token.symbol||d.token.name));$("xlayerAddress").value="";await loadXLayerFeed();}
 catch(e){toast(e.message)}
 finally{b.disabled=false;b.textContent="LOOK UP TOKEN ↗"}
}
if($("xlayerScan"))$("xlayerScan").addEventListener("click",runXLayerScan);
if($("xlayerLookup"))$("xlayerLookup").addEventListener("click",lookupXLayer);
if($("xlayerAddress"))$("xlayerAddress").addEventListener("keydown",e=>{if(e.key==="Enter")lookupXLayer()});
const originalShowPage=showPage;
showPage=function(page){originalShowPage(page);if(page==="xlayer"){checkXLayer();loadXLayerFeed()}};
