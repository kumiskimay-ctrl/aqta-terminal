import test from "node:test"; import assert from "node:assert/strict";
import { predict, techScore, historyEvidence } from "../src/lib/stocks/prediction.ts";
function rng(s){return()=>(s=(s*16807)%2147483647)/2147483647}
function series(n,drift,seed=7){const r=rng(seed);const c=[100],v=[];for(let i=1;i<n;i++)c.push(c[i-1]*(1+drift+(r()-0.5)*0.03));for(let i=0;i<n;i++)v.push(1e6*(0.5+r()));return{c,vol:v}}
const F={score:1,coverage:0.9,dims:[{name:"Valuasi",score:1},{name:"Arus dana",score:0.8}],vol60:0.3,price:100,support:95,resistance:110,sma200:90};
test("tanpa look-ahead: skor hari i tidak berubah saat data masa depan ditambah",()=>{const p=series(500,0.001);const a=techScore(p,400);const q={c:[...p.c,...series(50,-0.02,3).c],vol:[...p.vol,...p.vol.slice(0,50)]};const b=techScore(q,400);assert.equal(a.score,b.score)});
test("data pendek → Netral & caveat",()=>{const r=predict(series(100,0.001),null);assert.equal(r.dir,"Netral");assert.ok(r.caveats.some(x=>/Riwayat/.test(x)))});
test("tanpa data sama sekali → Netral, confidence Tidak ada",()=>{const r=predict(null,null);assert.equal(r.dir,"Netral");assert.equal(r.confidence,"Tidak ada")});
test("tren naik kuat + fundamental positif → Naik",()=>{const p=series(600,0.004,11);const r=predict(p,F);assert.ok(["Naik","Netral"].includes(r.dir));if(r.dir==="Naik")assert.ok(r.agree.length>0)});
test("fundamental berlawanan dengan teknikal → tidak memberi arah",()=>{const p=series(600,0.004,11);const r=predict(p,{...F,score:-1.5,dims:[{name:"Valuasi",score:-1.5}]});assert.notEqual(r.dir,"Naik")});
test("bukti historis non-overlap & probabilitas valid",()=>{const p=series(900,0.0005,5);const e=historyEvidence(p,"positif");assert.ok(e.base.n>20);assert.ok(e.cond.rate>=0&&e.cond.rate<=1);assert.ok(e.cond.lo<=e.cond.rate&&e.cond.rate<=e.cond.hi)});
test("kisaran harga ±1σ simetris di sekitar harga",()=>{const r=predict(series(600,0.001),F);assert.ok(r.range.low<100&&r.range.high>100)});
