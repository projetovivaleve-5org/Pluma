import type { BreathingInput, BreathingSession, BreathingStats } from '@/models';
import { http, exigir } from '../client';

export const respiracao = {
  sessoes(): Promise<BreathingSession[]> {
    return http.get('/v1/breathing/sessions');
  },
  registrar({ technique, cycles, durationSeconds }: BreathingInput): Promise<BreathingSession> {
    exigir(technique, 'technique');
    exigir(cycles, 'cycles');
    exigir(durationSeconds, 'durationSeconds');
    return http.post('/v1/breathing/sessions', {
      technique,
      cycles: Number(cycles),
      durationSeconds: Number(durationSeconds),
    });
  },
  // Sem apagar: o back não tem mais DELETE /v1/breathing/sessions (o histórico não pode ser apagado).
  stats(): Promise<BreathingStats> {
    return http.get('/v1/breathing/stats');
  },
};
