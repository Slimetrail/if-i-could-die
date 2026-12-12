# Generate the remaining Meshy heroes (text-to-3d v2, same settings as human_m), with a hard credit cap. Never prints the key.
import sys, json, time, os
sys.path.insert(0,"/workspace/hf-trial/meshy-hero/api"); import mc
OUT="/workspace/projects/if-i-could-die/assets-src/raw/meshy/"; os.makedirs(OUT,exist_ok=True)
CAP=500; COST=35
BASE=", full body, standing in an A-pose, detailed realistic face and hands with separated fingers, photorealistic proportions, original fantasy RPG game character, neutral calm expression"
P={
 "human_f":"realistic human female ranger, practical leather and chainmail armor, hooded cloak, belt with pouches, tall leather boots, braided auburn hair",
 "dwarf_m":"realistic stocky dwarf male warrior, short and broad, long braided red beard, heavy engraved steel plate armor with bronze trim, leather belt, iron boots",
 "dwarf_f":"realistic stocky dwarf female smith-warrior, short and broad, braided copper hair, sturdy steel and leather armor with bronze trim, leather apron belt, iron boots",
 "elf_m":"realistic tall slender elf male, long pointed ears, long silver hair, elegant green and silver leaf-pattern armor, flowing forest cloak, fine leather boots",
 "elf_f":"realistic tall slender elf female, long pointed ears, long golden hair, elegant green and silver leaf-pattern armor, flowing forest cloak, fine leather boots",
 "orc_m":"realistic muscular orc male warrior, green-grey skin, lower tusks, shaved head with topknot, rugged spiked leather and iron armor, fur shoulder mantle, heavy boots",
 "orc_f":"realistic muscular orc female warrior, green-grey skin, small lower tusks, black braided hair, rugged leather and iron armor, fur shoulder mantle, heavy boots",
 "tiefling_m":"realistic tiefling male, red skin, large curved ram horns, long thin tail with spade tip, dark crimson and black leather armor with gold trim, long coat, boots",
 "tiefling_f":"realistic tiefling female, purple-red skin, swept-back curved horns, long thin tail with spade tip, dark crimson and black leather armor with gold trim, long coat, boots",
 "dragon_m":"realistic humanoid dragonkin male, reptile head with long snout, horns, teal scales covering body, clawed hands and feet, thick tail, bronze plate armor over scales",
 "dragon_f":"realistic humanoid dragonkin female, reptile head with snout, swept horns, golden-bronze scales covering body, clawed hands and feet, tail, ornate light armor over scales",
}
ONLY=sys.argv[1].split(",") if len(sys.argv)>1 else list(P)
state=json.load(open(OUT+"state.json")) if os.path.exists(OUT+"state.json") else {"spent":0,"tasks":{}}
def save(): json.dump(state,open(OUT+"state.json","w"),indent=1)
b0=mc.balance()[1].get("balance"); print("balance",b0,flush=True)
for k in ONLY:
    if k in state["tasks"]: continue
    if state["spent"]+COST>CAP: print("CAP stop before",k,flush=True); break
    body={"prompt":"realistic "+P[k]+BASE,"ai_model":"meshy-7.5","geometry_resolution":"2k","should_texture":True,"texture_model":"meshy-7","enable_pbr":True,"texture_resolution":"2k",
          "should_remesh":True,"topology":"triangle","target_polycount":100000,"pose_mode":"a-pose","target_formats":["glb"]}
    st,j=mc.call("POST","/v2/text-to-3d",body)
    if st not in (200,202): print("POSTFAIL",k,st,str(j)[:300],flush=True); continue
    state["tasks"][k]={"task":j["result"],"status":"PENDING"}; state["spent"]+=COST; save(); print("submitted",k,flush=True); time.sleep(2)
pending=[k for k,v in state["tasks"].items() if v["status"] not in ("SUCCEEDED","FAILED","CANCELED")]
t0=time.time()
while pending and time.time()-t0<3000:
    for k in list(pending):
        st,j=mc.call("GET","/v2/text-to-3d/"+state["tasks"][k]["task"])
        if st!=200: continue
        s=j.get("status"); state["tasks"][k]["status"]=s; state["tasks"][k]["credits"]=j.get("consumed_credits")
        if s=="SUCCEEDED":
            u=(j.get("model_urls") or {}).get("glb")
            if u: mc.download(u,OUT+k+".glb"); print("DONE",k,j.get("consumed_credits"),flush=True)
            pending.remove(k)
        elif s in ("FAILED","CANCELED"): print("FAILED",k,str(j.get("task_error"))[:200],flush=True); pending.remove(k)
        save()
    time.sleep(15)
b1=mc.balance()[1].get("balance"); state["balance_before_run"]=b0; state["balance_after_run"]=b1; save()
print("ALLDONE balance",b0,"->",b1,flush=True)
