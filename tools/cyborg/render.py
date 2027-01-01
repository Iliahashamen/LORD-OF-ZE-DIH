"""Turns models into sprites the way Reiner's Tilesets were made: rendered from 3D, seen from above, with a soft shadow on the ground."""
import numpy as np, moderngl
from scipy.ndimage import gaussian_filter as gf
VS = """#version 330
in vec3 p; in vec3 n; in vec2 uv; in vec4 col; in float mat; uniform mat4 M; uniform mat4 S; uniform float shadow;
out vec3 N; out vec2 U; out vec4 C; out vec3 W; flat out int T; out vec4 L;
void main(){ N=n; U=uv; C=col; W=p; T=int(mat+.5); L=S*vec4(p,1); gl_Position = shadow>.5 ? L : M*vec4(p,1); }"""
FS = """#version 330
in vec3 N; in vec2 U; in vec4 C; in vec3 W; flat in int T; in vec4 L; uniform sampler2D t; uniform sampler2D z; uniform vec3 sun; uniform vec3 eye; uniform float shadow; uniform float snow; out vec4 o;
float h(vec3 q){ return fract(sin(dot(floor(q),vec3(12.9,78.2,37.7)))*43758.5); }
float ns(vec3 q){ vec3 f=fract(q); f=f*f*(3.-2.*f); float a=0.; for(int i=0;i<8;i++){ vec3 c=vec3(i&1,(i>>1)&1,(i>>2)&1); vec3 w=mix(1.-f,f,c); a+=h(q+c)*w.x*w.y*w.z; } return a; }
void main(){
  vec4 tx = T==0||T==6 ? texture(t,U)*C : C; if(tx.a<.4) discard; if(shadow>.5){ o=vec4(gl_FragCoord.z); return; }
  vec3 n=normalize(N); if(!gl_FrontFacing && T!=1) n = dot(n,eye)<0. ? -n : n; if(dot(n,eye)<-.2) n=-n;
  vec3 c=tx.rgb; float gl=0., sp=.08, pw=12.;
  float g=ns(W*9.)*.6+ns(W*23.)*.4;
  if(T==3){ float r=ns(vec3(W.x*7.,W.y*2.2,W.z*7.)); c*=.55+.62*r+.22*g; sp=.05; }      // wood, hide, straw
  if(T==4) c*=.80+.30*ns(W*4.)+.16*ns(W*17.);                  // skin of a mushroom, clay
  if(T==7) c*=.62+.30*ns(W*vec3(5.,3.,5.))+.22*h(W*42.);                  // cloth and hide
  if(T==5||T==10){ float r=ns(W*3.)*.5+ns(W*8.)*.3+ns(W*20.)*.2; c*=.45+1.05*r; sp=.04; }   // rock, earth
  if(T==8){ vec3 a=abs(n); vec2 q = a.y>.7 ? W.xz : vec2(a.x>a.z ? W.z : W.x, W.y); q*=vec2(3.1,5.6); q.x+=.5*floor(mod(q.y,2.))+.13*h(vec3(floor(q.y),7.,1.)); vec2 b=fract(q); float e=min(min(b.x,1.-b.x)*1.8,min(b.y,1.-b.y)); float r=h(vec3(floor(q),3.)); c*=(.70+.42*r+.16*ns(W*14.))*mix(.52,1.,smoothstep(.02,.13,e)); sp=.05; }   // laid stones
  if(T==9){ float r=ns(W*5.)*.5+ns(W*16.)*.5; c*=.80+.34*r; sp=.03; }                        // plaster
  if(T==1||T==6){ if(T==1) c*=.72+.5*g; sp=.75; pw=26.; }        // metal
  if(T==2){ o=vec4(c*(.9+.25*g),1); return; }                     // fire and lamps
  if(snow>0. && T!=2){ float k=smoothstep(.62,.80,n.y*.82+ (ns(W*2.6)-.5)*1.05+(ns(W*11.)-.5)*.25)*snow; c=mix(c,vec3(.90,.93,.98),k); sp*=1.-k; }
  vec3 q=L.xyz/L.w*.5+.5; float sh=0.; for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++) sh+= texture(z,q.xy+vec2(i,j)/1024.).r < q.z-.012 ? 0.:1.; sh/=9.;
  float d=max(dot(n,sun),0.)*sh; vec3 hv=normalize(sun+eye); float s=pow(max(dot(n,hv),0.),pw)*sp*sh;
  float env=(T==1||T==6)? .16*smoothstep(-.2,.9,n.y)+.10*pow(1.-abs(dot(n,eye)),2.) : 0.;
  c = c*(vec3(.40,.42,.50)*(.72+.28*n.y)+vec3(1.18,1.08,.92)*d) + s*vec3(1.,.94,.82) + env*vec3(.75,.85,1.);
  o=vec4(c, T==10 ? smoothstep(-.02,.34,W.y+(ns(W*2.1)-.5)*.5+(ns(W*9.)-.5)*.16) : 1.); }"""


def ortho(l, r, b, t, n, f): return np.array([[2 / (r - l), 0, 0, -(r + l) / (r - l)], [0, 2 / (t - b), 0, -(t + b) / (t - b)], [0, 0, -2 / (f - n), -(f + n) / (f - n)], [0, 0, 0, 1]], "f4")


def look(d, up=(0, 1, 0)):
    z = np.array(d, "f8"); z /= np.linalg.norm(z); x = np.cross(up, z); x /= np.linalg.norm(x); y = np.cross(z, x); m = np.eye(4); m[0, :3], m[1, :3], m[2, :3] = x, y, z; return m.astype("f4")


def high(q):
    """A mountain melts into the ground at its foot, so the foot throws no shadow."""
    ix = np.asarray(q["ix"]).reshape(-1, 3); return ix[np.asarray(q["v"])[ix][:, :, 1].min(1) > .30] if q.get("mat") == 10 else ix


class Renderer:
    """draw(parts) -> RGBA float picture. A part: dict(v, n, uv, ix, tex, col(rgba, one or per vertex), mat). y is up, z looks at the player, x to the right."""
    def __init__(s, w, h, scale, foot, ss=4, pitch=46., snow=0., yaw=45.):
        s.c = moderngl.create_standalone_context(); s.w, s.h, s.ss = w, h, ss; W, H = w * ss, h * ss
        s.pr = s.c.program(vertex_shader=VS, fragment_shader=FS); a = np.radians(pitch); y = np.radians(yaw); s.fx, s.fz = np.array([np.cos(y), 0, -np.sin(y)]), np.array([np.sin(y), 0, np.cos(y)]); s.eye = s.fz * np.cos(a) + np.array([0, np.sin(a), 0]); s.scale, s.foot, s.snow = scale, foot, snow
        s.M = ortho(-foot[0] / scale, (w - foot[0]) / scale, -(h - foot[1]) / scale, foot[1] / scale, -40, 40) @ look(s.eye)
        s.sun = s.fx * -.52 + s.fz * .42 + np.array([0, .80, 0]); s.sun /= np.linalg.norm(s.sun); R = max(w, h) / scale * .75; s.S = ortho(-R, R, -R, R, -40, 40) @ look(s.sun, (0, 0, -1))
        s.cb = s.c.texture((W, H), 4, dtype="f4"); s.fb = s.c.framebuffer([s.cb], s.c.depth_renderbuffer((W, H))); s.zt = s.c.texture((1024, 1024), 1, dtype="f4"); s.zf = s.c.framebuffer([s.zt], s.c.depth_renderbuffer((1024, 1024))); s.tx = {}
        s.white = s.c.texture((1, 1), 4, b"\xff" * 4)

    def tex(s, a):
        if a is None: return s.white
        k = id(a)
        if k not in s.tx: t = s.c.texture((a.shape[1], a.shape[0]), 4, a.tobytes()); t.build_mipmaps(); t.anisotropy = 8; s.tx[k] = (t, a)
        return s.tx[k][0]

    def go(s, parts, sh):
        for q in parts:
            n = len(q["v"]); col = np.broadcast_to(np.asarray(q.get("col", (1, 1, 1, 1)), "f4"), (n, 4)); uv = q.get("uv"); uv = np.zeros((n, 2), "f4") if uv is None else uv
            b = s.c.buffer(np.hstack([q["v"], q["n"], uv, col, np.full((n, 1), q.get("mat", 0))]).astype("f4").tobytes()); i = s.c.buffer(np.asarray(q["ix"], "u4").tobytes())
            va = s.c.vertex_array(s.pr, [(b, "3f 3f 2f 4f 1f", "p", "n", "uv", "col", "mat")], i); s.tex(q.get("tex")).use(0); va.render(); va.release(); b.release(); i.release()

    def draw(s, parts, ground=.62):
        c = s.c; c.enable(moderngl.DEPTH_TEST); s.pr["t"] = 0; s.pr["z"] = 1; s.pr["M"].write(s.M.T.tobytes()); s.pr["S"].write(s.S.T.tobytes()); s.pr["sun"] = tuple(s.sun); s.pr["eye"] = tuple(s.eye); s.pr["snow"] = s.snow
        s.zf.use(); s.zf.clear(1, 1, 1, 1); s.pr["shadow"] = 1.; s.go(parts, 1); s.fb.use(); s.fb.clear(0, 0, 0, 0); s.zt.use(1); s.pr["shadow"] = 0.; s.go(parts, 0)
        W, H = s.w * s.ss, s.h * s.ss; a = np.frombuffer(s.fb.read(components=4, dtype="f4"), "f4").reshape(H, W, 4)[::-1].copy()
        # shadow on the ground: the same model squeezed flat along the sun
        fl = [dict(q, v=np.asarray(q["v"]) * [1, 0, 1] + np.maximum(np.asarray(q["v"])[:, 1:2], 0) * (s.fx * .44 + s.fz * .10), mat=2, col=(1, 1, 1, 1), tex=None, ix=high(q)) for q in parts]; s.fb.clear(0, 0, 0, 0); s.go(fl, 0); g = np.frombuffer(s.fb.read(components=4, dtype="f4"), "f4").reshape(H, W, 4)[::-1, :, 3]
        g = gf((g > 0).astype("f4"), s.ss * .7) * ground; al = a[..., 3]; o = al + g * (1 - al); rgb = a[..., :3].clip(0, 1) * al[..., None] + np.array([.10, .11, .17]) * (g * (1 - al))[..., None]
        k = s.ss; pm = np.dstack([rgb, o]).reshape(s.h, k, s.w, k, 4).mean((1, 3)); rgb = pm[..., :3] / np.maximum(pm[..., 3:], 1e-4); return np.dstack([rgb, pm[..., 3]])
