import { VEH, KINDS, WATER } from './vehicles.js';
const NOISE = `float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.1;a*=.5;}return s*1.06;}
`;
const COMMON = NOISE + `
uniform vec3 uSun,uSunC,uZen,uHor,uAmb,uGnd,uEye;uniform float uNight,uTime,uFog,uFocus;
uniform sampler2DShadow uSh,uSh2;uniform mat4 uShM,uShM2;uniform float uShPx,uNear,uPen;uniform highp sampler2D uShRaw;uniform highp sampler2DArray uSky;uniform vec3 uSkyW;uniform float uSkyK;
vec3 sky(vec3 d){float h=max(d.y,0.);float s=max(dot(d,uSun),0.);float az=clamp(.5+.5*dot(normalize(d.xz+1e-4),normalize(uSun.xz)),0.,1.),low=smoothstep(.5,.2,uSun.y)*(1.-uNight*uNight);vec3 hz=mix(uHor,mix(uZen*1.6,uHor,.50+.50*az*az),low);hz+=uSunC*low*.045*pow(az,5.);vec3 c=mix(hz,uZen,1.-exp(-h*5.2));c=mix(c,hz*1.10,.5*exp(-h*14.));return c+uSunC*(.05*pow(s,4.)+.10*pow(s,32.))*(1.-uNight*.8);}
/* the photographed sky, wrapped so its sunset side faces the sun; it melts into the computed sky at the horizon and overhead */
vec3 skyP(vec3 d){vec3 b=sky(d);if(d.y<.002)return b;vec2 a=normalize(d.xz+1e-5),s=normalize(uSun.xz);float dt=uTime*.0012,cs=cos(dt),sn=sin(dt);float az=acos(clamp(dot(a,s),-1.,1.))/3.14159,sg=a.x*s.y-a.y*s.x;az=clamp(az+dt*.35*sin(az*3.1416),0.,1.);float w=sin(az*3.1416);float u=sg>0.?az:az+.16*w;float el=asin(clamp(d.y,0.,1.))/1.36;float v=1.-el*(sg>0.?1.:1.+.22*w);vec2 q=vec2(clamp(u,.002,.998),clamp(v,.004,.990));vec3 c=vec3(0.);if(uSkyW.x>.01){vec2 t=textureLod(uSky,vec3(q,0.),0.).gr;vec3 bl=mix(b,uZen*vec3(1.25,1.38,1.42),.72*smoothstep(-.03,.26,el))/uSkyK;c+=uSkyW.x*mix(bl,mix(vec3(.36,.40,.47),vec3(1.06,1.02,.97),t.y)*.92,t.x*.88);}if(uSkyW.y>.01)c+=uSkyW.y*pow(textureLod(uSky,vec3(q,1.),0.).rgb,vec3(2.2));if(uSkyW.z>.01)c+=uSkyW.z*pow(textureLod(uSky,vec3(q,2.),0.).rgb,vec3(2.2));c=max(mix(vec3(dot(c,vec3(.3,.5,.2))),c,1.+.05*uSkyW.y),vec3(0.));return mix(b,c*uSkyK+b*(.02+.12*uSkyW.z+.16*uSkyW.y),smoothstep(.0,.11,d.y)*(1.-smoothstep(.72,1.0,el)));}
vec3 fog(vec3 c,vec3 w){c=clamp(c,vec3(0.),vec3(30.));vec3 d=w-uEye;float l=length(d);float f=(1.-exp(-pow(l*uFog,1.3)))*exp(-max(w.y,0.)*.0016);return mix(c,sky(normalize(vec3(d.x,l*.02,d.z))),f);}
float pcf(sampler2DShadow m,vec3 p,float px){
#ifdef LITE
 return .25*(texture(m,vec3(p.xy+vec2(-.4,-.9)*px,p.z))+texture(m,vec3(p.xy+vec2(.9,-.4)*px,p.z))+texture(m,vec3(p.xy+vec2(.4,.9)*px,p.z))+texture(m,vec3(p.xy+vec2(-.9,.4)*px,p.z)));
#else
 float s=texture(m,p)*.2;for(int i=0;i<4;i++){float a=float(i)*1.5708+.4;s+=.2*texture(m,vec3(p.xy+vec2(cos(a),sin(a))*1.25*px,p.z));}return s;
#endif
}
float shadow(vec3 w,float nl){if(uNear>.5){vec3 n=(uShM2*vec4(w,1.)).xyz*.5+.5;vec2 e=min(n.xy,1.-n.xy);if(min(e.x,e.y)>.004&&n.z<1.){n.z-=.00035+.0006*(1.-nl);
#ifdef LITE
 return pcf(uSh2,n,1./2048.);
#else
 /* sharp where a shadow touches its object, softer further away */
 float r0=hash(gl_FragCoord.xy)*6.2832,av=0.,ct=0.;for(int i=0;i<6;i++){float a=r0+float(i)*2.4,k=sqrt((float(i)+.5)/6.)*7./2048.;float z=textureLod(uShRaw,n.xy+vec2(cos(a),sin(a))*k,0.).r;if(z<n.z-.0008){av+=z;ct+=1.;}}if(ct<.5)return pcf(uSh2,n,1./2048.);float rad=clamp((n.z-av/ct)*uPen,.9,8.)/2048.;float s=0.;for(int i=0;i<9;i++){float a=r0+float(i)*2.4,k=sqrt((float(i)+.5)/9.)*rad;s+=texture(uSh2,vec3(n.xy+vec2(cos(a),sin(a))*k,n.z-rad*.12));}return s/9.;
#endif
 }}
 vec3 p=(uShM*vec4(w,1.)).xyz*.5+.5;if(any(lessThan(p,vec3(0.)))||any(greaterThan(p,vec3(1.))))return 1.;p.z-=.0009+.0014*(1.-nl);return pcf(uSh,p,uShPx);}
vec3 bump(vec3 N,vec3 P,float h,float k){vec3 dx=dFdx(P),dy=dFdy(P),r1=cross(dy,N),r2=cross(N,dx);float det=dot(dx,r1);vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);float ad=abs(det);return ad<1e-12?N:normalize(ad*N-k*g);}
`;
const ATTR = `layout(location=0) in vec3 aPos;layout(location=1) in vec3 aNor;layout(location=2) in vec3 aCol;layout(location=8) in vec2 aUV;layout(location=3) in vec3 iPos;layout(location=4) in vec3 iScl;layout(location=5) in float iRot;layout(location=6) in vec3 iCol;layout(location=7) in float iMat;uniform float uSway;uniform vec3 uEye;
vec2 bUV;
/* m 36: a photographed person; walkers keep to their direction, the rest face the viewer. iCol = cell, walking?, unused */
vec3 place(out vec3 l){l=aPos*iScl;int m=int(iMat+.5);bUV=aUV;
 if(m==36){vec2 to=normalize(uEye.xz-iPos.xz+1e-4),rt=vec2(to.y,-to.x),hd=vec2(cos(iRot),sin(iRot)),ax=rt;float s=1.;if(iCol.y>.5){s=dot(hd,rt)>=0.?1.:-1.;ax=normalize(rt+s*hd*.9);}float c=floor(iCol.x+.5);bUV=vec2((mod(c,14.)*146.+(s>0.?aUV.x:1.-aUV.x)*146.)/2048.,(floor(c/14.)*256.+aUV.y*255.)/1024.+2.);return iPos+vec3(ax.x*l.x,l.y,ax.y*l.x);}
 if(m==3){float k=max(aPos.y-.1,0.);float t=uSway*1.1+iPos.x*.07+iPos.z*.05;l.x+=(sin(t)*.018+(aUV.x>=0.?sin(t*2.7+aPos.x*9.+aPos.z*7.)*.010:0.))*k*k*iScl.y;l.z+=cos(t*.8)*.010*k*k*iScl.y;}
 else if(m==14){float f=sin(uSway*7.+iPos.x*.3+iPos.z);l.y+=abs(aPos.z)*iScl.z*f*.55;}
 else if(m==15){float k=aPos.x+.5;l.z+=sin(k*7.-uSway*4.+iPos.x)*.16*k;l.y+=sin(k*5.-uSway*3.)*.05*k;}
 else if(m==16){float ph=uSway*5.2+iPos.y*0.+iCol.x*40.;float sw=aUV.x<-1.5&&aUV.x>-3.5?(aUV.x>-2.5?1.:-1.)*sin(ph):0.;float hip=aPos.y>.95?1.4:.9;l.x+=sw*(hip-aPos.y)*.42*iScl.y;l.y+=abs(cos(ph))*.025;}
 float c=cos(iRot),s=sin(iRot);return iPos+vec3(l.x*c-l.z*s,l.y,l.x*s+l.z*c);}
`;
export const FULL = `out vec2 vUv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUv=p;gl_Position=vec4(p*2.-1.,.99999,1.);}`;

export const solidVS = `${ATTR}uniform mat4 uVP;out vec3 vW,vN,vC,vL,vNl;out vec2 vU;flat out float vM,vS;flat out vec2 vR;flat out vec3 vI,vH;
void main(){vec3 l;vec3 w=place(l);vL=l;vec3 n=normalize(aNor/max(abs(iScl),vec3(1e-4)));vNl=n;float c=cos(iRot),s=sin(iRot);vR=vec2(c,s);vN=vec3(n.x*c-n.z*s,n.y,n.x*s+n.z*c);vW=w;vC=iMat>35.5?vec3(1.):aCol*iCol;vI=iCol;vH=iScl;vU=bUV;if(iMat>35.5){vec2 to=normalize(uEye.xz-iPos.xz);vN=normalize(vec3(to.x,.55,to.y));vNl=vN;}vM=iMat;vS=fract(iPos.x*.137+iPos.z*.291+iPos.y*.071);gl_Position=uVP*vec4(w,1.);}`;

/* Rooms behind the glass: the view ray is followed into a box and the hit point is looked up in a photographed room, so it shifts as you move. */
const ROOM = `uniform sampler2DArray uRoom;
vec3 room(vec2 q0,vec3 d,float seed,float kind,out float lit){vec2 id=floor(q0/vec2(4.3,3.4));float r=hash(id+floor(seed*97.)),r2=hash(id*1.7+seed*31.);lit=step(.18,r)*(.6+.6*r2);vec3 S=vec3(4.3,3.0,4.6),q=vec3(q0-id*vec2(4.3,3.4),0.);q.y=min(q.y,2.98);
 vec3 t=(step(vec3(0.),d)*S-q)/(d+vec3(1e-5));t=max(t,0.);float tm=min(t.x,min(t.y,t.z));vec3 h=q+d*tm;float k=11.8/(11.8+h.z);vec2 u=vec2(.5+(h.x/S.x-.5)*k,.5-(h.y/S.y-.5)*k);if(kind<8.&&fract(r2*7.3)>.5)u.x=1.-u.x;
 float r3=fract(r*13.7+r2*5.1),n=kind>8.?6.+floor(kind-8.5):kind>.5?(r3<.55?1.:r3<.8?0.:4.):(r3<.36?0.:r3<.60?2.:r3<.84?3.:4.);vec3 c=pow(texture(uRoom,vec3(clamp(u,.004,.996),n)).rgb,vec3(2.2))*1.15;c*=mix(1.,.72,smoothstep(3.5,0.,h.z)*step(t.z,tm+.001)*0.);
 float cw=(.22+1.25*hash(id+seed*7.))*step(.25,r2),e=min(q.x+d.x*.12/d.z,4.3-q.x-d.x*.12/d.z);if(e<cw&&kind<8.){float f=q.x*38.+sin(q.x*9.+r*6.)*1.5;float fo=.62+.38*(.5+.5*sin(f));c=mix(c,vec3(.74,.69,.60)*fo,.93)*(.7+.35*r);}return c;}
`;
const CARS = `const vec4 CR[4]=vec4[4](${KINDS.map(k => { const v = VEH[k]; return `vec4(${[v.h, v.pa, v.fw * v.h, k === 'yacht' ? WATER * v.h : 0].map(x => x.toFixed(5)).join()})`; }).join()});`;
export const solidFS = `${COMMON}${ROOM}in vec3 vW,vN,vC,vL,vNl;in vec2 vU;flat in float vM,vS;flat in vec2 vR;flat in vec3 vI,vH;uniform float uClip;uniform sampler2DArray uMat,uCar;uniform sampler2D uAtlas;out vec4 o;
${CARS}
vec4 tex(float l,vec2 u){return texture(uMat,vec3(u,l));}
vec3 pic(float l,vec2 u){vec3 c=texture(uMat,vec3(u,l)).rgb;return pow(c,vec3(2.2));}
void main(){if(uClip>.5&&vW.y<-.7)discard;int m=int(vM+.5);vec3 V=normalize(uEye-vW),N=normalize(vN);if(dot(N,V)<0.)N=-N;vec3 an=abs(vNl);
 vec2 uv=an.x>.6?vL.zy:an.y>.6?vL.xz:vL.xy;float off=vS*7.;vec3 alb=vC;float rough=.9,spec=.0,h=.5,bk=0.;vec3 em=vec3(0.);float dist=length(uEye-vW);
 float nl0=max(dot(N,uSun),0.);float ao=mix(.62,1.,smoothstep(-.3,2.6,vW.y));
 if(m==20){vec3 t=texture(uMat,vec3(uv*.8,25.)).rgb;float w=max(fwidth(uv.x),fwidth(uv.y));if(t.r<mix(.24,.05,clamp(w*12.,0.,1.))&&dist<150.)discard;alb=pow(max(t,vec3(.30,.19,.12)),vec3(2.2))*1.5*mix(1.,.5,smoothstep(100.,150.,dist));}
 if(m==1||m==22){vec3 rv=-V;vec3 rl=vec3(rv.x*vR.x+rv.z*vR.y,rv.y,-rv.x*vR.y+rv.z*vR.x);bool sx=an.x>.6;vec3 T=sx?vec3(0,0,1):vec3(1,0,0);vec3 nl=dot(rl,vNl)>0.?-vNl:vNl;vec3 d=vec3(dot(rl,T),rl.y,max(-dot(rl,nl),.02));float u=dot(vL,T),y=vL.y,half_=.5*(sx?vH.z:vH.x),H=vH.y;float sh=shadow(vW+N*.2,nl0);bool dark=vI.z<-.5;vec3 frame=vec3(0.);float fk=0.;
  if(m==1&&an.y<.6&&dist<260.){ /* the glass sits back inside the wall: reveals, frame and bars are found by following the ray */
   const float dep=.22;vec2 g=vec2(u,y)+d.xy*dep/d.z;vec2 ov=vec2(abs(g.x)-half_,max(g.y-H,-g.y));vec3 sl=vec3(uSun.x*vR.x+uSun.z*vR.y,uSun.y,-uSun.x*vR.y+uSun.z*vR.x);vec3 so=vec3(dot(sl,T),sl.y,max(dot(sl,nl),.03));
   if(max(ov.x,ov.y)>0.){float tx=(half_-u*sign(d.x))/max(abs(d.x),1e-4),ty=(d.y>0.?H-y:y)/max(abs(d.y),1e-4),tt=min(tx,ty);vec3 hp=vec3(u,y,0.)+d*tt;vec3 rn=tx<ty?vec3(-sign(d.x),0.,0.):vec3(0.,-sign(d.y),0.);vec3 col=abs(vI.z)>1.5?vec3(.10,.075,.055):vec3(.60,.555,.48);float s2=max(dot(rn,so),0.);float dz=hp.z;vec3 q2=hp+so*(dz/so.z);float in2=step(abs(q2.x),half_)*step(0.,q2.y)*step(q2.y,H);vec3 a2=mix(uGnd*(1.+.5*uSunC),uAmb,rn.y*.5+.5)*(1.-.5*dz/dep);vec3 c=col*(a2+uSunC*s2*sh*in2)+col*vec3(1.,.6,.3)*uNight*.16;o=vec4(fog(c,vW),1.);return;}
   vec2 q2=g+so.xy*(dep/so.z);sh*=smoothstep(-.02,.02,half_-abs(q2.x))*smoothstep(-.02,.02,H-q2.y);float n=max(1.,floor(2.*half_/1.45+.5)),pw=2.*half_/n;vec2 aa=max(fwidth(vec2(u,y)),vec2(.002))*1.2;float mx=abs(fract((g.x+half_)/pw+.5)-.5)*pw;float bx=min(half_-abs(g.x),1e3);float k=1.-smoothstep(.030-aa.x*.5,.030+aa.x,mx);k=max(k,1.-smoothstep(.065-aa.x*.5,.065+aa.x,bx));k=max(k,1.-smoothstep(.065-aa.y*.5,.065+aa.y,min(g.y,H-g.y)));if(H>2.6)k=max(k,1.-smoothstep(.028-aa.y*.5,.028+aa.y,abs(g.y-2.25)));
   float hd=1.-smoothstep(.009,.009+aa.x,abs(mx-.062));hd*=step(.98,g.y)*step(g.y,1.2)*step(vI.x,.01)*step(1.9,H)*step(1.5,n)*step(abs(g.x),pw*.6);fk=k;frame=vec3(.035,.032,.030)*(uAmb+uSunC*(.10+nl0*sh));if(hd>.5&&k<.5){fk=1.;frame=vec3(.42,.40,.36)*(uAmb+uSunC*nl0*sh*.8);}u=g.x;y=g.y;}
  vec2 q=vec2(u+2.15,y+vI.x*4.);float lit;vec3 rc;float kind=vI.y>8.?vI.y:step(4.,vW.y);if(kind>8.&&an.y<.6&&m==1){q.x=(u/(2.*half_)+.5)*4.29;d.x*=2.2/(2.*half_);d.y*=.7;}
  if(an.y>.6){rc=vec3(.05);lit=0.;}else if(dist<260.)rc=room(q,d,vS+(m==22?0.:vI.y),kind,lit);else{vec2 id=floor(q/vec2(4.3,3.4));float rr0=hash(id+floor(vS*97.));lit=step(.18,rr0)*.8;rc=vec3(.30,.22,.14)*(.6+.6*rr0);}
  if(kind>8.)lit=1.1;if(dark){lit=0.;rc*=.5;}
  vec3 day=(uAmb*.42+uSunC*(.05+.10*sh*nl0))*(1.-uNight*.75);vec3 warm=mix(vec3(1.,.72,.45),vec3(1.,.84,.64),hash(vec2(vS,vI.y)));vec3 c=rc*(day*(kind>8.?1.9:1.)+warm*lit*uNight*1.75+(kind>8.?.12:0.));
  if(m==22){float k=abs(fract(u/2.15)-.5),aa=fwidth(u/2.15);float b=smoothstep(.485-aa,.485,k)*(1.-smoothstep(.1,.5,aa));c=mix(c,vec3(.05)*(uAmb+uSunC*nl0*sh),b);}
  /* what the pane mirrors: sky, then the roofs and trees across the street */
  vec3 Nw=normalize(N+.006*vec3(sin(vW.y*2.1+vS*40.),sin(vW.x*1.7+vW.z*1.3),cos(vW.y*1.6)));vec3 R=reflect(-V,Nw);float up=R.y,F=.09+.86*pow(1.-max(dot(N,V),0.),4.2);vec3 rf=skyP(normalize(vec3(R.x,abs(R.y)+.012,R.z)));float az=atan(R.z,R.x)*9.+vW.x*.02+vW.z*.02;float bl=.045+.13*step(.42,hash(vec2(floor(az),3.)))*hash(vec2(floor(az),7.)),tr=.05+.13*noise(vec2(az*5.,1.))*noise(vec2(az*1.3,4.))+.02*noise(vec2(az*31.,2.));float hz=max(bl,tr);vec3 rc2=bl>tr?vec3(.42,.36,.28)*(.8+.2*step(.3,fract(up*38.))):vec3(.045,.075,.028)*(.6+noise(vec2(az*30.,up*160.)));rc2*=uAmb+uSunC*.34;rc2=mix(rc2,rf,.18);vec3 gr=vec3(.26,.21,.155)*(uAmb+uSunC*max(uSun.y,.1)*.8);rf=mix(rf,rc2,smoothstep(hz+.012,hz-.012,up));rf=mix(rf,gr,smoothstep(.0,-.05,up));c=mix(c,rf,F);
  float sp=pow(max(dot(reflect(-V,N),uSun),0.),380.);c+=uSunC*sp*3.*sh;c=mix(c,frame,fk);o=vec4(fog(c,vW),1.);return;}
 if(m==25){ /* photographed fronts, whole windows only, and a photographed roof */
   if(an.y>.6){bool big=vH.x>7.&&vH.z>7.;alb=big?pic(20.,vL.xz/vH.xz+.5)*.92:vC*tex(7.,uv*.25+off).rgb*1.9;}
   else{float len=an.x>.6?vH.z:vH.x,x=(an.x>.6?vL.z:vL.x)/len+.5,k=fract(vS*7.13);float ty=vH.y>12.5?(k<.5?16.:17.):(k<.5?15.:k<.8?16.:17.);vec3 md=ty<15.5?vec3(4.2,3.,3.):ty<16.5?vec3(4.2,4.,4.):vec3(3.9,5.,5.);float n=max(1.,floor(len/md.x+.5));vec2 u=vec2(x*n/md.y+floor(k*3.)/md.y,-vL.y/(3.5*md.z));vec3 t=pic(ty,u);float lu=dot(t,vec3(.33));float win=smoothstep(.16,.06,lu);vec3 tint=mix(vec3(1.),vC/max(dot(vC,vec3(.33)),.05),.55)*(.80+.35*fract(vS*3.7));alb=mix(t*tint,t,win);vec2 id=floor(vec2(x*n,vL.y/3.5));float lit=step(.45,hash(id+vS*9.));em=win*lit*mix(vec3(1.,.60,.30),vec3(1.,.80,.55),hash(id+3.))*uNight*1.25*(.6+.4*noise(uv*3.));spec=win*.55;rough=.15;}}
 else if(m>=28&&m<=31){ /* vehicles: side, top, front and rear pictures wrapped around the body */
   vec4 K=CR[m-28];vec3 q=vL/vH.x;q.y+=K.w;float L=float(m-28),yy=q.y/K.x;vec3 n=normalize(vNl);bool wheel=vU.x<-4.5&&vU.x>-5.5,plain=vU.x<-5.5&&vU.x>-6.5,boat=m==31;
   /* one picture per surface, with only a thin blend where two meet */
   vec3 w=abs(n)*vec3(boat?1.:abs(q.x)>.34?1.05:.55,boat?1.:mix(1.06,.72,smoothstep(.43,.475,abs(q.x))),1.);w=pow(w,vec3(boat?9.:18.));if(wheel)w=vec3(0.,0.,1.);w/=w.x+w.y+w.z;vec4 a=vec4(0.);vec2 g0=vec2(q.x+.5,1.-yy);
   if(w.z>.01)a+=w.z*texture(uCar,vec3(clamp(g0.x,.002,.998),clamp(g0.y,.01,.99)*.3333,L),-.6);if(w.y>.01)a+=w.y*texture(uCar,vec3(clamp(q.x+.5,.002,.998),.3333+clamp(.5+q.z/K.y,.01,.99)*.375,L),-.6);if(w.x>.01)a+=w.x*texture(uCar,vec3(clamp(.5+q.z/K.z*(n.x>0.?-1.:1.),.01,.99)*.5+(n.x>0.?0.:.5),.7083+clamp(g0.y,.01,.99)*.2917,L),-.6);
   vec3 t=pow(a.rgb,vec3(2.2));float pm=clamp(a.a*2.-1.,0.,1.);float lu=dot(t,vec3(.33));if(wheel)pm=0.;if(plain){pm=boat?0.:1.;t=vec3(boat?.75:.325);lu=t.x;}
   float gl=boat?(1.-pm)*smoothstep(.10,.03,lu):(1.-pm)*smoothstep(.50,.57,yy)*smoothstep(.34,.20,lu)*(wheel?0.:1.);if(!boat)t*=mix(1.,.30,gl);
   alb=mix(t*(boat?1.05:1.),(vI+.010)*clamp(lu/.325,.04,1.7),pm);if(wheel&&an.z<.6)alb=vec3(.018);if(!boat&&!wheel)alb*=mix(.40,1.,smoothstep(.13,.24,yy));
   spec=wheel?.10:max(pm*.34,max(gl*.95,.14));rough=.12;off=0.;h=.5;
   if(wheel&&an.z>.6){alb=min(t*2.6+.012,vec3(.86));spec=.22*smoothstep(.10,.30,lu);em=t*uAmb*.35;}
   else if(!boat&&!plain){ /* lights and grille drawn crisply where the pictures have them, so they read on any paint and from any angle */
    float S=abs(q.z)/(m==28?.188:m==29?.197:.213),aw=max(fwidth(yy),.004),as=max(fwidth(S),.004);bool nose=q.x>.36&&n.x>.03,tail=q.x<-.36&&n.x<-.03;float on=step(.2,fract(vM));
    if((nose||tail)&&yy>.29&&yy<.60&&gl<.3){alb=mix(alb,(vI+.010)*mix(1.,clamp(lu/.325,.45,1.3),.35),.85);}
    vec3 hs=vec3(0.);float lens=0.,led=0.;
    if(nose){if(m==29){lens=smoothstep(-as,as,S-.74)*smoothstep(-aw,aw,.098-abs(yy-.500))*smoothstep(.418,.424,q.x);float c=abs(yy-.500);led=smoothstep(-aw,aw,.030-abs(c-.045))*smoothstep(-as,as,.035-abs(S-.80));}
     else{float y0=m==28?.505:.500,ht=(m==28?.026:.036)*smoothstep(.40,.80,S)+.007;lens=smoothstep(-aw,aw,ht-abs(yy-y0))*smoothstep(m==28?.385:.375,m==28?.392:.382,q.x);led=smoothstep(-aw,aw,(S>.52?.0095:.0040)-abs(yy-y0-ht*.55*step(.52,S)));float pr=smoothstep(-as,as,.034-abs(fract(S*7.)-.5)*.14)*step(.62,S)*smoothstep(-aw,aw,.010-abs(yy-y0+ht*.35));led=max(led,pr*.8);}
     led*=lens;
     float g0=m==28?.120:m==29?.165:.155,g1=m==28?.225:m==29?.285:.265,gw=m==28?.64:m==29?.72:.62;vec2 e=vec2(gw-(yy-g0)*(m==28?.9:.6)-S,min(yy-g0,g1-yy));float gi=smoothstep(-as,as,e.x)*smoothstep(-aw,aw,e.y)*step(.40,q.x),lip=gi*(1.-smoothstep(.013,.013+aw*1.5,min(e.y,e.x*.6)));
     float bars=smoothstep(.22,.30,abs(fract(yy*34.)-.5)),vb=smoothstep(.40,.46,abs(fract(q.z*46.)-.5));float px=fwidth(yy)*34.;float mesh=mix(max(bars,vb),.45,smoothstep(.35,.9,px));
     alb=mix(alb,mix(vec3(.010),vec3(.13,.135,.14),mesh),gi);alb=mix(alb,vec3(.62,.63,.65),lip);spec=mix(spec,.30,gi);pm*=1.-gi;}
    if(tail){if(m==29){lens=smoothstep(-as,as,S-.72)*smoothstep(-aw,aw,.105-abs(yy-.560))*smoothstep(-.405,-.412,q.x);float c=abs(yy-.560);led=smoothstep(-aw,aw,.036-abs(c-.050))*smoothstep(-as,as,.05-abs(S-.82));}
     else{float y0=m==28?.600:.600;lens=smoothstep(-aw,aw,(m==28?.020:.026)-abs(yy-y0))*smoothstep(-.40,-.407,q.x);led=smoothstep(-aw,aw,.0075-abs(yy-y0));}led*=lens;}
    alb=mix(alb,vec3(.022,.024,.028),lens);spec=mix(spec,.55,lens);
    em+=nose?vec3(1.,.97,.92)*led*(1.15*(on>.5?1.:1.-uNight*.85)+uNight*on*3.2):vec3(.95,.045,.03)*(led*(.75+uNight*(on>.5?1.6:.1))+lens*.05);}}
 else if(m==32||m==33||m==34){vec2 u=vec2((an.x>.6?vL.z/vH.z:vL.x/vH.x)*(dot(vN,vec3(vR.x,0.,vR.y))*0.+1.)+.5,1.-vL.y/vH.y);if(an.y>.6)alb=vec3(.04);else{alb=pic(m==32?22.:m==33?23.:21.,clamp(u,.004,.996))*(m==34?1.1:1.25);if(m==34){float lu=dot(alb,vec3(.33));float in_=smoothstep(.47,.53,u.y);em=alb*in_*uNight*2.6+alb*in_*.25;spec=in_*.25;rough=.15;}else spec=.12;}}
 else if(m==38){vec4 g=tex(3.,vW.xz*.4);alb=g.rgb*4.6*mix(vec3(.088,.140,.036),vec3(.135,.165,.05),noise(vW.xz*.4));h=g.a;bk=.030;}
 else if(m==35){alb=pic(24.,uv*.1667+off)*1.15;}
 else if(m==13){float fl=vL.y/3.8,u=(an.x>.6?vL.z:vL.x)/3.2;vec2 aa=vec2(fwidth(u),fwidth(fl));float lod=smoothstep(.16,.5,max(aa.x,aa.y));float st=step(.5,vS),k1=smoothstep(.62-aa.y,.62+aa.y,fract(fl)),k2=smoothstep(.80-aa.x,.80+aa.x,fract(u))*mix(1.,.35,st);float solid=an.y>.6?1.:mix(max(k1*mix(.55,1.,st),k2),.52,lod);vec3 R=reflect(-V,N);vec3 g=mix(vec3(.04,.055,.07),sky(normalize(vec3(R.x,abs(R.y)+.05,R.z))),.34);float mech=step(.94,fract(fl/14.));alb*=mix(1.,.6,mech);float sh=1.;vec3 dayp=pic(18.,vec2(u*.1,-fl*.1));vec3 c=mix(g,alb*(uSunC*nl0+uAmb),max(solid,mech));if(st>.5&&an.y<.6)c=mix(dayp*1.5*(uSunC*nl0*.75+uAmb)*mix(vec3(1.),alb*2.2,.35),sky(normalize(vec3(R.x,abs(R.y)+.05,R.z))),.22);vec2 id=floor(vec2(u,fl));float lit=mix(step(.62,hash(id+vS*31.)),.30+.12*step(.5,hash(floor(vec2(u*.5,fl*.5))+vS)),lod);c*=.86;if(lod<.99&&an.y<.6){vec3 np=pic(19.,vec2(u*.1+floor(vS*10.)*.1,-fl*.1));c+=np*(1.-lod)*uNight*.9;lit*=0.;}if(lod>.01){vec2 u4=vec2(u*.25,fl*.34),a4=fwidth(u4);vec2 f4=abs(fract(u4)-.5);float big=step(.60,hash(floor(u4)+vS*13.))*(.45+.9*hash(floor(u4)+5.))*smoothstep(.46,.30,f4.x)*smoothstep(.42,.24,f4.y);lit=mix(lit,mix(big*1.5,.42,smoothstep(.25,.9,max(a4.x,a4.y))),lod);}vec3 wc=mix(vec3(1.,.60,.30),vec3(.75,.85,1.),step(.78,hash(floor(vec2(u*.25,fl*.34))+2.)));c+=wc*lit*(1.-solid)*uNight*.80*step(an.y,.6);if(vH.y>60.)c+=vec3(1.,.72,.42)*uNight*.55*smoothstep(3.5,1.5,vH.y-vL.y)*step(an.y,.6)*step(.4,vS);o=vec4(fog(c,vW),1.);return;}
 if(m==0){vec4 t=tex(7.,uv*.5+off);alb*=t.rgb*2.1;h=t.a;bk=.010;}
 else if(m==26){vec4 t=tex(14.,uv*vec2(.4167,.5)+vec2(.02,0.));alb*=t.rgb*2.1;h=t.a;bk=.010;spec=.05;}
 else if(m==5){vec4 t=tex(5.,uv*.5+off);alb*=t.rgb*2.1;h=t.a;bk=.020;}
 else if(m==6){vec2 w=iTimber(uv,vL,vNl);vec4 t=tex(6.,(an.y>.6&&vH.z>vH.x?w.yx:w)*.64+off);alb*=t.rgb*2.1;h=t.a;bk=.010;spec=.07;}
 else if(m==7){vec4 t=tex(10.,uv*.333+off);alb*=t.rgb*2.1;h=t.a;bk=.010;}
 else if(m==8||m==24){spec=m==8?.35:.22;rough=.35;}
 else if(m==10){vec4 t=tex(11.,uv*.5+off);alb=mix(vec3(.30,.28,.25),alb,.35)*t.rgb*2.0;h=t.a;bk=.012;}
 else if(m==11){vec4 t=tex(1.,uv*.333);alb*=t.rgb*2.0;h=t.a;bk=.010;}
 else if(m==12){vec4 t=tex(12.,uv*.6+off);alb=t.rgb*vec3(.062,.118,.034)*2.1;h=t.a;bk=.05;ao*=.55+.6*t.a;}
 else if(m==23){vec4 t=tex(4.,vW.xz*.25);alb*=t.rgb*2.;h=t.a;bk=.03;}
 else if(m==18){spec=.55;rough=.12;}
 else if(m==17){vec3 U=normalize(cross(vec3(0,1,0),dot(vN,V)>0.?vN:-vN));vec3 rel=vec3(vL.x*vR.x-vL.z*vR.y,0.,vL.x*vR.y+vL.z*vR.x);float wd=an.x>.6?1.:1.;vec2 q=vec2(dot(rel,U)*vU.y*0.+dot(rel,U),vL.y);float idx=floor(vI.x+.5);float hh=max(vI.z*0.+.52,.1);vec2 t=vec2(q.x/2.6+.5,1.-q.y/.52);if(idx<63.5){t=vec2(q.x/1.7+.5,1.-q.y/.42);}else if(idx>71.5){t=vec2(q.x/8.+.5,1.-q.y);}else if(idx>69.5){t=vec2(q.x/3.2+.5,1.-q.y/.8);}
  float a=0.;if(t.x>0.&&t.x<1.&&t.y>0.&&t.y<1.)a=texture(uAtlas,vec2((mod(idx,8.)+t.x)/8.,(floor(idx/8.)+t.y)/16.)).r;alb=mix(vec3(.035,.03,.026),vec3(.86,.80,.66),a);em=a*vec3(1.,.82,.55)*uNight*1.5;if(idx>63.5&&a<.25)discard;}
 bool wall=m==0||m==26||m==5||m==7;if(wall&&an.y<.3&&dist<220.){float w=dot(uv,vec2(1.,0.)),top=vH.y-vL.y;float st=smoothstep(.50,.85,noise(vec2(w*2.7+off*9.,vL.y*.35)))*exp(-max(top,0.)*.75)*step(1.2,vH.y);float gr=smoothstep(.75,.0,vL.y)*(.35+.65*noise(vec2(w*3.+off,vL.y*4.)))*step(vW.y,1.6);alb*=1.-.11*st-.22*gr;}
 if((wall||m==11||m==8)&&dist<70.&&max(an.x,max(an.y,an.z))>.995&&min(vH.x,min(vH.y,vH.z))>.10){vec3 e=vH*.5-abs(vL-vec3(0.,vH.y*.5,0.));vec3 b=smoothstep(vec3(.035),vec3(0.),e)*sign(vL-vec3(0.,vH.y*.5,0.))*(1.-an);if(dot(b,b)>.0001){vec3 n=normalize(vNl+b*.8);N=normalize(vec3(n.x*vR.x-n.z*vR.y,n.y,n.x*vR.y+n.z*vR.x));}}
 vec3 Nb=bk>0.&&dist<160.?bump(N,vW,h,bk*(1.-smoothstep(60.,160.,dist))):N;float nl=max(dot(Nb,uSun),0.);float sh=shadow(vW+N*.12,nl0);
 vec3 bounce=uGnd*(1.+.80*uSunC*max(uSun.y,.14));if(vW.y<3.&&an.y<.5)bounce+=uGnd*uSunC*.22*smoothstep(3.,0.,vW.y)*sh*max(uSun.y,.1);vec3 amb=mix(bounce,uAmb,Nb.y*.5+.5);vec3 c;
 if(m==2){c=vC*(uAmb*.5+uSunC*.1)+vC*uNight*2.6;}
 if(m==39){c=vC*(1.-uNight*.55);}
 else if(m==4){vec3 P=vW-uEye;vec3 rd=normalize(P);vec3 rf=refract(rd,normalize(vec3(noise(vW.xz*2.2+uTime*.5)-.5,7.,noise(vW.zx*2.2-uTime*.4)-.5)),.75);vec3 b=vW+rf*(1.35/max(-rf.y,.2));vec2 g=abs(fract(b.xz*3.3)-.5);float gr=smoothstep(.5,.46,max(g.x,g.y)*1.0);float ca=texture(uMat,vec3(b.xz*.22+uTime*.02,8.)).r+texture(uMat,vec3(b.zx*.17-uTime*.016,8.)).r;vec3 tile=mix(vec3(.30,.55,.56),vec3(.22,.52,.56)*(.9+.2*hash(floor(b.xz*3.3))),gr);c=tile*vec3(.42,.86,.92)*(uAmb+uSunC*max(uSun.y,0.)*sh*(.55+.8*ca));vec2 pe=vH.xz*.5-abs(b.xz*0.+vL.xz);float stp=vH.x>4.?step(vH.x*.5-1.35,vL.x)*step(-vH.z*.5,vL.z):0.;float sn=floor((vL.x-vH.x*.5+1.35)/.45);c=mix(c,vec3(.50,.70,.70)*(uAmb+uSunC*max(uSun.y,0.)*sh)*(.75+.14*sn)*(.8+.4*ca),stp*.75);float pl=exp(-pow(length(vec2(fract(vL.x/3.)-.5,(vL.z+vH.z*.5)*.33)),2.)*5.);c+=vec3(.10,.55,.62)*uNight*(.40+.6*ca)+vec3(.55,.95,.90)*uNight*pl*1.3;vec3 R=reflect(rd,normalize(vec3(noise(vW.xz*1.6+uTime*.6)-.5,11.,noise(vW.zx*1.6-uTime*.5)-.5)));float F=.03+.9*pow(1.-max(-rd.y,0.),5.);c=mix(c,skyP(vec3(R.x,abs(R.y),R.z)),F);c+=uSunC*pow(max(dot(R,uSun),0.),500.)*3.*sh;}
 else{c=alb*(uSunC*nl*sh+amb*ao);if(an.y<.6||N.y<0.)c+=alb*vec3(1.,.60,.30)*uNight*.20*smoothstep(8.,0.,vW.y);
  if(spec>0.){vec3 R=reflect(-V,Nb);float F=spec*(.12+.88*pow(1.-max(dot(Nb,V),0.),5.));vec3 rf=skyP(normalize(vec3(R.x,abs(R.y)+.02,R.z)));if(R.y<0.)rf=mix(rf,vec3(.12,.11,.10)*(uAmb+uSunC*.4),.8);c=mix(c,rf,F);c+=uSunC*sh*spec*pow(max(dot(R,uSun),0.),rough<.2?300.:40.)*(m>=28&&m<=31?.45:rough<.2?2.2:.5);}
  if(m==18&&vC.r>1.)c=vC*(.25+uNight*1.6);c+=em;}
 o=vec4(fog(c,vW),1.);}`.replace('iTimber(uv,vL,vNl)', 'uv');

/* leaves and trunks: alpha-tested, two-sided, light passes through */
export const leafFS = `${COMMON}in vec3 vW,vN,vC,vL,vNl;in vec2 vU;flat in float vM,vS;flat in vec2 vR;flat in vec3 vI;uniform float uClip,uA2C;uniform sampler2DArray uMat;uniform sampler2D uLeaf,uPeople;out vec4 o;
void main(){if(uClip>.5&&vW.y<-.7)discard;vec3 V=normalize(uEye-vW),N=normalize(vN);float a=1.;vec3 alb;float tr=0.;float nl0=max(dot(N,uSun),0.);
 if(vU.x<-1.5){alb=vC;tr=.35;}else if(vU.x<-1.1){float a0=atan(vL.z,vL.x);float f=noise(vec2(a0*9.,vL.y*2.2))*.6+noise(vec2(a0*24.,vL.y*7.))*.4;alb=vC/max(vI,vec3(.2))*(.35+.85*f);}
 else if(vU.x<-.5){vec4 t=texture(uMat,vec3(vec2(atan(vL.z,vL.x)*.3183,-vL.y*1.1),9.));alb=vC/max(vI,vec3(.2))*t.rgb*2.1*vec3(.92,.95,1.);}
 else{bool ph=vU.y>1.5;vec4 t=ph?texture(uPeople,vU-vec2(0.,2.)):texture(uLeaf,vU);float w=max(fwidth(vU.x)*(ph?2.:1.),fwidth(vU.y))*1024.;a=t.a*(1.+.32*max(0.,log2(max(w,1.))));if(uA2C>.5)a=clamp((a-.42)/max(fwidth(a),.06)+.5,0.,1.);else if(a<.42)discard;if(a<.02)discard;alb=pow(t.rgb/max(t.a,.02),vec3(2.2))*vC*(ph?1.25:1.5);tr=int(vM+.5)==36||int(vM+.5)==27?0.:ph?.25:.5;}
 float sh=shadow(vW+N*.25,nl0);float wrap=max((dot(N,uSun)+.25)/1.25,0.)*.85;float th=pow(max(dot(-V,uSun),0.),3.)*.8+.22;float ao=clamp(.45+vL.y*.12,.45,1.);
 vec3 amb=mix(uGnd,uAmb,N.y*.5+.5);vec3 c=alb*(uSunC*(wrap*sh+tr*th*mix(.12,1.,sh)*vec3(.62,.86,.30)*.8)+amb*ao);c+=alb*vec3(1.,.55,.25)*uNight*.32*smoothstep(8.,1.,vW.y);if(tr>0.){vec3 H=normalize(V+uSun);c+=uSunC*sh*.035*pow(max(dot(N,H),0.),18.);}
 o=vec4(fog(c,vW),a);}`;
export const depthVS = `${ATTR}uniform mat4 uVP;out vec2 vU;void main(){vec3 l;vec3 w=place(l);vU=bUV;gl_Position=uVP*vec4(w,1.);}`;
export const depthFS = `in vec2 vU;void main(){}`;
export const depthLeafFS = `in vec2 vU;uniform sampler2D uLeaf,uPeople;void main(){if(vU.x>=0.&&(vU.y>1.5?texture(uPeople,vU-vec2(0.,2.)).a:texture(uLeaf,vU).a)<.35)discard;}`;
export const paneFS = `${COMMON}in vec3 vW,vN,vC,vL,vNl;out vec4 o;void main(){vec3 V=normalize(uEye-vW),N=normalize(vN);if(dot(N,V)<0.)N=-N;vec3 R=reflect(-V,N);float F=.06+.9*pow(1.-max(dot(N,V),0.),4.);vec3 c=sky(vec3(R.x,abs(R.y)+.02,R.z));float a=clamp(F+.05,0.,.85);c+=uSunC*pow(max(dot(R,uSun),0.),300.)*2.;o=vec4(fog(mix(vec3(.45,.55,.53)*(uAmb+uSunC*.1),c,F/a),vW),a);}`;

/* ---------- ground: sharp edges come from distances, texture from tiling materials ---------- */
export const groundVS = `layout(location=0) in vec3 aPos;uniform mat4 uVP;out vec3 vW;void main(){vW=aPos;gl_Position=uVP*vec4(aPos,1.);}`;
export const groundFS = `${COMMON}in vec3 vW;uniform sampler2D uMask,uAux,uField,uCont,uSdf;uniform sampler2DArray uMat;uniform vec4 uB;uniform vec4 uTown;uniform float uRows;out vec4 o;
vec4 two(float l,vec2 p,float s){
#ifdef LITE
 return texture(uMat,vec3(p*s,l));
#endif
 vec4 a=texture(uMat,vec3(p*s,l)),b=texture(uMat,vec3(p.yx*s*.37+.31,l));float k=smoothstep(.35,.65,noise(p*.11+l*3.));return mix(a,b,.25+.4*k);}
void main(){if(vW.y<-3.3){o=vec4(fog(vec3(.012,.085,.10)*(uAmb+uSunC*max(uSun.y,0.)*.5),vW),1.);return;}vec2 p=vW.xz,uv=(p-uB.xy)/uB.zw;vec2 e2=min(uv,1.-uv);float inn=smoothstep(0.,.02,min(e2.x,e2.y));float d=length(uEye-vW);float mac=noise(p*.021)*.6+noise(p*.0063)*.4;
 vec4 sn=two(2.,p,.21);sn=mix(sn,vec4(.476,.476,.476,.5),smoothstep(30.,260.,d)*.75);vec3 sand=mix(vec3(.45,.325,.200),vec3(.55,.425,.285),mac)*(.92+.16*noise(p*.35))*sn.rgb*2.1;float h=sn.a,hk=.050;vec3 alb=sand;float glow=0.,cont=0.,sd=30.,spec=0.;
 float road=60.,cen=60.,ph=0.,hw=4.5,jun=0.;
 if(inn>0.){vec4 mk=texture(uMask,uv);vec3 w3=mk.rgb;vec3 fw=clamp(fwidth(w3)*.75,.03,.5);vec3 w=smoothstep(.5-fw,.5+fw,w3);
  if(w.b>0.){vec4 t=two(4.,p,.25);alb=mix(alb,vec3(.43,.315,.205)*t.rgb*2.1,w.b);h=mix(h,t.a,w.b);}
  if(w.r>0.){vec4 t=two(3.,p,.40);t=mix(t,vec4(.476,.476,.476,.5),smoothstep(25.,120.,d)*.6);alb=mix(alb,t.rgb*2.1*mix(vec3(.088,.140,.036),vec3(.150,.172,.056),mac*.75+.25*noise(p*.4)),w.r);h=mix(h,t.a,w.r);hk=mix(hk,.030,w.r);}
  if(w.g>0.){vec4 t=texture(uMat,vec3(p*.333,1.));alb=mix(alb,vec3(.53,.455,.36)*t.rgb*2.05*(.86+.2*mac+.08*noise(p*.7)),w.g);h=mix(h,t.a,w.g);hk=mix(hk,.010,w.g);float ed=smoothstep(.10,.0,abs(w3.g-.5))*step(.02,w3.g);alb*=1.-.22*ed*(1.-smoothstep(30.,90.,d));}
  vec2 ax=texture(uAux,uv).rg;glow=ax.r;jun=ax.g;cont=texture(uCont,uv).r;sd=texture(uSdf,uv).r*90.-70.;vec4 F=texture(uField,uv);road=F.x;cen=abs(F.y);ph=F.z;hw=F.w;
 }else{if(p.y>200.){road=abs(p.y-235.)-13.;cen=abs(p.y-235.);ph=sin(p.x*.785);hw=13.;}}
 {vec2 q=vec2(p.x/uTown.x,(p.y-uTown.z)/uTown.y);if(p.y>uTown.z-6.||(abs(p.x)>600.&&p.y>-190.&&p.y<uTown.z-60.)){vec2 g=(.5-abs(fract(q)-.5))*uTown.xy;float t=min(g.x,g.y)-3.6;if(abs(p.x)<uTown.w&&p.y<uTown.z+uRows*uTown.y+6.&&t<road){road=t;cen=min(g.x,g.y);ph=sin((g.x<g.y?p.y:p.x)*.785);hw=3.6;jun=step(max(g.x,g.y),9.);}else if(abs(p.x)<uTown.w&&t<20.&&p.y<uTown.z+uRows*uTown.y)alb*=.92;if(uNight>.02&&abs(p.x)<uTown.w&&p.y<uTown.z+uRows*uTown.y){vec2 k=(fract(q*vec2(3.,2.))-.5)*uTown.xy/vec2(3.,2.);vec2 k2=vec2(abs(k.x),min(g.x,g.y)-3.6);glow+=.42*exp(-dot(k2,k2)*.016);}}}
 float aa=clamp(fwidth(road),.01,.6);if(road<3.8&&d<2500.){float pave=1.-smoothstep(3.1-aa,3.1+aa,road);vec4 t=texture(uMat,vec3(p*.5,13.));t=mix(t,vec4(.476,.476,.476,.5),smoothstep(40.,160.,d)*.8);alb=mix(alb,vec3(.44,.385,.305)*t.rgb*2.05*(.88+.24*noise(p*.6)),pave);h=mix(h,t.a,pave);hk=mix(hk,.012,pave);
  float kerb=(1.-smoothstep(.26-aa,.26+aa,road));alb=mix(alb,vec3(.56,.54,.50)*(.86+.14*step(.03,abs(fract(ph*.0+(p.x+p.y)*.7)-.5))),kerb);alb*=1.-.30*(1.-smoothstep(0.,.07+aa,abs(road-.29)))*(1.-smoothstep(20.,120.,d));
  float a=1.-smoothstep(-aa,aa,road);if(a>0.){vec4 t2=two(0.,p,.333);float wear=smoothstep(.5,.0,abs(abs(cen-hw*.5)-.85));float jw=fwidth(ph);float jt=(1.-smoothstep(.012,.02+jw,abs(ph-.02)))*step(hw,9.);float pt=step(.78,noise(floor(p*.22)+3.))*step(.35,noise(p*.5));vec3 as=vec3(.112,.108,.104)*(1.-.18*pt)*(1.-.30*jt*(1.-smoothstep(20.,70.,d)))*t2.rgb*2.1*(.88+.3*noise(p*.18))*(1.+.13*wear);float am=clamp(fwidth(cen),.01,.5);float big=step(9.,hw);
   float dash=smoothstep(-.1,.1,ph-.35)*(1.-smoothstep(.07-am*.5,.07+am,cen))*(1.-big)*step(hw,6.);float edge=(1.-smoothstep(.06-am*.5,.06+am,abs(cen-(hw-.45))))*.8;float lanes=big*smoothstep(-.1,.1,ph-.2)*((1.-smoothstep(.07,.07+am,abs(cen-5.))) +(1.-smoothstep(.07,.07+am,abs(cen-8.8))));float mk=max(max(dash,edge),lanes)*(1.-smoothstep(.35,.65,jun));float cov=min(1.,.14/max(am,.07));as=mix(as,vec3(.60,.58,.54),mk*(.55+.35*t2.a)*max(cov,.25));alb=mix(alb,as,a);h=mix(h,t2.a,a);hk=mix(hk,.004,a);spec=a*.06;
   if(hw>6.5&&hw<8.){float md=1.-smoothstep(1.25-am,1.25+am,cen),kb=1.-smoothstep(1.05-am,1.05+am,cen);alb=mix(alb,vec3(.55,.53,.49),md);alb=mix(alb,vec3(.30,.24,.17)*two(4.,p,.25).rgb*2.,kb);h=mix(h,.5,md);}
   if(big>.5){float md=1.-smoothstep(1.5-am,1.5+am,cen);alb=mix(alb,vec3(.105,.150,.042)*two(3.,p,.33).rgb*2.1,md);}}
  float gut=smoothstep(.55,.0,abs(road+.05));alb*=1.-.22*gut*(1.-smoothstep(40.,160.,d));}
 /* the beach: damp sand that dries after each wave, caustics below the surface */
 float tide=sin(uTime*.55+noise(p*.045)*5.)*.5+.5;float wl=-.7+.10+.16*tide;float wet=smoothstep(wl+.16,wl-.02,vW.y);float damp=smoothstep(-.15,-.62,vW.y);alb*=mix(1.,.62,max(damp*.75,wet));spec=max(spec,wet*.5*step(-1.2,vW.y));
 float under=smoothstep(-.72,-.95,vW.y);
 if(vW.y<-.7)alb*=exp((vW.y+.7)*vec3(1.15,.20,.16)*1.5);
 alb=mix(alb,mix(vec3(dot(alb,vec3(.3,.59,.11))),alb,.7)*vec3(.46,.45,.47),uFocus);
 vec3 N=bump(vec3(0,1,0),vW,h,hk*(1.-smoothstep(30.,140.,d)));float nl=max(dot(N,uSun),0.),sh=shadow(vW,max(uSun.y,0.));float ao=1.-.62*smoothstep(.05,.9,cont);
 vec3 c=alb*(uSunC*nl*sh+uAmb*ao*(.94+.06*sn.a))+alb*vec3(1.,.60,.30)*glow*uNight*2.9;
 if(under>0.){float ca=texture(uMat,vec3(p*.11+uTime*.012,8.)).r+texture(uMat,vec3(p.yx*.083-uTime*.010,8.)).r;c*=1.+under*ca*1.3*sh*(1.-uNight)*exp(min(vW.y+.7,0.)*.6);}
 if(spec>0.){vec3 V=normalize(uEye-vW),R=reflect(-V,N);float F=spec*(.1+.9*pow(1.-max(V.y,0.),5.));c=mix(c,sky(vec3(R.x,abs(R.y)+.02,R.z)),F);}
 o=vec4(fog(c,vW),1.);}`;

/* painted details on the ground: 0 crossing, 1 parking bay, 2 soft shadow, 3 tyre tracks, 6 play surface */
export const decalFS = `${COMMON}in vec3 vW,vN,vC,vL,vNl;in vec2 vU;flat in float vM,vS;flat in vec2 vR;flat in vec3 vI,vH;uniform sampler2DArray uMat;out vec4 o;
void main(){int m=int(vM+.5);vec2 p=vL.xz;vec2 aa=fwidth(p);float a=0.;vec3 alb=vC;float d=length(uEye-vW);vec4 t=texture(uMat,vec3(vW.xz*.333,0.));
 if(m==0){float k=abs(fract(p.y/1.1)-.5)*1.1;a=(1.-smoothstep(.27-aa.y,.27+aa.y,k))*.82*(.6+.4*t.a);alb=vec3(.60,.58,.54);}
 else if(m==1){vec2 h=vec2(2.5,1.35);float e=min(h.y-abs(p.y),p.x+h.x);a=(1.-smoothstep(.05,.05+aa.x+aa.y,e))*.8;alb=vec3(.62,.60,.56);}
 else if(m==2){float r=length(p/vec2(max(vC.r,.01),max(vC.g,.01)));a=smoothstep(1.,.35,r)*.55;alb=vec3(.02);}
 else if(m==3){float x=abs(abs(p.y+sin(p.x*.22)*.25)-.8);float tr=1.-smoothstep(.10,.17,x);float g=.55+.45*step(.5,fract(p.x*3.6+step(0.,p.y)*.5));a=tr*g*.42*smoothstep(0.,2.5,vI.x*0.+7.-abs(p.x)*.35);}
 else if(m==4){float r=length(p);a=1.-smoothstep(.34,.34+aa.x,r);vec2 g=abs(fract(p*11.)-.5);float k=step(.30,max(g.x,g.y))*step(r,.27);alb=vec3(.085,.080,.075)*(1.+.7*k)*(.7+.6*t.a);alb*=1.-.6*(1.-smoothstep(.0,.02+aa.x,abs(r-.30)));}
 else if(m==5){vec2 e=vec2(.42,.17)-abs(p);a=smoothstep(0.,aa.x,min(e.x,e.y));float k=smoothstep(.22,.30,abs(fract(p.x*13.)-.5));alb=mix(vec3(.02),vec3(.13,.125,.12),max(k,1.-step(.03,min(e.x,e.y))));}
 else if(m==7){float st=.72;float id=floor(p.x/st);vec2 f=vec2(p.x-(id+.5)*st,p.y-sin(p.x*.35)*.8-(mod(id,2.)-.5)*.24);float foot=length(f*vec2(6.6,11.5)*(f.x>0.?1.:1.15));a=(1.-smoothstep(.75,1.,foot))*.34*smoothstep(7.,5.,abs(p.x));alb=vC*.42;}
 else if(m==8){vec2 g=p*3.4,id=floor(g),f=fract(g)-.5;float r0=hash(id+vS*31.),r1=hash(id.yx+vS*17.);f-=vec2(r0-.5,r1-.5)*.6;float an=r0*6.28;f=vec2(f.x*cos(an)-f.y*sin(an),f.x*sin(an)+f.y*cos(an));float lf=length(f*vec2(4.2,9.));a=(1.-smoothstep(.8,1.,lf))*step(.52,r1)*smoothstep(1.,.35,length(p/max(vH.xz*.5,vec2(.1))));alb=mix(vC,vC*vec3(1.5,1.0,.6),r0);}
 else if(m==9){float x=abs(abs(p.y+p.x*p.x*.012)-.78);a=(1.-smoothstep(.09,.15,x))*.30*smoothstep(1.,.2,abs(p.x)*2./vH.x)*(.6+.6*noise(p*vec2(1.5,9.)));alb=vec3(.02);}
 else if(m==6){vec4 g=texture(uMat,vec3(vW.xz*.9,11.));float r=length(p-vec2(-4.,0.)),r2=length(p-vec2(4.5,1.));alb=vec3(.50,.17,.09);alb=mix(alb,vec3(.10,.30,.34),1.-smoothstep(3.4,3.4+aa.x,r));alb=mix(alb,vec3(.62,.42,.13),1.-smoothstep(4.2,4.2+aa.x,r2));alb=mix(alb,vec3(.13,.33,.17),(1.-smoothstep(2.4,2.4+aa.x,r2)));alb*=.6+.8*g.rgb;a=1.;}
 float sh=shadow(vW,max(uSun.y,0.));alb*=mix(1.,.5,uFocus);vec3 c=alb*(uSunC*max(uSun.y,0.)*sh+uAmb)+alb*vec3(1.,.6,.3)*uNight*.4;if(m==2)a*=(1.-uNight*.4);o=vec4(fog(c,vW),a);}`;

export const waterFS = `${COMMON}in vec3 vW;uniform sampler2D uSdf,uNrm,uRefl;uniform vec4 uB;uniform vec2 uRes;uniform float uHasR;uniform vec4 uBoat[6];uniform vec4 uBoatD[6];out vec4 o;
void main(){vec3 D=uEye-vW;float d=length(D);vec3 V=D/d;float sd=-70.;vec2 uv=(vW.xz-uB.xy)/uB.zw;vec2 e=min(uv,1.-uv);if(min(e.x,e.y)>0.)sd=mix(-70.,texture(uSdf,uv).r*90.-70.,smoothstep(0.,.05,min(e.x,e.y)));
 float t=uTime;vec2 p=vW.xz;float calm=smoothstep(-60.,-8.,sd);
 vec2 n=(texture(uNrm,p*.017+vec2(t*.008,t*.005)).xy-.5)*.9+(texture(uNrm,mat2(.8,.6,-.6,.8)*p*.0061-vec2(t*.003,-t*.004)).xy-.5)*1.2+(texture(uNrm,mat2(.5,-.86,.86,.5)*p*.063+vec2(-t*.022,t*.016)).xy-.5)*.55+(texture(uNrm,p*.21+vec2(t*.05,-t*.04)).xy-.5)*.32/(1.+d*.02);
 float wk=0.;for(int i=0;i<6;i++){vec4 b=uBoat[i];if(b.w<.01)continue;vec2 r=p-b.xy,f=uBoatD[i].xy;float x=-dot(r,f),y=abs(dot(r,vec2(-f.y,f.x)));if(x>-1.&&x<130.){float arm=x*.24+b.z*.4;float s=exp(-x*.055)*.7;float w=smoothstep(1.6+x*.04,0.,abs(y-arm))*s;wk+=w*(.45+.55*noise(p*1.3+t*.4));wk+=smoothstep(b.z*(.9+x*.02),0.,y)*exp(-x*.05)*.8*noise(p*1.9-t*.7);n+=vec2(-f.y,f.x)*sin((y-arm)*2.2)*w*.5;}}
 float amp=mix(.30,.13,calm)/(1.+d*.0016);vec3 N=normalize(vec3(n.x*amp,1.,n.y*amp));
 float sh=shadow(vW,1.);float ndv=max(dot(N,V),0.);float F=clamp(.02+.98*pow(1.-ndv,5.),0.,.82);vec3 R=reflect(-V,N);R.y=abs(R.y)+.01;vec3 r=sky(R);
 if(uHasR>.5){vec2 q=gl_FragCoord.xy/uRes+N.xz*vec2(.22,.34)*(1.-smoothstep(300.,1800.,d)*.6);r=mix(texture(uRefl,q).rgb,texture(uRefl,q+vec2(0.,N.z*.12)).rgb,.5);}
 float dep=clamp((-sd-1.)*.085,0.,3.4);vec3 trans=exp(-vec3(1.25,.30,.24)*dep*1.15);float lag=smoothstep(-52.,-6.,sd);vec3 scat=mix(vec3(.006,.060,.095),vec3(.020,.235,.255),lag*lag);vec3 body=scat*(uAmb*1.05+uSunC*(.12+.46*max(uSun.y,0.))*mix(.78,1.,sh));body+=vec3(.03,.16,.15)*uNight*.10*exp(-dep*.5);
 vec3 c=mix(body,r,F);
 vec3 Ns=normalize(vec3(n.x*amp*2.1,1.,n.y*amp*2.1));float g=pow(max(dot(reflect(-V,Ns),uSun),0.),700.);c+=uSunC*min(g*2.,.55)*(1.-uNight*.85)*sh;
 float w1=fract(-sd*.075-t*.045+noise(p*.03)*1.3);float br=noise(p*.9+t*.15)*.6+noise(p*2.7-t*.2)*.4;float crest=smoothstep(.0,.05,w1)*smoothstep(.34,.05,w1)*smoothstep(-15.,-3.,sd)*step(-200.,sd);float tide=sin(t*.55+noise(p*.045)*5.)*.5+.5;float edge=smoothstep(-3.6-tide*1.6,-1.7,sd)*(.55+.45*tide);float open=smoothstep(-16.,-4.,sd)*(p.y<-150.||abs(p.x)<210.?1.:.25);
 float lace=smoothstep(.42,.62,br);float fo=clamp((crest*lace*.75+edge*smoothstep(.30,.60,br+.18*tide))*open+wk*lace*1.1,0.,1.);vec3 foam=vec3(.86,.88,.87)*(uAmb*1.05+uSunC*max(uSun.y,.08)*.75*sh);c=mix(c,foam,fo*.85);
 float a=1.-exp(-dep*.95)*(1.-F);a=max(a,fo*.9);a*=smoothstep(-.4,-1.6,sd);o=vec4(fog(c,vW),clamp(a,0.,1.));}`;

export const skyFS = `${COMMON}in vec2 vUv;uniform mat4 uInv;out vec4 o;
void main(){vec4 q=uInv*vec4(vUv*2.-1.,1.,1.);vec3 d=normalize(q.xyz/q.w-uEye);vec3 c=skyP(d);float s=dot(d,uSun);float h=max(d.y,0.);
 c+=uSunC*(smoothstep(.99955,.99990,s)*9.+pow(max(s,0.),260.)*.8+pow(max(s,0.),24.)*.10)*(1.-uNight*.9);
 if(uNight>.6){vec2 g=vec2(atan(d.z,d.x)*150.,d.y*180.);vec2 id=floor(g);float st=step(.9972,hash(id))*smoothstep(.34,.05,length(fract(g)-.5));c+=st*(uNight-.6)*1.5*(.4+hash(id+3.))*smoothstep(.05,.4,h);}
 o=vec4(c,1.);}`;

export const plotVS = `layout(location=0) in vec3 aPos;layout(location=3) in vec3 iPos;layout(location=4) in vec3 iScl;layout(location=5) in float iRot;layout(location=6) in vec3 iCol;layout(location=7) in float iMat;layout(location=8) in vec4 iP;layout(location=9) in float iFlip;
uniform mat4 uVP;out vec2 vP,vS;out vec3 vC,vW;flat out float vI,vF;flat out vec4 vQ;void main(){vec2 l=aPos.xz*iScl.xz;float c=cos(iRot),s=sin(iRot);vW=iPos+vec3(l.x*c-l.y*s,0.,l.x*s+l.y*c);vP=l;vS=iScl.xz;vC=iCol;vI=iMat;vQ=iP;vF=iFlip;gl_Position=uVP*vec4(vW,1.);}`;
export const plotFS = `${COMMON}in vec2 vP,vS;in vec3 vC,vW;flat in float vI,vF;flat in vec4 vQ;uniform sampler2D uAtlas;uniform float uMix,uXray;out vec4 o;
void main(){vec2 q=vS*.5-abs(vP);float e=min(q.x,q.y),aa=max(fwidth(vP.x),fwidth(vP.y));float bw=max(.42,1.25*aa)*(1.+vQ.y);float b=1.-smoothstep(bw-aa*.7,bw+aa*.7,e);
 float dim=vQ.x,hi=vQ.y,pulse=vQ.z,hat=vQ.w;float k=mix(.55,1.35,uNight);
 float fill=(.46+.30*exp(-e*.4))*dim;if(hat>.5)fill*=.62+.38*smoothstep(.4,.6,fract((vP.x+vP.y)*.32));if(hat>1.5)fill*=.7;
 fill+=pulse*.13*(.5+.5*sin(uTime*1.4+vI*.7))*dim;fill=mix(fill+hi*.16,.13,step(.95,hi));
 float al=clamp(max(b*mix(.12,.95,dim),fill),0.,1.)*uMix;if(uXray>.5)al*=1.-step(.95,hi);vec3 c=mix(vC,vec3(1.,.93,.78),clamp(hi*b,0.,1.));vec3 lit=c*c*1.25*(uSunC*.30+uAmb*.4+k*.62)*(1.+b*(.9+hi*1.6));
 float tw=min(vS.x*.84,17.5),th=tw*.25;vec2 tp=vP;float fy=vF>0.?1.:-1.;float side=abs(vF)>1.5?-1.:1.;vec2 c0=vec2(0.,fy*(vS.y*.5-th*.62-1.1));vec2 u=(tp-c0)*side/vec2(tw,th)+.5;
 if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){float col=mod(vI,8.),row=floor(vI/8.);float t=texture(uAtlas,vec2((col+u.x)/8.,(row+u.y)/16.)).r*mix(.25,1.,dim)*smoothstep(.2,1.,uMix);lit=mix(lit,vec3(1.,.97,.9)*(.5+k*.75),t);al=max(al,t);}
 o=vec4(lit*al,al);}`;

export const ghostFS = `${COMMON}in vec3 vW,vN,vC,vL,vNl;flat in float vM,vS;out vec4 o;
void main(){vec3 n=abs(vNl);vec3 V=normalize(uEye-vW);float f=pow(1.-abs(dot(normalize(vN),V)),1.5);float aa=max(fwidth(vL.x),max(fwidth(vL.y),fwidth(vL.z)));
 float g=smoothstep(.12+aa,.0,abs(vL.y-0.05))*(1.-n.y);float al=.17+.25*f+g*.6;o=vec4(vC*(.75+1.1*uNight*.4+g)*al*1.25,al*.72);}`;
export const glowVS = `layout(location=0) in vec4 aP;uniform mat4 uVP;uniform float uPx;out float vA;void main(){gl_Position=uVP*vec4(aP.xyz,1.);float s=aP.w*uPx/gl_Position.w;gl_PointSize=clamp(s,1.5,90.);vA=min(1.,s/1.5);}`;
export const glowFS = `in float vA;uniform float uNight;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*2.;float a=pow(max(1.-d,0.),2.6);o=vec4(vec3(1.,.62,.3)*a*uNight*vA*.8,0.);}`;

/* ambient occlusion from depth, at half size */
export const aoFS = `${NOISE}in vec2 vUv;uniform sampler2D uD;uniform mat4 uIP;uniform vec2 uTan;uniform float uRad;out vec4 o;
float lz(vec2 u){float z=textureLod(uD,u,0.).r*2.-1.;vec4 q=uIP*vec4(0.,0.,z,1.);return -q.z/q.w;}
vec3 pos(vec2 u,float z){vec4 q=uIP*vec4(u*2.-1.,1.,1.);vec3 r=q.xyz/q.w;return r*(z/-r.z);}
void main(){vec2 px=1./vec2(textureSize(uD,0));float z=lz(vUv);if(z>900.){o=vec4(1.);return;}vec3 P=pos(vUv,z);vec2 e=px*2.;float zl=lz(vUv-vec2(e.x,0.)),zr=lz(vUv+vec2(e.x,0.)),zb=lz(vUv-vec2(0.,e.y)),zt=lz(vUv+vec2(0.,e.y));
 vec3 dx=abs(zl-z)<abs(zr-z)?P-pos(vUv-vec2(e.x,0.),zl):pos(vUv+vec2(e.x,0.),zr)-P,dy=abs(zb-z)<abs(zt-z)?P-pos(vUv-vec2(0.,e.y),zb):pos(vUv+vec2(0.,e.y),zt)-P;vec3 N=normalize(cross(dx,dy));
 float R=clamp(z*.028,.55,5.);float a0=hash(gl_FragCoord.xy)*6.2832,s=0.;vec2 sc=vec2(R)/z*uTan;sc=min(sc,vec2(.12));const int N_=NAO;for(int i=0;i<N_;i++){float k=(float(i)+.5)/float(N_),a=a0+float(i)*2.4;vec2 u=vUv+vec2(cos(a),sin(a))*sc*sqrt(k);float q=lz(u);vec3 v=pos(u,q)-P;float l=length(v);s+=max(dot(v/max(l,1e-3),N)-.10,0.)*smoothstep(R*1.6,R*.4,l);}
 float ao=clamp(1.-s/float(N_)*2.3,0.,1.);o=vec4(mix(ao,1.,smoothstep(350.,900.,z)),z/1000.,0.,1.);}`;
export const blurFS = `in vec2 vUv;uniform sampler2D uT;uniform vec2 uPx;out vec4 o;void main(){vec4 c=texture(uT,vUv);float s=0.,w=0.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){vec4 t=texture(uT,vUv+vec2(x,y)*1.5*uPx);float k=exp(-abs(t.g-c.g)*60./(c.g*8.+.02));s+=t.r*k;w+=k;}o=vec4(s/w,c.g,0.,1.);}`;
export const downFS = `in vec2 vUv;uniform sampler2D uT;uniform vec2 uPx;uniform float uFirst;out vec4 o;
void main(){vec3 c=texture(uT,vUv).rgb*.5;c+=(texture(uT,vUv+uPx).rgb+texture(uT,vUv-uPx).rgb+texture(uT,vUv+uPx*vec2(1,-1)).rgb+texture(uT,vUv+uPx*vec2(-1,1)).rgb)*.125;if(uFirst>.5){c=min(c,vec3(10.));float l=max(c.r,max(c.g,c.b));c*=smoothstep(1.1,3.,l);}o=vec4(c,1.);}`;
export const upFS = `in vec2 vUv;uniform sampler2D uT;uniform vec2 uPx;out vec4 o;void main(){vec3 c=texture(uT,vUv).rgb*.25;for(int i=0;i<4;i++){vec2 k=vec2(i<2?1.:-1.,i%2==0?1.:-1.);c+=texture(uT,vUv+uPx*k).rgb*.0625;c+=texture(uT,vUv+uPx*(i<2?vec2(k.x*k.y,0.):vec2(0.,k.y))*1.4).rgb*.125;}o=vec4(c,1.);}`;
export const postFS = `in vec2 vUv;uniform sampler2D uT,uBl,uAO;uniform float uExp,uTime,uBloom,uHasAO;out vec4 o;
vec3 tone(vec3 x){const mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=A*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);return clamp(B*x,0.,1.);}
float h(vec2 p){p=fract(p*vec2(443.897,441.423));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
void main(){vec3 c=texture(uT,vUv).rgb;if(uHasAO>.5)c*=mix(vec3(1.),vec3(texture(uAO,vUv).r),.80);c+=texture(uBl,vUv).rgb*uBloom;vec2 q=vUv-.5;c*=1.-dot(q,q)*.42;c=tone(c*uExp*1.75);c=pow(c,vec3(1./2.2));c+=(h(gl_FragCoord.xy*.731+fract(uTime)*61.)-.5)*.014;o=vec4(c,1.);}`;
