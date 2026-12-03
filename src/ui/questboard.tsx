// The quest board: today's four quests, this week's three and the story (five chapters of milestones), each with its
// progress and reward. A finished quest's reward button glows; tap it to claim (acorns and gems fly to the counters).
import { useState } from 'preact/hooks';
import { sound } from '../audio/sound.ts';
import { boardOf, CHAPTERS, claim, claimAll, type QuestView, type Reward, type Tier } from '../game/quests.ts';
import { save } from '../game/store.ts';
import { FRAME_BY_ID, ITEM_BY_ID } from '../game/catalog.ts';
import { IcoAcorn, IcoStar, IcoStone, Px } from './icons.tsx';
import { Sheet, Tags, toast } from './kit.tsx';
import { panel } from './state.ts';
import { flyReward } from './fx.tsx';
import { sceneRef } from './state.ts';
import { playCine } from '../world/cine/play.ts'; // [cine18]
import type { Reveal } from '../world/cine/props.ts';
import './questboard.css';

const tabKey = 'hoot-hollow:questTab';
const loadTab = (): Tier => { try { const v = localStorage.getItem(tabKey); if (v === 'daily' || v === 'weekly' || v === 'story') return v; } catch { /* storage blocked */ } return 'daily'; };

/** [cine18] the quest-complete cinematic: the scroll is sealed and the reward pops out in 3D */
function questCine(title: string, r: Reward) {
  const list: Reveal[] = [];
  if (r.item) list.push({ kind: 'item', id: r.item });
  if (r.piece) list.push({ kind: 'piece', id: r.piece });
  if (r.coins) list.push({ kind: 'coins', id: 'acorns', n: r.coins });
  if (r.gems) list.push({ kind: 'gems', id: 'gems', n: r.gems * 10 });
  if (!list.length) list.push({ kind: 'xp', id: 'xp' });
  const parts = [r.coins ? `+${r.coins} acorns` : '', r.gems ? `+${r.gems} moon gems` : '', r.xp ? `+${r.xp} XP` : ''].filter(Boolean).join(' · ');
  // [ui26] the card shows each reward as its inked 3D icon with a rolling count
  const rewards = [r.coins ? { icon: 'owlcoin', n: r.coins, label: 'acorns' } : null, r.gems ? { icon: 'moongem', n: r.gems, label: 'moon gems' } : null, r.xp ? { icon: 'star', n: r.xp, label: 'XP' } : null].filter((x): x is { icon: string; n: number; label: string } => !!x);
  return playCine(sceneRef.current, 'quest', { title, line1: parts, reward: list[0], extra: list.slice(1, 3), card: { kicker: 'Quest complete', tone: '#ffd36b', title, sub: parts, rewards, actions: [{ label: 'Hooray!', tone: 'gold' }] } });
}
function fly(r: Reward, el: Element) {
  const b = el.getBoundingClientRect(), at = { x: b.left + b.width / 2, y: b.top };
  if (r.coins) flyReward('acorn', r.coins, at);
  if (r.gems) setTimeout(() => flyReward('gem', r.gems! * 5, at), 160);
}

/** The reward on a quest card: acorns, then gems and any thing it gives. */
function RewardChips(p: { r: Reward }) {
  const r = p.r;
  const thing = r.item ? ITEM_BY_ID[r.item]?.name : r.frame ? FRAME_BY_ID[r.frame]?.name : r.piece ?? '';
  return (
    <span class="qb-rw">
      {!!r.coins && <span class="qb-chip"><IcoAcorn size={22} />{r.coins}</span>}
      {!!r.gems && <span class="qb-chip gem"><IcoStone size={22} />{r.gems}</span>}
      {thing && <span class="qb-chip thing" title={thing}><Px name={r.frame ? 'wd_frame' : r.item ? 'bp_decor' : 'wd_hanger'} size={22} />{thing}</span>}
    </span>
  );
}

function QuestCard(p: { v: QuestView }) {
  const { def: d, prog, goal, ready, claimed } = p.v;
  return (
    <div class={'quest card' + (claimed ? ' claimed' : ready ? ' ready' : '')}>
      <div class="row" style="gap:8px">
        <span class="quest-icon"><Px name={d.sprite} size={40} /></span>
        <div class="grow col" style="gap:3px;min-width:0">
          <b class="display qb-title">{d.title}</b>
          {d.hint && !claimed && <span class="qb-hint">{d.hint}</span>}
          <div class="qbar"><i style={{ width: `${(prog / goal) * 100}%` }} /><span>{prog}/{goal}</span></div>
          <RewardChips r={d.reward} />
        </div>
        {claimed ? <span class="stamp">Done!</span> : (
          <button class={'btn sm qb-claim ' + (ready ? 'pillow honey' : 'soft')} disabled={!ready} aria-label={ready ? `Claim ${d.title}` : `${d.title}: ${prog} of ${goal}`} onClick={(e) => {
            const el = e.currentTarget as HTMLElement;
            const got = claim(d.id);
            if (!got) return;
            sound.play('reward_quest', { volume: 0.6 });
            void questCine(d.title, got.reward).then(() => fly(got.reward, el));
            if (got.reward.item || got.reward.frame || got.reward.piece) toast(`New: ${got.reward.item ? ITEM_BY_ID[got.reward.item]?.name : got.reward.frame ? FRAME_BY_ID[got.reward.frame]?.name + ' frame' : got.reward.piece}!`, IcoStar, 3600);
          }}>{ready ? 'Claim' : <IcoAcorn size={26} />}</button>
        )}
      </div>
    </div>
  );
}

export function QuestBoard() {
  void save.value;
  const [tab, setTab] = useState<Tier>(loadTab);
  const pick = (t: Tier) => { setTab(t); try { localStorage.setItem(tabKey, t); } catch { /* storage blocked */ } };
  const b = boardOf(save.value);
  const n = (l: QuestView[]) => l.filter((v) => v.ready).length;
  const label = (t: string, l: QuestView[]) => <span class="qb-tab">{t}{n(l) > 0 && <i class="qb-dot">{n(l)}</i>}</span>;
  const now = new Date();
  const hours = Math.max(1, Math.ceil((new Date(now).setHours(24, 0, 0, 0) - now.getTime()) / 3.6e6));
  const days = ((8 - now.getDay()) % 7) || 7;
  const storyDone = b.story.filter((v) => v.claimed).length;
  const ready = n(b.daily) + n(b.weekly) + n(b.story);
  const sub = tab === 'daily' ? `New quests in ${hours}h` : tab === 'weekly' ? `New weekly quests in ${days} ${days === 1 ? 'day' : 'days'}` : `${storyDone} of ${b.story.length} milestones`;
  const list = tab === 'daily' ? b.daily : tab === 'weekly' ? b.weekly : b.story;
  const claimEvery = (e: MouseEvent) => {
    const el = e.currentTarget as HTMLElement;
    const r = claimAll();
    if (!r.n) return;
    sound.play('reward_quest', { volume: 0.7 });
    void questCine(`${r.n} quests done`, r.reward).then(() => fly(r.reward, el));
    toast(`Quest rewards: +${r.reward.coins} acorns${r.reward.gems ? `, +${r.reward.gems} gems` : ''}`, IcoStar);
  };
  // the story in chapters: the open ones first, finished ones folded at the end of each chapter
  const chapters = tab === 'story' ? [1, 2, 3, 4, 5].map((c) => {
    const vs = list.filter((v) => v.def.chapter === c);
    return { c, vs: [...vs.filter((v) => !v.claimed).sort((a, z) => Number(z.ready) - Number(a.ready)), ...vs.filter((v) => v.claimed)], done: vs.every((v) => v.claimed) };
  }) : [];
  return (
    <Sheet class="short qb" title={<span class="row" style="gap:6px"><Px name="clipboard" size={40} />Quests</span>} sub={sub} onClose={() => { if (panel.value === 'quests') panel.value = null; }}>
      <div class="row qb-tabs">
        <Tags value={tab} onChange={pick} options={[{ v: 'daily', label: label('Today', b.daily) }, { v: 'weekly', label: label('This week', b.weekly) }, { v: 'story', label: label('Story', b.story) }]} />
        {ready > 1 && <button class="btn sm pillow honey qb-all" onClick={claimEvery}>Claim all ({ready})</button>}
      </div>
      <div class="col" style="gap:8px">
        {tab !== 'story' ? list.map((v) => <QuestCard key={v.def.id} v={v} />) : chapters.map((ch) => (
          <section class={'qb-chapter' + (ch.done ? ' done' : '')} key={ch.c}>
            <h3 class="qb-chead">Chapter {ch.c}: {CHAPTERS[ch.c]}{ch.done && <span class="qb-cdone">complete</span>}</h3>
            <div class="col" style="gap:8px">{ch.vs.map((v) => <QuestCard key={v.def.id} v={v} />)}</div>
          </section>
        ))}
      </div>
      <p class="small muted center row" style="justify-content:center;gap:4px"><IcoStar size={20} />Quests also give XP towards your owl's next level.</p>
    </Sheet>
  );
}
