import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useSyncExternalStore } from 'react';

import { VOZES_PANDA, VOZ_PANDA_PADRAO, type VozPanda } from '@/entities';

const CHAVE = 'pluma_voz_panda';

/**
 * Preferências da voz do panda, salvas no aparelho: ligada (padrão: sim) e qual voz.
 * Store externa com useSyncExternalStore: com o React Compiler ligado, variável solta de módulo
 * não atualiza a tela (ver o mesmo caso em useSons).
 */
interface PrefVoz {
  ligada: boolean;
  voz: VozPanda['id'];
}

let pref: PrefVoz = { ligada: true, voz: VOZ_PANDA_PADRAO };
let lida = false;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());
const vozValida = (v: unknown): v is VozPanda['id'] => VOZES_PANDA.some((x) => x.id === v);

function mudar(parcial: Partial<PrefVoz>) {
  pref = { ...pref, ...parcial };
  AsyncStorage.setItem(CHAVE, JSON.stringify(pref)).catch(() => {});
  avisar();
}

function lerSalva() {
  if (lida) return;
  lida = true;
  AsyncStorage.getItem(CHAVE)
    .then((v) => {
      if (!v) return;
      const salvo = JSON.parse(v) as Partial<PrefVoz>;
      pref = {
        ligada: typeof salvo.ligada === 'boolean' ? salvo.ligada : pref.ligada,
        voz: vozValida(salvo.voz) ? salvo.voz : pref.voz,
      };
      avisar();
    })
    .catch(() => {});
}

function assinar(ouvinte: () => void) {
  ouvintes.add(ouvinte);
  lerSalva();
  return () => {
    ouvintes.delete(ouvinte);
  };
}

const ler = () => pref;

/** Para quem não é componente (ex.: decidir se e com qual voz falar na troca de fase). */
export const vozLigada = () => pref.ligada;
export const vozEscolhida = () => pref.voz;

export function useVozPanda() {
  const { ligada, voz } = useSyncExternalStore(assinar, ler, ler);
  const alternar = useCallback(() => mudar({ ligada: !pref.ligada }), []);
  const escolher = useCallback((id: string) => {
    if (vozValida(id)) mudar({ voz: id, ligada: true });
  }, []);
  return { ligada, voz, vozes: VOZES_PANDA, alternar, escolher };
}
