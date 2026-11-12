(function(root){
'use strict';
const round=v=>Math.floor(v+0.5);
function lineCheck(x0,y0,x1,y1){if(![x0,y0,x1,y1].every(v=>Number.isInteger(v)&&Math.abs(v)<=10000))throw Error('Нужны целые координаты от −10000 до 10000');}
function step(x0,y0,x1,y1){lineCheck(x0,y0,x1,y1);const dx=x1-x0,dy=y1-y0,rows=[];if(!dx&&!dy)return [{i:0,x:x0,y:y0,value:y0}];if(Math.abs(dx)>=Math.abs(dy)){const s=Math.sign(dx);for(let i=0;i<=Math.abs(dx);i++){const x=x0+i*s,value=y0+dy/dx*(x-x0);rows.push({i,x,y:round(value),value});}}else{const s=Math.sign(dy);for(let i=0;i<=Math.abs(dy);i++){const y=y0+i*s,value=x0+dx/dy*(y-y0);rows.push({i,x:round(value),y,value});}}return rows;}
function dda(x0,y0,x1,y1){lineCheck(x0,y0,x1,y1);const n=Math.max(Math.abs(x1-x0),Math.abs(y1-y0)),rows=[];let x=x0,y=y0;for(let i=0;i<=n;i++){rows.push({i,x:round(x),y:round(y),fx:x,fy:y});if(n){x+=(x1-x0)/n;y+=(y1-y0)/n;}}return rows;}
function bresenham(x,y,x1,y1){lineCheck(x,y,x1,y1);const dx=Math.abs(x1-x),dy=-Math.abs(y1-y),sx=x<x1?1:-1,sy=y<y1?1:-1,rows=[];let e=dx+dy;for(let i=0;;i++){const e2=2*e;rows.push({i,x,y,error:e,e2});if(x===x1&&y===y1)break;if(e2>=dy){e+=dy;x+=sx;}if(e2<=dx){e+=dx;y+=sy;}}return rows;}
function circle(cx,cy,r){lineCheck(cx,cy,cx,cy);if(!Number.isInteger(r)||r<0||r>10000)throw Error('Радиус — целое число от 0 до 10000');const rows=[],seen=new Set();let x=0,y=r,d=3-2*r;while(x<=y){const pixels=[];for(const[a,b]of[[x,y],[-x,y],[x,-y],[-x,-y],[y,x],[-y,x],[y,-x],[-y,-x]]){const px=cx+a,py=cy+b,key=px+','+py;if(!seen.has(key)){pixels.push({x:px,y:py});seen.add(key);}}rows.push({i:rows.length,x,y,error:d,pixels});if(d<0)d+=4*x+6;else{d+=4*(x-y)+10;y--;}x++;}return rows;}
root.Raster={step,dda,bresenham,circle,round};
})(globalThis);
