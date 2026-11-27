// Tạo dữ liệu GIẢ ngẫu nhiên để thử giao diện (không commit)
import fs from 'node:fs';
const SCHED = {1:[['TP. HCM','XSHCM'],['Đồng Tháp','XSDT'],['Cà Mau','XSCM']],2:[['Bến Tre','XSBTR'],['Vũng Tàu','XSVT'],['Bạc Liêu','XSBL']],3:[['Đồng Nai','XSDN'],['Cần Thơ','XSCT'],['Sóc Trăng','XSST']],4:[['Tây Ninh','XSTN'],['An Giang','XSAG'],['Bình Thuận','XSBTH']],5:[['Vĩnh Long','XSVL'],['Bình Dương','XSBD'],['Trà Vinh','XSTV']],6:[['TP. HCM','XSHCM'],['Long An','XSLA'],['Bình Phước','XSBP'],['Hậu Giang','XSHG']],0:[['Tiền Giang','XSTG'],['Kiên Giang','XSKG'],['Đà Lạt','XSDL']]};
const COUNT=[1,1,3,1,7,2,1,1,1], LEN=[2,3,4,4,5,5,5,5,6];
const rnd=l=>Array.from({length:l},()=>Math.floor(Math.random()*10)).join('');
const draws={};
for(let d=new Date('2024-01-01T00:00:00Z');d<=new Date(process.argv[2]+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+1)){
  const k=d.toISOString().slice(0,10);
  draws[k]=SCHED[d.getUTCDay()].map(([n,c])=>({n,c,g:COUNT.map((x,i)=>Array.from({length:x},()=>rnd(LEN[i])))}));
}
fs.writeFileSync(process.argv[3],JSON.stringify({draws,updated:new Date().toISOString(),source:'FAKE'}));
