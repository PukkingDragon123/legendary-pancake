# The Haar: build pipeline (headless Blender via pip `bpy`, numpy/scipy/cv2)

Base: "Retro Tyrannosaurus" by Graham (Sketchfab, CC-BY-4.0). Download it yourself; it is not stored here.
1. `ANCHOR_SP=0.045 python -I build.py` builds the creature parts: bulk, eye turrets, gills, scutes, torn sail, fins, trap line and props.
2. `SKIN_R=0.342 bash rebuild.sh` runs these steps: hi/lo meshes → UV fix → repack (focal texel density) → export → bake (pos/nrm/loc/curv/AO, 4K).
3. `python -I paint_haar.py 4096 tex/haar_final.png` paints the texture in texture space from the bakes and also writes `_2k.png`.
4. `python -I render_haar.py -- TEX OUT.png "3q,front,side,back,head" W H S` renders the turntable.
5. `HERO_D=7.4 HERO_H=0.55 HERO_T=1.35 python -I hero_haar.py -- TEX OUT.png 1920 1080 64 hero45` renders the hero shot.
6. `python -I export_glb.py -- TEX_2k.png TheHaar.glb` exports the game asset.
