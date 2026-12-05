def sub(path,a,b):
    s=open(path,encoding='utf8').read(); assert s.count(a)==1,(a[:60],s.count(a)); open(path,'w',encoding='utf8').write(s.replace(a,b))
f='src/motion-pilot.ts'
sub(f,"""export function preloadBigWin() {
  if (!enabled || !base) return;
  for (const id of ['bigwin-20x', 'bigwin-50x', 'bigwin-100x'] as ClipId[]) load(id);
}""","""const bigWinTier = (multiple: number): ClipId => multiple >= 100 ? 'bigwin-100x' : multiple >= 50 ? 'bigwin-50x' : 'bigwin-20x';

// Warm only the tier this round will use. Each Big Win sheet is about 13 MB decoded.
export function preloadBigWin(multiple: number) {
  if (!enabled || !base || multiple < 20) return;
  load(bigWinTier(multiple));
}""")
sub(f,"""    if (index >= clip.frames) {
      runs.delete(run);
      continue;
    }""","""    if (index >= clip.frames) {
      runs.delete(run);
      // Release a finished Big Win sheet so its decoded pixels can be freed.
      if (run.id.startsWith('bigwin') && ![...runs].some(other => other.id === run.id)) sheets.delete(run.id);
      continue;
    }""")
sub(f,"""  load(id);
  normal ??= makeLayer(false);
  add ??= makeLayer(true);
  runs.add({ id, box, start: performance.now(), rate });
  if (!frame) frame = requestAnimationFrame(paint);
}""","""  const image = load(id);
  normal ??= makeLayer(false);
  add ??= makeLayer(true);
  const begin = () => {
    runs.add({ id, box, start: performance.now(), rate });
    if (!frame) frame = requestAnimationFrame(paint);
  };
  if (image.complete && image.naturalWidth) {
    begin();
    return;
  }
  // The sheet is still loading: start the clip when it arrives, unless the round was cleared meanwhile.
  const generation = epoch;
  image.addEventListener('load', () => { if (generation === epoch) begin(); }, { once: true });
}""")
sub(f,"let frame = 0;\n","let frame = 0;\nlet epoch = 0;\n")
sub(f,"export function clearMotion() {\n  runs.clear();","export function clearMotion() {\n  epoch++;\n  runs.clear();")
sub(f,"  const tier = multiple >= 100 ? 'bigwin-100x' : multiple >= 50 ? 'bigwin-50x' : 'bigwin-20x';\n  start(tier, centered(reels, reels.width * 1.25));","  start(bigWinTier(multiple), centered(reels, reels.width * 1.25));")
sub('src/main.ts',"  preloadBigWin();\n","  preloadBigWin(spinGame === 0 ? credited / stake : 0);\n")
