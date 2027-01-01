const fs=require("fs");const g=require("./geo.json");
const rows={};
for(const f of ["ja1.txt","ja2.txt","ja3.txt","ja4.txt"]) for(const l of fs.readFileSync(f,"utf8").split("\n")){ if(!l.trim())continue; const p=l.split("|"); if(p.length!==12){console.log("BAD",p.length,l.slice(0,40));continue;} if(rows[p[0]])console.log("DUP",p[0]); rows[p[0]]=p; }
const miss=Object.keys(g.c).filter(k=>!rows[k]), extra=Object.keys(rows).filter(k=>!g.c[k]);
console.log("rows",Object.keys(rows).length,"missing",miss,"extra",extra);
const SUB={"Eastern Asia":"東アジア","South-Eastern Asia":"東南アジア","Southern Asia":"南アジア","Central Asia":"中央アジア","Western Asia":"西アジア（中東）","Northern Europe":"北ヨーロッパ","Western Europe":"西ヨーロッパ","Southern Europe":"南ヨーロッパ","Southeast Europe":"南東ヨーロッパ","Central Europe":"中央ヨーロッパ","Eastern Europe":"東ヨーロッパ","Northern Africa":"北アフリカ","Western Africa":"西アフリカ","Middle Africa":"中部アフリカ","Eastern Africa":"東アフリカ","Southern Africa":"南部アフリカ","North America":"北アメリカ","Central America":"中央アメリカ","Caribbean":"カリブ海","South America":"南アメリカ","Australia and New Zealand":"オセアニア","Melanesia":"メラネシア（オセアニア）","Micronesia":"ミクロネシア（オセアニア）","Polynesia":"ポリネシア（オセアニア）"};
// puzzle region
function pz(c,k){ if(k==="RUS")return "AS"; if(c.reg==="Europe")return "EU"; if(c.reg==="Asia")return "AS"; if(c.reg==="Africa")return "AF"; if(c.reg==="Oceania")return "OC"; if(c.sub==="South America")return "SA"; return "NA"; }
const JP=377975;
const out={W:g.W,H:g.H,bg:g.bg,e:g.e,c:{}};
for(const k in g.c){ const c=g.c[k], r=rows[k]; if(!r) continue;
 const ratio=c.area/JP; const area= ratio>=1.95? `日本の約${ratio>=10?Math.round(ratio):ratio.toFixed(1)}倍` : ratio>=0.95? "日本とほぼ同じ" : ratio>=0.1? `日本の約${(ratio*10).toFixed(0)/10}倍`.replace("約0.","約0.") : `日本の約${Math.max(1,Math.round(1/ratio)).toLocaleString()}分の1`;
 const tz=c.tz===undefined?"":(c.tz===0?"日本と同じ":`日本より${c.tz>0?"+":"-"}${Math.floor(Math.abs(c.tz)/60)}${Math.abs(c.tz)%60?"時間"+Math.abs(c.tz)%60+"分":"時間"}`)+(c.dst?"（夏時間あり）":"");
 out.c[k]={n:r[1],al:r[2]?r[2].split(";"):[],cap:r[3],cal:r[4]?r[4].split(";"):[],off:r[5],lang:r[6],flag:r[7],dish:r[8],her:r[9]==="なし"?"":r[9],sight:r[10],triv:r[11],
  a2:c.a2,reg:SUB[c.sub]||c.sub,pz:pz(c,k),area,tz,d:c.d,m:c.m,bb:c.bb,cx:c.cx,cy:c.cy,tiny:c.tiny,la:c.la,kx:c.kx,ky:c.ky};
}
// big countries split into several nodes
{ const d3=require("d3-geo");const proj=d3.geoNaturalEarth1().rotate([-150,0]).fitWidth(1000,{type:"Sphere"});
  const P=(lat,lon)=>proj([lon,lat]).map(v=>+v.toFixed(3));
  const V={RUS_C:["RUS",55.03,82.92,"ノボシビルスク付近"],RUS_E:["RUS",43.12,131.89,"ウラジオストク付近"],
           CHN_W:["CHN",43.83,87.62,"ウルムチ付近"],CHN_S:["CHN",29.65,91.12,"ラサ付近"],USA_W:["USA",34.05,-118.24,"ロサンゼルス付近"]};
  out.vn={};for(const k in V){const[c,la,lo,n]=V[k];const[x,y]=P(la,lo);out.vn[k]={c,kx:x,ky:y,n}}
  // which node each neighbour attaches to (default: main node)
  const AT={RUS:{CHN:["RUS_E"],PRK:["RUS_E"],JPN:["RUS_E"],USA:["RUS_E"],KAZ:["RUS","RUS_C"],MNG:["RUS_C"]},
            CHN:{KAZ:["CHN_W"],KGZ:["CHN_W"],TJK:["CHN_W"],AFG:["CHN_W"],PAK:["CHN_W"],MNG:["CHN","CHN_W"],IND:["CHN_S"],NPL:["CHN_S"],BTN:["CHN_S"],MMR:["CHN","CHN_S"],RUS:["CHN"]},
            USA:{JPN:["USA_W"],RUS:["USA_W"],MEX:["USA","USA_W"],CAN:["USA","USA_W"]}};
  const node=(c,o)=>(AT[c]&&AT[c][o])||[c];
  const ne=[],seen=new Set();const add=(a,b,w)=>{const k=[a,b].sort().join("|");if(!seen.has(k)){seen.add(k);ne.push([a,b,w])}};
  for(const [a,b,w] of out.e){
    // RUS-CHN special: east russia <-> beijing
    const A=node(a,b),B=node(b,a);
    for(const x of A)for(const y of B){let xx=x,yy=y;if(a==="RUS"&&b==="CHN"||a==="CHN"&&b==="RUS"){xx=a==="RUS"?"RUS_E":"CHN";yy=b==="RUS"?"RUS_E":"CHN"}
      if(xx==="RUS"&&AT.RUS[b])continue; add(xx,yy,w)}}
  [["RUS","RUS_C",1],["RUS_C","RUS_E",1],["CHN","CHN_W",1],["CHN","CHN_S",1],["CHN_W","CHN_S",1],["USA","USA_W",1]].forEach(e=>add(...e));
  out.e=ne;}
{ const d3=require("d3-geo");const proj=d3.geoNaturalEarth1().rotate([-150,0]).fitWidth(1000,{type:"Sphere"});out.sph=d3.geoPath(proj).digits(1)({type:"Sphere"});}
fs.writeFileSync("data.json",JSON.stringify(out));console.log("size",fs.statSync("data.json").size);
console.log(["JPN","VAT","RUS","USA","IND","NPL"].map(k=>k+": "+out.c[k].area+" / "+out.c[k].tz).join("\n"));
const cnt={};Object.values(out.c).forEach(c=>cnt[c.pz]=(cnt[c.pz]||0)+1);console.log(cnt);
