import json, math
J = []
cap = {"head": "nightcap"}
fdt = 4 * math.pi / 9.5 / 40
for name, sp, out, yaw in [("pip", "tawny", cap, -0.75), ("barn", "barn", {}, -0.75), ("snowy", "snowy", {}, -0.75), ("eagle", "eagle", {}, -0.75), ("greatgrey", "greatgrey", {}, -0.75), ("sawwhet", "sawwhet", {}, -0.75)]:
    J.append({"name": f"fly_{name}", "spec": {"species": sp, "outfit": out, "pose": "fly", "yaw": yaw, "pitch": 0.05, "margin": 1.25, "mood": "happy"}, "frames": 20, "dt": fdt * 2, "warm": 1.2})
ddt = (4 * math.pi / 7.5) / 50
for name, sp, out, yaw in [("pip", "tawny", cap, -0.85), ("barn", "barn", {}, 0.85), ("snowy", "snowy", {}, -0.85), ("burrowing", "burrowing", {}, 0.85), ("sawwhet", "sawwhet", {}, -0.85), ("horned", "horned", {}, 0.85)]:
    J.append({"name": f"dance_{name}", "spec": {"species": sp, "outfit": out, "action": "dance", "actionAt": 0.35, "yaw": yaw, "margin": 1.45}, "frames": 25, "dt": ddt * 2})
sdt = (2 * math.pi / 1.15) / 60
for name, sp, out, yaw in [("pip", "tawny", cap, -0.3), ("barn", "barn", {}, 0.35), ("snowy", "snowy", {}, -0.35), ("burrowing", "burrowing", {}, 0.3)]:
    J.append({"name": f"sleep_{name}", "spec": {"species": sp, "outfit": out, "pose": "sleep", "mood": "asleep", "yaw": yaw, "margin": 1.3}, "frames": 30, "dt": sdt * 2, "warm": 1.0})
for name, sp, out, yaw in [("pip", "tawny", cap, -0.3), ("barn", "barn", {}, 0.3), ("snowy", "snowy", {}, -0.3)]:
    J.append({"name": f"yawn_{name}", "spec": {"species": sp, "outfit": out, "mood": "sleepy", "action": "yawn", "actionAt": 0, "yaw": yaw, "margin": 1.35}, "frames": 29, "dt": 1 / 15})
for name, sp, out, yaw in [("pip", "tawny", cap, -0.9), ("sawwhet", "sawwhet", {}, -0.9), ("greatgrey", "greatgrey", {}, -0.9)]:
    J.append({"name": f"wave_{name}", "spec": {"species": sp, "outfit": out, "mood": "happy", "action": "wave", "actionAt": 0, "yaw": yaw, "margin": 1.45}, "frames": 23, "dt": 1 / 15})
for name, sp, out, yaw in [("pip", "tawny", cap, -0.3), ("burrowing", "burrowing", {}, 0.3)]:
    J.append({"name": f"hop_{name}", "spec": {"species": sp, "outfit": out, "mood": "joy", "action": "hop", "actionAt": 0, "yaw": yaw, "margin": 1.6, "lift": 0.18}, "frames": 14, "dt": 1 / 15})
J.append({"name": "stretch_pip", "spec": {"species": "tawny", "outfit": cap, "mood": "happy", "action": "stretch", "actionAt": 0, "yaw": -0.25, "margin": 1.55}, "frames": 27, "dt": 1 / 15})
J.append({"name": "phone_pip", "spec": {"species": "tawny", "outfit": cap, "mood": "sleepy", "phone": True, "night": True, "yaw": -0.45, "margin": 1.3}, "frames": 15, "dt": 1 / 15})
J.append({"name": "spin_horned", "spec": {"species": "horned", "mood": "curious", "action": "spin", "actionAt": 0, "yaw": 0.2, "margin": 1.35}, "frames": 26, "dt": 1 / 15})
J.append({"name": "present_pip", "spec": {"species": "tawny", "outfit": cap, "action": "present", "actionAt": 0, "yaw": -0.2, "margin": 1.45}, "frames": 30, "dt": 1 / 15})
json.dump(J, open('jobs_video.json', 'w'), indent=0)
# stills for the presentation: every species and skin, a few poses, big
S = []
for sp in ["tawny", "barn", "snowy", "burrowing", "sawwhet", "horned", "greatgrey", "eagle"]:
    S.append({"name": f"st_{sp}", "spec": {"species": sp, "mood": "happy", "yaw": -0.3, "margin": 1.12}, "frames": 1, "fmt": "png"})
for sk, sp in [("meowl", "tawny"), ("gingerbread", "tawny"), ("snowman", "snowy"), ("celestial", "eagle")]:
    S.append({"name": f"st_{sk}", "spec": {"species": sp, "skin": sk, "mood": "happy", "yaw": -0.3, "margin": 1.12}, "frames": 1, "fmt": "png"})
S.append({"name": "st_pip", "spec": {"species": "tawny", "outfit": cap, "mood": "happy", "yaw": -0.3, "margin": 1.1}, "frames": 1, "fmt": "png"})
S.append({"name": "st_pip_love", "spec": {"species": "tawny", "outfit": cap, "mood": "love", "yaw": 0.35, "margin": 1.1}, "frames": 1, "fmt": "png"})
S.append({"name": "st_pip_sleep", "spec": {"species": "tawny", "outfit": cap, "pose": "sleep", "mood": "asleep", "yaw": -0.3, "margin": 1.1}, "frames": 1, "dt": 0.5, "warm": 1.0, "fmt": "png"})
S.append({"name": "st_pip_fly", "spec": {"species": "tawny", "outfit": cap, "pose": "fly", "mood": "joy", "yaw": -0.8, "margin": 1.15}, "frames": 1, "dt": 0.21, "warm": 1.0, "fmt": "png"})
S.append({"name": "st_pip_wave", "spec": {"species": "tawny", "outfit": cap, "mood": "happy", "action": "wave", "actionAt": 0.55, "yaw": -0.25, "margin": 1.25}, "frames": 1, "fmt": "png"})
S.append({"name": "st_pip_stretch", "spec": {"species": "tawny", "outfit": cap, "mood": "happy", "action": "stretch", "actionAt": 0.85, "yaw": -0.2, "margin": 1.35}, "frames": 1, "fmt": "png"})
S.append({"name": "st_pip_breathe", "spec": {"species": "tawny", "outfit": cap, "pose": "breathe", "mood": "calm", "yaw": 0.1, "margin": 1.15}, "frames": 1, "fmt": "png"})
S.append({"name": "st_pip_sad", "spec": {"species": "tawny", "outfit": cap, "mood": "sad", "yaw": 0.3, "margin": 1.12}, "frames": 1, "fmt": "png"})
S.append({"name": "st_pip_phone", "spec": {"species": "tawny", "outfit": cap, "mood": "sleepy", "phone": True, "night": True, "yaw": -0.45, "margin": 1.2}, "frames": 1, "fmt": "png"})
S.append({"name": "st_pip_present", "spec": {"species": "tawny", "outfit": cap, "action": "present", "actionAt": 1.0, "yaw": -0.2, "margin": 1.3}, "frames": 1, "fmt": "png"})
S.append({"name": "st_barn_dance", "spec": {"species": "barn", "action": "dance", "actionAt": 0.62, "yaw": 0.3, "margin": 1.3}, "frames": 1, "fmt": "png"})
S.append({"name": "st_snowy_sleep", "spec": {"species": "snowy", "pose": "sleep", "mood": "asleep", "yaw": 0.3, "margin": 1.1}, "frames": 1, "dt": 0.5, "warm": 1.0, "fmt": "png"})
S.append({"name": "st_burrowing_hop", "spec": {"species": "burrowing", "mood": "joy", "action": "hop", "actionAt": 0.22, "yaw": 0.3, "margin": 1.5, "lift": 0.18}, "frames": 1, "fmt": "png"})
S.append({"name": "st_horned_spin", "spec": {"species": "horned", "mood": "curious", "action": "spin", "actionAt": 0.75, "yaw": 0.2, "margin": 1.15}, "frames": 1, "fmt": "png"})
S.append({"name": "st_eagle_fly", "spec": {"species": "eagle", "pose": "fly", "yaw": 0.8, "margin": 1.15}, "frames": 1, "dt": 0.12, "warm": 1.0, "fmt": "png"})
S.append({"name": "st_greatgrey_wave", "spec": {"species": "greatgrey", "mood": "happy", "action": "wave", "actionAt": 0.55, "yaw": 0.25, "margin": 1.25}, "frames": 1, "fmt": "png"})
S.append({"name": "st_sawwhet_yawn", "spec": {"species": "sawwhet", "mood": "sleepy", "action": "yawn", "actionAt": 0.95, "yaw": -0.2, "margin": 1.15}, "frames": 1, "fmt": "png"})
S.append({"name": "st_barn_fly", "spec": {"species": "barn", "pose": "fly", "yaw": -0.9, "margin": 1.15}, "frames": 1, "dt": 0.3, "warm": 1.0, "fmt": "png"})
json.dump(S, open('jobs_stills.json', 'w'), indent=0)
print(len(J), sum(j['frames'] for j in J), len(S))
