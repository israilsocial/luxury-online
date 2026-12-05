export type RoundEffect = 'spin' | 'stop' | 'win' | 'celebrate';

type RoundAudio = {
  unlockAudio(): Promise<void>;
  playEffect(effect: RoundEffect): void;
  stopEffect(): void;
};

export function createRoundEvents(getAudio: () => RoundAudio, canPlay: (game: number) => boolean) {
  let current: { game: number; startedAt: number } | undefined;
  let settled = false;
  let landed = false;
  return {
    start(game: number) {
      const round = { game, startedAt: performance.now() };
      current = round;
      settled = false;
      landed = false;
      return round;
    },
    playSpin(round: NonNullable<typeof current>) {
      const audio = getAudio();
      audio.stopEffect();
      void audio.unlockAudio().then(() => {
        if (round === current && !settled && !landed && audio === getAudio() && canPlay(round.game)) audio.playEffect('spin');
      });
    },
    reelStopped(round: NonNullable<typeof current>, last: boolean) {
      if (round !== current || settled) return;
      const audio = getAudio();
      if (last) {
        landed = true;
        audio.stopEffect();
      }
      if (canPlay(round.game)) audio.playEffect('stop');
    },
    settle(round: NonNullable<typeof current>, cue?: 'win' | 'celebrate') {
      if (round !== current || settled) return undefined;
      settled = true;
      const audio = getAudio();
      if (cue || !landed) audio.stopEffect();
      if (!cue) return undefined;
      if (canPlay(round.game)) audio.playEffect(cue);
      return performance.now();
    },
  };
}
