const COMMON = `
uniform vec3 uSun,uSunC,uZen,uHor,uAmb,uGnd,uEye;uniform float uNight,uTime,uFog,uFocus;
uniform sampler2DShadow uSh;uniform mat4 uShM;uniform float uShPx;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
vec3 sky(vec3 d){float h=max(d.y,0.);vec3 c=mix(uHor,uZen,1.-exp(-h*6.5));float s=max(dot(d,uSun),0.);return c+uSunC*(.075*pow(s,5.)+.16*pow(s,48.))*(1.-uNight*.8);}
vec3 fog(vec3 c,vec3 w){vec3 d=w-uEye;float l=length(d);float f=1.-exp(-pow(l*uFog,1.35));return mix(c,sky(normalize(vec3(d.x,l*.015,d.z))),f);}
float shadow(vec3 w,float nl){vec4 q=uShM*vec4(w,1.);vec3 p=q.xyz*.5+.5;if(p.x<0.||p.x>1.||p.y<0.||p.y>1.||p.z>1.)return 1.;p.z-=.0011+.0016*(1.-nl);
 float s=0.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)s+=texture(uSh,vec3(p.xy+vec2(x,y)*uShPx,p.z));return s/9.;}
`;
const ATTR = `layout(location=0) in vec3 aPos;layout(location=1) in vec3 aNor;layout(location=2) in vec3 aCol;layout(location=3) in vec3 iPos;layout(location=4) in vec3 iScl;layout(location=5) in float iRot;layout(location=6) in vec3 iCol;layout(location=7) in float iMat;uniform float uSway;
vec3 place(out vec3 l){l=aPos*iScl;if(iMat>2.5&&iMat<3.5){float k=max(aPos.y-.2,0.);l.x+=sin(uSway*1.1+iPos.x*.07+iPos.z*.05)*.16*k*iScl.y*.12;}float c=cos(iRot),s=sin(iRot);return iPos+vec3(l.x*c-l.z*s,l.y,l.x*s+l.z*c);}
`;
export const FULL = `out vec2 vUv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUv=p;gl_Position=vec4(p*2.-1.,.99999,1.);}`;

export const solidVS = `${ATTR}uniform mat4 uVP;out vec3 vW,vN,vC,vL,vNl;flat out float vM,vS;
void main(){vec3 l;vec3 w=place(l);vL=l;vec3 n=normalize(aNor/max(iScl,vec3(1e-4)));vNl=n;float c=cos(iRot),s=sin(iRot);vN=vec3(n.x*c-n.z*s,n.y,n.x*s+n.z*c);vW=w;vC=aCol*iCol;vM=iMat;vS=fract(iPos.x*.137+iPos.z*.291+iPos.y*.071);gl_Position=uVP*vec4(w,1.);}`;
export const solidFS = `${COMMON}in vec3 vW,vN,vC,vL,vNl;flat in float vM,vS;uniform float uClip;out vec4 o;
void main(){if(uClip>.5&&vW.y<-.7)discard;vec3 V=normalize(uEye-vW),N=normalize(vN);if(dot(N,V)<0.&&vM>2.5&&vM<3.5)N=-N;
 float nl=max(dot(N,uSun),0.),sh=shadow(vW+N*.25,nl);float ao=mix(.5,1.,smoothstep(-.5,5.,vW.y));vec3 c;
 vec3 amb=mix(uGnd,uAmb,N.y*.5+.5);
 if(vM<.5){float g=.94+.1*noise(vL.xz*1.3+vL.y);c=vC*g*(uSunC*nl*sh+amb*ao);c+=vC*vec3(1.,.62,.3)*uNight*.22*smoothstep(9.,0.,vW.y)*(1.-abs(N.y));}
 else if(vM<1.5){float hx=abs(vNl.x)>.5?vL.z:vL.x;vec2 cell=vec2(floor(hx/1.7+.5),floor(vL.y/3.4+.5));float fx=abs(fract(hx/1.7+.5)-.5);float mul=smoothstep(.5,.44,fx);
  vec3 R=reflect(-V,N);R.y=abs(R.y);float F=.1+.8*pow(1.-max(dot(N,V),0.),4.);vec3 base=vec3(.035,.045,.05)*(amb+uSunC*nl*sh);c=mix(base,sky(R),F)*mix(.45,1.,mul)*mix(.75,1.,sh);
  float lh=hash(cell+floor(vS*97.)),lit=lh*lh*1.05+.24;c+=vec3(1.,.50,.19)*lit*uNight*mul*mix(.45,1.15,fract(vL.y/3.4+.5));}
 else if(vM<2.5){c=vC*(uAmb*.5+uSunC*.1)+vC*uNight*3.2;}
 else if(vM<3.5){float tr=max(dot(-N,uSun),0.)*.55;c=vC*(uSunC*(nl*.8+tr)*mix(.25,1.,sh)+amb*mix(.6,1.,clamp(aoY(),0.,1.)));c+=vC*vec3(1.,.55,.25)*uNight*.35*smoothstep(9.,2.,vW.y);}
 else{vec3 R=reflect(-V,normalize(vec3(noise(vW.xz*1.6+uTime*.6)-.5,9.,noise(vW.zx*1.6-uTime*.5)-.5)));c=mix(vC*(uAmb+uSunC*max(uSun.y,0.)*sh),sky(R),.22)+vC*uNight*1.1;}
 o=vec4(fog(c,vW),1.);}`.replace('aoY()', 'vL.y*.16+.25');
export const depthVS = `${ATTR}uniform mat4 uVP;void main(){vec3 l;gl_Position=uVP*vec4(place(l),1.);}`;
export const depthFS = `void main(){}`;

export const groundVS = `layout(location=0) in vec3 aPos;uniform mat4 uVP;out vec3 vW;void main(){vW=aPos;gl_Position=uVP*vec4(aPos,1.);}`;
export const groundFS = `${COMMON}in vec3 vW;uniform sampler2D uMap,uGlow;uniform vec4 uB;out vec4 o;
void main(){vec2 uv=(vW.xz-uB.xy)/uB.zw;vec3 far=mix(vec3(.42,.31,.19),vec3(.52,.4,.26),noise(vW.xz*.006));vec3 a=far;float glow=0.;
 vec2 e=min(uv,1.-uv);float inn=smoothstep(0.,.03,min(e.x,e.y));if(inn>0.){a=mix(far,texture(uMap,uv).rgb,inn);glow=texture(uGlow,uv).r*inn;}
 float d=length(uEye-vW),fine=1./(1.+d*.012);a*=1.+(noise(vW.xz*3.1)-.5)*.22*fine+(noise(vW.xz*.23)-.5)*.13;
 float wet=smoothstep(-.1,-.75,vW.y);a*=mix(1.,.55,wet);a=mix(a,mix(vec3(dot(a,vec3(.3,.59,.11))),a,.7)*vec3(.40,.39,.42),uFocus);
 float nl=max(uSun.y,0.),sh=shadow(vW,nl);vec3 c=a*(uSunC*nl*sh+uAmb)+a*vec3(1.,.58,.27)*glow*uNight*3.4;o=vec4(fog(c,vW),1.);}`;

export const waterVS = groundVS;
export const waterFS = `${COMMON}in vec3 vW;uniform sampler2D uSdf,uNrm,uRefl;uniform vec4 uB;uniform vec2 uRes;uniform float uHasR;out vec4 o;
void main(){vec3 D=uEye-vW;float d=length(D);vec3 V=D/d;float sd=-70.;vec2 uv=(vW.xz-uB.xy)/uB.zw;vec2 e=min(uv,1.-uv);if(min(e.x,e.y)>0.)sd=mix(-70.,texture(uSdf,uv).r*90.-70.,smoothstep(0.,.05,min(e.x,e.y)));
 float t=uTime;vec2 p=vW.xz;vec2 n=(texture(uNrm,p*.021+vec2(t*.010,t*.007)).xy-.5)+(texture(uNrm,p*.0083-vec2(t*.004,-t*.006)).yx-.5)*1.1+(texture(uNrm,p*.077+vec2(-t*.03,t*.022)).xy-.5)*.55/(1.+d*.006);
 float calm=smoothstep(-70.,-8.,sd);vec3 N=normalize(vec3(n.x*mix(.34,.14,calm)/(1.+d*.0007),1.,n.y*mix(.34,.14,calm)/(1.+d*.0007)));
 float sh=shadow(vW,1.);float F=clamp(.025+.95*pow(1.-max(dot(N,V),0.),5.),0.,.9);vec3 R=reflect(-V,N);R.y=abs(R.y)+.01;vec3 r=sky(R);
 if(uHasR>.5)r=texture(uRefl,gl_FragCoord.xy/uRes+N.xz*vec2(.16,.22)).rgb;
 float s=smoothstep(-66.,-1.,sd);vec3 body=mix(vec3(.004,.034,.050),vec3(.035,.25,.25),s*s*s)*mix(1.,.85,uFocus)*(uAmb*1.1+uSunC*(.25+.75*max(uSun.y,0.))*mix(.5,1.,sh));body+=vec3(.05,.24,.22)*s*s*s*uNight*.10;
 vec3 c=mix(body,r,F);vec3 Ns=normalize(vec3(N.x*1.6,1.,N.z*1.6));float g=pow(max(dot(reflect(-V,Ns),uSun),0.),260.);c+=uSunC*g*2.4*(1.-uNight*.85)*sh;
 float w=sin(sd*1.15+t*.7+noise(p*.09)*6.)*.5+.5;float fo=smoothstep(-6.5,-2.,sd)*smoothstep(.72,.98,w)*noise(p*1.2+t*.2)*step(-20.,sd);c=mix(c,(uAmb+uSunC*.5)*.95,fo*.6);
 float a=mix(1.,.45,smoothstep(-7.,-1.5,sd));o=vec4(fog(c,vW),a);}`;

export const skyFS = `${COMMON}in vec2 vUv;uniform mat4 uInv;out vec4 o;
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*noise(p);p=p*2.03+7.1;a*=.5;}return s;}
void main(){vec4 q=uInv*vec4(vUv*2.-1.,1.,1.);vec3 d=normalize(q.xyz/q.w-uEye);vec3 c=sky(d);float s=dot(d,uSun);
 float h=max(d.y,0.);vec2 p=d.xz/(h+.16);float cl=smoothstep(.5,.86,fbm(vec2(p.x*.8+p.y*.5,p.y*1.9-p.x*.35)+uTime*.003))*smoothstep(.015,.16,h);
 vec3 lit=mix(uHor*1.05,uSunC*.5+uHor*.4,pow(max(s,0.),3.));c=mix(c,lit,cl*.55*(1.-uNight*.75));
 c+=uSunC*smoothstep(.99965,.9999,s)*7.*(1.-uNight*.85);
 if(uNight>.6){vec2 g=vec2(atan(d.z,d.x)*160.,d.y*190.);float st=step(.9965,hash(floor(g)))*smoothstep(.5,.1,length(fract(g)-.5));c+=st*uNight*uNight*.7*smoothstep(.05,.4,h);}
 o=vec4(c,1.);}`;

export const plotVS = `layout(location=0) in vec3 aPos;layout(location=3) in vec3 iPos;layout(location=4) in vec3 iScl;layout(location=5) in float iRot;layout(location=6) in vec3 iCol;layout(location=7) in float iMat;layout(location=8) in vec4 iP;layout(location=9) in float iFlip;
uniform mat4 uVP;out vec2 vP,vS;out vec3 vC,vW;flat out float vI,vF;flat out vec4 vQ;void main(){vec2 l=aPos.xz*iScl.xz;float c=cos(iRot),s=sin(iRot);vW=iPos+vec3(l.x*c-l.y*s,0.,l.x*s+l.y*c);vP=l;vS=iScl.xz;vC=iCol;vI=iMat;vQ=iP;vF=iFlip;gl_Position=uVP*vec4(vW,1.);}`;
export const plotFS = `${COMMON}in vec2 vP,vS;in vec3 vC,vW;flat in float vI,vF;flat in vec4 vQ;uniform sampler2D uAtlas;uniform float uMix;out vec4 o;
void main(){vec2 q=vS*.5-abs(vP);float e=min(q.x,q.y),aa=max(fwidth(vP.x),fwidth(vP.y));float bw=max(.42,1.25*aa)*(1.+vQ.y);float b=1.-smoothstep(bw-aa*.7,bw+aa*.7,e);
 float dim=vQ.x,hi=vQ.y,pulse=vQ.z,hat=vQ.w;float k=mix(.55,1.35,uNight);
 float fill=(.46+.30*exp(-e*.4))*dim;if(hat>.5)fill*=.62+.38*smoothstep(.4,.6,fract((vP.x+vP.y)*.32));if(hat>1.5)fill*=.7;
 fill+=pulse*.13*(.5+.5*sin(uTime*1.4+vI*.7))*dim;fill+=hi*.16;
 float al=clamp(max(b*mix(.12,.95,dim),fill),0.,1.)*uMix;vec3 c=mix(vC,vec3(1.,.93,.78),clamp(hi*b,0.,1.));vec3 lit=c*c*1.25*(uSunC*.30+uAmb*.4+k*.62)*(1.+b*(.9+hi*1.6));
 float tw=min(vS.x*.84,17.5),th=tw*.25;vec2 tp=vP;float fy=abs(vF)*0.+(vF>0.?1.:-1.);float side=abs(vF)>1.5?-1.:1.;vec2 c0=vec2(0.,fy*(vS.y*.5-th*.62-1.1));vec2 u=(tp-c0)*side/vec2(tw,th)+.5;
 if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){float col=mod(vI,8.),row=floor(vI/8.);float t=texture(uAtlas,vec2((col+u.x)/8.,(row+u.y)/16.)).r*mix(.25,1.,dim)*uMix;lit=mix(lit,vec3(1.,.97,.9)*(.5+k*.75),t);al=max(al,t);}
 lit=mix(lit,sky(normalize(vec3(vW.x-uEye.x,1.,vW.z-uEye.z))),0.);o=vec4(lit*al,al);}`;

export const ghostFS = `${COMMON}in vec3 vW,vN,vC,vL,vNl;flat in float vM,vS;uniform vec3 uHalf;out vec4 o;
void main(){vec3 n=abs(vNl);vec2 a=n.x>.5?vL.zy:n.y>.5?vL.xz:vL.xy;vec3 V=normalize(uEye-vW);float f=pow(1.-abs(dot(normalize(vN),V)),1.5);float aa=max(fwidth(vL.x),max(fwidth(vL.y),fwidth(vL.z)));
 float g=smoothstep(.12+aa,.0,abs(vL.y-0.05))*(1.-n.y);float al=.17+.25*f+g*.6;o=vec4(vC*(.75+1.1*uNight*.4+g)*al*1.25,al*.72);}`;
export const glowVS = `layout(location=0) in vec4 aP;uniform mat4 uVP;uniform float uPx;out float vA;void main(){gl_Position=uVP*vec4(aP.xyz,1.);float s=aP.w*uPx/gl_Position.w;gl_PointSize=clamp(s,1.5,90.);vA=min(1.,s/1.5);}`;
export const glowFS = `in float vA;uniform float uNight;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*2.;float a=pow(max(1.-d,0.),2.6);o=vec4(vec3(1.,.62,.3)*a*uNight*vA*1.1,0.);}`;

export const downFS = `in vec2 vUv;uniform sampler2D uT;uniform vec2 uPx;uniform float uFirst;out vec4 o;
void main(){vec3 c=texture(uT,vUv).rgb*.5;c+=(texture(uT,vUv+uPx).rgb+texture(uT,vUv-uPx).rgb+texture(uT,vUv+uPx*vec2(1,-1)).rgb+texture(uT,vUv+uPx*vec2(-1,1)).rgb)*.125;if(uFirst>.5){c=min(c,vec3(12.));float l=max(c.r,max(c.g,c.b));c*=smoothstep(.85,2.2,l);}o=vec4(c,1.);}`;
export const upFS = `in vec2 vUv;uniform sampler2D uT;uniform vec2 uPx;out vec4 o;void main(){vec3 c=texture(uT,vUv).rgb*.25;for(int i=0;i<4;i++){vec2 k=vec2(i<2?1.:-1.,i%2==0?1.:-1.);c+=texture(uT,vUv+uPx*k).rgb*.0625;c+=texture(uT,vUv+uPx*(i<2?vec2(k.x*k.y,0.):vec2(0.,k.y))*1.4).rgb*.125;}o=vec4(c,1.);}`;
export const postFS = `in vec2 vUv;uniform sampler2D uT,uBl;uniform float uExp,uTime,uBloom;out vec4 o;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}float h(vec2 p){p=fract(p*vec2(443.897,441.423));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
void main(){vec3 c=texture(uT,vUv).rgb+texture(uBl,vUv).rgb*uBloom;vec2 q=vUv-.5;c*=1.-dot(q,q)*.55;c=aces(c*uExp);c=pow(c,vec3(1./2.2));c+=(h(vUv*vec2(1920.,1080.)+fract(uTime)*61.)-.5)*.022;o=vec4(c,1.);}`;
