import engine from "../../engine.js";
import {candles,read,update,step} from "./api.mjs";
const G={"1m":60,"5m":300,"15m":900,"30m":1800,"1H":3600,"4H":14400,"1D":86400,"1W":604800};
export default async()=>{const mins=await candles(60,120);
 for(const n of [1,2]){const u=await read(n);if(!u.on&&!u.open.length)continue;
  const c=(await candles(G[u.tf],400)).slice(0,-1);
  const set=engine.crt(c)||engine.reversal(c).set||engine.trend(c).set;
  await update(n,u=>step(u,mins,set&&set.dir,c[c.length-1].t))}};
export const config={schedule:"* * * * *"};
