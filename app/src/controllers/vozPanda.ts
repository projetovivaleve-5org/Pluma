/**
 * Voz do panda na respiração: falas curtas de vozes brasileiras do ElevenLabs (geradas no site e
 * cortadas com scripts/cortar-voz.js), uma pasta por voz (VOZES_PANDA), tocadas com expo-audio
 * (web e celular). Erro de áudio nunca atrapalha o exercício.
 */
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';

import type { VozPanda } from '@/entities';

export type FalaPanda = 'inhale' | 'hold' | 'exhale' | 'fim';
type IdVoz = VozPanda['id'];

/** O Metro só empacota arquivos com require literal: um bloco por voz. */
const ARQUIVOS: Record<IdVoz, Record<FalaPanda, number>> = {
  davi: {
    inhale: require('../../assets/voz/davi/inspire.mp3'),
    hold: require('../../assets/voz/davi/segure.mp3'),
    exhale: require('../../assets/voz/davi/expire.mp3'),
    fim: require('../../assets/voz/davi/muito-bem.mp3'),
  },
};

const players = new Map<string, AudioPlayer>();
let atual: AudioPlayer | null = null;

function player(voz: IdVoz, fala: FalaPanda): AudioPlayer | null {
  const chave = `${voz}:${fala}`;
  try {
    if (!players.has(chave)) players.set(chave, createAudioPlayer(ARQUIVOS[voz][fala]));
    return players.get(chave) ?? null;
  } catch {
    return null;
  }
}

export const vozPanda = {
  /** fala = id da fase de TECNICA_345 ('inhale' | 'hold' | 'exhale') ou 'fim' */
  falar(fala: string, voz: string) {
    if (!(voz in ARQUIVOS) || !(fala in ARQUIVOS[voz as IdVoz])) return;
    const p = player(voz as IdVoz, fala as FalaPanda);
    if (!p) return;
    try {
      if (atual && atual !== p) atual.pause();
      atual = p;
      p.seekTo(0).catch(() => {});
      p.play();
    } catch {
      /* sem áudio: segue o exercício em silêncio */
    }
  },
  calar() {
    try {
      atual?.pause();
    } catch {
      /* já parado */
    }
    atual = null;
  },
};
