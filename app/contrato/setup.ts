/**
 * Roda antes de qualquer import do app: aponta a infrastructure para o back-end real.
 * CONTRATO_API_URL é obrigatória (ex.: http://localhost:8080 ou a URL do Render).
 */
const url = (process.env.CONTRATO_API_URL ?? '').trim();
if (!url || url.toLowerCase() === 'mock') {
  throw new Error(
    'Defina CONTRATO_API_URL com a URL do back-end. Ex.: CONTRATO_API_URL=http://localhost:8080 npm run test:contrato',
  );
}
process.env.EXPO_PUBLIC_API_URL = url;

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// O Render grátis pode levar ~1 min para acordar; a IA, até 30 s.
jest.setTimeout(90000);
