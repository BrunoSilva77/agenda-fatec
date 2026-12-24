import React, { useState, useEffect } from 'react';
import './index.css';
import './styles/cps-theme.css';
import './styles/fatec-site.css';
import { api } from './services/api';
import { TopBar } from './components/TopBar';
import { HeaderFatec } from './components/HeaderFatec';
import { HeroBanner } from './components/HeroBanner';
import { CalloutContato } from './components/CalloutContato';
import { FooterFatec } from './components/FooterFatec';
import { FiltroLaboratorios } from './components/FiltroLaboratorios';
import { Calendario } from './components/Calendario';
import { ModalAdminSalas } from './components/ModalAdminSalas';
import { dentroDoPrazo, strData, LIMITE_DIAS_AGENDAMENTO } from './utils/regrasAgendamento';
import { ModalNovaReserva } from './components/ModalNovaReserva';
import { ModalDia } from './components/ModalDia';
import { PainelCoordenador } from './components/PainelCoordenador';
import { TrilhaAuditoriaLgpd } from './components/TrilhaAuditoriaLgpd';
import { ModoTeste } from './components/ModoTeste';
import { USUARIOS_TESTE } from './utils/usuariosTeste';
import { LIMITE_RESERVAS_FUTURAS_PADRAO } from './utils/regrasAgendamento';
import { Info } from 'lucide-react';

export default function App() {
  // MODO TESTE (remover quando o SIGA integrar): identidade provisória para testar
  // agendamento, coordenação e auditoria. O `perfil` ainda vale: 1=Professor (15 dias,
  // limite de reservas futuras), 2=Administrador (sem limites).
  const [usuarios, setUsuarios] = useState(USUARIOS_TESTE);
  const [usuarioAtivo, setUsuarioAtivo] = useState(USUARIOS_TESTE[0]);
  const [limiteAgendamentos, setLimiteAgendamentos] = useState(LIMITE_RESERVAS_FUTURAS_PADRAO);
  const trocarUsuarioTeste = (id) =>
    setUsuarioAtivo(usuarios.find((u) => u.id === id) || usuarios[0]);

  const [tabAtiva, setTabAtiva] = useState('mapa');
  const [laboratorios, setLaboratorios] = useState([]);
  const [labsCarregados, setLabsCarregados] = useState(false);
  const [labSelecionadoId, setLabSelecionadoId] = useState(1);
  const [reservas, setReservas] = useState([]);
  const [auditorias, setAuditorias] = useState([]);

  // Modais
  const [diaParaReserva, setDiaParaReserva] = useState(null); // { data, slots }
  const [diaInfo, setDiaInfo] = useState(null); // popup do dia: { data, slots, podeAgendar, motivo }
  const [adminSalaAberto, setAdminSalaAberto] = useState(false);
  const [salaEmEdicao, setSalaEmEdicao] = useState(null);
  const [emailsSugeridos, setEmailsSugeridos] = useState([]);
  const [mensagemSucesso, setMensagemSucesso] = useState('');

  // Sem sala cadastrada não há o que agendar — o calendário e o modal ficam
  // indisponíveis até a coordenação cadastrar a primeira sala.
  const semSalas = labsCarregados && laboratorios.length === 0;

  const exibirNotificacao = (msg) => {
    setMensagemSucesso(msg);
    setTimeout(() => setMensagemSucesso(''), 5000);
  };

  const carregarDados = async () => {
    try {
      const labs = await api.getLaboratorios();
      setLaboratorios(labs);
      // Se a primeira sala não existir mais, o chip selecionado deixa de apontar
      // para nada — volta para a visão geral.
      setLabSelecionadoId(atual => (labs.some(l => l.id === atual) ? atual : null));
    } catch (erro) {
      exibirNotificacao(erro.message || 'Não foi possível carregar os laboratórios.');
    } finally {
      setLabsCarregados(true);
    }

    const todasReservas = await api.getReservas();
    setReservas(todasReservas);

    const logs = await api.getAuditoriasLgpd();
    setAuditorias(logs);

    try {
      const listaUsuarios = await api.getUsuarios();
      setUsuarios(listaUsuarios);
      setUsuarioAtivo(atual => {
        const atualizado = listaUsuarios.find(u => u.id === atual?.id);
        return atualizado ? { ...atual, ...atualizado } : atual;
      });
    } catch { /* mantém usuários carregados */ }

    try {
      const config = await api.getConfiguracaoAgendamento();
      setLimiteAgendamentos(Number(config?.limiteAgendamentosFuturos) || LIMITE_RESERVAS_FUTURAS_PADRAO);
    } catch { /* mantém limite padrão */ }

    try {
      const sugestoes = await api.getEmailsNotificacao();
      setEmailsSugeridos(Array.isArray(sugestoes) ? sugestoes : []);
    } catch { /* mantém sugestões atuais */ }
  };

  const recarregarEmailsSugeridos = async () => {
    try {
      const sugestoes = await api.getEmailsNotificacao();
      setEmailsSugeridos(Array.isArray(sugestoes) ? sugestoes : []);
    } catch { /* mantém sugestões atuais */ }
  };

  useEffect(() => {
    let ativo = true;
    Promise.resolve().then(() => {
      if (ativo) carregarDados();
    });
    return () => { ativo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Clique num dia do calendário → abre o popup do dia (lista os agendamentos da sala);
  // se o dia for agendável, o popup traz o botão "Agendar neste dia"
  const handleSelecionarDia = async (data) => {
    if (semSalas) {
      exibirNotificacao('Nenhum laboratório cadastrado. A Coordenação pode cadastrar salas pelo botão "Nova Sala".');
      return;
    }
    if (!usuarioAtivo) {
      exibirNotificacao('A identificação do professor será fornecida pelo portal SIGA.');
      return;
    }
    // Regra institucional: professores (Fatec/ETEC) agendam com até 14 dias;
    // coordenação/administrador (perfil 2) não tem limite de antecedência.
    // Dias passados, fins de semana e fora do prazo abrem apenas para consulta.
    const hojeStr = strData(new Date());
    const passado = data < hojeStr;
    const fimDeSemana = new Date(`${data}T12:00:00`).getDay() === 0 || new Date(`${data}T12:00:00`).getDay() === 6;
    const foraDoLimite = !dentroDoPrazo(data, usuarioAtivo);

    const podeAgendar = !passado && !fimDeSemana && !foraDoLimite;
    let motivo = null;
    if (passado) {
      motivo = 'Dia passado — consulta apenas para organização. Os agendamentos antigos ficam registrados aqui.';
    } else if (fimDeSemana) {
      motivo = 'Fim de semana — as reservas de laboratório são feitas apenas em dias úteis.';
    } else if (foraDoLimite) {
      motivo = `Fora do prazo institucional: professores (Fatec e ETEC) podem agendar com até ${LIMITE_DIAS_AGENDAMENTO} dias de antecedência.`;
    }

    // No modo "Todas as salas" os horários só são buscados ao abrir a reserva
    // (aí o usuário escolhe a sala e a grade daquela sala é carregada).
    try {
      const slots = podeAgendar && labSelecionadoId != null
        ? (await api.getDisponibilidade(labSelecionadoId, data)).slots
        : null;
      setDiaInfo({ data, slots, podeAgendar, motivo });
    } catch (erro) {
      exibirNotificacao(erro.message || 'Não foi possível carregar os horários do laboratório.');
    }
  };

  const obterProximaDataUtil = () => {
    const d = new Date();
    // Se já passou do início do último bloco da noite, sugere o próximo dia útil
    if (d.getHours() >= 22) d.setDate(d.getDate() + 1);
    while (d.getDay() === 0 || d.getDay() === 6) {
      d.setDate(d.getDate() + 1);
    }
    return strData(d);
  };

  const handleSolicitarCarrinho = async (dataAlvo = null) => {
    if (semSalas) {
      exibirNotificacao('Nenhum laboratório cadastrado. A Coordenação pode cadastrar salas pelo botão "Nova Sala".');
      return;
    }
    if (!usuarioAtivo) {
      exibirNotificacao('A identificação do professor será fornecida pelo portal SIGA.');
      return;
    }

    const data = dataAlvo || obterProximaDataUtil();
    const hojeStr = strData(new Date());
    const diaSemana = new Date(`${data}T12:00:00`).getDay();
    if (data < hojeStr || diaSemana === 0 || diaSemana === 6 || !dentroDoPrazo(data, usuarioAtivo)) {
      exibirNotificacao('Escolha um dia útil dentro do prazo institucional para solicitar o carrinho.');
      return;
    }

    try {
      const slots = labSelecionadoId != null
        ? (await api.getDisponibilidade(labSelecionadoId, data)).slots
        : null;

      setDiaInfo(null);
      setDiaParaReserva({
        data,
        slots,
        initialEquipamentos: ['carrinho-notebooks']
      });
    } catch (erro) {
      exibirNotificacao(erro.message || 'Não foi possível carregar os horários para solicitar o carrinho.');
    }
  };

  const abrirNovaSala = () => {
    setSalaEmEdicao(null);
    setAdminSalaAberto(true);
  };

  const abrirEditarSala = (lab) => {
    setSalaEmEdicao(lab);
    setAdminSalaAberto(true);
  };

  const handleAdicionarLaboratorio = async (dados) => {
    // Verificação de perfil no cliente (a API também valida o solicitante)
    if (usuarioAtivo?.perfil !== 2) {
      exibirNotificacao('Apenas a Coordenação/Administração pode cadastrar novas salas.');
      return;
    }
    await api.criarLaboratorio({ ...dados, solicitanteId: usuarioAtivo.id });
    const labs = await api.getLaboratorios();
    setLaboratorios(labs);
    await recarregarEmailsSugeridos();
    exibirNotificacao('Laboratório cadastrado com sucesso.');
  };

  const handleEditarLaboratorio = async (id, dados) => {
    if (usuarioAtivo?.perfil !== 2) {
      exibirNotificacao('Apenas a Coordenação/Administração pode editar salas.');
      return;
    }
    await api.atualizarLaboratorio(id, { ...dados, solicitanteId: usuarioAtivo.id });
    await carregarDados();
    exibirNotificacao('Laboratório atualizado com sucesso.');
  };

  // Excluir sala — restrito à Coordenação. A API recusa quando a sala ainda tem
  // reservas no histórico (FK Restrict + trilha de auditoria LGPD).
  const handleExcluirSala = async (lab) => {
    if (usuarioAtivo?.perfil !== 2) {
      exibirNotificacao('Apenas a Coordenação/Administração pode excluir salas.');
      return;
    }
    const confirmar = window.confirm(
      `Excluir a sala "${lab.nome}"?\n\n` +
      'A sala e sua grade de horários serão removidas. ' +
      'Se existir alguma reserva registrada para ela, a exclusão será recusada para preservar o histórico.'
    );
    if (!confirmar) return;

    try {
      await api.excluirLaboratorio(lab.id, usuarioAtivo.id);
      const labs = await api.getLaboratorios();
      setLaboratorios(labs);
      // Se a sala excluída era a selecionada, volta para a visão geral
      setLabSelecionadoId(atual => (atual === lab.id ? null : atual));
      exibirNotificacao(`Sala "${lab.nome}" excluída com sucesso.`);
    } catch (erro) {
      exibirNotificacao(erro.message || 'Não foi possível excluir a sala.');
    }
  };
  const handleCriarReserva = async (dados) => {
    const criadas = await api.criarReserva(dados);
    setDiaInfo(null); // fecha também o popup do dia
    await carregarDados();
    const total = Array.isArray(criadas) ? criadas.length : 1;
    if (total > 1) {
      exibirNotificacao(`${total} agendamentos criados para ${dados.finalidade}!`);
    } else {
      exibirNotificacao(`Reserva confirmada para ${dados.finalidade}!`);
    }
  };

  const handleUsuariosAtualizados = (lista) => {
    setUsuarios(lista);
    setUsuarioAtivo(atual => {
      const atualizado = lista.find(u => u.id === atual?.id);
      return atualizado ? { ...atual, ...atualizado } : atual;
    });
  };

  const handleCancelarReserva = async (reservaId) => {
    if (window.confirm('Confirma o cancelamento desta reserva?')) {
      try {
        await api.cancelarReserva(reservaId, usuarioAtivo);
        await carregarDados();
        exibirNotificacao('Reserva cancelada e sala liberada na grade.');
      } catch (erro) {
        exibirNotificacao(erro.message || 'Não foi possível cancelar a reserva.');
      }
    }
  };

  return (
    <>
      <TopBar />
      <HeaderFatec
        usuarioAtivo={usuarioAtivo}
        tabAtiva={tabAtiva}
        onMudarTab={setTabAtiva}
        onAviso={exibirNotificacao}
      />
      <HeroBanner />

      {/* SEÇÃO 1: AGENDAMENTO */}
      {tabAtiva === 'mapa' && (
        <section className="section" id="sec-agendamento">
          <div className="container">
            <div className="section-title">
              <small>Bem vindo a Fatec Araçatuba</small>
              <h3>Laboratórios</h3>
              <hr />
            </div>

            {/* Chips e estado vazio: sem sala cadastrada não há grade a mostrar —
                o calendário some para não sugerir agendamento em sala inexistente.
                Com salas, o filtro por sala vive no trilho lateral do Calendario. */}
            {semSalas ? (
              <FiltroLaboratorios
                laboratorios={laboratorios}
                labSelecionadoId={labSelecionadoId}
                onSelecionarLab={setLabSelecionadoId}
                onAdicionarSala={usuarioAtivo?.perfil === 2 ? abrirNovaSala : undefined}
                semSalas
              />
            ) : (
              <Calendario
                laboratorioId={labSelecionadoId}
                laboratorios={laboratorios}
                reservas={reservas}
                onSelecionarDia={handleSelecionarDia}
                onSelecionarLab={setLabSelecionadoId}
                usuario={usuarioAtivo}
                diaSelecionado={diaParaReserva?.data || diaInfo?.data || null}
                onAdicionarSala={usuarioAtivo?.perfil === 2 ? abrirNovaSala : undefined}
                onEditarSala={usuarioAtivo?.perfil === 2 ? abrirEditarSala : undefined}
                onExcluirSala={usuarioAtivo?.perfil === 2 ? handleExcluirSala : undefined}
                onSolicitarCarrinho={usuarioAtivo ? () => handleSolicitarCarrinho() : undefined}
              />
            )}

            {!usuarioAtivo && (
              <p className="siga-note">
                <Info size={14} />
                <span>A autenticação é feita pela plataforma SIGA. A integração que fornece a identidade do usuário a esta página ainda precisa ser conectada.</span>
              </p>
            )}
          </div>
        </section>
      )}

      {/* SEÇÃO 2: PAINEL DA COORDENAÇÃO */}
      {tabAtiva === 'coordenacao' && usuarioAtivo?.perfil === 2 && (
        <section className="section lb" id="sec-coordenador">
          <div className="container">
            <div className="section-title">
              <small>Gestão de Reservas</small>
              <h3>Painel do Coordenador</h3>
              <hr />
            </div>
            <PainelCoordenador
              reservas={reservas}
              laboratorios={laboratorios}
              usuario={usuarioAtivo}
              limiteAgendamentos={limiteAgendamentos}
              emailsSugeridos={emailsSugeridos}
              onEmailsAtualizados={recarregarEmailsSugeridos}
              onAdicionarSala={abrirNovaSala}
              onEditarSala={abrirEditarSala}
              onExcluirSala={handleExcluirSala}
              onLimiteAtualizado={setLimiteAgendamentos}
              onUsuariosAtualizados={handleUsuariosAtualizados}
              onCancelarReserva={handleCancelarReserva}
            />
          </div>
        </section>
      )}

      {/* SEÇÃO 3: AUDITORIA LGPD */}
      {tabAtiva === 'auditoria' && (
        <section className="section" id="sec-auditoria">
          <div className="container">
            <div className="section-title">
              <small>Conformidade</small>
              <h3>Trilha de Auditoria LGPD</h3>
              <hr />
            </div>
            <TrilhaAuditoriaLgpd auditorias={auditorias} />
          </div>
        </section>
      )}

      {/* Toast de notificação (estilo do layout institucional) */}
      {mensagemSucesso && <div className="toast show">{mensagemSucesso}</div>}

      <CalloutContato />

      {/* Modal de cadastro/edição de sala (acesso restrito à Coordenação/admin — identidade do SIGA) */}
      {adminSalaAberto && (
        <ModalAdminSalas
          key={salaEmEdicao?.id ?? 'nova-sala'}
          usuario={usuarioAtivo}
          sala={salaEmEdicao}
          emailsSugeridos={emailsSugeridos}
          onClose={() => { setAdminSalaAberto(false); setSalaEmEdicao(null); }}
          onCriarSala={handleAdicionarLaboratorio}
          onEditarSala={handleEditarLaboratorio}
        />
      )}

      {/* Popup do dia: lista os agendamentos já feitos e oferece o botão para agendar */}
      {diaInfo && !diaParaReserva && (
        <ModalDia
          data={diaInfo.data}
          lab={labSelecionadoId == null ? null : laboratorios.find(l => l.id === labSelecionadoId) || null}
          labNome={
            labSelecionadoId == null
              ? 'Todas as salas'
              : laboratorios.find(l => l.id === labSelecionadoId)?.nome || `Laboratório ${labSelecionadoId}`
          }
          laboratorios={laboratorios}
          mostrarTodasSalas={labSelecionadoId == null}
          reservasDoDia={reservas.filter(r =>
            r.status !== 3 &&
            (labSelecionadoId == null || r.laboratorioId === labSelecionadoId) &&
            r.dataInicio.startsWith(diaInfo.data)
          )}
          podeAgendar={diaInfo.podeAgendar}
          motivo={diaInfo.motivo}
          onClose={() => setDiaInfo(null)}
          onAgendar={() => setDiaParaReserva({ data: diaInfo.data, slots: diaInfo.slots })}
          onSolicitarCarrinho={() => handleSolicitarCarrinho(diaInfo.data)}
        />
      )}

      {/* Modais do fluxo de agendamento */}
      {diaParaReserva && usuarioAtivo && (
        <ModalNovaReserva
          data={diaParaReserva.data}
          slots={diaParaReserva.slots || []}
          initialSlotId={diaParaReserva.initialSlotId}
          initialEquipamentos={diaParaReserva.initialEquipamentos}
          labId={labSelecionadoId}
          labs={laboratorios}
          labNome={laboratorios.find(l => l.id === labSelecionadoId)?.nome || `Laboratório ${labSelecionadoId}`}
          usuario={usuarioAtivo}
          reservas={reservas}
          limiteAgendamentos={limiteAgendamentos}
          onCarregarSlots={(idLab, data) => api.getDisponibilidade(idLab, data).then(r => r.slots)}
          onClose={() => setDiaParaReserva(null)}
          onSucesso={handleCriarReserva}
        />
      )}

      {/* Painel do modo teste (identidade provisória — remover na integração SIGA) */}
      <ModoTeste usuarios={usuarios} usuarioId={usuarioAtivo.id} onTrocar={trocarUsuarioTeste} />

      <FooterFatec />
    </>
  );
}
