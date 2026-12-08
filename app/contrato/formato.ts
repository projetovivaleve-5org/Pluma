/**
 * Confere se um objeto da API tem os campos e tipos que o app espera (src/models).
 * Tipos: 'number' | 'string' | 'boolean' | 'array' | 'object' | 'data' (AAAA-MM-DD) | 'iso' (data e hora).
 * Sufixo '?' aceita null. Lista de strings = valor tem de ser um desses.
 */
type Regra = string | readonly string[];

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;

function confere(valor: unknown, tipo: string): boolean {
  switch (tipo) {
    case 'array':
      return Array.isArray(valor);
    case 'object':
      return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
    case 'data':
      return typeof valor === 'string' && DATA.test(valor);
    case 'iso':
      return typeof valor === 'string' && ISO.test(valor) && !Number.isNaN(Date.parse(valor));
    default:
      return typeof valor === tipo;
  }
}

/** Lista os problemas (vazia = formato certo). Use com expect(...).toEqual([]). */
export function problemas(obj: any, regras: Record<string, Regra>, onde = 'resposta'): string[] {
  if (typeof obj !== 'object' || obj === null) return [`${onde}: esperava objeto, veio ${JSON.stringify(obj)}`];
  const erros: string[] = [];
  for (const [campo, regra] of Object.entries(regras)) {
    const v = obj[campo];
    if (Array.isArray(regra)) {
      if (!regra.includes(v)) erros.push(`${onde}.${campo}: "${v}" não está em [${regra.join(', ')}]`);
      continue;
    }
    const r = regra as string;
    const opcional = r.endsWith('?');
    const tipo = opcional ? r.slice(0, -1) : r;
    if (!(campo in obj)) erros.push(`${onde}.${campo}: campo ausente`);
    else if (v === null) {
      if (!opcional) erros.push(`${onde}.${campo}: veio null`);
    } else if (!confere(v, tipo)) erros.push(`${onde}.${campo}: esperava ${tipo}, veio ${JSON.stringify(v)}`);
  }
  return erros;
}

/** Mesmo que `problemas`, para cada item de uma lista. */
export function problemasLista(lista: any, regras: Record<string, Regra>, onde = 'lista'): string[] {
  if (!Array.isArray(lista)) return [`${onde}: esperava lista, veio ${JSON.stringify(lista)}`];
  return lista.flatMap((item, i) => problemas(item, regras, `${onde}[${i}]`));
}
