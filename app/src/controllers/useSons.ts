import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useSyncExternalStore } from 'react';

import { SONS } from '@/entities/catalogo';

import { motorSom } from './sonsEngine';

const CHAVE = 'pluma_som_ambiente';

/**
 * Estado dos sons ambiente. O som tocando vive no motor (singleton), então continua ao trocar de tela;
 * a preferência (qual som + volume) fica em AsyncStorage.
 *
 * O estado é uma "store" externa lida com useSyncExternalStore: cada mudança gera um objeto NOVO.
 * Antes eram variáveis soltas do módulo, e o React Compiler (ligado no app.json) guardava o resultado
 * antigo em cache: o som tocava, mas a tela não mostrava que estava ativo nem o volume novo.
 */
interface EstadoSons {
  tocando: string | null;
  volume: number;
}

let estado: EstadoSons = { tocando: null, volume: 0.6 };
const ouvintes = new Set<() => void>();
let volumeLido = false;

function mudar(parcial: Partial<EstadoSons>) {
  estado = { ...estado, ...parcial };
  AsyncStorage.setItem(CHAVE, JSON.stringify({ id: estado.tocando, volume: estado.volume })).catch(() => {});
  ouvintes.forEach((f) => f());
}

function lerVolumeSalvo() {
  if (volumeLido) return;
  volumeLido = true;
  // só o volume: o som não retoma sozinho (navegadores bloqueiam áudio sem toque do usuário)
  AsyncStorage.getItem(CHAVE)
    .then((v) => {
      if (!v) return;
      const { volume } = JSON.parse(v) as { volume?: number };
      if (typeof volume === 'number' && !estado.tocando) {
        estado = { ...estado, volume: Math.min(1, Math.max(0, volume)) };
        ouvintes.forEach((f) => f());
      }
    })
    .catch(() => {});
}

function assinar(ouvinte: () => void) {
  ouvintes.add(ouvinte);
  lerVolumeSalvo();
  return () => {
    ouvintes.delete(ouvinte);
  };
}

const ler = () => estado;

export function useSons() {
  const { tocando, volume } = useSyncExternalStore(assinar, ler, ler);

  const alternar = useCallback((id: string) => {
    if (estado.tocando === id) {
      motorSom.parar();
      mudar({ tocando: null });
    } else {
      motorSom.tocar(id, estado.volume);
      mudar({ tocando: id });
    }
  }, []);

  const parar = useCallback(() => {
    motorSom.parar();
    mudar({ tocando: null });
  }, []);

  const definirVolume = useCallback((v: number) => {
    const volume = Math.min(1, Math.max(0, v));
    motorSom.definirVolume(volume);
    mudar({ volume });
  }, []);

  return {
    sons: SONS,
    suportado: motorSom.suportado,
    tocando,
    volume,
    alternar,
    parar,
    definirVolume,
  };
}
