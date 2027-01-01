"""Cleans a figure painted by paint_flux.py: plain grey behind it, no shadow on the ground, only the biggest piece. Usage: cut_out.py q_look ... (paths of the work folder are at the end of each line)"""
import sys,numpy as np
from PIL import Image,ImageDraw
from scipy.ndimage import label,binary_opening,binary_dilation
for n in sys.argv[1:]:
    im=Image.open(f'/tmp/flux/{n}.png').convert('RGB'); a=np.asarray(im).astype('f4'); N=a.shape[0]; yy,xx=np.mgrid[0:N,0:N]
    bg=np.median(np.concatenate([a[:12].reshape(-1,3),a[:500,:12].reshape(-1,3),a[:400,-12:].reshape(-1,3)]),0); o=n.replace('q_','p_')
    if o=='p_look':
        m=Image.new('L',(N,N)); ImageDraw.Draw(m).polygon([(398,222),(480,205),(486,322),(395,300)],fill=255); m=(np.asarray(m)>0)&(a[...,0]-a[...,2]>-4)&(a.max(2)>60); g=a.mean(2); c=np.dstack([g*.90,g*.97,g*1.04]); 
        from scipy.ndimage import gaussian_filter as gf
        f=gf(m.astype('f4'),1.2)[...,None]; face=Image.new('L',(N,N)); ImageDraw.Draw(face).polygon([(440,222),(452,222),(478,236),(492,322),(520,322),(520,150),(440,150)],fill=255); f*=(np.asarray(face)==0)[...,None]; a=a*(1-f)+c*f
    if o in('p_fall','p_horse2','p_horse3','p_yeev'):
        d=(a-a.mean(2,keepdims=True))-(bg-bg.mean()); l=a.mean(2); y0=590 if o=='p_fall' else 560 if o=='p_yeev' else 760; m=(np.abs(d).max(2)<10)&(l>45)&(l<bg.mean()+12)&(yy>y0); m=binary_opening(m,iterations=2); m=binary_dilation(m,iterations=3)&(np.abs(d).max(2)<13)&(l>32)&(yy>y0)
        u=(np.abs(a-bg).max(2)<=17)|m; L2,_=label(u); m&=(L2==L2[2,2])|(L2==L2[N-3,3])|(L2==L2[N-3,N-3])
        a[m]=bg
    if o=='p_torch':      # no glow around the flame, and a pointed tip
        h=(yy<166)&(xx<300)&(a[...,0]-a[...,2]<85); m=Image.new('L',(N,N)); d=ImageDraw.Draw(m); d.polygon([(125,0),(164,0),(151,30),(147,45),(125,30)],fill=255); d.polygon([(168,0),(200,0),(200,45),(184,45),(178,25)],fill=255); h|=(yy<205)&((xx<127)|(xx>217))&(xx<300)&((yy>160)|h); a[h|(np.asarray(m)>0)]=bg
    far=np.abs(a-bg).max(-1)>17; l,k=label(far); s=np.bincount(l.ravel()); s[0]=0; keep=l==s.argmax()
    if o=='p_wand': keep|=(yy<300)&(xx>610)&(xx<720)&(yy>140)&far
    a[~keep]=bg; Image.fromarray(a.clip(0,255).astype('u1')).save(f'/tmp/in2/ai_{o}.png'); print(o,bg)
