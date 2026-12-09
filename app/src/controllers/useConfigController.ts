import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { api } from '@/infrastructure';
import type { User } from '@/models';
import { useTheme } from '@/theme';
import type { ThemePreference } from '@/theme';

import { useSession } from './useSession';

export function useConfigController() {
  const router = useRouter();
  const { usuario: usuarioSessao, sair } = useSession();
  const { preference, setPreference, scheme } = useTheme();

  const [usuario, setUsuario] = useState<User | null>(usuarioSessao);

  useEffect(() => {
    let vivo = true;
    api.usuarios
      .eu()
      .then((u) => vivo && setUsuario(u))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, []);

  const trocarTema = useCallback((p: ThemePreference) => setPreference(p), [setPreference]);

  const sairDaConta = useCallback(async () => {
    await sair();
    router.replace('/login');
  }, [sair, router]);

  return {
    usuario, scheme, preferenciaTema: preference, trocarTema,
    sairDaConta,
  };
}
