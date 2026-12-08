from PIL import Image, ImageDraw
# geometria serca-sieci w układzie 64x64
P={'b':(32,53),'l1':(13,36),'l2':(8,23),'l3':(14,12),'l4':(24,10),'m':(32,18),
   'r4':(40,10),'r3':(50,12),'r2':(56,23),'r1':(51,36),'c1':(21,25),'c2':(43,25),'c3':(32,37)}
outline=['b','l1','l2','l3','l4','m','r4','r3','r2','r1','b']
inner=[('l2','c1'),('l4','c1'),('m','c1'),('c1','c3'),('l1','c3'),('b','c3'),('c3','r1'),('c3','c2'),('m','c2'),('r4','c2'),('r2','c2'),('c1','c2')]
small_inner=[('c1','c3'),('c3','c2'),('m','c3')]
def svg():
    o=' '.join(f'{P[k][0]},{P[k][1]}' for k in outline[:-1])
    ln=''.join(f'<line x1="{P[a][0]}" y1="{P[a][1]}" x2="{P[b][0]}" y2="{P[b][1]}"/>' for a,b in inner)
    nodes=''.join(f'<circle cx="{x}" cy="{y}" r="{2.6 if k in ("c1","c2","c3") else 2.2}"/>' for k,(x,y) in P.items())
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b4a9c"/><stop offset="1" stop-color="#07173a"/></linearGradient></defs>
<rect width="64" height="64" rx="14" fill="url(#g)"/>
<g stroke="#9fc2ee" stroke-width="1.4" stroke-linecap="round" opacity=".75">{ln}</g>
<polygon points="{o}" fill="none" stroke="#fff" stroke-width="2.6" stroke-linejoin="round"/>
<g fill="#fff">{nodes}</g>
</svg>'''
def png(size,simple=False):
    S=8;W=size*S;k=W/64
    im=Image.new('RGBA',(W,W),(0,0,0,0));d=ImageDraw.Draw(im)
    # gradient tło
    g=Image.new('RGBA',(W,W))
    gd=ImageDraw.Draw(g)
    for i in range(W*2):
        t=i/(W*2);c=tuple(int(a+(b-a)*t) for a,b in zip((0x1b,0x4a,0x9c),(0x07,0x17,0x3a)))
        gd.line([(i,0),(0,i)],fill=c+(255,),width=2)
    mask=Image.new('L',(W,W),0);ImageDraw.Draw(mask).rounded_rectangle([0,0,W-1,W-1],radius=int(14*k),fill=255)
    im.paste(g,(0,0),mask);d=ImageDraw.Draw(im)
    sc=lambda p:(p[0]*k,p[1]*k)
    lw=(1.4 if not simple else 2.4)*k; ow=(2.6 if not simple else 4.2)*k
    for a,b in (small_inner if simple else inner):
        d.line([sc(P[a]),sc(P[b])],fill=(159,194,238,200),width=max(1,int(lw)))
    pts=[sc(P[x]) for x in outline]
    d.line(pts,fill=(255,255,255,255),width=int(ow),joint='curve')
    for kk,(x,y) in P.items():
        if simple and kk not in ('c1','c2','c3','b','m','l2','r2','l4','r4'): continue
        r=(2.6 if kk in ('c1','c2','c3') else 2.2)*k*(1.35 if simple else 1)
        d.ellipse([x*k-r,y*k-r,x*k+r,y*k+r],fill=(255,255,255,255))
    return im.resize((size,size),Image.LANCZOS)
out='site/'
open(out+'favicon.svg','w').write(svg())
png(32,True).save(out+'favicon-32.png')
png(16,True).save('/tmp/f16.png')
png(180).save(out+'apple-touch-icon.png')
png(512).save(out+'icon-512.png')
png(192).save(out+'icon-192.png')
# favicon.ico 16+32+48
png(48,True).save(out+'favicon.ico',sizes=[(16,16),(32,32),(48,48)])
# podgląd
prev=Image.new('RGBA',(760,300),(240,243,248,255))
prev.paste(png(256),(20,22),png(256))
x=310
for s in (128,64,32,16):
    im=png(s,s<=32);prev.paste(im,(x,150-s//2),im);x+=s+40
prev.save('ikona-podglad.png')
