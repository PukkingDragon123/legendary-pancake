import json, subprocess, sys
# soundtrack: the game's calm music + night ambience, with the video's cues from the game's sound sprites
W = '/home/user/legendary-pancake/.claude/worktrees/agent-a25044d4a31cf5022/public/sfx/'
A = '/tmp/claude-0/-home-user-legendary-pancake/851d0ed8-3347-5091-8559-bf562820e20b/scratchpad/video17/audio/'
cues = json.load(open(sys.argv[1]))
man = json.load(open(W + 'manifest.json'))['sprites']
where = {c: (f, v) for f, s in man.items() for c, v in s['clips'].items()}
ins = ['-i', A + 'music_cozy.mp3', '-i', A + 'amb_night.mp3']
flt = ['[0]atrim=0:60,afade=t=in:d=1.2,afade=t=out:st=58:d=2,volume=0.55[m]', '[1]aloop=loop=1:size=2000000,atrim=0:60,afade=t=out:st=8:d=3,volume=0.35[n]']
mix = ['[m]', '[n]']
i = 2
for t, cid, vol in cues:
    if cid not in where: continue
    f, (st, d) = where[cid]
    ins += ['-ss', str(st), '-t', str(d + 0.05), '-i', W + f]
    lab = f'c{i}'
    flt.append(f'[{i}]afade=t=out:st={max(0, d - 0.03):.3f}:d=0.03,volume={vol},adelay={int(t * 1000)}|{int(t * 1000)}[{lab}]')
    mix.append(f'[{lab}]'); i += 1
flt.append(''.join(mix) + f'amix=inputs={len(mix)}:normalize=0:dropout_transition=0,atrim=0:60,alimiter=limit=0.9[out]')
subprocess.run(['ffmpeg', '-v', 'error', '-y', *ins, '-filter_complex', ';'.join(flt), '-map', '[out]', '-ac', '2', '-ar', '48000', A + 'soundtrack.wav'], check=True)
print('ok', i - 2)
