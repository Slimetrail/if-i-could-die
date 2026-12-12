# b3-menu: image-to-3D props on the microsoft/TRELLIS.2 Space (generated props allowed by Jeremy; max 6 generations). Never prints the token.
import os,sys,time,shutil
from gradio_client import Client, handle_file
D='/workspace/projects/if-i-could-die/assets-src/trellis/'
names=sys.argv[1].split(',')
c=Client("microsoft/TRELLIS.2", token=os.environ["HF_TOKEN"], verbose=False, analytics_enabled=False, download_files=D+'dl')
try: c.predict(api_name="/start_session")
except Exception as e: print("start_session note:",str(e)[:120],flush=True)
for n in names:
    if os.path.exists(D+n+'.glb'): print('skip',n); continue
    t=time.time()
    try:
        pre=c.predict(input=handle_file(D+n+'_input.png'), api_name="/preprocess_image")
        out=c.predict(image=handle_file(pre if isinstance(pre,str) else pre["path"]), seed=7, resolution="1024",
          ss_guidance_strength=7.5, ss_guidance_rescale=0.7, ss_sampling_steps=12, ss_rescale_t=5.0,
          shape_slat_guidance_strength=7.5, shape_slat_guidance_rescale=0.5, shape_slat_sampling_steps=12, shape_slat_rescale_t=3.0,
          tex_slat_guidance_strength=1.0, tex_slat_guidance_rescale=0.0, tex_slat_sampling_steps=12, tex_slat_rescale_t=3.0,
          decimation_target=120000, texture_size=2048, api_name="/generate_glb")
        shutil.copy(out if isinstance(out,str) else out[0], D+n+'.glb'); print('GEN',n,round(time.time()-t),'s',os.path.getsize(D+n+'.glb'),flush=True)
    except Exception as e: print('FAIL',n,str(e)[:300],flush=True)
print('TRELLIS_DONE',flush=True)
