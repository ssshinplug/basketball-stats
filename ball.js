// Монохромный мяч: сфера с пупырышками и швами, рисуется шейдером. Без WebGL остаётся картинка ball.webp.
{
  const cv = document.getElementById('ball');
  const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: /shot/.test(location.hash) });
  const frag = `precision highp float;
uniform float size, dark; uniform mat3 pose[5];
const float PI = 3.14159265;
// расстояние до шва: два больших круга и две боковые дуги
float seam(vec3 p){
  float d = min(abs(p.x), abs(p.y));
  vec2 q = vec2(p.x/.80, p.z/.56);
  float f = dot(q,q) - 1.;
  float g = length(vec2(2.*p.x/.64, 2.*p.z/.3136));
  return min(d, abs(f)/max(g,.5));
}
vec3 L = vec3(-.4926,.6717,.5553);
// яркость кожи в точке n при повороте M
float shade(vec3 n, mat3 M){
  vec3 p = n*M;
  float N = 118., la = asin(clamp(p.z,-1.,1.)), lo = atan(p.y,p.x);
  float row = floor(la/PI*N) + .5, lc = row*PI/N;
  float cnt = max(3., floor(2.*N*cos(lc)));
  float off = mod(floor(row),2.)*.5;
  float col = (floor(lo/(2.*PI)*cnt + off) + .5 - off)/cnt*2.*PI;
  vec3 e = (p - vec3(cos(lc)*cos(col), cos(lc)*sin(col), sin(lc)))*N/PI;
  float s = seam(p), leather = smoothstep(.024,.036,s);
  float dome = 1.-smoothstep(.26,.46,length(e));
  vec3 nn = normalize(p + e*1.5*dome*leather*smoothstep(.08,.45,n.z));
  if(s < .045){
    float h = .0015;
    vec3 gr = vec3(seam(p+vec3(h,0,0))-s, seam(p+vec3(0,h,0))-s, seam(p+vec3(0,0,h))-s)/h;
    nn = normalize(nn - gr*smoothstep(.006,.022,s)*(1.-smoothstep(.026,.042,s))*.75);
  }
  nn = M*nn;
  float soft = max(dot(n,L)*.5+.5,0.);
  float base = mix(.62, mix(.76,.93,dome), leather);
  float lit = mix(.33 + .44*soft*soft + .33*max(dot(nn,L),0.), .06 + .20*soft*soft + .20*max(dot(nn,L),0.), dark);
  return base*lit + pow(max(dot(reflect(-L,nn),vec3(0,0,1)),0.),26.)*mix(.30,.13,leather);
}
void main(){
  vec2 u = (gl_FragCoord.xy/size*2. - 1.)*1.02;
  float r2 = dot(u,u), a = 1. - smoothstep(.985, 1., sqrt(r2));
  if(a <= 0.){ gl_FragColor = vec4(0); return; }
  vec3 n = vec3(u, sqrt(max(0., 1.-r2)));
  // смаз движения: среднее по нескольким соседним поворотам
  float v = 0.;
  for(int i=0;i<5;i++) v += shade(n, pose[i]);
  v /= 5.;
  v *= mix(.84,1.,smoothstep(.0,.5,n.z));
  v += mix(.14,.55,dark)*pow(1.-n.z,3.);  // светящийся край
  v = clamp(v,0.,1.);
  gl_FragColor = vec4(vec3(v)*a, a);
}`;
  const start = () => {
    const pr = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}'], [gl.FRAGMENT_SHADER, frag]]) {
      const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { console.log(gl.getShaderInfoLog(sh)); return; }
      gl.attachShader(pr, sh);
    }
    gl.linkProgram(pr); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(pr, 'p'), 2, gl.FLOAT, false, 0, 0);
    const at = n => gl.getUniformLocation(pr, n), uS = at('size'), uD = at('dark'), uP = at('pose');
    // наклон rz(.3)*rx(.34), внутри вращение вокруг своей оси
    const pose = (a, out, o) => {
      const s = Math.sin(a), c = Math.cos(a), X = .34, Z = .3, sx = Math.sin(X), cx = Math.cos(X), sz = Math.sin(Z), cz = Math.cos(Z);
      const col = (x, y, z, k) => { const y1 = cx * y - sx * z, z1 = sx * y + cx * z; out.set([cz * x - sz * y1, sz * x + cz * y1, z1], o + k); };
      col(c, 0, -s, 0); col(0, 1, 0, 3); col(s, 0, c, 6);
    };
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const buf = new Float32Array(45), html = document.documentElement;
    let ang = 0, speed = 0, px = 0, tx = 0, last = 0, w = 0, q = 1, slow = 0;
    const draw = now => {
      const vis = cv.offsetParent && !document.hidden;
      const raw = now - last, dt = Math.min(.05, raw / 1000); last = now;
      if (vis) {
        // если устройство не успевает, рисуем мельче
        slow = raw > 30 && raw < 400 ? slow + 1 : Math.max(0, slow - 1);
        if (slow > 25 && q > .4) { q *= .75; slow = 0; }
        const k = Math.round(Math.min(900, cv.clientWidth * Math.min(1.5, devicePixelRatio || 1)) * q);
        if (k !== w) { w = cv.width = cv.height = k; gl.viewport(0, 0, k, k); }
        speed *= Math.pow(.3, dt); ang += dt * ((calm ? .2 : .8) + speed); px += (tx - px) * Math.min(1, dt * 3);
        const blur = calm ? .006 : .04 + speed * .025;
        for (let i = 0; i < 5; i++) pose(.62 + ang + px + (i / 4 - .5) * blur, buf, i * 9);
        gl.uniform1f(uS, w); gl.uniform1f(uD, html.dataset.mode === 'dark' ? 1 : 0); gl.uniformMatrix3fv(uP, false, buf);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        cv.previousElementSibling.style.opacity = 0;
      }
      requestAnimationFrame(draw);
    };
    addEventListener('pointermove', e => { tx = (e.clientX / innerWidth - .5) * .5; });
    window.spinBall = v => { speed = Math.min(6, speed + v); };
    requestAnimationFrame(draw);
  };
  if (gl) start();
}
