/* 拾山獎牌共用程式：WebGL DEM 地形＋衛星貼圖＋拖曳旋轉。
   每座山 HTML 只提供 window.PEAK={name,ele,h,sat}。換框/銘牌圖片不需改此檔。 */

const N=128, raw=atob(window.PEAK.h), H=new Float32Array(N*N);
for(let i=0;i<N*N;i++)H[i]=raw.charCodeAt(i)/255;
const cv=document.getElementById('gl'), gl=cv.getContext('webgl',{alpha:true});
const vs=`attribute vec3 p;attribute vec3 n;attribute float h;uniform mat4 m;varying vec3 vn;varying float vh;varying vec3 vp;
void main(){vn=n;vh=h;vp=p;gl_Position=m*vec4(p,1.);}`;
const fs=`precision highp float;varying vec3 vn;varying float vh;varying vec3 vp;
uniform sampler2D tex;
float hash(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
void main(){
 vec3 n=normalize(vn);
 float slope=1.-n.y;
 vec3 deep=vec3(.05,.23,.10), mid=vec3(.13,.45,.18), bright=vec3(.35,.68,.28), grass=vec3(.55,.78,.35), rock=vec3(.55,.50,.44), snow=vec3(.96,.97,.98);
 vec3 sat=texture2D(tex,vec2(vp.x*.5+.5,vp.z*.5+.5)).rgb;
 vec3 col=mix(deep,mid,smoothstep(.05,.45,vh));
 if(vh<0.){float t=-vh;col=mix(vec3(.42,.30,.18),vec3(.23,.16,.10),t);col*= .9+.1*sin(vp.y*90.);}
 col=mix(col,bright,smoothstep(.4,.7,vh));
 col=mix(col,grass,smoothstep(.65,.9,vh));
 col=mix(col,rock,smoothstep(.35,.65,slope));
 col=mix(col,snow,smoothstep(.93,1.0,vh)*smoothstep(.5,.2,slope));
 float ntex=noise(vp.xz*90.+vp.y*40.)*.5+noise(vp.xz*220.)*.5;
 col=mix(col,sat*1.35,.72);
 col*= .82+ntex*.36;
 vec3 sun=normalize(vec3(-.55,.75,.45));
 float dif=max(dot(n,sun),0.);
 float amb=.55+.30*max(n.y,0.);
 vec3 lit=col*(amb+dif*.85); if(vh<0.)lit=col*1.05;
 vec3 view=normalize(vec3(0.,.45,1.));
 vec3 hv=normalize(sun+view);
 lit+=pow(max(dot(n,hv),0.),42.)*.18;
 float fog=smoothstep(.4,1.6,length(vp.xz));
 lit=mix(lit,vec3(.75,.85,.93),fog*.35);
 float r=length(vp.xz);
 if(r>1.0)discard;
 gl_FragColor=vec4(pow(lit,vec3(.92)),1.);
}`;
function sh(t,s){const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);return o}
const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,vs));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,fs));gl.linkProgram(pr);gl.useProgram(pr);
const pos=[],nor=[],hh=[],idx=[];
for(let y=0;y<N;y++)for(let x=0;x<N;x++){
 const i=y*N+x, h=H[i];
 const hx=H[y*N+Math.min(x+1,N-1)]-H[y*N+Math.max(x-1,0)];
 const hz=H[Math.min(y+1,N-1)*N+x]-H[Math.max(y-1,0)*N+x];
 let nx=-hx*2.2, ny=1, nz=hz*2.2; const l=Math.hypot(nx,ny,nz);
 pos.push(x/(N-1)*2-1, h*0.85, y/(N-1)*2-1); nor.push(nx/l,ny/l,nz/l); hh.push(h);
}
for(let y=0;y<N-1;y++)for(let x=0;x<N-1;x++){const a=y*N+x,b=a+1,c=a+N,d=c+1;idx.push(a,c,b,b,c,d)}

function buf(data,loc,size){const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,0,0)}
buf(pos,gl.getAttribLocation(pr,'p'),3);buf(nor,gl.getAttribLocation(pr,'n'),3);buf(hh,gl.getAttribLocation(pr,'h'),1);
const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(idx),gl.STATIC_DRAW);
const locM=gl.getUniformLocation(pr,'m');
const tex=gl.createTexture();const timg=new Image();
timg.onload=()=>{gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,timg);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
gl.generateMipmap(gl.TEXTURE_2D);};
timg.src='data:image/jpeg;base64,'+window.PEAK.sat;
let az=-0.6, el=0.72, dragging=false, lx=0, ly=0, vel=0.0015;
function draw(){
 const ca=Math.cos(az),sa=Math.sin(az),ce=Math.cos(el),se=Math.sin(el);
 // model: rotate Y then X, translate down, perspective-ish scale
 const m=new Float32Array(16);
 const f=1.08;
 m[0]=ca*f; m[1]=se*sa*f; m[2]=ce*sa*f*0.45; m[3]=0;
 m[4]=0;    m[5]=ce*f;    m[6]=-se*f*0.45;     m[7]=0;
 m[8]=sa*f; m[9]=-se*ca*f;m[10]=-ce*ca*f*0.45; m[11]=0;
 m[12]=0;   m[13]=-0.52*f;m[14]=0;       m[15]=1;
 gl.viewport(0,0,720,720);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 gl.enable(gl.DEPTH_TEST);
 gl.uniformMatrix4fv(locM,false,m);
 gl.drawElements(gl.TRIANGLES,idx.length,gl.UNSIGNED_SHORT,0);
}
function loop(){ if(!dragging){az+=vel; vel*=0.995; if(Math.abs(vel)<0.0012)vel=0.0012;} draw(); requestAnimationFrame(loop); }
loop();
function p(e){return e.touches?[e.touches[0].clientX,e.touches[0].clientY]:[e.clientX,e.clientY]}
cv.addEventListener('mousedown',e=>{dragging=true;[lx,ly]=p(e)});
cv.addEventListener('touchstart',e=>{dragging=true;[lx,ly]=p(e)},{passive:true});
window.addEventListener('mousemove',e=>{if(!dragging)return;const[x,y]=p(e);az+=(x-lx)*0.008;el=Math.max(0.72,Math.min(1.28,el+(y-ly)*0.005));vel=(x-lx)*0.0004;lx=x;ly=y});
window.addEventListener('touchmove',e=>{if(!dragging)return;const[x,y]=p(e);az+=(x-lx)*0.008;el=Math.max(0.72,Math.min(1.28,el+(y-ly)*0.005));vel=(x-lx)*0.0004;lx=x;ly=y},{passive:true});
window.addEventListener('mouseup',()=>dragging=false);window.addEventListener('touchend',()=>dragging=false);
