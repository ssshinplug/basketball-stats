// Живые фоны: пять сцен рисуются шейдерами, без видео и картинок.
// Каждая сцена знает обе темы: uniform k плавно идёт от 0 (светлая) к 1 (тёмная).
{
  const HEAD = `precision highp float;uniform vec2 r;uniform float t,k;
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float g8(){return h1(gl_FragCoord.xy+floor(mod(t*10.,64.))*17.3);}
void put(float c){c+=(h1(gl_FragCoord.xy)-.5)/200.;gl_FragColor=vec4(vec3(c),1);}
// тёмная сцена как есть, в светлой теме она выворачивается в серебро на белом
float both(float c){return mix(.965-c*.62,c,k);}
`;
  const SCENES = {
    grain: HEAD + `
float bell(float x){float s=sin(t*.17)*.035;float a=x-.47-s,b=a<0.?.135:.115;return .04+(.56+.03*sin(t*.23))*exp(-a*a/(b*b)*.5)+.012*sin(x*7.+t*.3)+.20*smoothstep(.55,1.05,x);}
void main(){vec2 p=gl_FragCoord.xy/r;float x=p.x,y=p.y;
 float a=.93-.66*smoothstep(.12+.03*sin(t*.2),.78,x)+.02*sin(x*5.-t*.35),b=bell(x);
 float sa=1./sqrt(1.+pow((a-(.93-.66*smoothstep(.12+.03*sin(t*.2),.78,x+.01)+.02*sin((x+.01)*5.-t*.35)))/.01*.6,2.));
 float d=(a-y)*sa,c=d>0.?.80*exp(-d*6.):.80*exp(d*13.);c*=mix(.5,1.,smoothstep(0.,.45,x));c*=1.-.75*smoothstep(.5,.72,x);
 float e=.004,sb=1./sqrt(1.+pow((bell(x+e)-bell(x-e))/(2.*e)*.55,2.)),q=(y-b)*sb;
 float edge=smoothstep(-.0022,.0022,q);
 float o=c+.95*exp(-max(q,0.)*26.)*(1.-.8*smoothstep(.62,.72,x))+.35*exp(-max(q,0.)*5.)*smoothstep(.5,.1,x);
 float dep=-q,n=vn(vec2(x*3.+t*.05,y*3.-t*.04));
 float in1=.62*exp(-abs(x-.235-y*.27)*11.)*smoothstep(.0,.05,dep)*smoothstep(.66,.0,y)+.95*smoothstep(.30,.68,x)*exp(-pow((y-.03-.24*smoothstep(.58,.82,x))/.13,2.))*smoothstep(.0,.16,dep)*(.6+.5*n);
 c=mix(in1,o,edge);
 float xc=.655+.03*sin(t*.19+1.)+.50*pow(max(0.,1.02-y),2.3)+.012*sin(y*6.+t*.3),w=(x-xc)*mix(1.,.62,smoothstep(.7,.1,y));
 float cr=w>0.?.75*exp(-w*7.):.8*exp(w*34.);cr*=smoothstep(1.02,.55,y)*.95+.05;
 c=mix(c+cr,cr+.10*n*smoothstep(.5,0.,y),smoothstep(-.003,.003,w));
 float s=h1(gl_FragCoord.xy+floor(mod(t*6.,32.))*11.7),m=clamp(c,0.,1.);
 c=m*mix(1.,.45+1.1*s,.62*(1.-smoothstep(.5,1.,m)))+.012;
 put(both(min(c,1.)));}`,
    arc: HEAD + `
void main(){vec2 p=(gl_FragCoord.xy-.5*r)/r.y;p.x*=max(1.,1.1*r.y/r.x*1.1);p.x/=max(1.,r.x/r.y/1.78);
 p-=vec2(.52+.05*sin(t*.21),-.30+.04*cos(t*.17));p.y*=1.04;
 float a=atan(p.y,-p.x),R=.70+.03*sin(t*.27)+.05*sin(a*2.+t*.15),d=length(p)-R;
 float s=smoothstep(2.05,.25,a),w=mix(.028,.215,s)*(1.+.12*sin(t*.33+a*1.5));
 float g=d>0.?exp(-d*d/(w*w)*mix(.45,.7,s)):exp(-d*d/(w*w)*mix(2.6,1.,s));
 float c=g*mix(.98,.72,s);c+=.16*exp(-max(d,0.)*5.)*smoothstep(1.2,2.2,a)*step(0.,d);
 c*=smoothstep(-2.7,-1.3,a);c=c*.95+.045;c*=.86+.28*g8();
 put(both(c));}`,
    ribbon: HEAD + `
float A(float d){return smoothstep(-.0016,.0016,d);}
// лента между двумя кривыми: край светится, у перекрута сжимается и вспыхивает
vec2 rib(float y,float a,float b,float g){float lo=min(a,b),hi=max(a,b),w=hi-lo,m=A(y-lo)*A(hi-y),u=clamp((y-a)/(b-a+(b>a?1e-4:-1e-4)),0.,1.);
 float l=.07+.72*pow(u,g)+.5*exp(-u*w*150.)+.55*exp(-(1.-u)*w*110.)+.55*exp(-w*22.);return vec2(min(l,1.)*m,m);}
void main(){vec2 p=gl_FragCoord.xy/r;float x=p.x,y=p.y,c=0.;vec2 q;
 float a=.42+.34*sin(x*6.3-1.9+t*.16)*(.55+.6*x)+.09*sin(x*2.7+t*.11),b=.36+.30*sin(x*6.0-2.75+t*.13)+.06*sin(x*3.1-t*.12);
 q=rib(y,1.62-1.55*x+.05*sin(x*5.+t*.14),1.05+.25*x+.10*sin(x*4.+t*.12),1.5);c=q.x*.62*smoothstep(.34,.72,x);
 q=rib(y,.78+.26*sin(x*5.-.7+t*.12)-.35*x,1.12-.92*x+.05*sin(x*7.-t*.15),2.);c=c*(1.-q.y*.35)+q.x*.62*smoothstep(.24,.36,x+.03*sin(y*5.));
 q=rib(y,a,b,1.7);c=c*(1.-q.y*.5)+q.x*.95;
 q=rib(y,.50+.03*sin(x*9.+t*.2),.12+.40*x+.13*sin(x*6.+3.6-t*.14),1.8);c=c*(1.-q.y*.35)+q.x*.70;
 q=rib(y,-.02+.17*sin(x*7.4+4.2-t*.12),-.30+.40*sin(x*5.8+4.7-t*.1),1.6);c=c*(1.-q.y*.6)+q.x*.7;
 put(both(min(c,1.)*.96+.008));}`,
    waves: HEAD + `
float W(float x,float i){float s=t*(.05+.012*i),f=i/7.;
 return mix(.50,.02,f)+mix(.045,.17,sin(f*3.14)*.75+f*.25)*sin(x*mix(5.6,3.0,f)+i*1.35-s*1.6)+mix(.03,.045,f)*sin(x*mix(9.,5.4,f)-i*2.1+s*2.2)+.10*f*(x-.35)*sin(i*2.4+1.);}
void main(){vec2 p=gl_FragCoord.xy/r;p.x*=clamp(r.x/r.y/1.78,.45,1.4);float x=p.x,y=p.y;
 float c=mix(.985,.80,smoothstep(1.,.35,y)*(.55+.45*sin(x*2.4+.6)));c=mix(c,.045+.10*smoothstep(1.,.35,y),k);
 for(int j=0;j<8;j++){float i=float(j),h=W(x,i),e=.004,sl=(W(x+e,i)-W(x-e,i))/(2.*e),d=(h-y)/sqrt(1.+sl*sl*.3),f=i/7.;
  float top=mix(.99,.46,f*f),bot=mix(.80,-.06,pow(f,.55));
  top*=mix(1.,.42,smoothstep(.25,1.05,x)*f*1.1);top-=clamp(-sl,-.35,.6)*.42;
  float s=mix(top,bot,smoothstep(0.,mix(.09,.27,f),d));s+=.10*exp(-d*70.);
  s=mix(s,s*mix(.30,.62,f)+.02,k);
  float sh=exp(-max(-d,0.)*mix(38.,24.,f))*.20*step(d,0.);c*=1.-sh;
  c=mix(c,clamp(s,0.,1.),smoothstep(-.0014,.0014,d));}
 put(c);}`,
    dunes: HEAD + `
float rg(float v){float s=abs(sin(v));return 1.-sqrt(s*s+.0012);}
float H(vec2 p){float w=vn(p*.085)*2.4;return 2.3*rg(p.x*.155+p.y*.05+w*.38+.5)+1.0*rg(p.y*.20-p.x*.085+w*.7+1.3)*(.35+vn(p*.13+7.))+.07*vn(p*.8);}
void main(){vec2 p=(gl_FragCoord.xy-.5*r)/r.y;vec3 o=vec3(t*.12+3.,3.7,t*.07),v=normalize(vec3(p.x,p.y+.135,1.25));
 float z=.6,m=1.,hit=0.;for(int i=0;i<110;i++){vec3 q=o+v*z;float d=q.y-H(q.xz);if(d<.0025*z){break;}m=min(m,d/z);z+=max(.02,d*.52);if(z>46.)break;}
 hit=step(z,46.);
 float sky=clamp(gl_FragCoord.y/r.y,0.,1.);
 vec3 day=mix(vec3(.93,.945,.965),vec3(.775,.835,.865),smoothstep(.35,1.,sky)),nig=mix(vec3(.21,.22,.235),vec3(.035,.038,.045),smoothstep(.25,.95,sky)),c=mix(day,nig,k);
 c=mix(mix(vec3(.13,.14,.155),vec3(.12),k),c,max(hit,smoothstep(0.,1.7/r.y,m)));
 if(hit>.5){vec3 q=o+v*z;float e=.012*z+.01;vec3 n=normalize(vec3(H(q.xz-vec2(e,0))-H(q.xz+vec2(e,0)),2.*e,H(q.xz-vec2(0,e))-H(q.xz+vec2(0,e))));
  float a=max(0.,dot(n,normalize(vec3(.78,.42,-.12)))),s=max(0.,dot(n,normalize(vec3(-.5,.5,.55))));
  float rp=sin((q.x*1.0+q.z*.55+vn(q.xz*1.3)*1.4)*26.)*exp(-z*.14),st=vn(vec2(q.x*1.2+q.z*3.,q.z*9.-q.x*4.)+vec2(-t*.5,0.));
  float b=.012+.62*pow(a,2.1)+.10*s*s;b*=1.+.12*rp+.75*(st-.5);b+=.035*pow(1.-max(0.,dot(n,-v)),4.);
  c=vec3(.93,1.,1.06)*b*mix(1.,1.2,k);c=mix(c,mix(vec3(.30,.33,.36),vec3(.13),k),smoothstep(16.,46.,z)*.55);}
 c+=(h1(gl_FragCoord.xy)-.5)/200.;gl_FragColor=vec4(c,1);}`,
  };
  const SCALE = { dunes: .62, waves: .9 };

  class Pen {
    constructor(cv, keep) {
      this.cv = cv; this.pr = {};
      const g = this.g = cv.getContext('webgl', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: !!keep, powerPreference: 'low-power' });
      if (!g) return;
      cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.pr = {}; });
      cv.addEventListener('webglcontextrestored', () => this.quad());
      this.quad();
    }
    quad() { const g = this.g; g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); }
    prog(id) {
      if (this.pr[id]) return this.pr[id];
      const g = this.g, p = g.createProgram(), add = (type, src) => { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); g.attachShader(p, s); return s; };
      add(g.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'); const f = add(g.FRAGMENT_SHADER, SCENES[id]);
      g.bindAttribLocation(p, 0, 'a'); g.linkProgram(p);
      if (!g.getProgramParameter(p, g.LINK_STATUS)) throw Error(g.getShaderInfoLog(f) || 'link');
      return this.pr[id] = { p, r: g.getUniformLocation(p, 'r'), t: g.getUniformLocation(p, 't'), k: g.getUniformLocation(p, 'k') };
    }
    draw(id, t, k, w, h) {
      const g = this.g; if (!g || g.isContextLost()) return;
      if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
      const u = this.prog(id); g.viewport(0, 0, w, h); g.useProgram(u.p); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
      g.uniform2f(u.r, w, h); g.uniform1f(u.t, t); g.uniform1f(u.k, k); g.drawArrays(g.TRIANGLES, 0, 3);
    }
  }

  const calm = matchMedia('(prefers-reduced-motion: reduce)'), T0 = 20, isDark = () => document.documentElement.dataset.mode === 'dark' ? 1 : 0;
  let pen, id = null, raf = 0, last = 0, clock = T0, k = isDark(), q = 1, slow = 0, seen = '';
  const size = cv => { let s = (SCALE[id] || 1) * q; const w = cv.clientWidth, h = cv.clientHeight; s *= Math.min(1, Math.sqrt(1.9e6 / (w * h * s * s || 1))); return [Math.max(2, Math.round(w * s)), Math.max(2, Math.round(h * s))]; };
  const loop = now => {
    raf = requestAnimationFrame(loop);
    const dt = now - last; if (dt < 31 || document.hidden) return; last = now;
    // не успевает рисовать: понижаем разрешение
    if (dt > 48 && dt < 400) { if (++slow > 14 && q > .65) { q *= .85; slow = 0; } } else slow = Math.max(0, slow - 1);
    const step = Math.min(dt, 100) / 1000, to = isDark(); k = calm.matches ? to : k + Math.sign(to - k) * Math.min(Math.abs(to - k), step * 1.8);
    if (!calm.matches) clock += step;
    const [w, h] = size(pen.cv), sig = [id, k, w, h].join(); if (calm.matches && sig === seen) return; seen = sig;
    try { pen.draw(id, clock, k, w, h); } catch (e) { console.warn('Фон:', e.message); cancelAnimationFrame(raf); }
  };
  window.Bg = {
    ids: Object.keys(SCENES),
    // включает сцену; false, если браузер не умеет WebGL
    set(cv, next) {
      cancelAnimationFrame(raf); if (next !== id) q = 1; id = SCENES[next] ? next : null; seen = ''; slow = 0; if (!id) return true;
      pen ??= new Pen(cv); if (!pen.g) return false;
      try { pen.draw(id, clock, k, ...size(cv)); } catch (e) { console.warn('Фон:', e.message); return false; }
      last = performance.now(); raf = requestAnimationFrame(loop); return true;
    },
    // маленькие живые превью для настроек: пока идёт функция, рисуем; возвращает «стоп»
    thumbs(list) {
      const p = this.tp ??= new Pen(document.createElement('canvas'), true); if (!p.g) return () => {};
      let r, prev = 0, i = 0;
      const one = c => { try { p.draw(c.dataset.scene, clock + performance.now() / 1000 % 1e4 * (calm.matches ? 0 : 1), c.dataset.dark | 0, c.width, c.height); c.getContext('2d').drawImage(p.cv, 0, 0); } catch { /* превью останется пустым */ } };
      list.forEach(one); if (calm.matches) return () => {};
      const go = now => { r = requestAnimationFrame(go); if (now - prev < 22) return; prev = now; one(list[i++ % list.length]); };
      r = requestAnimationFrame(go); return () => cancelAnimationFrame(r);
    },
    test: (cv, n, t, dark) => new Pen(cv, true).draw(n, t, dark, cv.width, cv.height),
  };
}
