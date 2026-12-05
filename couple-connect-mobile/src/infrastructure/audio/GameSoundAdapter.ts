import { GameSoundEffect, playGameSound } from '@modules/screen-time';

export class GameSoundAdapter {
  play(effect: GameSoundEffect): void {
    void playGameSound(effect).catch(() => false);
  }
}
