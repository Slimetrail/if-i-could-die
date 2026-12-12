# Fetch CC0 Poly Haven models (gltf + textures) and one HDRI for the offline vista render. Usage: python3 fetch_ph.py outdir
import json,os,sys,urllib.request
op=urllib.request.build_opener(); op.addheaders=[('User-Agent','SlimeTrail-asset-fetch/1.0 (offline render, CC0)')]; urllib.request.install_opener(op)
out=sys.argv[1]; os.makedirs(out,exist_ok=True)
MODELS={'namaqualand_cliff_01':'2k','namaqualand_cliff_02':'2k','coastal_cliff_01':'2k','island_tree_01':'1k','island_tree_02':'1k','jacaranda_tree':'1k','fir_tree_01':'1k',
 'shrub_01':'1k','shrub_02':'1k','shrub_04':'1k','grass_medium_01':'1k','grass_medium_02':'1k','fern_02':'1k','rock_moss_set_01':'2k','gothic_statue':'2k','boulder_01':'2k','moss_01':'1k'}
def get(u,p):
    if os.path.exists(p) and os.path.getsize(p)>0: return
    os.makedirs(os.path.dirname(p),exist_ok=True); urllib.request.urlretrieve(u,p)
for m,res in MODELS.items():
    try:
        f=json.load(urllib.request.urlopen('https://api.polyhaven.com/files/'+m))
        g=f['gltf'][res]['gltf']; d=os.path.join(out,m); get(g['url'],os.path.join(d,os.path.basename(g['url'])))
        for rel,inc in g.get('include',{}).items(): get(inc['url'],os.path.join(d,rel))
        print('OK',m,flush=True)
    except Exception as e: print('FAIL',m,e,flush=True)
f=json.load(urllib.request.urlopen('https://api.polyhaven.com/files/kiara_1_dawn'))
get(f['hdri']['4k']['hdr']['url'],os.path.join(out,'kiara_1_dawn_4k.hdr')); print('OK hdri')
