/**
 * Testes de contrato: o app (src/infrastructure) falando com o back-end de verdade.
 * Não rodam no `npm test`. Uso: CONTRATO_API_URL=http://localhost:8080 npm run test:contrato
 *
 * Ambiente Node puro (sem o preset jest-expo): o preset troca o fetch por um falso, e aqui
 * precisamos do fetch/FormData reais. A infrastructure não importa nada do React Native.
 */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/contrato'],
  setupFiles: ['<rootDir>/contrato/setup.ts'],
  transform: { '\\.[jt]sx?$': ['babel-jest', { presets: ['babel-preset-expo'] }] },
  transformIgnorePatterns: ['node_modules/(?!(@react-native-async-storage|expo)/)'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
};
