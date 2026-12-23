const {useState:S,useEffect:E,useRef:R,useMemo:M}=React,html=htm.bind(React.createElement);
const URL_="wss://api.derivws.com/trading/v1/options/ws/public";
const TF={"1m":[60,900],"5m":[300,3600],"15m":[900,3600],"30m":[1800,14400],"1H":[3600,14400],"4H":[14400,86400],"1D":[86400,604800],"1W":[604800,604800]};
const SYM="frxXAUUSD",nameOf=()=>"XAU/USD";
// Paper trading rules. 1 oz = 0.01 lot: a $1 move in gold = $1.
const K={start:200,spread:.3,tp:5,sl:4,max:2,day:12,floor:170,cool:18e5};
const fresh=()=>({bal:K.start,on:false,open:[],hist:[],streak:0,pause:0,bar:0,note:"Press Start to begin"});
const pnl=(t,p)=>(t.d=="BUY"?p-t.e:t.e-p)-K.spread;
const today=(b,now)=>b.hist.filter(h=>new Date(h.at).toDateString()==new Date(now).toDateString()).reduce((a,h)=>a+h.v,0);
function shut(b,t,p,now){const v=pnl(t,p);let streak=v<0?b.streak+1:0,pause=b.pause;if(streak>=2){pause=now+K.cool;streak=0}
 return{...b,bal:b.bal+v,streak,pause,open:b.open.filter(x=>x!==t),hist:[{...t,x:p,v,at:now},...b.hist].slice(0,500)}}
function step(b,{price,now,live,sig,bar,block}){
 const say=(x,note)=>x.note==note?x:{...x,note};
 if(!live)return b.on?say(b,"Waiting for a live price (market may be closed)"):b;
 let n=b;for(const t of b.open){const v=pnl(t,price);if(v>=K.tp||v<=-K.sl)n=shut(n,t,price,now)}
 if(n.bal+n.open.reduce((a,t)=>a+pnl(t,price),0)<=K.floor){for(const t of n.open)n=shut(n,t,price,now);return{...n,on:false,note:`Account protection: balance reached $${K.floor}. Bot stopped.`}}
 if(!n.on)return n;
 const worst=K.sl*(n.open.length+1);
 if(n.bal-worst<K.floor)return say(n,"Paused: next loss could break the account floor");
 if(today(n,now)-worst < -K.day)return say(n,"Paused: daily loss limit, resumes tomorrow");
 if(now<n.pause)return say(n,"Cooling off for 30 min after 2 losses in a row");
 if(n.open.length>=K.max)return say(n,"2 trades open, managing them");
 if(block)return say(n,block);
 if(!sig||bar==n.bar||n.open.some(t=>t.d!=sig))return say(n,"Scanning for a setup");
 return{...n,bar,open:[...n.open,{id:now,d:sig,e:price}],note:`Opened ${sig}`}}
const loadBot=()=>{try{return{...fresh(),...JSON.parse(localStorage.getItem("bot")),on:false,note:"Stopped. Press Start to resume"}}catch{return fresh()}};
let installEvt=null;addEventListener("beforeinstallprompt",e=>{e.preventDefault();installEvt=e});
navigator.serviceWorker?.register("sw.js");
const dec=p=>p>1000?2:p>20?3:5;
const load=(k,v)=>{try{return localStorage.getItem(k)||v}catch{return v}},save=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
const req=(sym,g,id,sub)=>JSON.stringify({ticks_history:sym,style:"candles",granularity:Math.min(g,86400),count:g==604800?2000:400,end:"latest",req_id:id,...(sub&&{subscribe:1})});

function useFeed(sym,tf,nonce){const [d,set]=S({raw:[],htf:[],status:"Connecting…"});
 E(()=>{let ws,dead,timer,live=true,raw=[],htf=[],at=Date.now();const [g,hg]=TF[tf];set({raw,htf,status:"Connecting…"});
  const push=status=>set({raw:[...raw],htf,status,at});
  const open=()=>{ws=new WebSocket(URL_);ws.onopen=()=>{ws.send(req(sym,g,1,live));ws.send(req(sym,hg,2))};
   ws.onmessage=e=>{const m=JSON.parse(e.data);if(dead)return;
    if(m.error){if(live&&m.req_id==1){live=false;ws.send(req(sym,g,1))}else set(x=>({...x,status:"⚠️ "+m.error.message}));return}
    if(m.candles){if(m.req_id==1)raw=parse(m.candles);else htf=agg(parse(m.candles),hg)}
    if(m.ohlc){const c=parse([m.ohlc])[0],p=raw[raw.length-1];if(p&&p.t==c.t)raw[raw.length-1]=c;else raw.push(c);if(raw.length>2100)raw.shift()}
    if(m.candles||m.ohlc){at=Date.now();push(live?"🟢 Live":"⏸ Market closed or no stream: last prices")}};
   ws.onclose=()=>{if(!dead){set(x=>({...x,status:"Reconnecting…"}));timer=setTimeout(open,3000)}}};
  open();const ping=setInterval(()=>{if(ws.readyState!=1)return;if(Date.now()-at>60000){live=true;ws.close()}else ws.send('{"ping":1}')},20000);
  return()=>{dead=true;clearInterval(ping);clearTimeout(timer);ws.close()}},[sym,tf,nonce]);
 return d}

function Chart({id,bars,set,T,fc,lines}){const el=R(),o=R({});
 E(()=>{const c=LightweightCharts.createChart(el.current,{autoSize:true,layout:{background:{color:"#121826"},textColor:"#e6e9f0"},grid:{vertLines:{color:"#1b2337"},horzLines:{color:"#1b2337"}},timeScale:{timeVisible:true}});
  const line=(color,style)=>c.addLineSeries({color,lineWidth:1,lineStyle:style,priceLineVisible:false,lastValueVisible:false});
  o.current={c,s:c.addCandlestickSeries(),e:[["#f5a623",20],["#3b82f6",50],["#a78bfa",200]].map(([col,n])=>[line(col),n]),f:line("#fff",2),pl:[],key:null};return()=>c.remove()},[]);
 E(()=>{const x=o.current;if(!bars.length){x.s.setData([]);x.f.setData([]);x.e.forEach(([s])=>s.setData([]));x.key=null;return}
  const data=bars.map(b=>({time:b.t,open:b.o,high:b.h,low:b.l,close:b.c})),d=dec(last(bars).c),key=id+bars.length+last(bars).t;
  if(x.key!=key){x.s.applyOptions({priceFormat:{type:"price",precision:d,minMove:10**-d}});x.s.setData(data);if(!x.key)x.c.timeScale().fitContent();x.key=key}else x.s.update(last(data));
  const cl=bars.map(b=>b.c);x.e.forEach(([s,n])=>s.setData(lines?ema(cl,n).map((v,i)=>({time:bars[i].t,value:v})):[]));
  const step=last(bars).t-bars[bars.length-2].t;x.f.setData(fc&&lines?[last(bars).c,...fc].map((v,i)=>({time:last(bars).t+i*step,value:v})):[]);
  x.pl.forEach(p=>x.s.removePriceLine(p));
  const L=[...(set?[[set.entry,"#3b82f6","ENTRY"],[set.sl,"#ea3943","SL"],...set.tp.map((p,i)=>[p,"#16c784","TP"+(i+1)])]:[]),...(lines&&T?[...T.sup.map(p=>[p,"#16c78488","S"]),...T.res.map(p=>[p,"#ea394388","R"])]:[])];
  x.pl=L.map(([price,color,title])=>x.s.createPriceLine({price,color,title,lineStyle:2,lineWidth:1}))},[bars,set,fc,lines]);
 return html`<div class="c"><div id="chart" ref=${el}></div></div>`}

function App(){
 const [tf,setTf]=S(load("tf","15m")),[nonce,setNonce]=S(0),[tab,setTab]=S("Forecast"),[lines,setLines]=S(true),[sound,setSound]=S(false),[news,setNews]=S([]),[bot,setBot]=S(loadBot),[risk,setRisk]=S(1),[now,setNow]=S(Date.now());
 const sym=SYM,{raw,htf,status,at}=useFeed(sym,tf,nonce),[g]=TF[tf];
 const bars=M(()=>agg(raw,g),[raw]),closed=bars.slice(0,-1),ready=closed.length>=60;
 const A=M(()=>{if(!ready)return null;const T=trend(closed),V=reversal(closed),c=closed.map(b=>b.c),drift=(last(c)-c[c.length-11])/10,rev=V.conf>=50?(V.dir=="BUY"?1:-1)*T.atr*.15*V.conf/100:0;let y=last(c);
  return{T,V,set:V.set||T.set,hist:study(closed),fc:Array.from({length:10},(_,k)=>y+=(drift*.5+rev)*.85**k)}},[sym,tf,ready&&last(closed).t]);
 const price=bars.length?last(bars).c:null,prev=R(),dir=price>prev.current?"up":price<prev.current?"down":"";E(()=>{prev.current=price},[price]);
 E(()=>{save("tf",tf)},[tf]);
 E(()=>save("bot",JSON.stringify(bot)),[bot]);
 E(()=>{const t=setInterval(()=>setNow(Date.now()),1000);fetch("/api/news").then(r=>r.json()).then(setNews).catch(()=>{});return()=>clearInterval(t)},[nonce]);
 const set=A&&A.set,sig=set?set.dir:"NO TRADE";
 E(()=>{if(!set)return;const msg=`${nameOf(sym)} ${set.dir}, entry ${set.entry.toFixed(dec(set.entry))}`;
  if(sound){navigator.vibrate?.(200);const a=new AudioContext(),o=a.createOscillator();o.connect(a.destination);o.start();o.stop(a.currentTime+.25);if(window.Notification?.permission=="granted")navigator.serviceWorker.ready.then(r=>r.showNotification(msg,{icon:"icon.png"}))}},[set&&set.entry]);
 const f=v=>v.toFixed(dec(price)),card=(l,v,k="")=>html`<div class="c"><small>${l}</small><b class=${"v "+k}>${v}</b></div>`;
 let ht="Unknown";if(htf.length>50){const c=htf.map(b=>b.c),a=last(ema(c,20)),b=last(ema(c,50));ht=last(c)>a&&a>b?"Bullish":last(c)<a&&a<b?"Bearish":"Ranging"}
 const warns=[];if(A){const {V}=A;if(V.conf>=50)warns.push(`🔄 Possible ${V.dir=="BUY"?"bullish":"bearish"} reversal (${V.conf}%)${V.set?"":", not confirmed"}`);
  if(set&&(set.dir=="BUY"?ht=="Bearish":ht=="Bullish"))warns.push(`⚠️ ${set.dir} is against the higher timeframe (${ht})`);if(set&&(set.dir=="BUY"?price<=set.sl:price>=set.sl))warns.push("⛔ Price passed the stop. Setup invalid.")}
 const left=Math.max(0,g-Math.floor(now/1000-(bars.length?last(bars).t:0))),conf=A?(set?set.conf:Math.max(A.T.conf,A.V.conf)):0;
 const base=sym.slice(3,6),quote=sym.slice(6),codes=/^cry|XAU|XAG/.test(sym)?["USD"]:[base,quote],events=news.filter(e=>codes.includes(e.country)&&Date.parse(e.date)>now-216e5).slice(0,8);
 const live=!!price&&status.startsWith("🟢")&&now-at<30000,bal=bot.bal;
 const block=events.some(e=>e.impact=="High"&&Math.abs(Date.parse(e.date)-now)<18e5)?"Paused around high-impact USD news":set&&(set.dir=="BUY"?ht=="Bearish":ht=="Bullish")?"Skipping: signal is against the higher timeframe":"";
 const ctx={price,now,live,sig:set&&set.dir,bar:closed.length?last(closed).t:0,block};
 E(()=>setBot(b=>step(b,ctx)),[price,now,bot.on]);
 E(()=>{if(!bot.on)return;let l;const lock=()=>navigator.wakeLock?.request("screen").then(x=>l=x).catch(()=>{});lock();document.addEventListener("visibilitychange",lock);return()=>{document.removeEventListener("visibilitychange",lock);l?.release()}},[bot.on]);
 const start=()=>setBot(b=>({...b,on:true,note:"Scanning for a setup"}));
 const stop=()=>setBot(b=>{let n=b;if(live)for(const t of b.open)n=shut(n,t,price,Date.now());return{...n,on:false,note:n.open.length?"Stopped. Open trades close at TP or SL when prices return":"Stopped"}});
 const install=async()=>{if(installEvt){installEvt.prompt();await installEvt.userChoice;installEvt=null}else alert(/iphone|ipad|ipod/i.test(navigator.userAgent)?"In Safari: tap Share, then Add to Home Screen.":"Open your browser menu and choose Install app or Add to Home screen.")};
 const installed=matchMedia("(display-mode: standalone)").matches||navigator.standalone;
 const wins=bot.hist.filter(h=>h.v>0).length,money=v=>(v<0?"-$":"$")+Math.abs(v).toFixed(2),tone=v=>v<0?"down":"up";
 const report=A&&`PAIR: ${nameOf(sym)}\nTIMEFRAME: ${tf}\nSIGNAL: ${sig}${set?`\nENTRY: ${f(set.entry)}\nSL: ${f(set.sl)}\nTP: ${set.tp.map(f).join(" / ")}\nCONFIDENCE: ${conf}%`:""}\nTREND: ${A.T.structure}\n${warns.join("\n")}\nNot financial advice.`;

 return html`<h2>📊 Emevine Gold Bot</h2>
 ${!installed&&html`<button class="on" onClick=${install}>⬇ Install app</button>`}
 <div class="c"><small>Paper balance · XAU/USD</small><b class="big" style=${{display:"block"}}>${money(bal)}</b>
  <button class="go" disabled=${bot.on} onClick=${start}>▶ Start</button><button class="halt" disabled=${!bot.on} onClick=${stop}>■ Stop</button>
  <div>${bot.on?"🟢 Running":"⚪ Stopped"}: ${bot.note}</div><small>Keep this app open while the bot runs. Take profit $${K.tp}, stop loss $${K.sl}, max ${K.max} open.</small></div>
 <div class="g">${card("Today",money(today(bot,now)),tone(today(bot,now)))}${card("All time",money(bal-K.start),tone(bal-K.start))}${card("Closed trades",bot.hist.length)}${card("Actual win rate",bot.hist.length?Math.round(wins/bot.hist.length*100)+"%":"—")}</div>
 ${bot.open.map(t=>html`<div key=${t.id} class="c"><b class=${t.d}>${t.d}</b> at ${f(t.e)}: ${price?html`<b class=${tone(pnl(t,price))}>${money(pnl(t,price))}</b>`:"…"}</div>`)}
 ${bot.hist.length>0&&html`<details class="c"><summary>Trade history</summary>${bot.hist.slice(0,30).map(h=>html`<div key=${h.id}>${new Date(h.at).toLocaleString()} ${h.d} ${f(h.e)} to ${f(h.x)} <span class=${tone(h.v)}>${money(h.v)}</span></div>`)}<button disabled=${bot.on} onClick=${()=>confirm("Reset to $200 and clear history?")&&setBot(fresh())}>Reset account</button></details>`}
 <div class="row">${Object.keys(TF).map(k=>html`<button key=${k} class=${k==tf?"on":""} onClick=${()=>setTf(k)}>${k}</button>`)}</div>
 <button onClick=${()=>setNonce(nonce+1)}>🔄</button><button class=${lines?"on":""} onClick=${()=>setLines(!lines)}>Overlays</button>
 <button class=${sound?"on":""} onClick=${()=>{window.Notification?.requestPermission();setSound(!sound)}}>🔔 Alerts</button>
 <div class="c"><small>${nameOf(sym)} · ${status}</small><div class=${"big "+dir}>${price?f(price):"—"} ${dir=="up"?"▲":dir=="down"?"▼":""}</div><small>Candle closes in ${Math.floor(left/3600)}h ${Math.floor(left/60)%60}m ${left%60}s</small></div>
 ${A&&html`<div class="c"><b class=${"v "+sig}>${sig}${set?" · "+set.type:""}</b><small>Confidence score ${conf}%</small><div class="bar"><i style=${{width:conf+"%"}}></i></div></div>
   ${set&&html`<div class="g">${card("Entry",f(set.entry))}${card("Stop Loss",f(set.sl),"down")}${set.tp.map((v,i)=>html`<${React.Fragment} key=${i}>${card("TP"+(i+1),f(v),"up")}<//>`)}${card("R:R to TP2","1 : 2")}</div>`}`}
 ${warns.map(w=>html`<div key=${w} class="c w">${w}</div>`)}
 <${Chart} key=${sym+tf} id=${sym+tf} bars=${bars} set=${set} T=${A?.T} fc=${A?.fc} lines=${lines}/>
 <div class="row">${["Forecast","Analysis","Risk","News"].map(t=>html`<button key=${t} class=${t==tab?"on":""} onClick=${()=>setTab(t)}>${t}</button>`)}</div>
 ${!A?html`<div class="c">Waiting for candle data…</div>`:tab=="Forecast"?html`<div class="c">🔮 Next 10 candles: drifting to about ${f(last(A.fc))} (±${f(A.T.atr*3.2)}). A projection only.<br/>🧪 Last 200 candles: ${A.hist} (ignores spread).</div>`
 :tab=="Analysis"?html`<div class="g">${card("Trend",A.T.structure)}${card("Higher TF",ht)}${card("RSI 14",A.T.rsi.toFixed(1))}${card("Trend score",A.T.score)}</div>
   <div class="c">Support <span class="up">${A.T.sup.map(f).join(" · ")||"none"}</span><br/>Resistance <span class="down">${A.T.res.map(f).join(" · ")||"none"}</span></div>
   <div class="c">${[...A.T.why,...A.V.why].map((w,i)=>html`<div key=${i}>✔ ${w}</div>`)}</div><button onClick=${()=>navigator.clipboard.writeText(report)}>📋 Copy report</button>`
 :tab=="Risk"?html`<div class="c">Balance ${money(bal)}<br/>Risk ${risk}% <input type="range" min="0.25" max="2" step="0.25" value=${risk} onInput=${e=>setRisk(+e.target.value)}/>
   <b class="v">Max loss: ${(bal*risk/100).toFixed(2)}</b>${set&&sym.endsWith("USD")?`Size: ${(bal*risk/100/Math.abs(set.entry-set.sl)).toPrecision(3)} units of ${base} (USD account, before spread)`:"Unit size shows for USD-quoted pairs with an active setup."}</div>`
 :events.length?events.map((e,i)=>{const k=RIPPLE.find(k=>e.title.toLowerCase().includes(k)),inv=k=="unemployment",up=(codes.length==1||e.country==quote)==inv;
   return html`<div key=${i} class="c">${e.impact=="High"?"🔴":"🟠"} <b>${e.country} · ${e.title}</b><br/><small>${new Date(e.date).toLocaleString()} · Forecast ${e.forecast||"n/a"} · Previous ${e.previous||"n/a"}</small>${k&&html`<div>💡 A ${inv?"higher":"stronger"} figure than forecast usually pushes this pair ${up?"UP":"DOWN"}.</div>`}</div>`}):html`<div class="c">No events available.</div>`}
 <small>Educational tool, not financial advice. Confidence is a rule score, not a win probability.</small>`}
ReactDOM.createRoot(document.getElementById("root")).render(html`<${App}/>`);
