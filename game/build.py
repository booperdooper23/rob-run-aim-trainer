import re
import json, os, time
VER=os.environ.get("VER") or time.strftime("%m%d%H%M%S")
import json as _j, shutil, glob, io, base64
from PIL import Image
SRC="/home/claude/app3/src"; OUT="/home/claude/app3/www"
if os.path.exists(OUT): shutil.rmtree(OUT)
os.makedirs(OUT+"/js"); os.makedirs(OUT+"/data"); os.makedirs(OUT+"/fonts")
for f in ["core.js","assets.js","maploader.js","doors.js","world.js","player.js","items.js","actors.js","modes.js","net.js","drills.js","ui.js","main.js"]: shutil.copy(f"{SRC}/{f}", f"{OUT}/js/{f}")
_ih=open(f"{SRC}/index.html").read(); _ih=re.sub(r'(src="(?:js|data)/[^"?]+\.js)"', r'\1?v='+str(VER)+'"', _ih).replace('href="style.css"','href="style.css?v='+str(VER)+'"').replace('<script src="data/three.min.js','<script>window.BUILD="'+str(VER)+'";</script>\n<script src="data/three.min.js',1); open(f"{OUT}/index.html","w").write(_ih); shutil.copy(f"{SRC}/style.css", OUT); shutil.copytree(f"{SRC}/img", f"{OUT}/img")
css=""
for w in (400,500,700,900):
    shutil.copy(f"/home/claude/vendor/roboto/package/files/roboto-latin-{w}-normal.woff2", f"{OUT}/fonts/roboto-{w}.woff2")
    css+=f"@font-face{{font-family:Roboto;font-weight:{w};src:url(fonts/roboto-{w}.woff2) format('woff2')}}\n"
open(OUT+"/fonts.css","w").write(css)
shutil.copy("/home/claude/vendor/package/build/three.min.js", OUT+"/data/three.min.js"); shutil.copy("/home/claude/vendor/peerjs/peerjs.min.js", OUT+"/data/peerjs.min.js")
shutil.copy("/home/claude/vendor/bvh/package/build/index.umd.cjs", OUT+"/data/bvh.umd.js")
D="/home/claude/out2/Rob Run Aim Trainer/data"
for f in ["weapons.js","icons.js","seats.js","guns.js","cars.js"]: shutil.copy(f"{D}/{f}", f"{OUT}/data/{f}")
# extra families (LMG + DMR): weapon data, gun models, loadout icons
FAMS=["rc_556","kl_545","star_h","sr_reaper","jp_7","cb_45","pdw_90","ap_scalar","mc_10","lmg","drm_14","dp_9","lbr_44","vulture_50"]
_W=[w for w in json.load(open("/home/claude/app/weapons.json")) if w["id"].rsplit("_m_",1)[0] in FAMS]
open(OUT+"/data/weapons.js","w").write("const WEAPONS="+json.dumps(_W,separators=(",",":"))+";")
_g=open(f"{D}/guns.js").read()[len("const GUNS="):].rstrip().rstrip(";"); import re as _re; _g=json.loads(_re.sub(r",\}$","}",_g))
for k in ["drm14_m1","drm14_m2","drm14_m3","lmg_m2","dp9_m1","dp9_m2","lbr44_m1","lbr44_m2","vulture50_m1","vulture50_m2"]: _g[k]=json.load(open(f"/home/claude/models/guns/{k}.json"))
open(OUT+"/data/guns.js","w").write("const GUNS="+json.dumps(_g,separators=(",",":"))+";")
def _icon(f):
    im=Image.open(f"/home/claude/icons/weapons/{f}_s_0.png").convert("RGBA")
    if im.width>420: im=im.resize((420,int(im.height*420/im.width)),Image.LANCZOS)
    b=io.BytesIO(); im.save(b,"PNG",optimize=True); return "data:image/png;base64,"+base64.b64encode(b.getvalue()).decode()
open(OUT+"/data/icons2.js","w").write("".join(f"ICONS.weapons[{json.dumps(f)}]={json.dumps(_icon(f))};" for f in ["lmg","drm_14","dp_9","lbr_44","vulture_50"]))
ch="/home/claude/models/char3.json" if os.path.exists("/home/claude/models/char3.json") else "/home/claude/models/char2.json"
icons={n:"data:image/png;base64,"+base64.b64encode(open(f"/home/claude/icons/hud/{n}.png","rb").read()).decode() for n in ["Aim_Foresight","Aim_Shoulder","Collimator_CircleLinesDot","Sight_Acog","BlockedShotMarker","Bg_Cell","Bg_Cell_PC_Select","Equip_Weapon","Bg_Inventory_Pc","GradientRare","Size_cartridges","Bg_size_cartridges"]}
open(OUT+"/data/hud.js","w").write("const HUDICONS="+json.dumps(icons)+";")
props={n:json.load(open(f"/home/claude/models/props/{n}.json")) for n in ["RoadBlockers","ConcreteSlab_04"]}
open(OUT+"/data/props.js","w").write("const PROPS="+json.dumps(props,separators=(',',':'))+";")
im={n:json.load(open(f"/home/claude/models/items/{n}.json")) for n in ["AidKit","Injector_Hp","Pills","ArmorPlate","Grenade_Frag","Grenade_Flash","Grenade_Smoke","Grenade_Gas","LootBag"]}
open(OUT+"/data/itemmodels.js","w").write("const ITEMMODELS="+json.dumps(im,separators=(",",":"))+";const ITEMPOSES="+open("/home/claude/models/items/poses.json").read()+";const AIMFINGERS="+open("/home/claude/models/items/aimfingers.json").read()+";")
open(OUT+"/data/heli.js","w").write("const HELI="+open("/home/claude/models/heli.json").read()+";")
open(OUT+"/data/char.js","w").write("const CHAR="+open(ch).read()+";")
def pack_map(name, src, navsrc):
    M=OUT+"/maps/"+name; os.makedirs(M)
    for f in ["nav.json","nav.bin"]: shutil.copy(f"{navsrc}/{f}", M)
    J=json.load(open(src+"/scene.json")); data=open(src+"/scene.bin","rb").read(); CH=20_000_000
    parts=[data[i:i+CH] for i in range(0,len(data),CH)]
    for i,pp in enumerate(parts): open(f"{M}/scene.{VER}.bin.{i}","wb").write(pp)
    J["binParts"]=len(parts); J["binName"]=f"scene.{VER}.bin"; J["binSizes"]=[len(x) for x in parts]
    pack=bytearray(); idx={}
    for fn in sorted(os.listdir(src+"/tex")):
        b=open(src+"/tex/"+fn,"rb").read(); idx[fn]=[len(pack),len(b)]; pack+=b
    tp=[pack[i:i+CH] for i in range(0,len(pack),CH)]
    for i,pp in enumerate(tp): open(f"{M}/tex.{VER}.pack.{i}","wb").write(b"RRATPAK\0"+pp)  # 8-byte header: keeps transfer tools from sniffing it as a JPEG
    J["texPack"]=idx; J["texPackParts"]=len(tp); J["texName"]=f"tex.{VER}.pack"; J["texSizes"]=[len(x) for x in tp]; json.dump(J,open(M+"/scene.json","w")); print(name,"tex.pack MB", round(len(pack)/1e6,1))
pack_map("salecenter","/home/claude/maps/sc8","/home/claude/maps/sc8")
def pack_scene(name, src):  # look-only scene (no nav)
    M=OUT+"/maps/"+name; os.makedirs(M); J=json.load(open(src+"/scene.json")); data=open(src+"/scene.bin","rb").read(); CH=20_000_000
    parts=[data[i:i+CH] for i in range(0,len(data),CH)]
    for i,pp in enumerate(parts): open(f"{M}/scene.{VER}.bin.{i}","wb").write(pp)
    J["binParts"]=len(parts); J["binName"]=f"scene.{VER}.bin"; J["binSizes"]=[len(x) for x in parts]
    pack=bytearray(); idx={}
    for fn in sorted(os.listdir(src+"/tex")):
        b=open(src+"/tex/"+fn,"rb").read(); idx[fn]=[len(pack),len(b)]; pack+=b
    tp=[pack[i:i+CH] for i in range(0,len(pack),CH)]
    for i,pp in enumerate(tp): open(f"{M}/tex.{VER}.pack.{i}","wb").write(b"RRATPAK\0"+pp)
    J["texPack"]=idx; J["texPackParts"]=len(tp); J["texName"]=f"tex.{VER}.pack"; J["texSizes"]=[len(x) for x in tp]; json.dump(J,open(M+"/scene.json","w")); print(name,"bin MB",round(len(data)/1e6,1),"tex MB",round(len(pack)/1e6,1))
if os.path.exists("/home/claude/maps/citybd/scene.json"): pack_scene("city","/home/claude/maps/citybd")
for _z in ["bank","police","hotel","gallery","stripclub"]:
    if os.path.exists(f"/home/claude/maps/ring_{_z}/scene.json"): pack_scene("ring_"+_z, f"/home/claude/maps/ring_{_z}")
for z in ["bank","police","hotel","gallery","stripclub"]:
    if os.path.exists(f"/home/claude/maps/{z}/nav.json"): pack_map(z, f"/home/claude/maps/{z}", f"/home/claude/maps/{z}")

tot=0
for r,_,fs in os.walk(OUT):
    for x in fs: tot+=os.path.getsize(os.path.join(r,x))
print("built", OUT, round(tot/1e6,1),"MB", "char:", ch)
os.makedirs(OUT+"/sounds",exist_ok=True)
open(OUT+"/sounds/README.txt","w").write("""Drop sound files here (.wav, .ogg or .mp3) and the trainer uses them instead of its built-in sounds.
Restart the trainer after adding files. Any file you leave out keeps the built-in sound.

Gunshots (one per gun family; add _far for a distant version, e.g. rc_556_far.wav):
  rc_556  kl_545  star_h  sr_reaper  jp_7  cb_45  pdw_90  ap_scalar  mc_10

Other:
  reload_start  reload_end  dryfire  hit_body  hit_head  hit_armor  kill  hurt  whiz  skid  siren
""")

# ---- Rob Run item icons (inventory, HUD) + Oswald (Rob Run style condensed font)
_IT=["painkiller_1","painkiller_2","injector_1","injector_2","vest1_m1","vest2_m1","vest3_m1","vest4_m1","backpack_1","backpack_2","backpack_3","backpack_4","belt_1","belt_2","belt_3","belt_4",
     "armor_plate_1","afak_1","frag_grenade_1","flash_grenade_1","smoke_grenade_1","gas_grenade_1","rifle_ammo_1","mp_ammo_1","pistol_ammo_1","Equip_Backpack","Equip_TacticalVest","Equip_Belt","Bag","Heal"]
def _ic(n,mx=150):
    im=Image.open(f"/home/claude/icons/ui2/{n}.png").convert("RGBA"); im.thumbnail((mx,mx),Image.LANCZOS)
    b=io.BytesIO(); im.save(b,"PNG",optimize=True); return "data:image/png;base64,"+base64.b64encode(b.getvalue()).decode()
_SZ={}
from PIL import Image as _Im
def _sz(fn):
    p=f"/home/claude/icons/ui2/{fn}.png"
    if not os.path.exists(p): return [1,1]
    w,h=_Im.open(p).size; return [max(1,min(4,round(w/56))),max(1,min(3,round(h/56)))]
_WI={"rc_556":"rc556","kl_545":"kl545","star_h":"starh","sr_reaper":"srreaper","jp_7":"jp7","cb_45":"cb45","pdw_90":"pdw90","ap_scalar":"apscalar","mc_10":"mc10","lmg":"m249","drm_14":"drm14","dp_9":"dp9","lbr_44":"lbr44","vulture_50":"valture50"}
for f,n in _WI.items(): _SZ[f]=_sz(n+"_m1")
_SZ["dp_9"]=[2,1]  # pistols are never 1x1
for n in _IT: _SZ[n]=[2,2] if n.startswith("backpack") else _sz(n)
open(OUT+"/data/items.js","w").write("const ITEMICONS="+json.dumps({n:_ic(n) for n in _IT})+";\n/* inventory size in cells [w,h], read from the game's icon sizes */\nconst ITEMSIZE="+json.dumps(_SZ)+";")
for w in (500,600,700):
    shutil.copy(f"/home/claude/vendor/osw/package/files/oswald-latin-{w}-normal.woff2", f"{OUT}/fonts/oswald-{w}.woff2")
open(OUT+"/fonts.css","a").write("".join(f"@font-face{{font-family:Oswald;font-weight:{w};src:url(fonts/oswald-{w}.woff2) format('woff2')}}\n" for w in (500,600,700)))
if os.path.isdir("/home/claude/app3/snd_ogg"):
    for f in os.listdir("/home/claude/app3/snd_ogg"): shutil.copy("/home/claude/app3/snd_ogg/"+f, OUT+"/sounds/"+f)
    print("sounds:", len(os.listdir(OUT+"/sounds")))
