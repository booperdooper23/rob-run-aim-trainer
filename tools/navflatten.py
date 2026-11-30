# obstacle cells keep their floor height, not the top of the counter/desk standing on them
import json,sys,numpy as np
d=sys.argv[1]; J=json.load(open(d+'/nav.json')); W,H=J['W'],J['H']; B=bytearray(open(d+'/nav.bin','rb').read())
g=np.frombuffer(B,np.float32,W*H).reshape(H,W).copy(); w=np.frombuffer(B,np.uint8,W*H,W*H*4).reshape(H,W)
blk=w==0; fixed=0
for it in range(12):
    P=np.pad(g,1,constant_values=np.inf); PW=np.pad(~blk,1,constant_values=False)
    best=np.full_like(g,np.inf)
    for dz in (-1,0,1):
        for dx in (-1,0,1):
            if dz==0 and dx==0: continue
            n=P[1+dz:1+dz+H,1+dx:1+dx+W]; nw=PW[1+dz:1+dz+H,1+dx:1+dx+W]
            best=np.where(nw&(n<best),n,best)
    m=blk&np.isfinite(best)&(g>best+0.4)&(g<best+2.6)
    g[m]=best[m]; fixed+=m.sum(); blk=blk&~m  # flattened cells now act as known floor for the next pass
B[:W*H*4]=g.astype(np.float32).tobytes(); open(d+'/nav.bin','wb').write(B); print(d,'flattened',fixed)
