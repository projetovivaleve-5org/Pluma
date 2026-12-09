/**
 * Contrato front x back: usa as MESMAS funções que as telas usam (api.*) contra o back-end real
 * e confere rotas, formatos e regras. Cada execução cria um usuário novo (contrato+<hora>@pluma.dev)
 * e apaga o diário e as conversas que criou. Humor, respiração e o próprio usuário ficam: a API
 * não tem rota para apagá-los (o histórico não pode ser apagado).
 */
import { ACTIVITIES, MOODS } from '@/models';
import { BASE_URL, MODO_API, api, emocao, sessao } from '@/infrastructure';
import { problemas, problemasLista } from './formato';

const USUARIO = { id: 'number', email: 'string', name: 'string', pictureUrl: 'string?' } as const;
const HUMOR = {
  id: 'number', mood: MOODS, note: 'string?', activities: 'array', imageUrl: 'string?',
  logDate: 'data', createdAt: 'iso',
} as const;
const DIARIO = { id: 'number', title: 'string', text: 'string', emotion: 'string?', createdAt: 'iso', updatedAt: 'iso' } as const;
const RESPIRACAO = { id: 'number', technique: 'string', cycles: 'number', durationSeconds: 'number', sessionDate: 'data', createdAt: 'iso' } as const;
const DISTRIBUICAO_ITEM = { mood: MOODS, count: 'number', percentage: 'number' } as const;
const STATUS_IA = ['SUCCESS', 'FALLBACK', 'CRISIS'] as const;
const RESPOSTA_IA = {
  conversationId: 'number?', status: STATUS_IA, reply: 'string', crisisDetected: 'boolean',
  helpResources: 'array', createdAt: 'iso',
} as const;
const CONVERSA = { id: 'number', useCase: 'string', title: 'string', createdAt: 'iso', lastMessageAt: 'iso' } as const;
const MENSAGEM = { id: 'number', role: ['USER', 'ASSISTANT', 'SYSTEM'], content: 'string', createdAt: 'iso' } as const;

const email = `contrato+${Date.now()}@pluma.dev`;
const senha = 'Contrato123';

/** Executa e devolve o erro (ou falha se não deu erro). */
async function erroDe(p: Promise<unknown>): Promise<any> {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error('esperava erro, mas a chamada deu certo');
}

describe(`contrato com ${process.env.CONTRATO_API_URL}`, () => {
  it('o app está usando a API real (não o mock)', () => {
    expect(MODO_API).toBe('http');
    expect(BASE_URL).toBe(process.env.CONTRATO_API_URL!.trim().replace(/\/$/, ''));
  });

  describe('CORS: o navegador consegue chamar a API a partir do site', () => {
    const origem = process.env.CONTRATO_ORIGEM ?? 'https://projetopluma.vercel.app';
    it(`aceita a origem ${origem}`, async () => {
      const r = await fetch(BASE_URL + '/v1/auth/login', {
        method: 'OPTIONS',
        headers: {
          Origin: origem,
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'content-type,authorization',
        },
      });
      expect(r.status).toBeLessThan(300);
      expect(r.headers.get('access-control-allow-origin')).toBe(origem);
    });
  });

  describe('login e cadastro', () => {
    it('cadastro devolve o usuário e já deixa logado', async () => {
      const u = await api.auth.register(email, senha, 'Contrato');
      expect(problemas(u, USUARIO)).toEqual([]);
      expect(u.email).toBe(email);
      expect(await sessao.token()).toEqual(expect.any(String));
      expect(await api.auth.logado()).toBe(true);
    });

    it('cadastro repetido dá 409', async () => {
      const e = await erroDe(api.auth.register(email, senha));
      expect(e.status).toBe(409);
      expect(e.message).toEqual(expect.any(String));
    });

    it('senha errada dá 401 com mensagem e não derruba nada', async () => {
      const e = await erroDe(api.auth.login(email, 'senha-errada-123'));
      expect(e.status).toBe(401);
      expect(e.message).not.toMatch(/^Erro HTTP/); // o back manda { message }
    });

    it('login certo funciona e /v1/users/me devolve o mesmo usuário', async () => {
      const u = await api.auth.login(email, senha);
      const eu = await api.usuarios.eu();
      expect(problemas(eu, USUARIO)).toEqual([]);
      expect(eu.id).toBe(u.id);
    });
  });

  describe('humor (/v1/mood-logs, multipart)', () => {
    let id: number;

    it('registra humor com nota e atividades', async () => {
      const r = await api.humor.criar('BEM', 'teste de contrato', ['WORK', 'STUDY']);
      expect(problemas(r, HUMOR)).toEqual([]);
      expect(r.note).toBe('teste de contrato');
      expect([...r.activities].sort()).toEqual(['STUDY', 'WORK']);
      r.activities.forEach((a) => expect(ACTIVITIES).toContain(a));
      id = r.id;
    });

    it('registra humor sem nota e sem atividades', async () => {
      const r = await api.humor.criar('ANSIOSO');
      expect(problemas(r, HUMOR)).toEqual([]);
      expect(r.activities).toEqual([]);
    });

    it('lista de hoje, lista paginada e lista completa', async () => {
      const hoje = await api.humor.hoje();
      expect(problemasLista(hoje, HUMOR, 'hoje')).toEqual([]);

      const pagina = await api.humor.listar({ page: 0, size: 5 });
      expect(problemas(pagina, {
        content: 'array', totalPages: 'number', totalElements: 'number', number: 'number',
        size: 'number', first: 'boolean', last: 'boolean', empty: 'boolean',
      })).toEqual([]);
      expect(pagina.content.map((h) => h.id)).toContain(id);

      const todos = await api.humor.todos();
      expect(problemasLista(todos, HUMOR, 'todos')).toEqual([]);
    });

    it('lista completa com from: só a partir da data (aba Histórico, 3 meses)', async () => {
      const dia = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
      const desdeOntem = await api.humor.todos(dia(-1));
      expect(problemasLista(desdeOntem, HUMOR, 'desde ontem')).toEqual([]);
      expect(desdeOntem.map((h) => h.id)).toContain(id);
      expect(await api.humor.todos(dia(+2))).toEqual([]);
    });

    it('não há rota para apagar registro de humor (405)', async () => {
      const r = await fetch(`${BASE_URL}/v1/mood-logs/${id}`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer ' + (await sessao.token()) },
      });
      expect(r.status).toBe(405);
      expect((await api.humor.todos()).map((h) => h.id)).toContain(id);
    });

    it('editar sem mandar atividades mantém as atuais', async () => {
      const r = await api.humor.atualizar(id, 'OTIMO', 'editado');
      expect(r.mood).toBe('OTIMO');
      expect(r.note).toBe('editado');
      expect([...r.activities].sort()).toEqual(['STUDY', 'WORK']);
    });

    it('a emoção da tela vira o enum do back e volta', () => {
      expect(emocao.paraApi('mais-ou-menos')).toBe('MAIS_OU_MENOS');
      MOODS.forEach((m) => expect(emocao.paraApi(emocao.daApi(m))).toBe(m));
    });
  });

  describe('diário (/v1/diary)', () => {
    let id: number;

    it('cria, busca por id e por texto', async () => {
      const r = await api.diario.criar({ title: 'Contrato', text: 'palavra-unica-xyz', emotion: 'MAL' });
      expect(problemas(r, DIARIO)).toEqual([]);
      expect(r.emotion).toBe('MAL');
      id = r.id;

      expect((await api.diario.buscar(id)).text).toBe('palavra-unica-xyz');
      const achados = await api.diario.listar('palavra-unica-xyz');
      expect(problemasLista(achados, DIARIO)).toEqual([]);
      expect(achados.map((e) => e.id)).toEqual([id]);
    });

    it('cria sem emoção (emotion null)', async () => {
      const r = await api.diario.criar({ title: 'Sem emoção', text: 'x' });
      expect(r.emotion).toBeNull();
      await api.diario.apagar(r.id);
    });

    it('edita e apaga; depois de apagar dá 404', async () => {
      const r = await api.diario.atualizar(id, { title: 'Editado', text: 'novo', emotion: 'BEM' });
      expect(r.title).toBe('Editado');
      expect(r.emotion).toBe('BEM');
      await api.diario.apagar(id);
      expect((await erroDe(api.diario.buscar(id))).status).toBe(404);
    });

    it('título vazio é barrado antes de chamar a API', () => {
      expect(() => api.diario.criar({ title: '', text: 'x' })).toThrow('title é obrigatório');
    });
  });

  describe('respiração (/v1/breathing)', () => {
    it('registra sessão, lista e soma nas estatísticas', async () => {
      const r = await api.respiracao.registrar({ technique: '4-7-8', cycles: 4, durationSeconds: 76 });
      expect(problemas(r, RESPIRACAO)).toEqual([]);
      expect(problemasLista(await api.respiracao.sessoes(), RESPIRACAO)).toEqual([]);

      const st = await api.respiracao.stats();
      expect(problemas(st, { todaySessions: 'number', totalSessions: 'number', totalMinutes: 'number' })).toEqual([]);
      expect(st.totalSessions).toBeGreaterThanOrEqual(1);
    });

    it('não há rota para apagar as sessões (405)', async () => {
      const antes = (await api.respiracao.stats()).totalSessions;
      const r = await fetch(`${BASE_URL}/v1/breathing/sessions`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer ' + (await sessao.token()) },
      });
      expect(r.status).toBe(405);
      expect((await api.respiracao.stats()).totalSessions).toBe(antes);
    });
  });

  describe('histórico e estatísticas', () => {
    it('/api/history/summary', async () => {
      const r = await api.historico.resumo();
      expect(problemas(r, { totalRecords: 'number', currentStreak: 'number', bestStreak: 'number', breathingSessions: 'number' })).toEqual([]);
      expect(r.totalRecords).toBeGreaterThanOrEqual(1);
      expect(r.breathingSessions).toBeGreaterThanOrEqual(1);
    });

    it('/api/history/summary com from: total só a partir da data, sequências iguais', async () => {
      const tudo = await api.historico.resumo();
      const futuro = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10);
      const r = await api.historico.resumo(futuro);
      expect(r.totalRecords).toBe(0);
      expect(r.currentStreak).toBe(tudo.currentStreak);
      expect(r.bestStreak).toBe(tudo.bestStreak);
    });

    it('/api/history/evolution traz um ponto por dia', async () => {
      const r = await api.historico.evolucao(7);
      expect(r).toHaveLength(7);
      expect(problemasLista(r, { date: 'data', averageScore: 'number?', count: 'number' })).toEqual([]);
    });

    it('/api/history/distribution', async () => {
      const r = await api.historico.distribuicao(30);
      expect(problemas(r, { items: 'array', total: 'number', predominantPercentage: 'number' })).toEqual([]);
      expect(problemasLista(r.items, DISTRIBUICAO_ITEM, 'items')).toEqual([]);
      expect(r.predominant === null || MOODS.includes(r.predominant)).toBe(true);
    });

    it('/v1/stats', async () => {
      const r = await api.estatisticas.resumo(7);
      expect(problemas(r, {
        days: 'number', startDate: 'data', endDate: 'data', totalEntries: 'number',
        currentStreak: 'number', longestStreak: 'number', evolution: 'array', distribution: 'array',
      })).toEqual([]);
      expect(problemasLista(r.distribution, DISTRIBUICAO_ITEM, 'distribution')).toEqual([]);
    });
  });

  describe('chat com IA (/v1/ai)', () => {
    let conversa: number;

    it('primeira mensagem abre conversa e o app guarda o id', async () => {
      await api.ia.encerrar();
      const r = await api.ia.conversar('Oi, isto é um teste automático de contrato.');
      expect(problemas(r, RESPOSTA_IA)).toEqual([]);
      expect(r.conversationId).toEqual(expect.any(Number));
      conversa = r.conversationId!;
      expect(await api.ia.ativa()).toBe(conversa);
    });

    it('segunda mensagem continua a mesma conversa', async () => {
      const r = await api.ia.conversar('Segunda mensagem do teste.');
      expect(r.conversationId).toBe(conversa);
    });

    it('histórico da conversa ativa traz as mensagens do usuário e da IA', async () => {
      const msgs = await api.ia.historico();
      expect(problemasLista(msgs, MENSAGEM, 'mensagens')).toEqual([]);
      expect(msgs.filter((m) => m.role === 'USER')).toHaveLength(2);
      expect(msgs.filter((m) => m.role === 'ASSISTANT')).toHaveLength(2);
    });

    it('a conversa aparece em "Sessões anteriores" (api.ia.sessoes)', async () => {
      const todas = await api.ia.conversas();
      expect(problemasLista(todas, CONVERSA, 'conversas')).toEqual([]);
      expect(todas.map((c) => c.id)).toContain(conversa);

      const sessoes = await api.ia.sessoes();
      expect(sessoes.map((c) => c.id)).toContain(conversa);
    });

    it('insight de humor e reflexão de um registro', async () => {
      expect(problemas(await api.ia.insightHumor(7), RESPOSTA_IA, 'insight')).toEqual([]);
      const h = await api.humor.criar('MAL', 'para reflexão');
      expect(problemas(await api.ia.reflexaoRegistro(h.id), RESPOSTA_IA, 'reflexão')).toEqual([]);
    });

    it('conversa apagada some e o app se recupera (404 limpa a sessão ativa)', async () => {
      await api.ia.apagarConversa(conversa);
      expect(await api.ia.historico()).toEqual([]);
      expect(await api.ia.ativa()).toBeNull();
    });
  });

  describe('sessão', () => {
    it('token inválido dá 401, o app limpa a sessão e marca semLogin', async () => {
      await sessao.salvar({
        token: 'token-invalido',
        tokenType: 'Bearer',
        expiresAt: new Date(Date.now() + 3600e3).toISOString(),
        user: { id: 0, email: 'x@x', name: 'x', pictureUrl: null },
      });
      const e = await erroDe(api.usuarios.eu());
      expect(e.status).toBe(401);
      expect(e.semLogin).toBe(true);
      expect(await sessao.token()).toBeNull();
    });
  });

  afterAll(async () => {
    // Limpa o que dá para apagar (diário e conversas). Humor, respiração e o usuário ficam.
    try {
      await api.auth.login(email, senha);
      const [diario, conversas] = await Promise.all([api.diario.listar(), api.ia.conversas()]);
      await Promise.all([
        ...diario.map((d) => api.diario.apagar(d.id)),
        ...conversas.map((c) => api.ia.apagarConversa(c.id)),
      ]);
    } catch {
      // limpeza é melhor esforço
    }
  });
});
