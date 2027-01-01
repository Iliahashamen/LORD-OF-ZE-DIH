"""The shovel for Flatten land. xvfb-run -a python3 tools/cyborg/flat_icon.py assets/ui/icons/flatten.png"""
import sys
from hum_houses import *
def icon():
    o=[lathe((0,0,0),[(1.15,0),(1.0,.16),(.72,.34),(.35,.46),(.02,.50)],(.36,.27,.19),5,36,wob=.07)]+rocks((0,0,0),(1.35,.95,.24),9,seed=5)
    a,b=A(-.15,.22,.25),A(.55,3.3,-.35); d=(b-a)/np.linalg.norm(b-a); s=A(1,0,-1)/1.4142; n=np.cross(d,s)
    o+=[tube(a+d*.95,b,.095,(.58,.38,.20),k=14,mat=3), tube(b-s*.38,b+s*.38,.10,(.46,.29,.15),k=14,mat=3)]
    o+=[plank(a+d*(-.05+.11*i),a+d*(.08+.11*i),w,.07,(.66,.69,.74),tuple(n)) for i,w in enumerate((.62,.80,.90,.94,.94,.94,.94,.92,.86))]
    for q in o[-9:]: q["mat"]=1
    return o+[tube(a+d*.80,a+d*1.35,.14,(.42,.44,.49),.11,14,1)]
r=render.Renderer(256,256,56,(110,200),ss=4); q=(r.draw(icon(),.5)*255).clip(0,255).astype('u1'); q[q[...,3]<6]=0; i=Image.fromarray(q); i=i.crop(i.getbbox()); s=max(i.size); o=Image.new('RGBA',(s,s)); o.paste(i,((s-i.width)//2,(s-i.height)//2)); o.resize((192,192),3).save(sys.argv[1])
