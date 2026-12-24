// Cliente HTTP com suporte a API real ASP.NET Core e fallback offline
import { dentroDoPrazo, dataLimite, strData, datasRecorrencia, LIMITE_DIAS_AGENDAMENTO, LIMITE_RESERVAS_FUTURAS_PADRAO } from '../utils/regrasAgendamento';
import {
  listarEquipamentos,
  adicionarEquipamento,
  atualizarEquipamentoLocal,
  removerEquipamento,
  listarEmailsHistoricoLocal,
  registrarEmailsHistoricoLocal,
  normalizarParEmails
} from '../utils/equipamentos';
import { USUARIOS_TESTE } from '../utils/usuariosTeste';

const API_BASE_URL = 'http://localhost:5000/api';

// Dados simulados sincronizados com o banco e seeds do EF Core
let laboratoriosMock = [
  { id: 1, nome: 'Laboratório 1', perfil: 'Fatec/ETEC', cor: null, compartilhadoEtec: true, capacidade: 30, ativo: true, emailNotificacao1: null, emailNotificacao2: null },
  { id: 2, nome: 'Laboratório 2', perfil: 'Fatec/ETEC', cor: null, compartilhadoEtec: true, capacidade: 30, ativo: true, emailNotificacao1: null, emailNotificacao2: null },
  { id: 9, nome: 'Laboratório 9', perfil: 'Fatec', cor: null, compartilhadoEtec: false, capacidade: 35, ativo: true, emailNotificacao1: null, emailNotificacao2: null },
  { id: 10, nome: 'Laboratório 10', perfil: 'Fatec', cor: null, compartilhadoEtec: false, capacidade: 35, ativo: true, emailNotificacao1: null, emailNotificacao2: null },
];

let slotsPadraoFatec = [
  // Manhã
  { id: 1, turno: 1, horaInicio: '07:30', horaFim: '09:10', descricao: 'Manhã - Período 1 (07:30 - 09:10)', exclusivoEtec: false },
  { id: 2, turno: 1, horaInicio: '09:20', horaFim: '11:00', descricao: 'Manhã - Período 2 (09:20 - 11:00)', exclusivoEtec: false },
  { id: 3, turno: 1, horaInicio: '11:10', horaFim: '12:50', descricao: 'Manhã - Período 3 (11:10 - 12:50)', exclusivoEtec: false },
  // Noite
  { id: 7, turno: 3, horaInicio: '18:40', horaFim: '19:30', descricao: 'Noite - Bloco 1 (18:40 - 19:30)', exclusivoEtec: false },
  { id: 8, turno: 3, horaInicio: '19:30', horaFim: '20:20', descricao: 'Noite - Bloco 2 (19:30 - 20:20)', exclusivoEtec: false },
  { id: 9, turno: 3, horaInicio: '20:20', horaFim: '21:10', descricao: 'Noite - Bloco 3 (20:20 - 21:10)', exclusivoEtec: false },
  { id: 10, turno: 3, horaInicio: '21:20', horaFim: '22:10', descricao: 'Noite - Bloco 4 (21:20 - 22:10)', exclusivoEtec: false },
  { id: 11, turno: 3, horaInicio: '22:10', horaFim: '23:00', descricao: 'Noite - Bloco 5 (22:10 - 23:00)', exclusivoEtec: false }
];

let slotsEtecCustom = [
  { id: 101, turno: 2, horaInicio: '13:15', horaFim: '14:05', descricao: 'ETEC Tarde - Bloco 1 (13:15 - 14:05)', exclusivoEtec: true },
  { id: 102, turno: 2, horaInicio: '14:05', horaFim: '14:55', descricao: 'ETEC Tarde - Bloco 2 (14:05 - 14:55)', exclusivoEtec: true },
  { id: 103, turno: 2, horaInicio: '15:10', horaFim: '16:00', descricao: 'ETEC Tarde - Bloco 3 (15:10 - 16:00)', exclusivoEtec: true }
];

// Data local (AAAA-MM-DD) com deslocamento de dias — reservas de demonstração
// usam data local do navegador (não UTC) para não deslocarem perto da meia-noite.
const dataDeslocada = (dias) => {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return strData(d);
};

let reservasMock = [
  {
    id: 'a1b2c3d4-0001-0000-0000-000000000001',
    laboratorioId: 1,
    laboratorioNome: 'Laboratório 1',
    usuarioId: '11111111-1111-1111-1111-111111111111',
    usuarioNome: 'Prof. Carlos Eduardo',
    usuarioEmail: 'carlos.eduardo@fatec.sp.gov.br',
    dataInicio: new Date().toISOString().split('T')[0] + 'T07:30:00',
    dataFim: new Date().toISOString().split('T')[0] + 'T08:20:00',
    finalidade: 'Estruturas de Dados',
    status: 1, // Confirmada
    justificativa: null,
    observacao: 'Projetor e compilador C# instalados',
    criadoEm: new Date().toISOString()
  },
  {
    id: 'a1b2c3d4-0002-0000-0000-000000000002',
    laboratorioId: 2,
    laboratorioNome: 'Laboratório 2',
    usuarioId: '22222222-2222-2222-2222-222222222222',
    usuarioNome: 'Profa. Juliana Santos',
    usuarioEmail: 'juliana.santos@fatec.sp.gov.br',
    dataInicio: new Date().toISOString().split('T')[0] + 'T19:30:00',
    dataFim: new Date().toISOString().split('T')[0] + 'T21:10:00',
    finalidade: 'Banco de Dados SQL Server',
    status: 1, // Confirmada
    justificativa: null,
    observacao: null,
    criadoEm: new Date().toISOString()
  },
  {
    id: 'a1b2c3d4-0003-0000-0000-000000000003',
    laboratorioId: 9,
    laboratorioNome: 'Laboratório 9',
    usuarioId: '11111111-1111-1111-1111-111111111111',
    usuarioNome: 'Prof. Carlos Eduardo',
    usuarioEmail: 'carlos.eduardo@fatec.sp.gov.br',
    dataInicio: new Date().toISOString().split('T')[0] + 'T20:20:00',
    dataFim: new Date().toISOString().split('T')[0] + 'T22:10:00',
    finalidade: 'Inteligência Artificial',
    status: 1,
    justificativa: null,
    observacao: null,
    criadoEm: new Date().toISOString()
  },
  // ---- Histórico (dias passados): aparecem no calendário só para consulta ----
  {
    id: 'a1b2c3d4-0004-0000-0000-000000000004',
    laboratorioId: 1,
    laboratorioNome: 'Laboratório 1',
    usuarioId: '11111111-1111-1111-1111-111111111111',
    usuarioNome: 'Prof. Carlos Eduardo',
    usuarioEmail: 'carlos.eduardo@fatec.sp.gov.br',
    dataInicio: dataDeslocada(-1) + 'T08:20:00',
    dataFim: dataDeslocada(-1) + 'T09:10:00',
    finalidade: 'Banco de Dados',
    status: 1,
    justificativa: null,
    observacao: 'Aula registrada — histórico para organização',
    criadoEm: new Date().toISOString()
  },
  {
    id: 'a1b2c3d4-0005-0000-0000-000000000005',
    laboratorioId: 9,
    laboratorioNome: 'Laboratório 9',
    usuarioId: '22222222-2222-2222-2222-222222222222',
    usuarioNome: 'Profa. Juliana Santos',
    usuarioEmail: 'juliana.santos@fatec.sp.gov.br',
    dataInicio: dataDeslocada(-3) + 'T19:30:00',
    dataFim: dataDeslocada(-3) + 'T20:20:00',
    finalidade: 'Redes de Computadores',
    status: 1,
    justificativa: null,
    observacao: null,
    criadoEm: new Date().toISOString()
  },
  {
    id: 'a1b2c3d4-0006-0000-0000-000000000006',
    laboratorioId: 2,
    laboratorioNome: 'Laboratório 2',
    usuarioId: '33333333-3333-3333-3333-333333333333',
    usuarioNome: 'Coord. Marcelo Oliveira',
    usuarioEmail: 'marcelo.oliveira@fatec.sp.gov.br',
    dataInicio: dataDeslocada(-6) + 'T18:40:00',
    dataFim: dataDeslocada(-6) + 'T19:30:00',
    finalidade: 'Reunião de Coordenação',
    status: 1,
    justificativa: null,
    observacao: null,
    criadoEm: new Date().toISOString()
  }
];

let usuariosMock = USUARIOS_TESTE.map(u => ({ ...u }));
let configuracaoAgendamentoMock = { limiteAgendamentosFuturos: LIMITE_RESERVAS_FUTURAS_PADRAO };
let solicitacoesPermissaoMock = [];

let auditoriasMock = [
  {
    id: 1,
    usuarioEmail: 'carlos.eduardo@fatec.sp.gov.br',
    acao: 'CRIACAO_RESERVA',
    entidadeAfetada: 'Reserva',
    registroId: 'a1b2c3d4-0001-0000-0000-000000000001',
    detalhes: 'Reserva pontual criada para Lab 1 (Estruturas de Dados).',
    ipOrigem: '189.19.45.12',
    dataHoraUtc: new Date(Date.now() - 3600000).toISOString()
  }
];

export const api = {
  // Falha de rede de verdade (offline, timeout, CORS). Diferente de uma resposta
  // HTTP de erro, que significa que a API está no ar mas recusou o pedido — nesse
  // caso devolvemos o erro em vez de cair no modo simulado e "inventar" dados.
  _ehFalhaDeRede(erro) {
    return erro?.name === 'TimeoutError' || erro?.name === 'AbortError' || erro?.message === 'Failed to fetch';
  },

  // ---------- Administração / permissões ----------
  async getUsuarios() {
    try {
      const res = await fetch(`${API_BASE_URL}/admin/usuarios`, { signal: AbortSignal.timeout(1500) });
      if (res.ok) return await res.json();
      throw new Error(`Falha ao carregar usuários (HTTP ${res.status}).`);
    } catch (erro) {
      if (!this._ehFalhaDeRede(erro)) throw erro;
    }
    return usuariosMock.map(u => ({ ...u }));
  },

  async alterarPerfilUsuario(usuarioId, perfil, solicitanteId) {
    try {
      const res = await fetch(`${API_BASE_URL}/admin/usuarios/${encodeURIComponent(usuarioId)}/perfil`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ solicitanteId, perfil: Number(perfil) }),
        signal: AbortSignal.timeout(2000)
      });
      if (res.ok) return await res.json();
      const erro = await res.json().catch(() => ({}));
      const e = new Error(erro.mensagem || 'Não foi possível alterar a permissão.');
      e.regra = true;
      throw e;
    } catch (erro) {
      if (erro.regra) throw erro;
      if (!this._ehFalhaDeRede(erro)) throw erro;
    }

    const solicitante = usuariosMock.find(u => u.id === solicitanteId);
    if (!solicitante || solicitante.perfil !== 2)
      throw new Error('Apenas administradores podem alterar permissões.');
    if (usuarioId === solicitanteId)
      throw new Error('Não é possível alterar a própria permissão.');
    const usuario = usuariosMock.find(u => u.id === usuarioId);
    if (!usuario) throw new Error('Usuário não encontrado.');
    usuario.perfil = Number(perfil);
    return { ...usuario };
  },

  async getConfiguracaoAgendamento() {
    try {
      const res = await fetch(`${API_BASE_URL}/admin/configuracoes/agendamento`, { signal: AbortSignal.timeout(1500) });
      if (res.ok) return await res.json();
      throw new Error(`Falha ao carregar configuração (HTTP ${res.status}).`);
    } catch (erro) {
      if (!this._ehFalhaDeRede(erro)) throw erro;
    }
    return { ...configuracaoAgendamentoMock };
  },

  async atualizarConfiguracaoAgendamento(limiteAgendamentosFuturos, solicitanteId) {
    const valor = Number(limiteAgendamentosFuturos);
    try {
      const res = await fetch(`${API_BASE_URL}/admin/configuracoes/agendamento`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ solicitanteId, limiteAgendamentosFuturos: valor }),
        signal: AbortSignal.timeout(2000)
      });
      if (res.ok) return await res.json();
      const erro = await res.json().catch(() => ({}));
      const e = new Error(erro.mensagem || 'Não foi possível salvar o limite.');
      e.regra = true;
      throw e;
    } catch (erro) {
      if (erro.regra) throw erro;
      if (!this._ehFalhaDeRede(erro)) throw erro;
    }

    const solicitante = usuariosMock.find(u => u.id === solicitanteId);
    if (!solicitante || solicitante.perfil !== 2)
      throw new Error('Apenas administradores podem alterar o limite.');
    if (!Number.isInteger(valor) || valor < 1 || valor > 999)
      throw new Error('O limite de agendamentos futuros deve estar entre 1 e 999.');
    configuracaoAgendamentoMock = { limiteAgendamentosFuturos: valor };
    return { ...configuracaoAgendamentoMock };
  },

  async getSolicitacoesPermissao(solicitanteId) {
    try {
      const res = await fetch(`${API_BASE_URL}/admin/solicitacoes-permissao?solicitanteId=${encodeURIComponent(solicitanteId)}`, {
        signal: AbortSignal.timeout(1500)
      });
      if (res.ok) return await res.json();
      const erro = await res.json().catch(() => ({}));
      const e = new Error(erro.mensagem || 'Não foi possível carregar as solicitações.');
      e.regra = true;
      throw e;
    } catch (erro) {
      if (erro.regra) throw erro;
      if (!this._ehFalhaDeRede(erro)) throw erro;
    }
    const solicitante = usuariosMock.find(u => u.id === solicitanteId);
    if (!solicitante || solicitante.perfil !== 2)
      throw new Error('Apenas administradores podem visualizar solicitações.');
    return solicitacoesPermissaoMock
      .map(s => {
        const u = usuariosMock.find(x => x.id === s.usuarioId);
        return { ...s, usuarioNome: u?.nome || '', usuarioEmail: u?.email || '' };
      })
      .sort((a, b) => (a.status === 1 ? 0 : 1) - (b.status === 1 ? 0 : 1) || new Date(b.criadaEm) - new Date(a.criadaEm));
  },

  async solicitarPermissao(dados) {
    try {
      const res = await fetch(`${API_BASE_URL}/admin/solicitacoes-permissao`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dados),
        signal: AbortSignal.timeout(2000)
      });
      if (res.ok) return await res.json();
      const erro = await res.json().catch(() => ({}));
      const e = new Error(erro.mensagem || 'Não foi possível enviar a solicitação.');
      e.regra = true;
      throw e;
    } catch (erro) {
      if (erro.regra) throw erro;
      if (!this._ehFalhaDeRede(erro)) throw erro;
    }
    const usuario = usuariosMock.find(u => u.id === dados.usuarioId);
    if (!usuario) throw new Error('Usuário não encontrado.');
    if (usuario.perfil === 2) throw new Error('Administradores não precisam solicitar permissão para agendar.');
    if (solicitacoesPermissaoMock.some(s => s.usuarioId === usuario.id && s.status === 1))
      throw new Error('Já existe uma solicitação de permissão pendente para este usuário.');
    const solicitacao = {
      id: crypto.randomUUID(),
      usuarioId: usuario.id,
      usuarioNome: usuario.nome,
      usuarioEmail: usuario.email,
      status: 1,
      criadaEm: new Date().toISOString(),
      processadaEm: null,
      utilizadaEm: null,
      justificativa: dados.justificativa || 'Solicitação para agendar além do limite futuro.'
    };
    solicitacoesPermissaoMock.push(solicitacao);
    return solicitacao;
  },

  async resolverSolicitacaoPermissao(id, dados) {
    try {
      const res = await fetch(`${API_BASE_URL}/admin/solicitacoes-permissao/${encodeURIComponent(id)}/resolver`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dados),
        signal: AbortSignal.timeout(2000)
      });
      if (res.ok) return await res.json();
      const erro = await res.json().catch(() => ({}));
      const e = new Error(erro.mensagem || 'Não foi possível resolver a solicitação.');
      e.regra = true;
      throw e;
    } catch (erro) {
      if (erro.regra) throw erro;
      if (!this._ehFalhaDeRede(erro)) throw erro;
    }
    const admin = usuariosMock.find(u => u.id === dados.administradorId);
    if (!admin || admin.perfil !== 2)
      throw new Error('Apenas administradores podem resolver solicitações.');
    const solicitacao = solicitacoesPermissaoMock.find(s => s.id === id);
    if (!solicitacao) throw new Error('Solicitação não encontrada.');
    if (solicitacao.status !== 1) throw new Error('Esta solicitação já foi processada.');
    solicitacao.status = dados.aprovar ? 2 : 3;
    solicitacao.processadaEm = new Date().toISOString();
    return solicitacao;
  },

  async getEmailsNotificacao() {
    try {
      const res = await fetch(`${API_BASE_URL}/admin/emails-notificacao`, { signal: AbortSignal.timeout(1500) });
      if (res.ok) {
        const lista = await res.json();
        if (Array.isArray(lista)) {
          registrarEmailsHistoricoLocal(...lista);
          return lista;
        }
      }
    } catch { /* API offline → usa histórico local */ }

    const vistos = new Set();
    const resultado = [];
    const incluir = (email) => {
      const limpo = String(email || '').trim().toLowerCase();
      if (limpo && !vistos.has(limpo)) {
        vistos.add(limpo);
        resultado.push(limpo);
      }
    };
    listarEmailsHistoricoLocal().forEach(incluir);
    laboratoriosMock.forEach(l => { incluir(l.emailNotificacao1); incluir(l.emailNotificacao2); });
    listarEquipamentos().forEach(e => { incluir(e.emailNotificacao1); incluir(e.emailNotificacao2); });
    return resultado;
  },

  // Lista todos os laboratórios
  async getLaboratorios() {
    try {
      const res = await fetch(`${API_BASE_URL}/laboratorios`, { signal: AbortSignal.timeout(1500) });
      if (res.ok) return await res.json();
      throw new Error(`Falha ao carregar os laboratórios (HTTP ${res.status}).`);
    } catch (erro) {
      if (!this._ehFalhaDeRede(erro)) throw erro;
    }
    return laboratoriosMock;
  },

  async criarLaboratorio(dados) {
    try {
      const res = await fetch(`${API_BASE_URL}/laboratorios`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados), signal: AbortSignal.timeout(1500) });
      if (res.ok) {
        const criado = await res.json();
        registrarEmailsHistoricoLocal(criado.emailNotificacao1, criado.emailNotificacao2);
        return criado;
      }
      const erro = await res.json().catch(() => ({}));
      throw new Error(erro.mensagem || 'Não foi possível cadastrar o laboratório.');
    } catch (erro) {
      if (erro.name !== 'TimeoutError' && erro.name !== 'AbortError' && erro.message !== 'Failed to fetch') throw erro;
    }
    const emails = normalizarParEmails(dados.emailNotificacao1, dados.emailNotificacao2);
    const perfil = dados.perfil || (dados.compartilhadoEtec ? 'Fatec/ETEC' : 'Fatec');
    const novo = {
      id: Math.max(0, ...laboratoriosMock.map(l => l.id)) + 1,
      nome: dados.nome.trim(),
      capacidade: Number(dados.capacidade),
      perfil,
      cor: dados.cor || null,
      compartilhadoEtec: perfil !== 'Fatec',
      ativo: true,
      emailNotificacao1: emails.emailNotificacao1,
      emailNotificacao2: emails.emailNotificacao2
    };
    laboratoriosMock.push(novo);
    registrarEmailsHistoricoLocal(emails.emailNotificacao1, emails.emailNotificacao2);
    return novo;
  },

  async atualizarLaboratorio(laboratorioId, dados) {
    try {
      const res = await fetch(`${API_BASE_URL}/laboratorios/${laboratorioId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dados),
        signal: AbortSignal.timeout(2000)
      });
      if (res.ok) {
        const atualizado = await res.json();
        registrarEmailsHistoricoLocal(atualizado.emailNotificacao1, atualizado.emailNotificacao2);
        return atualizado;
      }
      const erro = await res.json().catch(() => ({}));
      const e = new Error(erro.mensagem || 'Não foi possível atualizar a sala.');
      e.regra = true;
      throw e;
    } catch (erro) {
      if (erro.regra) throw erro;
      if (!this._ehFalhaDeRede(erro)) throw erro;
    }

    const solicitante = usuariosMock.find(u => u.id === dados.solicitanteId);
    if (!solicitante || solicitante.perfil !== 2)
      throw new Error('Apenas usuários com perfil de Coordenador/Administrador podem editar salas.');

    const lab = laboratoriosMock.find(l => l.id === laboratorioId);
    if (!lab) throw new Error(`Laboratório ${laboratorioId} não encontrado.`);

    const nome = String(dados.nome || '').trim();
    if (!nome) throw new Error('Informe o nome do laboratório.');
    if (laboratoriosMock.some(l => l.id !== laboratorioId && l.nome.toLowerCase() === nome.toLowerCase()))
      throw new Error(`Já existe outra sala cadastrada com o nome "${nome}".`);

    const emails = normalizarParEmails(dados.emailNotificacao1, dados.emailNotificacao2);
    const perfil = dados.perfil || (dados.compartilhadoEtec ? 'Fatec/ETEC' : 'Fatec');
    lab.nome = nome;
    lab.capacidade = Number(dados.capacidade);
    lab.perfil = perfil;
    lab.compartilhadoEtec = perfil !== 'Fatec';
    lab.cor = dados.cor || null;
    lab.emailNotificacao1 = emails.emailNotificacao1;
    lab.emailNotificacao2 = emails.emailNotificacao2;

    reservasMock.forEach(r => {
      if (r.laboratorioId === laboratorioId) r.laboratorioNome = lab.nome;
    });
    registrarEmailsHistoricoLocal(emails.emailNotificacao1, emails.emailNotificacao2);
    return { ...lab };
  },

  // Excluir sala (DELETE na API; restrito à Coordenação). Sem API, remove do mock.
  async excluirLaboratorio(laboratorioId, solicitanteId) {
    const qs = solicitanteId ? `?solicitanteId=${encodeURIComponent(solicitanteId)}` : '';

    let rede = false;
    try {
      const res = await fetch(`${API_BASE_URL}/laboratorios/${laboratorioId}${qs}`, {
        method: 'DELETE',
        signal: AbortSignal.timeout(2000)
      });
      rede = true;
      if (res.ok || res.status === 204) return;
      // A API recusou (sala com reservas ativas, perfil insuficiente, não encontrada)
      const erro = await res.json().catch(() => ({}));
      throw new Error(erro.mensagem || 'Não foi possível excluir a sala.');
    } catch (erro) {
      if (rede) throw erro;
      if (!this._ehFalhaDeRede(erro)) throw erro;
    }

    // Modo simulado (API indisponível): remove do mock
    const index = laboratoriosMock.findIndex(l => l.id === laboratorioId);
    if (index !== -1) laboratoriosMock.splice(index, 1);
  },
  // Consulta disponibilidade de horários
  async getDisponibilidade(laboratorioId, dataStr) {
    try {
      const res = await fetch(`${API_BASE_URL}/reservas/disponibilidade?laboratorioId=${laboratorioId}&data=${dataStr}`, {
        signal: AbortSignal.timeout(1500)
      });
      if (res.ok) return await res.json();
      // A API respondeu indicando que a sala não existe / pedido inválido — não
      // podemos cair no mock, senão a tela passa a mostrar uma grade de horários
      // de uma sala que não está cadastrada.
      const erro = await res.json().catch(() => ({}));
      throw new Error(erro.Mensagem || erro.mensagem || `Laboratório ${laboratorioId} não encontrado (HTTP ${res.status}).`);
    } catch (erro) {
      if (!this._ehFalhaDeRede(erro)) throw erro;
    }

    const lab = laboratoriosMock.find(l => l.id === laboratorioId);
    let slots = [...slotsPadraoFatec];
    if (lab?.compartilhadoEtec) {
      slots = [...slots, ...slotsEtecCustom];
    }

    const slotsComDisponibilidade = slots.map(s => {
      const horaInicioFull = `${dataStr}T${s.horaInicio}:00`;
      const horaFimFull = `${dataStr}T${s.horaFim}:00`;

      const reserva = reservasMock.find(r => 
        r.laboratorioId === laboratorioId &&
        r.status !== 3 && // Não cancelada
        r.dataInicio < horaFimFull &&
        r.dataFim > horaInicioFull
      );

      return {
        slotId: s.id,
        descricao: s.descricao,
        horaInicio: s.horaInicio,
        horaFim: s.horaFim,
        turno: s.turno,
        exclusivoEtec: s.exclusivoEtec,
        disponivel: !reserva,
        reservaId: reserva?.id || null,
        finalidadeOcupacao: reserva?.finalidade || null,
        professorOcupante: reserva?.usuarioNome || null,
        statusReserva: reserva?.status || null
      };
    });

    return {
      laboratorioId,
      laboratorioNome: lab?.nome || `Laboratório ${laboratorioId}`,
      compartilhadoEtec: lab?.compartilhadoEtec || false,
      data: dataStr,
      slots: slotsComDisponibilidade
    };
  },

  // ---------- Equipamentos (catálogo da reserva) ----------
  // Lista o catálogo: API quando online, localStorage no modo simulado.
  async getEquipamentos() {
    try {
      const res = await fetch(`${API_BASE_URL}/equipamentos`, { signal: AbortSignal.timeout(1500) });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          return data.map(e => ({
            id: e.id,
            nome: e.nome,
            detalhe: e.detalhe || '',
            exclusivo: Boolean(e.exclusivo),
            emailNotificacao1: e.emailNotificacao1 || '',
            emailNotificacao2: e.emailNotificacao2 || ''
          }));
        }
      }
    } catch { /* API offline → catálogo local */ }
    return listarEquipamentos();
  },

  // Cadastra item no catálogo — restrito à Coordenação (o backend valida o perfil).
  async criarEquipamento(dados) {
    try {
      const res = await fetch(`${API_BASE_URL}/equipamentos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dados),
        signal: AbortSignal.timeout(1500)
      });
      if (res.ok) {
        const criado = await res.json();
        registrarEmailsHistoricoLocal(criado.emailNotificacao1, criado.emailNotificacao2);
        return criado;
      }
      const erro = await res.json().catch(() => ({}));
      if (erro.mensagem) { const e = new Error(erro.mensagem); e.regra = true; throw e; }
      throw new Error(`Falha ao cadastrar equipamento (HTTP ${res.status}).`);
    } catch (e) {
      if (e.regra) throw e; // regra/permissão vinda da API → repassa ao usuário
      const semRede = e.name === 'TimeoutError' || e.name === 'AbortError' || e.message === 'Failed to fetch';
      if (!semRede) throw e;
    }

    // Modo simulado: mesma regra do backend — só a Coordenação cadastra
    const solicitante = usuariosMock.find(u => u.id === dados.solicitanteId);
    if (!solicitante || solicitante.perfil !== 2) {
      throw new Error('Apenas usuários com perfil de Coordenador/Administrador podem cadastrar equipamentos.');
    }
    const lista = adicionarEquipamento(dados);
    return lista[lista.length - 1];
  },

  // Atualiza item do catálogo — restrito à Coordenação.
  async atualizarEquipamento(id, dados) {
    try {
      const res = await fetch(`${API_BASE_URL}/equipamentos/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dados),
        signal: AbortSignal.timeout(2000)
      });
      if (res.ok) {
        const atualizado = await res.json();
        registrarEmailsHistoricoLocal(atualizado.emailNotificacao1, atualizado.emailNotificacao2);
        return atualizado;
      }
      const erro = await res.json().catch(() => ({}));
      if (erro.mensagem) { const e = new Error(erro.mensagem); e.regra = true; throw e; }
      throw new Error(`Falha ao atualizar equipamento (HTTP ${res.status}).`);
    } catch (e) {
      if (e.regra) throw e;
      if (!this._ehFalhaDeRede(e)) throw e;
    }

    const solicitante = usuariosMock.find(u => u.id === dados.solicitanteId);
    if (!solicitante || solicitante.perfil !== 2) {
      throw new Error('Apenas usuários com perfil de Coordenador/Administrador podem editar equipamentos.');
    }
    return atualizarEquipamentoLocal(id, dados);
  },

  // Remove item do catálogo — restrito à Coordenação.
  async excluirEquipamento(id, solicitanteId) {
    try {
      const res = await fetch(`${API_BASE_URL}/equipamentos/${encodeURIComponent(id)}?solicitanteId=${solicitanteId}`, {
        method: 'DELETE',
        signal: AbortSignal.timeout(1500)
      });
      if (res.ok) return true;
      const erro = await res.json().catch(() => ({}));
      if (erro.mensagem) { const e = new Error(erro.mensagem); e.regra = true; throw e; }
      throw new Error(`Falha ao remover equipamento (HTTP ${res.status}).`);
    } catch (e) {
      if (e.regra) throw e;
      const semRede = e.name === 'TimeoutError' || e.name === 'AbortError' || e.message === 'Failed to fetch';
      if (!semRede) throw e;
    }

    // Modo simulado: mesma regra do backend — só a Coordenação remove
    const solicitante = usuariosMock.find(u => u.id === solicitanteId);
    if (!solicitante || solicitante.perfil !== 2) {
      throw new Error('Apenas usuários com perfil de Coordenador/Administrador podem remover equipamentos.');
    }
    removerEquipamento(id);
    return true;
  },

  // Cria uma nova reserva com validação de concorrência, janela de 14 dias e limite de 2 semanas na recorrência
  async criarReserva(dados) {
    // Regra institucional: professor tem janela de 15 dias, repetição apenas no mesmo
    // dia da semana seguinte e limite de reservas futuras. Admin mantém as regras antigas.
    const solicitante = { perfil: dados.usuarioPerfil };
    const admin = Number(dados.usuarioPerfil) === 2;
    const totalSemanas = dados.recorrente ? Number(dados.quantidadeSemanas) || 1 : 1;

    if (dados.recorrente && totalSemanas > 2) {
      throw new Error('Regra Institucional Fatec: o agendamento recorrente é limitado a 2 semanas.');
    }
    if (dados.recorrente && !admin && totalSemanas > 1) {
      throw new Error('Professores podem repetir o agendamento apenas no mesmo dia da semana seguinte.');
    }

    const origem = new Date(dados.dataInicio);
    const datasCriadas = dados.recorrente
      ? datasRecorrencia(strData(origem), totalSemanas, admin)
      : [strData(origem)];
    const ultimaData = datasCriadas[datasCriadas.length - 1] || strData(origem);

    if (!dentroDoPrazo(ultimaData, solicitante)) {
      throw new Error(`Regra Institucional Fatec: professores só podem agendar com até ${LIMITE_DIAS_AGENDAMENTO} dias de antecedência (até ${dataLimite(solicitante).toLocaleDateString('pt-BR')}).`);
    }

    try {
      const res = await fetch(`${API_BASE_URL}/reservas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dados),
        signal: AbortSignal.timeout(1500)
      });
      if (res.ok) return await res.json();
      const erro = await res.json().catch(() => ({}));
      // Erro de regra/conflito vindo da API é repassado ao usuário (não cai no modo simulado)
      throw new Error(erro.mensagem || erro.Mensagem || `Falha ao criar a reserva (HTTP ${res.status}).`);
    } catch (e) {
      const semRede = e.name === 'TimeoutError' || e.name === 'AbortError' || e.message === 'Failed to fetch';
      if (!semRede) throw e;
    }

    // Fallback Simulado — mesma regra do backend
    const grupoId = dados.recorrente ? crypto.randomUUID() : null;
    const duracao = new Date(dados.dataFim) - origem;
    const catalogoEq = listarEquipamentos();
    const pedidos = Array.isArray(dados.equipamentos) ? dados.equipamentos : [];
    const exclusivos = pedidos
      .map(id => catalogoEq.find(e => e.id === id))
      .filter(e => e && e.exclusivo);

    const candidatas = [];
    for (const dataStr of datasCriadas) {
      const hh = String(origem.getHours()).padStart(2, '0');
      const mm = String(origem.getMinutes()).padStart(2, '0');
      const ss = String(origem.getSeconds()).padStart(2, '0');
      const dInicio = new Date(`${dataStr}T${hh}:${mm}:${ss}`);
      const dFim = new Date(dInicio.getTime() + duracao);

      // Conflito em qualquer dia (inclusive recorrência) recusa toda a operação.
      const conflito = reservasMock.some(r =>
        r.laboratorioId === dados.laboratorioId &&
        r.status !== 3 &&
        new Date(r.dataInicio) < dFim &&
        new Date(r.dataFim) > dInicio
      );
      if (conflito) {
        throw new Error(`Conflito de horário no dia ${dInicio.toLocaleDateString('pt-BR')}: Horário já ocupado.`);
      }

      // Equipamento exclusivo (ex: carrinho de notebooks) já reservado no intervalo → recusa
      for (const eq of exclusivos) {
        const ocupado = reservasMock.some(r =>
          r.status !== 3 &&
          Array.isArray(r.equipamentos) &&
          r.equipamentos.includes(eq.id) &&
          new Date(r.dataInicio) < dFim &&
          new Date(r.dataFim) > dInicio
        );
        if (ocupado) {
          throw new Error(`Equipamento exclusivo já reservado neste horário (${dInicio.toLocaleDateString('pt-BR')}): ${eq.nome}. Escolha outro horário.`);
        }
      }

      candidatas.push({
        id: crypto.randomUUID(),
        laboratorioId: dados.laboratorioId,
        laboratorioNome: laboratoriosMock.find(l => l.id === dados.laboratorioId)?.nome,
        usuarioId: dados.usuarioId,
        usuarioNome: dados.usuarioNome || 'Prof. Carlos Eduardo',
        usuarioEmail: dados.usuarioEmail || 'carlos.eduardo@fatec.sp.gov.br',
        dataInicio: dInicio.toISOString(),
        dataFim: dFim.toISOString(),
        finalidade: dados.finalidade,
        status: 1,
        recorrenciaGrupoId: grupoId,
        justificativa: null,
        observacao: dados.observacao || null,
        equipamentos: pedidos,
        criadoEm: new Date().toISOString()
      });
    }

    if (!admin) {
      const limite = configuracaoAgendamentoMock.limiteAgendamentosFuturos;
      const agora = new Date();
      const futuras = reservasMock.filter(r =>
        r.usuarioId === dados.usuarioId &&
        r.status !== 3 &&
        new Date(r.dataFim) >= agora
      ).length;
      const totalDepois = futuras + candidatas.length;
      if (totalDepois > limite) {
        const extras = totalDepois - limite;
        const permissoes = solicitacoesPermissaoMock
          .filter(s => s.usuarioId === dados.usuarioId && s.status === 2 && !s.utilizadaEm)
          .sort((a, b) => new Date(a.processadaEm || a.criadaEm) - new Date(b.processadaEm || b.criadaEm));
        if (permissoes.length < extras) {
          throw new Error(`Limite de ${limite} reservas futuras atingido. Solicite permissão ao administrador para agendar além do limite.`);
        }
        permissoes.slice(0, extras).forEach(p => { p.utilizadaEm = new Date().toISOString(); });
      }
    }

    candidatas.forEach(nova => reservasMock.push(nova));

    // Registra auditoria LGPD
    auditoriasMock.unshift({
      id: Date.now(),
      usuarioEmail: dados.usuarioEmail || 'usuario@fatec.sp.gov.br',
      acao: 'CRIACAO_RESERVA',
      entidadeAfetada: 'Reserva',
      registroId: candidatas[0].id,
      detalhes: `Reserva criada para Lab ${dados.laboratorioId} (${dados.finalidade}) - ${candidatas.length} instância(s).`,
      ipOrigem: '127.0.0.1 (Frontend)',
      dataHoraUtc: new Date().toISOString()
    });

    return candidatas;
  },

  // Cancelar reserva (DELETE na API; sem API, altera o mock)
  async cancelarReserva(reservaId, solicitante) {
    const params = new URLSearchParams();
    if (solicitante?.id) params.set('solicitanteId', solicitante.id);
    if (solicitante?.justificativa) params.set('justificativa', solicitante.justificativa);
    const qs = params.toString();

    let rede = false;
    try {
      const res = await fetch(`${API_BASE_URL}/reservas/${reservaId}${qs ? `?${qs}` : ''}`, {
        method: 'DELETE',
        signal: AbortSignal.timeout(2000)
      });
      rede = true;
      if (res.ok || res.status === 204) return;
      const erro = await res.json().catch(() => ({}));
      throw new Error(erro.mensagem || erro.Mensagem || 'Não foi possível cancelar a reserva.');
    } catch (erro) {
      if (rede) throw erro;
      if (erro.name !== 'TimeoutError' && erro.name !== 'AbortError' && erro.message !== 'Failed to fetch') throw erro;
    }

    // Modo simulado (API indisponível): altera no mock
    const index = reservasMock.findIndex(r => r.id === reservaId);
    if (index !== -1) {
      reservasMock[index].status = 3; // Cancelada
      auditoriasMock.unshift({
        id: Date.now(),
        usuarioEmail: solicitante?.email,
        acao: 'CANCELAMENTO_RESERVA',
        entidadeAfetada: 'Reserva',
        registroId: reservaId,
        detalhes: `Cancelamento efetuado por ${solicitante?.nome} (${solicitante?.perfil === 2 ? 'Coordenador' : 'Professor'}).`,
        ipOrigem: '127.0.0.1',
        dataHoraUtc: new Date().toISOString()
      });
    }
  },

  // Lista auditorias LGPD (API real; fallback para o mock offline)
  async getAuditoriasLgpd() {
    try {
      const res = await fetch(`${API_BASE_URL}/auditorias`, { signal: AbortSignal.timeout(1500) });
      if (res.ok) return await res.json();
    } catch {}
    return auditoriasMock;
  },

  // Lista todas as reservas (API real; fallback para o mock offline)
  async getReservas() {
    try {
      const res = await fetch(`${API_BASE_URL}/reservas`, { signal: AbortSignal.timeout(1500) });
      if (res.ok) return await res.json();
    } catch {}
    return reservasMock;
  }
};
