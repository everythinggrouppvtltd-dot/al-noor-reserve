/* Textures. Photographed surfaces, rooms, skies and plants come from assets/tex (generated pictures, prepared as small sheets);
   rubble, concrete, bark and the masks are still made in code. */
import { program } from './gl.js';
import { FULL } from './shaders.js';

/* ---------- tiling materials: rgb = colour variation around 0.5, a = height ---------- */
export const LAYERS = 26;
/* pictures are decoded before the scene starts; phones get the half-size sheets */
export async function pictures(lo) { const g = async n => { const i = new Image(); i.src = `assets/tex/${n}${lo ? '-s' : ''}.webp`; await i.decode(); return i; }, n = ['mat', 'rooms', 'sky', 'leaf', 'cars', 'people'], o = await Promise.all(n.map(g)); return Object.fromEntries(n.map((k, i) => [k, o[i]])); }
/* cell in the surface sheet -> material layer, with the average colour that gets divided out */
const PHOTO = [[0, .092, .093, .091], [1, .738, .658, .559], [2, .669, .472, .278], [3, .100, .157, .041], [4, .364, .261, .154], [14, .712, .624, .519], [6, .221, .101, .049], [7, .786, .754, .667], [11, .339, .336, .314], [12, .060, .137, .028], [13, .430, .361, .266], null, [10, .461, .461, .443], [5, .612, .455, .291], [9, .222, .154, .108], ...Array.from({ length: 11 }, (_, i) => [15 + i, 0, 0, 0])]; // zero: keep the picture's own colours (building fronts, doors, netting, screen)
const PHOTO_FS = `in vec2 vUv;uniform sampler2D uT;uniform vec4 uR;uniform vec3 uM;out vec4 o;void main(){vec3 t=texture(uT,uR.xy+vUv*uR.zw).rgb;if(uM.x==0.){o=vec4(t,1.);return;}vec3 c=pow(t,vec3(2.2))/uM;float l=dot(c,vec3(.35,.5,.15));o=vec4(mix(vec3(l),c,.65)*.476,clamp(.5+(sqrt(l)-1.)*.75,0.,1.));}`;
const MAT_FS = `in vec2 vUv;uniform int uL;out vec4 o;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n1(vec2 p,float per){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 a=mod(i,per),b=mod(i+1.,per);return mix(mix(h1(a),h1(vec2(b.x,a.y)),f.x),mix(h1(vec2(a.x,b.y)),h1(b),f.x),f.y);}
float fb(vec2 u,float per,int k){float s=0.,a=.5;for(int i=0;i<k;i++){s+=a*n1(u*per+float(i)*17.,per);per*=2.;a*=.5;}return s;}
vec3 wor(vec2 u,float per){vec2 p=u*per,i=floor(p),f=fract(p);float d=9.,e=9.,id=0.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){vec2 g=vec2(x,y),c=mod(i+g,per);vec2 r=g+vec2(h1(c),h1(c+7.3))-f;float l=dot(r,r);if(l<d){e=d;d=l;id=h1(c+3.1);}else if(l<e)e=l;}return vec3(sqrt(d),sqrt(e),id);}
void main(){vec2 u=vUv;vec3 c=vec3(.5);float h=.5;
 if(uL==0){vec3 w=wor(u,96.);float g=fb(u,8.,5);h=.35+.5*(1.-w.x);c=vec3(.5)*(.72+.35*w.z+.25*g);float cr=abs(fb(u+.13,3.,5)-.5);c*=mix(.72,1.,smoothstep(.0,.012,cr));}
 else if(uL==1){vec2 g=u*vec2(4.,8.);g.x+=.5*mod(floor(g.y),2.);vec2 id=mod(floor(g),vec2(4.,8.)),f=fract(g);vec2 e=min(f,1.-f)*vec2(.6,.3);float j=smoothstep(.0,.012,min(e.x,e.y));c=vec3(.5)*(.86+.2*h1(id+2.)+.16*(fb(u,24.,4)-.5));c*=mix(.62,1.,j);h=j*.8+.1*fb(u,60.,2);}
 else if(uL==2){float q=fb(u,3.,4);float r=sin((u.y*9.+q*1.7+sin(u.x*6.2832)*.18)*6.2832*1.);float gr=fb(u,128.,2);h=.5+.28*r*(.4+q)+.2*gr;c=vec3(.5)*(.84+.13*r*q+.30*(gr-.35)+.2*(q-.5));}
 else if(uL==3){float a=0.;for(int i=0;i<4;i++){float k=float(i);vec2 v=u*mat2(1.,k>1.?1.:0.,k==1.?1.:k==3.?-1.:0.,1.);a=max(a,n1(v*vec2(150.+k*20.,34.+k*4.),k==0.?150.:k==1.?170.:k==2.?190.:210.)*.0+n1(vec2(v.x*128.,v.y*32.),128.)*(.7+.3*h1(vec2(k))));}float p=fb(u,5.,4);h=a;c=vec3(.40,.52,.28)*(.55+.75*a)*(.8+.45*p);c=mix(c,vec3(.55,.52,.28)*(.6+.6*a),smoothstep(.55,.8,fb(u+.4,6.,3))*.5);}
 else if(uL==4){float q=fb(u,7.,6);vec3 w=wor(u,40.);h=q*.7+.3*(1.-w.x);c=vec3(.5,.47,.43)*(.65+.55*q+.15*w.z);}
 else if(uL==5){float row=floor(u.y*10.);float off=h1(vec2(row,1.));float cols=5.+floor(h1(vec2(row,2.))*3.);float x=(u.x+off)*cols;vec2 id=vec2(mod(floor(x),cols),row);vec2 f=vec2(fract(x),fract(u.y*10.));vec2 e=min(f,1.-f)*vec2(3./cols,.3);float j=smoothstep(.002,.018,min(e.x,e.y));float g=fb(u,30.,4),t=h1(id+4.);c=mix(vec3(.5,.47,.42),vec3(.56,.55,.53),h1(id+9.))*(.72+.42*t+.45*(g-.45));c*=mix(.42,1.,j);h=j*(.45+.4*t)+.25*g;}
 else if(uL==6){float b=floor(u.x*10.),f=fract(u.x*10.);float j=smoothstep(.02,.07,min(f,1.-f));float g=n1(vec2(u.x*220.,u.y*7.+b*3.),220.)*.6+n1(vec2(u.x*90.+n1(u*vec2(20.,5.),20.)*3.,u.y*3.),90.)*.4;c=vec3(.54,.49,.43)*(.68+.3*h1(vec2(b,3.))+.42*(g-.4));c*=mix(.3,1.,j);h=j*.8+g*.15;}
 else if(uL==7){float g=fb(u,40.,4),q=fb(u,4.,4);c=vec3(.5)*(.95+.10*(g-.5)+.10*(q-.5));h=g*.5;}
 else if(uL==8){vec2 w=u+vec2(fb(u,4.,2),fb(u+.5,4.,2))*.09;vec3 a=wor(w,9.),b=wor(w.yx+.37,7.);float k=smoothstep(.16,.0,a.y-a.x)+.7*smoothstep(.16,.0,b.y-b.x);c=vec3(clamp(k*.62,0.,1.));h=k*.4;}
 else if(uL==9){vec2 g=u*vec2(6.,12.);g.x+=.5*mod(floor(g.y),2.);vec2 f=fract(g)-.5;float d=abs(f.x)*.9+abs(f.y+.15*cos(f.x*3.1))*1.1;float fi=n1(vec2(u.x*170.,u.y*14.),170.)*.6+fb(u,40.,3)*.4;h=smoothstep(.62,.34,d)*(.55+.45*f.y+.3*fi);c=vec3(.50,.45,.40)*(.34+.50*h+.62*(fi-.25))*mix(.55,1.,smoothstep(.66,.5,d));}
 else if(uL==10){vec2 g=u*vec2(3.,2.),f=fract(g);vec2 e=min(f,1.-f);float j=smoothstep(.0,.012,min(e.x*1.2,e.y*1.8));vec2 q=abs(fract(g*2.)-.5);float hole=smoothstep(.045,.03,length((fract(g*2.)-.5)*vec2(1.,1.5)));float n=fb(u,10.,5);c=vec3(.5)*(.78+.36*n+.08*h1(floor(mod(g,vec2(3.,2.)))));c*=mix(.72,1.,j)*mix(1.,.6,hole);h=j*.6+n*.3-hole*.3;}
 else if(uL==11){vec3 w=wor(u,46.);h=1.-w.x;c=vec3(.5)*(.55+.55*w.z+.25*h);c*=mix(.5,1.,smoothstep(.0,.12,w.y-w.x));}
 else{vec3 w=wor(u,26.),v=wor(u+.31,38.);float a=1.-w.x,b=1.-v.x;h=max(a,b*.8);c=mix(vec3(.30,.44,.20),vec3(.46,.56,.27),w.z)*(.35+.95*h);c*=mix(.35,1.,smoothstep(.0,.2,w.y-w.x));}
 o=vec4(c,h);}`;
export function materials(gl, size, aniso, img) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(size) + 1, gl.RGBA8, size, size, LAYERS);
  const p = program(gl, FULL, MAT_FS), fb = gl.createFramebuffer(), vao = gl.createVertexArray(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, size, size); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(vao);
  for (let i = 0; i < LAYERS; i++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, i); p.set({ uL: i }); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  { const q = program(gl, FULL, PHOTO_FS), im = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, im); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); const c = img.width / 4, pad = c * 8 / 528;
    PHOTO.forEach((e, i) => { if (!e) return; const [l, ...m] = e; gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, l); q.set({ uT: 0, uM: m, uR: [((i % 4) * c + pad) / img.width, (Math.floor(i / 4) * c + pad) / img.height, (c - 2 * pad) / img.width, (c - 2 * pad) / img.height] }); gl.drawArrays(gl.TRIANGLES, 0, 3); }); gl.deleteTexture(im); gl.deleteProgram(q.p); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteProgram(p.p); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const a = gl.getExtension('EXT_texture_filter_anisotropic'); if (a) gl.texParameterf(gl.TEXTURE_2D_ARRAY, a.TEXTURE_MAX_ANISOTROPY_EXT, aniso); return t;
}

/* ---------- distance to the nearest road, drawn on the GPU so kerbs and markings stay sharp at any zoom ----------
   x = metres from the asphalt edge, y = metres from the centre line, z = dash wave along the road, w = half width */
export function roadField(gl, roads, B, width, ring) {
  const h = Math.round(width * B.h / B.w), v = [], R = 9;
  for (const r of roads) { let s = 0; for (let i = 1; i < r.pts.length; i++) { const [ax, ay] = r.pts[i - 1], [bx, by] = r.pts[i], l = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / l, uy = (by - ay) / l, m = r.w / 2 + R, P = (a, b) => [ax + ux * a - uy * b, ay + uy * a + ux * b], q = [P(-m, -m), P(l + m, -m), P(l + m, m), P(-m, m)]; for (const k of [0, 1, 2, 0, 2, 3]) v.push(...q[k], ax, ay, bx, by, s, r.w / 2); s += l; } }
  const p = program(gl, `layout(location=0) in vec2 a;layout(location=1) in vec4 s;layout(location=2) in vec2 k;uniform vec4 uB;out vec2 p;flat out vec4 S;flat out vec2 K;void main(){p=a;S=s;K=k;vec2 u=(a-uB.xy)/uB.zw;gl_Position=vec4(u*2.-1.,0.,1.);}`,
    `in vec2 p;flat in vec4 S;flat in vec2 K;out vec4 o;void main(){vec2 e=S.zw-S.xy,q=p-S.xy;float l=length(e),t=clamp(dot(q,e)/(l*l),0.,1.);float d=length(q-e*t);float x=d-K.y;float sg=e.x*q.y-e.y*q.x<0.?-1.:1.;gl_FragDepth=clamp((x+20.)/40.,0.,1.);o=vec4(x,d*sg,sin((K.x+t*l)*6.2832/8.),K.y);}`);
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, width, h); for (const [k, f] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, f);
  const fb = gl.createFramebuffer(), rb = gl.createRenderbuffer(), vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); for (const [l, n, o] of [[0, 2, 0], [1, 4, 8], [2, 2, 24]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 32, o); }
  gl.viewport(0, 0, width, h); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.clearColor(20, 20, 0, 4); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.clearColor(0, 0, 0, 0); p.set({ uB: [B.x, B.y, B.w, B.h] }); gl.drawArrays(gl.TRIANGLES, 0, v.length / 8);
  gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteRenderbuffer(rb); gl.deleteBuffer(b); gl.deleteVertexArray(vao); gl.deleteProgram(p.p); return t;
}

/* ---------- plant cut-outs on one sheet ---------- */
export const LEAF = { frond: [0, 0, 1, .25], olive: [0, .25, .375, .625], boug: [.375, .25, .75, .625], ghaf: [.75, .25, 1, .75], frangi: [0, .625, .375, 1], grass: [.375, .625, .75, 1], shrub: [.75, .75, 1, 1] };
/* people, shrubs and the horizon share one sheet: 14 cells of 146 x 256 per row, shrubs from x 730 in the third row, strips below */
export const SHRUB = ['bush', 'ixora', 'agave', 'areca'].reduce((o, k, i) => (o[k] = [(730 + i * 328) / 2048, .502, (1058 + i * 328) / 2048, .748], o), {});
export const STRIP = { trees: [0, .7505, 1, .8725], dunes: [0, .8755, 1, .9975] };
/* a sheet of equal cells becomes an array texture */
/* vehicle skins: one strip of square cells, alpha carries the paint mask */
export function skins(gl, img) { const w = img.width, n = Math.round(img.height / w), t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 6, gl.RGBA8, w, w, n); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, w, w, n, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v); const x = gl.getExtension('EXT_texture_filter_anisotropic'); if (x) gl.texParameterf(gl.TEXTURE_2D_ARRAY, x.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t; }
export function cells(gl, img, nx, ny, mips) {
  const w = img.width / nx, h = img.height / ny, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { alpha: false }), t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, gl.RGBA8, w, h, nx * ny);
  for (let i = 0; i < nx * ny; i++) { g.drawImage(img, -(i % nx) * w, -Math.floor(i / nx) * h); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, c); }
  if (mips) gl.generateMipmap(gl.TEXTURE_2D_ARRAY); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v); return t;
}
