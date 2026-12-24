import React, { useState, useMemo, useEffect } from 'react';
import { ShieldAlert, Filter, Package, Plus, Trash2, Users, Settings, Check, X, KeyRound, Pencil, Building2, Mail } from 'lucide-react';
import { api } from '../services/api';
import { contarReservasFuturas, LIMITE_RESERVAS_FUTURAS_PADRAO } from '../utils/regrasAgendamento';
import { estiloLab } from './labCores';

// Rótulos dos status (sem opção de conflito)
const STATUS_RESERVA = [
  { valor: '', rotulo: 'Todos os status' },
  { valor: '1', rotulo: 'Confirmada' },
  { valor: '3', rotulo: 'Cancelada' }
];

const statusNormalizado = (status) => (Number(status) === 3 ? 3 : 1);

const estiloStatus = (status) => ({
  padding: '2px 8px',
  borderRadius: '12px',
  fontWeight: 700,
  fontSize: '0.72rem',
  background: status === 3 ? 'var(--bg-subtle)' : 'var(--bg-available)',
  color: status === 3 ? 'var(--text-muted)' : 'var(--color-available)'
});

const rotuloStatus = (status) => (status === 3 ? 'Cancelada' : 'Confirmada');

const rotuloSolicitacao = (status) =>
  status === 1 ? 'Pendente' : status === 2 ? 'Aprovada' : 'Recusada';

const dataLocal = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const estiloCampo = {
  padding: '8px 10px',
  border: '1px solid var(--border-light)',
  borderRadius: 'var(--radius-md)',
  fontSize: '0.8rem',
  fontWeight: 600,
  color: 'var(--text-primary)',
  background: 'var(--bg-surface)'
};

export function PainelCoordenador({
  reservas,
  laboratorios = [],
  usuario,
  limiteAgendamentos = LIMITE_RESERVAS_FUTURAS_PADRAO,
  emailsSugeridos = [],
  onEmailsAtualizados,
  onAdicionarSala,
  onEditarSala,
  onExcluirSala,
  onLimiteAtualizado,
  onUsuariosAtualizados,
  onCancelarReserva
}) {
  // Filtros do "Mapa Geral"
  const [filtroStatus, setFiltroStatus] = useState('');
  const [dataDe, setDataDe] = useState('');
  const [dataAte, setDataAte] = useState('');
  const [ocultarCanceladas, setOcultarCanceladas] = useState(false);

  // Catálogo de equipamentos
  const [catalogo, setCatalogo] = useState([]);
  const [novoNome, setNovoNome] = useState('');
  const [novoDetalhe, setNovoDetalhe] = useState('');
  const [novoExclusivo, setNovoExclusivo] = useState(false);
  const [novoEmail1, setNovoEmail1] = useState('');
  const [novoEmail2, setNovoEmail2] = useState('');
  const [editEquipId, setEditEquipId] = useState(null);
  const [editEquipNome, setEditEquipNome] = useState('');
  const [editEquipDetalhe, setEditEquipDetalhe] = useState('');
  const [editEquipExclusivo, setEditEquipExclusivo] = useState(false);
  const [editEquipEmail1, setEditEquipEmail1] = useState('');
  const [editEquipEmail2, setEditEquipEmail2] = useState('');
  const [salvandoEquip, setSalvandoEquip] = useState(false);
  const [erroCatalogo, setErroCatalogo] = useState('');
  const [catCarregando, setCatCarregando] = useState(true);

  // Permissões de usuários
  const [usuarios, setUsuarios] = useState([]);
  const [perfisEditados, setPerfisEditados] = useState({});
  const [usuariosCarregando, setUsuariosCarregando] = useState(true);
  const [erroUsuarios, setErroUsuarios] = useState('');
  const [salvandoPerfilId, setSalvandoPerfilId] = useState(null);

  // Limite configurável de reservas futuras
  const [limiteInput, setLimiteInput] = useState(String(limiteAgendamentos));
  const [erroLimite, setErroLimite] = useState('');
  const [salvandoLimite, setSalvandoLimite] = useState(false);

  // Solicitações de permissão
  const [solicitacoes, setSolicitacoes] = useState([]);
  const [erroSolicitacoes, setErroSolicitacoes] = useState('');

  useEffect(() => {
    setLimiteInput(String(limiteAgendamentos));
  }, [limiteAgendamentos]);

  useEffect(() => {
    let ativo = true;
    api.getEquipamentos()
      .then(lista => {
        if (!ativo) return;
        setCatalogo(Array.isArray(lista) ? lista : []);
        setCatCarregando(false);
      })
      .catch(() => { if (ativo) setCatCarregando(false); });
    return () => { ativo = false; };
  }, []);

  const aplicarUsuarios = (lista) => {
    const segura = Array.isArray(lista) ? lista : [];
    setUsuarios(segura);
    setPerfisEditados(Object.fromEntries(segura.map(u => [u.id, String(u.perfil)])));
    if (onUsuariosAtualizados) onUsuariosAtualizados(segura);
  };

  useEffect(() => {
    let ativo = true;
    Promise.all([
      api.getUsuarios(),
      api.getSolicitacoesPermissao(usuario?.id)
    ])
      .then(([listaUsuarios, listaSolicitacoes]) => {
        if (!ativo) return;
        setUsuarios(Array.isArray(listaUsuarios) ? listaUsuarios : []);
        setPerfisEditados(Object.fromEntries((listaUsuarios || []).map(u => [u.id, String(u.perfil)])));
        setSolicitacoes(Array.isArray(listaSolicitacoes) ? listaSolicitacoes : []);
        setUsuariosCarregando(false);
      })
      .catch((err) => {
        if (!ativo) return;
        setErroUsuarios(err.message || 'Não foi possível carregar os usuários.');
        setErroSolicitacoes(err.message || 'Não foi possível carregar as solicitações.');
        setUsuariosCarregando(false);
      });
    return () => { ativo = false; };
  }, [usuario?.id]);

  const recarregarCatalogo = async () => {
    const lista = await api.getEquipamentos();
    setCatalogo(Array.isArray(lista) ? lista : []);
  };

  const adicionarItem = async () => {
    setErroCatalogo('');
    const nome = novoNome.trim();
    if (!nome) { setErroCatalogo('Informe o nome do equipamento.'); return; }
    try {
      await api.criarEquipamento({
        solicitanteId: usuario?.id,
        nome,
        detalhe: novoDetalhe.trim() || undefined,
        exclusivo: novoExclusivo,
        emailNotificacao1: novoEmail1.trim() || null,
        emailNotificacao2: novoEmail2.trim() || null
      });
      await recarregarCatalogo();
      if (onEmailsAtualizados) onEmailsAtualizados();
      setNovoNome('');
      setNovoDetalhe('');
      setNovoExclusivo(false);
      setNovoEmail1('');
      setNovoEmail2('');
    } catch (err) {
      setErroCatalogo(err.message || 'Não foi possível cadastrar o equipamento.');
    }
  };

  const iniciarEdicaoItem = (item) => {
    setErroCatalogo('');
    setEditEquipId(item.id);
    setEditEquipNome(item.nome || '');
    setEditEquipDetalhe(item.detalhe || '');
    setEditEquipExclusivo(Boolean(item.exclusivo));
    setEditEquipEmail1(item.emailNotificacao1 || '');
    setEditEquipEmail2(item.emailNotificacao2 || '');
  };

  const cancelarEdicaoItem = () => {
    setEditEquipId(null);
    setErroCatalogo('');
  };

  const salvarEdicaoItem = async () => {
    if (!editEquipId) return;
    setErroCatalogo('');
    const nome = editEquipNome.trim();
    if (!nome) { setErroCatalogo('Informe o nome do equipamento.'); return; }
    setSalvandoEquip(true);
    try {
      await api.atualizarEquipamento(editEquipId, {
        solicitanteId: usuario?.id,
        nome,
        detalhe: editEquipDetalhe.trim() || null,
        exclusivo: editEquipExclusivo,
        emailNotificacao1: editEquipEmail1.trim() || null,
        emailNotificacao2: editEquipEmail2.trim() || null
      });
      await recarregarCatalogo();
      if (onEmailsAtualizados) onEmailsAtualizados();
      setEditEquipId(null);
    } catch (err) {
      setErroCatalogo(err.message || 'Não foi possível atualizar o equipamento.');
    } finally {
      setSalvandoEquip(false);
    }
  };

  const removerItem = async (id) => {
    setErroCatalogo('');
    try {
      await api.excluirEquipamento(id, usuario?.id);
      await recarregarCatalogo();
    } catch (err) {
      setErroCatalogo(err.message || 'Não foi possível remover o equipamento.');
    }
  };

  const salvarPerfil = async (u) => {
    setErroUsuarios('');
    const novoPerfil = Number(perfisEditados[u.id] ?? u.perfil);
    if (novoPerfil === Number(u.perfil)) return;
    setSalvandoPerfilId(u.id);
    try {
      await api.alterarPerfilUsuario(u.id, novoPerfil, usuario?.id);
      const lista = await api.getUsuarios();
      aplicarUsuarios(lista);
    } catch (err) {
      setErroUsuarios(err.message || 'Não foi possível alterar a permissão.');
    } finally {
      setSalvandoPerfilId(null);
    }
  };

  const salvarLimite = async () => {
    setErroLimite('');
    const valor = Number(limiteInput);
    if (!Number.isInteger(valor) || valor < 1 || valor > 999) {
      setErroLimite('Informe um número inteiro entre 1 e 999.');
      return;
    }
    setSalvandoLimite(true);
    try {
      const config = await api.atualizarConfiguracaoAgendamento(valor, usuario?.id);
      const novoLimite = Number(config?.limiteAgendamentosFuturos) || valor;
      setLimiteInput(String(novoLimite));
      if (onLimiteAtualizado) onLimiteAtualizado(novoLimite);
    } catch (err) {
      setErroLimite(err.message || 'Não foi possível salvar o limite.');
    } finally {
      setSalvandoLimite(false);
    }
  };

  const resolverSolicitacao = async (solicitacao, aprovar) => {
    setErroSolicitacoes('');
    try {
      await api.resolverSolicitacaoPermissao(solicitacao.id, {
        administradorId: usuario?.id,
        aprovar
      });
      const lista = await api.getSolicitacoesPermissao(usuario?.id);
      setSolicitacoes(Array.isArray(lista) ? lista : []);
    } catch (err) {
      setErroSolicitacoes(err.message || 'Não foi possível resolver a solicitação.');
    }
  };

  const confirmadas = reservas.filter(r => statusNormalizado(r.status) === 1);
  const pendentes = solicitacoes.filter(s => Number(s.status) === 1);

  const reservasFiltradas = useMemo(() => {
    return reservas.filter(r => {
      const st = statusNormalizado(r.status);
      if (ocultarCanceladas && st === 3) return false;
      if (filtroStatus !== '' && String(st) !== filtroStatus) return false;

      const dia = dataLocal(r.dataInicio);
      if (dataDe && dia < dataDe) return false;
      if (dataAte && dia > dataAte) return false;

      return true;
    });
  }, [reservas, filtroStatus, dataDe, dataAte, ocultarCanceladas]);

  const temFiltroAtivo = filtroStatus !== '' || Boolean(dataDe) || Boolean(dataAte) || ocultarCanceladas;

  const limparFiltros = () => {
    setFiltroStatus('');
    setDataDe('');
    setDataAte('');
    setOcultarCanceladas(false);
  };

  return (
    <div style={{ background: 'var(--bg-surface)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-light)', padding: '24px', boxShadow: 'var(--shadow-sm)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', paddingBottom: '16px', borderBottom: '1px solid var(--border-light)', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShieldAlert size={22} color="var(--cps-red)" /> Painel Administrativo
          </h2>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
            Gestão de permissões, limites de agendamento, solicitações, equipamentos e reservas.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '12px' }}>
          <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-light)', padding: '6px 14px', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block' }}>Reservas Ativas</span>
            <span style={{ fontSize: '1.2rem', fontWeight: 900, color: 'var(--text-primary)' }}>{confirmadas.length}</span>
          </div>
          <div style={{ background: '#FEF3C7', border: '1px solid var(--border-conflict)', padding: '6px 14px', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-conflict-strong)', display: 'block' }}>Solicitações Pendentes</span>
            <span style={{ fontSize: '1.2rem', fontWeight: 900, color: 'var(--color-conflict-strong)' }}>{pendentes.length}</span>
          </div>
        </div>
      </div>

      {/* Permissões de usuários */}
      <div style={{ marginBottom: '32px' }}>
        <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Users size={18} color="var(--cps-red)" /> Permissões de Usuários
        </h3>
        <div style={{ background: '#F8FAFC', border: '1px solid var(--border-light)', borderRadius: 'var(--radius-md)', padding: '16px' }}>
          {usuariosCarregando ? (
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', padding: '8px 0' }}>Carregando usuários…</div>
          ) : usuarios.length === 0 ? (
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', padding: '8px 0' }}>Nenhum usuário encontrado.</div>
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {usuarios.map(u => {
                const ehProprio = u.id === usuario?.id;
                const perfilAtual = Number(u.perfil);
                const perfilEditado = Number(perfisEditados[u.id] ?? perfilAtual);
                const futuras = contarReservasFuturas(reservas, u.id);
                return (
                  <li key={u.id} style={{
                    display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap',
                    background: 'var(--bg-surface)', border: '1px solid var(--border-light)',
                    borderRadius: 'var(--radius-md)', padding: '10px 14px'
                  }}>
                    <span style={{ flex: '1 1 220px', minWidth: 0 }}>
                      <strong style={{ fontSize: '0.88rem', color: 'var(--text-primary)' }}>{u.nome}</strong>
                      <small style={{ display: 'block', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {u.email} · {futuras} reserva(s) futura(s)
                      </small>
                    </span>
                    <select
                      value={String(perfilEditado)}
                      onChange={e => setPerfisEditados(prev => ({ ...prev, [u.id]: e.target.value }))}
                      disabled={ehProprio || salvandoPerfilId === u.id}
                      style={{ ...estiloCampo, opacity: ehProprio ? 0.65 : 1 }}
                      aria-label={`Permissão de ${u.nome}`}
                    >
                      <option value="1">Professor</option>
                      <option value="2">Administrador</option>
                    </select>
                    <button
                      type="button"
                      className="btn-cps"
                      onClick={() => salvarPerfil(u)}
                      disabled={ehProprio || salvandoPerfilId === u.id || perfilEditado === perfilAtual}
                      style={{ padding: '7px 12px', fontSize: '0.76rem', opacity: (ehProprio || perfilEditado === perfilAtual) ? 0.55 : 1 }}
                      title={ehProprio ? 'Não é possível alterar a própria permissão' : 'Salvar nova permissão'}
                    >
                      {salvandoPerfilId === u.id ? 'Salvando...' : 'Salvar'}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {erroUsuarios && (
            <div style={{ marginTop: '10px', fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-danger-text)' }}>
              {erroUsuarios}
            </div>
          )}
        </div>
      </div>

      {/* Limite de agendamentos futuros */}
      <div style={{ marginBottom: '32px' }}>
        <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Settings size={18} color="var(--cps-red)" /> Limite de Agendamentos Futuros
        </h3>
        <div style={{ background: '#F8FAFC', border: '1px solid var(--border-light)', borderRadius: 'var(--radius-md)', padding: '16px', display: 'flex', alignItems: 'flex-end', gap: '10px', flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
            Número máximo de reservas futuras por professor
            <input
              type="number"
              min="1"
              max="999"
              value={limiteInput}
              onChange={e => setLimiteInput(e.target.value)}
              style={{ ...estiloCampo, width: 170 }}
            />
          </label>
          <button
            type="button"
            className="btn-cps"
            onClick={salvarLimite}
            disabled={salvandoLimite}
            style={{ padding: '9px 16px', fontSize: '0.8rem' }}
          >
            {salvandoLimite ? 'Salvando...' : 'Salvar limite'}
          </button>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', paddingBottom: 8 }}>
            Administradores não têm limite. Ao atingir o limite, o professor pode solicitar permissão ao administrador.
          </span>
          {erroLimite && (
            <div style={{ flexBasis: '100%', fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-danger-text)' }}>
              {erroLimite}
            </div>
          )}
        </div>
      </div>

      {/* Solicitações de permissão */}
      <div style={{ marginBottom: '32px' }}>
        <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <KeyRound size={18} color="var(--cps-red)" /> Solicitações de Permissão
        </h3>
        <div style={{ background: '#F8FAFC', border: '1px solid var(--border-light)', borderRadius: 'var(--radius-md)', padding: '16px' }}>
          {solicitacoes.length === 0 ? (
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', padding: '8px 0' }}>
              Nenhuma solicitação de permissão registrada.
            </div>
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {solicitacoes.map(s => {
                const pendente = Number(s.status) === 1;
                return (
                  <li key={s.id} style={{
                    display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap',
                    background: 'var(--bg-surface)', border: '1px solid var(--border-light)',
                    borderRadius: 'var(--radius-md)', padding: '10px 14px'
                  }}>
                    <span style={{ flex: '1 1 240px', minWidth: 0 }}>
                      <strong style={{ fontSize: '0.88rem', color: 'var(--text-primary)' }}>{s.usuarioNome}</strong>
                      <small style={{ display: 'block', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {s.justificativa || 'Solicitação para agendar além do limite.'}
                        {' · '}
                        {new Date(s.criadaEm).toLocaleString('pt-BR')}
                      </small>
                    </span>
                    <span style={{
                      fontSize: '0.68rem', fontWeight: 800, padding: '3px 9px', borderRadius: '12px',
                      background: pendente ? 'var(--bg-conflict)' : 'var(--bg-subtle)',
                      color: pendente ? 'var(--color-conflict-strong)' : 'var(--text-secondary)',
                      border: `1px solid ${pendente ? 'var(--border-conflict)' : 'var(--border-light)'}`
                    }}>
                      {rotuloSolicitacao(Number(s.status))}
                    </span>
                    {pendente && (
                      <>
                        <button
                          type="button"
                          className="btn-cps"
                          onClick={() => resolverSolicitacao(s, true)}
                          style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '7px 11px', fontSize: '0.75rem' }}
                        >
                          <Check size={13} /> Aprovar
                        </button>
                        <button
                          type="button"
                          className="btn-outline"
                          onClick={() => resolverSolicitacao(s, false)}
                          style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '7px 11px', fontSize: '0.75rem', color: 'var(--color-danger)', borderColor: 'var(--border-danger)' }}
                        >
                          <X size={13} /> Recusar
                        </button>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {erroSolicitacoes && (
            <div style={{ marginTop: '10px', fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-danger-text)' }}>
              {erroSolicitacoes}
            </div>
          )}
        </div>
      </div>

      {/* Gestão de Salas / Laboratórios (CRUD completo) */}
      <div style={{ marginBottom: '32px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: '12px', flexWrap: 'wrap' }}>
          <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Building2 size={18} color="var(--cps-red)" /> Salas e Laboratórios
          </h3>
          {onAdicionarSala && (
            <button
              type="button"
              className="btn-cps"
              onClick={onAdicionarSala}
              style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '7px 14px', fontSize: '0.8rem' }}
            >
              <Plus size={15} /> Nova Sala
            </button>
          )}
        </div>

        <div style={{ background: '#F8FAFC', border: '1px solid var(--border-light)', borderRadius: 'var(--radius-md)', padding: '16px' }}>
          {laboratorios.length === 0 ? (
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', padding: '8px 0' }}>
              Nenhum laboratório cadastrado.
            </div>
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {laboratorios.map((lab) => {
                const corLab = estiloLab(lab);
                const emailsLab = [lab.emailNotificacao1, lab.emailNotificacao2].filter(Boolean);
                const perfilLab = lab.perfil || (lab.compartilhadoEtec ? 'Fatec/ETEC' : 'Fatec');
                return (
                  <li
                    key={lab.id}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap',
                      background: 'var(--bg-surface)', border: '1px solid var(--border-light)',
                      borderRadius: 'var(--radius-md)', padding: '10px 14px'
                    }}
                  >
                    <span
                      style={{
                        width: 11, height: 11, borderRadius: '50%',
                        background: corLab.solid, flexShrink: 0
                      }}
                    />
                    <span style={{ flex: 1, minWidth: 180 }}>
                      <strong style={{ fontSize: '0.88rem', color: 'var(--text-primary)' }}>{lab.nome}</strong>
                      <small style={{ display: 'block', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {lab.capacidade} vagas · Perfil {perfilLab}
                      </small>
                      {emailsLab.length > 0 && (
                        <small style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                          <Mail size={12} /> Notificar: {emailsLab.join(', ')}
                        </small>
                      )}
                    </span>
                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      {onEditarSala && (
                        <button
                          type="button"
                          onClick={() => onEditarSala(lab)}
                          aria-label={`Editar ${lab.nome}`}
                          style={{
                            display: 'flex', alignItems: 'center', gap: 5, background: 'transparent',
                            border: '1px solid var(--border-light)', color: 'var(--text-primary)',
                            borderRadius: 'var(--radius-sm)', padding: '6px 10px', fontSize: '0.74rem',
                            fontWeight: 700, cursor: 'pointer'
                          }}
                        >
                          <Pencil size={13} /> Editar
                        </button>
                      )}
                      {onExcluirSala && (
                        <button
                          type="button"
                          onClick={() => onExcluirSala(lab)}
                          aria-label={`Remover ${lab.nome}`}
                          style={{
                            display: 'flex', alignItems: 'center', gap: 5, background: 'transparent',
                            border: '1px solid var(--border-danger)', color: 'var(--color-danger)',
                            borderRadius: 'var(--radius-sm)', padding: '6px 10px', fontSize: '0.74rem',
                            fontWeight: 700, cursor: 'pointer'
                          }}
                        >
                          <Trash2 size={13} /> Remover
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Catálogo de Equipamentos */}
      <div style={{ marginBottom: '32px' }}>
        <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Package size={18} color="var(--cps-red)" /> Equipamentos Disponíveis para as Aulas
        </h3>

        <div style={{ background: '#F8FAFC', border: '1px solid var(--border-light)', borderRadius: 'var(--radius-md)', padding: '16px' }}>
          <datalist id="emails-notificacao-equip">
            {emailsSugeridos.map(email => (
              <option key={email} value={email} />
            ))}
          </datalist>

          {catCarregando ? (
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', padding: '8px 0' }}>Carregando catálogo…</div>
          ) : catalogo.length === 0 ? (
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', padding: '8px 0' }}>
              Nenhum equipamento cadastrado. Adicione o primeiro abaixo.
            </div>
          ) : (
            <ul style={{ listStyle: 'none', margin: '0 0 14px', padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {catalogo.map(item => {
                const emEdicao = editEquipId === item.id;
                const emailsItem = [item.emailNotificacao1, item.emailNotificacao2].filter(Boolean);
                return (
                  <li
                    key={item.id}
                    style={{
                      display: 'flex', flexDirection: 'column', gap: '10px',
                      background: 'var(--bg-surface)', border: '1px solid var(--border-light)',
                      borderRadius: 'var(--radius-md)', padding: '10px 14px'
                    }}
                  >
                    {emEdicao ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', flex: '1 1 180px' }}>
                            Nome *
                            <input
                              type="text"
                              value={editEquipNome}
                              onChange={e => setEditEquipNome(e.target.value)}
                              maxLength={120}
                              style={estiloCampo}
                            />
                          </label>
                          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', flex: '1 1 180px' }}>
                            Detalhe (opcional)
                            <input
                              type="text"
                              value={editEquipDetalhe}
                              onChange={e => setEditEquipDetalhe(e.target.value)}
                              maxLength={200}
                              style={estiloCampo}
                            />
                          </label>
                        </div>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', flex: '1 1 200px' }}>
                            E-mail de notificação 1 (opcional)
                            <input
                              type="email"
                              list="emails-notificacao-equip"
                              value={editEquipEmail1}
                              onChange={e => setEditEquipEmail1(e.target.value)}
                              placeholder="Ex: tecnico@fatec.sp.gov.br"
                              maxLength={150}
                              style={estiloCampo}
                            />
                          </label>
                          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', flex: '1 1 200px' }}>
                            E-mail de notificação 2 (opcional)
                            <input
                              type="email"
                              list="emails-notificacao-equip"
                              value={editEquipEmail2}
                              onChange={e => setEditEquipEmail2(e.target.value)}
                              placeholder="Segundo e-mail (opcional)"
                              maxLength={150}
                              style={estiloCampo}
                            />
                          </label>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={editEquipExclusivo}
                              onChange={e => setEditEquipExclusivo(e.target.checked)}
                              style={{ width: 15, height: 15, accentColor: 'var(--cps-red)' }}
                            />
                            Exclusivo (1 por horário)
                          </label>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              onClick={cancelarEdicaoItem}
                              className="btn-outline"
                              style={{ padding: '6px 12px', fontSize: '0.75rem' }}
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={salvarEdicaoItem}
                              disabled={salvandoEquip}
                              className="btn-cps"
                              style={{ padding: '6px 12px', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: 4 }}
                            >
                              <Check size={13} /> {salvandoEquip ? 'Salvando...' : 'Salvar'}
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <span style={{ flex: 1, minWidth: 180 }}>
                          <strong style={{ fontSize: '0.88rem', color: 'var(--text-primary)' }}>{item.nome}</strong>
                          <small style={{ display: 'block', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                            {item.detalhe || 'Sem detalhe'}
                          </small>
                          {emailsItem.length > 0 && (
                            <small style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                              <Mail size={12} /> Notificar: {emailsItem.join(', ')}
                            </small>
                          )}
                        </span>
                        {item.exclusivo && (
                          <span
                            style={{
                              fontSize: '0.68rem', fontWeight: 800, padding: '3px 9px',
                              borderRadius: '12px', background: 'var(--bg-conflict)',
                              color: 'var(--color-conflict-strong)', border: '1px solid var(--border-conflict)',
                              whiteSpace: 'nowrap'
                            }}
                            title="Só uma reserva por horário — se já reservado, outro professor não pode pedir"
                          >
                            EXCLUSIVO
                          </span>
                        )}
                        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                          <button
                            type="button"
                            onClick={() => iniciarEdicaoItem(item)}
                            aria-label={`Editar ${item.nome}`}
                            title={`Editar ${item.nome} e e-mails de notificação`}
                            style={{
                              display: 'flex', alignItems: 'center', gap: 5, background: 'transparent',
                              border: '1px solid var(--border-light)', color: 'var(--text-primary)',
                              borderRadius: 'var(--radius-sm)', padding: '6px 10px', fontSize: '0.74rem',
                              fontWeight: 700, cursor: 'pointer'
                            }}
                          >
                            <Pencil size={13} /> Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => removerItem(item.id)}
                            aria-label={`Remover ${item.nome}`}
                            title={`Remover ${item.nome} do catálogo`}
                            style={{
                              display: 'flex', alignItems: 'center', gap: 5, background: 'transparent',
                              border: '1px solid var(--border-danger)', color: 'var(--color-danger)',
                              borderRadius: 'var(--radius-sm)', padding: '6px 10px', fontSize: '0.74rem',
                              fontWeight: 700, cursor: 'pointer'
                            }}
                          >
                            <Trash2 size={13} /> Remover
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', flex: '1 1 180px' }}>
                Nome do equipamento
                <input
                  type="text"
                  value={novoNome}
                  onChange={e => setNovoNome(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); adicionarItem(); } }}
                  placeholder="Ex: Mesa digitalizadora"
                  maxLength={120}
                  style={estiloCampo}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', flex: '1 1 180px' }}>
                Detalhe (opcional)
                <input
                  type="text"
                  value={novoDetalhe}
                  onChange={e => setNovoDetalhe(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); adicionarItem(); } }}
                  placeholder="Ex: Guarda no laboratório 2"
                  maxLength={200}
                  style={estiloCampo}
                />
              </label>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', flex: '1 1 180px' }}>
                E-mail de notificação 1 (opcional)
                <input
                  type="email"
                  list="emails-notificacao-equip"
                  value={novoEmail1}
                  onChange={e => setNovoEmail1(e.target.value)}
                  placeholder="Ex: tecnico@fatec.sp.gov.br"
                  maxLength={150}
                  style={estiloCampo}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', flex: '1 1 180px' }}>
                E-mail de notificação 2 (opcional)
                <input
                  type="email"
                  list="emails-notificacao-equip"
                  value={novoEmail2}
                  onChange={e => setNovoEmail2(e.target.value)}
                  placeholder="Segundo e-mail (opcional)"
                  maxLength={150}
                  style={estiloCampo}
                />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)', paddingBottom: 8, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                <input
                  type="checkbox"
                  checked={novoExclusivo}
                  onChange={e => setNovoExclusivo(e.target.checked)}
                  style={{ width: 15, height: 15, accentColor: 'var(--cps-red)' }}
                />
                Exclusivo (1 por horário)
              </label>
              <button
                type="button"
                className="btn-cps"
                onClick={adicionarItem}
                style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '9px 16px', fontSize: '0.8rem', paddingBottom: 9 }}
              >
                <Plus size={15} /> Adicionar
              </button>
            </div>
          </div>

          {erroCatalogo && (
            <div style={{ marginTop: '10px', fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-danger-text)' }}>
              {erroCatalogo}
            </div>
          )}
        </div>
      </div>

      {/* Tabela de Reservas Gerais */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: '12px' }}>
          <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Filter size={16} color="var(--cps-red)" /> Mapa Geral de Todas as Reservas Cadastradas
          </h3>
          <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
            {reservasFiltradas.length} de {reservas.length} reserva(s)
          </span>
        </div>

        <div style={{
          display: 'flex', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap',
          padding: '12px 14px', marginBottom: '14px',
          background: '#F8FAFC', border: '1px solid var(--border-light)',
          borderRadius: 'var(--radius-md)'
        }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
            Status
            <select value={filtroStatus} onChange={e => setFiltroStatus(e.target.value)} style={estiloCampo}>
              {STATUS_RESERVA.map(s => <option key={s.valor} value={s.valor}>{s.rotulo}</option>)}
            </select>
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
            De
            <input type="date" value={dataDe} onChange={e => setDataDe(e.target.value)} style={estiloCampo} />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
            Até
            <input type="date" value={dataAte} onChange={e => setDataAte(e.target.value)} style={estiloCampo} />
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)', paddingBottom: 8, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={ocultarCanceladas}
              onChange={e => setOcultarCanceladas(e.target.checked)}
              style={{ width: 15, height: 15, accentColor: 'var(--cps-red)' }}
            />
            Ocultar canceladas
          </label>

          {temFiltroAtivo && (
            <button
              type="button"
              className="btn-outline"
              onClick={limparFiltros}
              style={{ fontSize: '0.75rem', padding: '7px 12px', marginLeft: 'auto' }}
            >
              Limpar filtros
            </button>
          )}
        </div>

        {reservasFiltradas.length === 0 ? (
          <div style={{
            padding: '28px', textAlign: 'center', background: '#F8FAFC',
            border: '1px dashed var(--border-light)', borderRadius: 'var(--radius-md)',
            color: 'var(--text-secondary)', fontSize: '0.85rem'
          }}>
            Nenhuma reserva corresponde aos filtros selecionados.
            {temFiltroAtivo && (
              <div style={{ marginTop: 10 }}>
                <button type="button" className="btn-outline" onClick={limparFiltros} style={{ fontSize: '0.78rem' }}>
                  Limpar filtros
                </button>
              </div>
            )}
          </div>
        ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <thead>
              <tr style={{ background: 'var(--bg-subtle)', textAlign: 'left', borderBottom: '2px solid var(--border-light)' }}>
                <th style={{ padding: '10px 12px' }}>Laboratório</th>
                <th style={{ padding: '10px 12px' }}>Data e Horário</th>
                <th style={{ padding: '10px 12px' }}>Docente</th>
                <th style={{ padding: '10px 12px' }}>Finalidade</th>
                <th style={{ padding: '10px 12px' }}>Status</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {reservasFiltradas.map((res) => {
                const st = statusNormalizado(res.status);
                return (
                  <tr key={res.id} style={{ borderBottom: '1px solid var(--border-light)' }}>
                    <td style={{ padding: '10px 12px', fontWeight: 700 }}>{res.laboratorioNome}</td>
                    <td style={{ padding: '10px 12px' }}>
                      {new Date(res.dataInicio).toLocaleDateString('pt-BR')}{' '}
                      {new Date(res.dataInicio).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} às{' '}
                      {new Date(res.dataFim).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td style={{ padding: '10px 12px' }}>{res.usuarioNome}</td>
                    <td style={{ padding: '10px 12px' }}>{res.finalidade}</td>
                    <td style={{ padding: '10px 12px' }}>
                      <span style={estiloStatus(st)}>
                        {rotuloStatus(st)}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                      {st !== 3 && (
                        <button
                          onClick={() => onCancelarReserva(res.id)}
                          style={{ background: 'transparent', color: 'var(--color-danger)', fontSize: '0.75rem', fontWeight: 600 }}
                        >
                          Revogar
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        )}
      </div>
    </div>
  );
}
