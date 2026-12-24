using AgendaFatec.Application.DTOs;
using AgendaFatec.Application.Interfaces;
using AgendaFatec.Application.Options;
using AgendaFatec.Domain.Entities;
using AgendaFatec.Domain.Enums;
using AgendaFatec.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace AgendaFatec.Application.Services;

public class ReservaService : IReservaService
{
    // Regras institucionais de agendamento
    private const int LimiteDiasAgendamento = 15;    // janela de antecedência dos professores (coordenação é isenta)
    private const int LimiteSemanasRecorrencia = 2;  // teto da reserva recorrente

    private readonly AgendaFatecDbContext _context;
    private readonly IEmailService? _emailService;
    private readonly EmailSettings? _emailSettings;

    public ReservaService(
        AgendaFatecDbContext context,
        IEmailService? emailService = null,
        EmailSettings? emailSettings = null)
    {
        _context = context;
        _emailService = emailService;
        _emailSettings = emailSettings;
    }

    public async Task<ReservaDto?> ObterPorIdAsync(Guid id)
    {
        var reserva = await _context.Reservas
            .Include(r => r.Laboratorio)
            .Include(r => r.Usuario)
            .Include(r => r.ReservasEquipamentos).ThenInclude(re => re.Equipamento)
            .FirstOrDefaultAsync(r => r.Id == id);

        return reserva == null ? null : MapearParaDto(reserva);
    }

    public async Task<IEnumerable<ReservaDto>> ListarAsync(int? laboratorioId, DateTime? dataInicio, DateTime? dataFim, StatusReserva? status)
    {
        var query = _context.Reservas
            .Include(r => r.Laboratorio)
            .Include(r => r.Usuario)
            .Include(r => r.ReservasEquipamentos).ThenInclude(re => re.Equipamento)
            .AsNoTracking();

        if (laboratorioId.HasValue)
            query = query.Where(r => r.LaboratorioId == laboratorioId.Value);

        if (dataInicio.HasValue)
            query = query.Where(r => r.DataInicio >= dataInicio.Value);

        if (dataFim.HasValue)
            query = query.Where(r => r.DataFim <= dataFim.Value);

        if (status.HasValue)
            query = query.Where(r => r.Status == status.Value);

        var reservas = await query
            .OrderBy(r => r.DataInicio)
            .ToListAsync();

        return reservas.Select(MapearParaDto);
    }

    public async Task<DisponibilidadeLaboratorioDto> ObterDisponibilidadeAsync(int laboratorioId, DateTime data)
    {
        var laboratorio = await _context.Laboratorios
            .Include(l => l.SlotsHorario)
            .FirstOrDefaultAsync(l => l.Id == laboratorioId)
            ?? throw new KeyNotFoundException($"Laboratório {laboratorioId} não encontrado.");

        // Busca os slots aplicáveis: se o laboratório tiver slots próprios (ex: ETEC), usa eles;
        // senão, usa os globais — incluindo os blocos ETEC da tarde apenas quando a sala é compartilhada
        var slots = laboratorio.SlotsHorario.Any(s => s.Ativo)
            ? laboratorio.SlotsHorario.Where(s => s.Ativo).ToList()
            : (await _context.SlotsHorario
                .Where(s => s.LaboratorioId == null && s.Ativo &&
                            (!s.ExclusivoEtec || laboratorio.CompartilhadoEtec))
                .ToListAsync());

        // Ordenação em memória para manter comportamento consistente entre provedores
        slots = slots.OrderBy(s => s.HoraInicio).ToList();

        var inicioDia = data.Date;
        var fimDia = data.Date.AddDays(1);

        var reservasDoDia = await _context.Reservas
            .Include(r => r.Usuario)
            .Where(r => r.LaboratorioId == laboratorioId &&
                        r.Status != StatusReserva.Cancelada &&
                        r.DataInicio >= inicioDia &&
                        r.DataInicio < fimDia)
            .ToListAsync();

        var resultado = new DisponibilidadeLaboratorioDto
        {
            LaboratorioId = laboratorio.Id,
            LaboratorioNome = laboratorio.Nome,
            CompartilhadoEtec = laboratorio.CompartilhadoEtec,
            Data = data.Date,
            Slots = new List<SlotDisponibilidadeDto>()
        };

        foreach (var slot in slots)
        {
            var slotInicio = data.Date.Add(slot.HoraInicio);
            var slotFim = data.Date.Add(slot.HoraFim);

            var reservaConflitante = reservasDoDia.FirstOrDefault(r =>
                r.DataInicio < slotFim && r.DataFim > slotInicio);

            resultado.Slots.Add(new SlotDisponibilidadeDto
            {
                SlotId = slot.Id,
                Descricao = slot.Descricao,
                HoraInicio = slot.HoraInicio,
                HoraFim = slot.HoraFim,
                Turno = slot.Turno,
                ExclusivoEtec = slot.ExclusivoEtec,
                Disponivel = reservaConflitante == null,
                ReservaId = reservaConflitante?.Id,
                FinalidadeOcupacao = reservaConflitante?.Finalidade,
                ProfessorOcupante = reservaConflitante != null ? reservaConflitante.Usuario.Nome : null
            });
        }

        return resultado;
    }

    public async Task<IEnumerable<ReservaDto>> CriarReservaAsync(CriarReservaDto dto, string? ipOrigem = null)
    {
        // 1. Validação básica de horários
        if (dto.DataInicio >= dto.DataFim)
            throw new InvalidOperationException("A data/hora de início deve ser anterior à data/hora de término.");

        // DateTime.Now (horário local): as datas chegam em horário local; comparar com
        // UtcNow criaria uma folga de fuso (~3h) aceitando horários já passados.
        if (dto.DataInicio < DateTime.Now.AddMinutes(-5))
            throw new InvalidOperationException("Não é permitido agendar reservas para datas ou horários passados.");

        var usuario = await _context.Usuarios.FindAsync(dto.UsuarioId)
            ?? throw new KeyNotFoundException("Usuário solicitante não encontrado.");

        var ehAdministrador = usuario.Perfil == PerfilUsuario.Coordenador;

        // 2. Regra de Recorrência: máximo 2 semanas para administradores.
        //    Professores podem repetir apenas o mesmo dia da semana seguinte.
        if (dto.Recorrente && (dto.QuantidadeSemanas < 1 || dto.QuantidadeSemanas > LimiteSemanasRecorrencia))
            throw new InvalidOperationException($"Regra Institucional: o agendamento recorrente é limitado a no máximo {LimiteSemanasRecorrencia} semanas.");

        if (dto.Recorrente && !ehAdministrador && dto.QuantidadeSemanas > 1)
            throw new InvalidOperationException("Professores podem repetir o agendamento apenas no mesmo dia da semana seguinte.");

        int totalOcorrencias = dto.Recorrente ? dto.QuantidadeSemanas : 1;
        if (!ehAdministrador && dto.Recorrente) totalOcorrencias = 1;
        var datasOcorrencias = ObterDatasOcorrencias(dto.DataInicio, dto.Recorrente, totalOcorrencias, ehAdministrador).ToList();

        // 3. Regra de antecedência: professores (Fatec/ETEC) agendam com até 15 dias.
        //    Coordenadores/Administradores (perfil 2) não têm limite de data.
        if (!ehAdministrador)
        {
            var dataLimite = DateTime.Now.Date.AddDays(LimiteDiasAgendamento);
            var ultimaOcorrencia = datasOcorrencias.LastOrDefault();
            if (ultimaOcorrencia.Date > dataLimite)
                throw new InvalidOperationException(
                    $"Regra Institucional: professores só podem agendar com até {LimiteDiasAgendamento} dias de antecedência (até {dataLimite:dd/MM/yyyy}).");
        }

        var laboratorio = await _context.Laboratorios.FindAsync(dto.LaboratorioId)
            ?? throw new KeyNotFoundException($"Laboratório {dto.LaboratorioId} não encontrado.");

        if (!laboratorio.Ativo)
            throw new InvalidOperationException("O laboratório selecionado encontra-se inativo para reservas.");

        // 4. Equipamentos pedidos: resolve no catálogo (código estável vindo do frontend)
        var codigosEquipamentos = dto.Equipamentos?
            .Where(c => !string.IsNullOrWhiteSpace(c))
            .Select(c => c.Trim())
            .Distinct()
            .ToList() ?? new List<string>();

        var equipamentosSelecionados = new List<Equipamento>();
        if (codigosEquipamentos.Count > 0)
        {
            equipamentosSelecionados = await _context.Equipamentos
                .Where(e => codigosEquipamentos.Contains(e.Id) && e.Ativo)
                .ToListAsync();

            var naoEncontrados = codigosEquipamentos
                .Where(c => !equipamentosSelecionados.Any(e => e.Id == c))
                .ToList();
            if (naoEncontrados.Count > 0)
                throw new InvalidOperationException(
                    $"Equipamento(s) não encontrado(s) no catálogo ou inativo(s): {string.Join(", ", naoEncontrados)}. " +
                    "Atualize a lista de equipamentos e tente novamente.");
        }

        Guid? recorrenciaGrupoId = dto.Recorrente ? Guid.NewGuid() : null;
        var novasReservas = new List<Reserva>();

        // 4. Execução em transação com controle atômico e tratamento de concorrência
        using var transaction = await _context.Database.BeginTransactionAsync();
        try
        {
            // 5. Limite de reservas futuras para professores (administradores são isentos).
            //    Permissões aprovadas e ainda não utilizadas liberam reservas extras.
            if (!ehAdministrador)
            {
                var limite = await ObterLimiteReservasFuturasAsync();
                var reservasFuturas = await _context.Reservas.CountAsync(r =>
                    r.UsuarioId == usuario.Id &&
                    r.Status != StatusReserva.Cancelada &&
                    r.DataFim >= DateTime.Now);

                var totalDepois = reservasFuturas + datasOcorrencias.Count;
                if (totalDepois > limite)
                {
                    var extrasNecessarios = totalDepois - limite;
                    var permissoes = await _context.SolicitacoesPermissao
                        .Where(s => s.UsuarioId == usuario.Id &&
                                    s.Status == StatusSolicitacaoPermissao.Aprovada &&
                                    s.UtilizadaEm == null)
                        .OrderBy(s => s.ProcessadaEm ?? s.CriadaEm)
                        .Take(extrasNecessarios)
                        .ToListAsync();

                    if (permissoes.Count < extrasNecessarios)
                        throw new InvalidOperationException(
                            $"Limite de {limite} reservas futuras atingido. Solicite permissão ao administrador para agendar além do limite.");

                    var agoraUtc = DateTime.UtcNow;
                    foreach (var permissao in permissoes)
                        permissao.UtilizadaEm = agoraUtc;
                }
            }

            foreach (var inicioInstancia in datasOcorrencias)
            {
                var fimInstancia = inicioInstancia + (dto.DataFim - dto.DataInicio);

                // Regra: First-Come, First-Served - Verifica sobreposição exata.
                // Conflitos são sempre recusados (não há mais opção de "Em conflito").
                bool existeConflito = await _context.Reservas.AnyAsync(r =>
                    r.LaboratorioId == dto.LaboratorioId &&
                    r.Status != StatusReserva.Cancelada &&
                    r.DataInicio < fimInstancia &&
                    r.DataFim > inicioInstancia);

                if (existeConflito)
                {
                    throw new InvalidOperationException(
                        $"Conflito de horário detectado: O laboratório já possui reserva no período de {inicioInstancia:dd/MM/yyyy HH:mm} a {fimInstancia:HH:mm}. Operação cancelada.");
                }

                // Equipamento EXCLUSIVO (ex: carrinho de notebooks) já reservado por outro
                // professor no mesmo intervalo → recusa em qualquer situação (não há
                // mediação: o item é único e não dá para dividir entre duas aulas).
                foreach (var equipamento in equipamentosSelecionados.Where(e => e.Exclusivo))
                {
                    bool equipamentoOcupado = await _context.ReservaEquipamentos.AnyAsync(re =>
                        re.EquipamentoId == equipamento.Id &&
                        re.Reserva.Status != StatusReserva.Cancelada &&
                        re.Reserva.DataInicio < fimInstancia &&
                        re.Reserva.DataFim > inicioInstancia);

                    if (equipamentoOcupado)
                        throw new InvalidOperationException(
                            $"Equipamento exclusivo já reservado neste horário: {equipamento.Nome} " +
                            $"({inicioInstancia:dd/MM/yyyy HH:mm} a {fimInstancia:HH:mm}). Escolha outro horário.");
                }

                var novaReserva = new Reserva
                {
                    Id = Guid.NewGuid(),
                    LaboratorioId = dto.LaboratorioId,
                    UsuarioId = dto.UsuarioId,
                    DataInicio = inicioInstancia,
                    DataFim = fimInstancia,
                    Finalidade = dto.Finalidade,
                    Observacao = dto.Observacao,
                    Status = StatusReserva.Confirmada,
                    RecorrenciaGrupoId = recorrenciaGrupoId,
                    CriadoEm = DateTime.UtcNow
                };

                novasReservas.Add(novaReserva);
                await _context.Reservas.AddAsync(novaReserva);

                // Vínculos Reserva × Equipamento (mesmos itens em todas as ocorrências)
                foreach (var equipamento in equipamentosSelecionados)
                {
                    await _context.ReservaEquipamentos.AddAsync(new ReservaEquipamento
                    {
                        ReservaId = novaReserva.Id,
                        EquipamentoId = equipamento.Id
                    });
                }
            }

            // Trilha de Auditoria LGPD
            await _context.AuditoriasLgpd.AddAsync(new AuditoriaLgpd
            {
                UsuarioId = usuario.Id,
                UsuarioEmail = usuario.Email,
                Acao = "CRIACAO_RESERVA",
                EntidadeAfetada = "Reserva",
                RegistroId = recorrenciaGrupoId?.ToString() ?? novasReservas[0].Id.ToString(),
                Detalhes = $"Reserva criada para Lab {laboratorio.Id} ({dto.Finalidade}) - Total instâncias: {novasReservas.Count}" +
                    (equipamentosSelecionados.Count > 0
                        ? $" Equipamentos: {string.Join(", ", equipamentosSelecionados.Select(e => e.Nome))}."
                        : string.Empty),
                IpOrigem = ipOrigem,
                DataHoraUtc = DateTime.UtcNow
            });

            await _context.SaveChangesAsync();
            await transaction.CommitAsync();

            // Recarrega entidades com relacionamentos para retorno formatado ordenado cronologicamente
            var ids = novasReservas.Select(r => r.Id).ToList();
            var reservasSalvas = await _context.Reservas
                .Include(r => r.Laboratorio)
                .Include(r => r.Usuario)
                .Include(r => r.ReservasEquipamentos).ThenInclude(re => re.Equipamento)
                .Where(r => ids.Contains(r.Id))
                .OrderBy(r => r.DataInicio)
                .ToListAsync();

            await NotificarRecursosPorEmailAsync(laboratorio, usuario, equipamentosSelecionados, reservasSalvas);

            return reservasSalvas.Select(MapearParaDto);
        }
        catch (DbUpdateConcurrencyException)
        {
            await transaction.RollbackAsync();
            throw new InvalidOperationException("Concorrência detectada: Outro usuário reservou este horário no mesmo instante. Por favor, tente novamente.");
        }
        catch
        {
            await transaction.RollbackAsync();
            throw;
        }
    }

    private async Task<int> ObterLimiteReservasFuturasAsync()
    {
        var limite = await _context.ConfiguracoesAgendamento
            .AsNoTracking()
            .Where(c => c.Id == ConfiguracaoAgendamento.IdPadrao)
            .Select(c => (int?)c.LimiteAgendamentosFuturos)
            .FirstOrDefaultAsync();

        return limite ?? ConfiguracaoAgendamento.LimitePadraoReservasFuturas;
    }

    private async Task NotificarRecursosPorEmailAsync(
        Laboratorio laboratorio,
        Usuario solicitante,
        List<Equipamento> equipamentosSelecionados,
        List<Reserva> reservasSalvas)
    {
        if (_emailService == null || reservasSalvas.Count == 0)
            return;

        try
        {
            var emailsLaboratorio = new[] { laboratorio.EmailNotificacao1, laboratorio.EmailNotificacao2 }
                .Where(e => !string.IsNullOrWhiteSpace(e))
                .Select(e => e!.Trim())
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();

            var horarios = string.Join("\n", reservasSalvas.Select(r =>
                $"- {r.DataInicio:dd/MM/yyyy} das {r.DataInicio:HH:mm} às {r.DataFim:HH:mm}"));

            if (equipamentosSelecionados.Count > 0)
            {
                var emailsEquipamentos = equipamentosSelecionados
                    .SelectMany(e => new[] { e.EmailNotificacao1, e.EmailNotificacao2 })
                    .Where(e => !string.IsNullOrWhiteSpace(e))
                    .Select(e => e!.Trim())
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToList();

                var destinatarios = new List<string>(emailsEquipamentos);
                destinatarios.AddRange(emailsLaboratorio);

                if (emailsEquipamentos.Count == 0 && !string.IsNullOrWhiteSpace(_emailSettings?.EmailTecnicoPadrao))
                    destinatarios.Add(_emailSettings.EmailTecnicoPadrao.Trim());

                destinatarios = destinatarios
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToList();

                if (destinatarios.Count == 0)
                    return;

                var incluiCarrinho = equipamentosSelecionados.Any(e =>
                    string.Equals(e.Id, "carrinho-notebooks", StringComparison.OrdinalIgnoreCase) ||
                    e.Nome.Contains("carrinho", StringComparison.OrdinalIgnoreCase));

                var assunto = incluiCarrinho
                    ? $"[Agenda FATEC] Solicitação de Carrinho / Equipamentos — {laboratorio.Nome}"
                    : $"[Agenda FATEC] Solicitação de Equipamentos — {laboratorio.Nome}";

                var listaEquipamentos = string.Join("\n", equipamentosSelecionados.Select(e =>
                    $"- {e.Nome}{(e.Exclusivo ? " [Exclusivo]" : string.Empty)}"));

                var corpoTexto =
                    "Uma nova solicitação de equipamentos foi registrada no Agenda FATEC.\n\n" +
                    $"Professor/Solicitante: {solicitante.Nome} ({solicitante.Email})\n" +
                    $"Laboratório/Sala: {laboratorio.Nome}\n" +
                    $"Equipamentos solicitados:\n{listaEquipamentos}\n\n" +
                    $"Horário(s):\n{horarios}\n";

                await _emailService.EnviarAsync(destinatarios, assunto, corpoTexto);
                return;
            }

            if (emailsLaboratorio.Count > 0)
            {
                var assunto = $"[Agenda FATEC] Nova reserva — {laboratorio.Nome}";
                var corpoTexto =
                    "Uma nova reserva foi confirmada no Agenda FATEC.\n\n" +
                    $"Professor/Solicitante: {solicitante.Nome} ({solicitante.Email})\n" +
                    $"Laboratório/Sala: {laboratorio.Nome}\n\n" +
                    $"Horário(s):\n{horarios}\n";

                await _emailService.EnviarAsync(emailsLaboratorio, assunto, corpoTexto);
            }
        }
        catch
        {
            // Falha no serviço de notificação não deve interferir na reserva já confirmada.
        }
    }

    // Datas das ocorrências:
    // - Admin: dias úteis (seg–sex) entre a data marcada e marca + 7*semanas.
    // - Professor: apenas a data marcada e o mesmo dia da semana seguinte.
    private static IEnumerable<DateTime> ObterDatasOcorrencias(DateTime dataInicio, bool recorrente, int totalSemanas, bool ehAdministrador)
    {
        if (!recorrente)
            return new[] { dataInicio };

        if (!ehAdministrador)
            return new[] { dataInicio, dataInicio.AddDays(7) };

        var fim = dataInicio.Date.AddDays(totalSemanas * 7);
        var datas = new List<DateTime>();
        for (var d = dataInicio.Date; d <= fim; d = d.AddDays(1))
        {
            if (d.DayOfWeek == DayOfWeek.Saturday || d.DayOfWeek == DayOfWeek.Sunday)
                continue;
            datas.Add(d.Add(dataInicio.TimeOfDay));
        }

        return datas.Count > 0 ? datas : new[] { dataInicio };
    }

    public async Task CancelarReservaAsync(Guid reservaId, Guid solicitanteId, string? justificativa = null, string? ipOrigem = null)
    {
        var solicitante = await _context.Usuarios.FindAsync(solicitanteId)
            ?? throw new KeyNotFoundException("Usuário solicitante não encontrado.");

        var reserva = await _context.Reservas
            .Include(r => r.Usuario)
            .Include(r => r.ReservasEquipamentos).ThenInclude(re => re.Equipamento)
            .FirstOrDefaultAsync(r => r.Id == reservaId)
            ?? throw new KeyNotFoundException("Reserva não encontrada.");

        // Apenas o próprio dono da reserva ou um Coordenador pode cancelar
        bool ehDono = reserva.UsuarioId == solicitanteId;
        bool ehCoordenador = solicitante.Perfil == PerfilUsuario.Coordenador;

        if (!ehDono && !ehCoordenador)
            throw new UnauthorizedAccessException("Você não possui permissão para cancelar esta reserva.");

        reserva.Status = StatusReserva.Cancelada;
        reserva.Justificativa = justificativa ?? (ehCoordenador ? "Cancelada pela coordenação" : "Cancelada pelo solicitante");
        reserva.AtualizadoEm = DateTime.UtcNow;
        reserva.RowVersion = Guid.NewGuid();

        await _context.AuditoriasLgpd.AddAsync(new AuditoriaLgpd
        {
            UsuarioId = solicitante.Id,
            UsuarioEmail = solicitante.Email,
            Acao = "CANCELAMENTO_RESERVA",
            EntidadeAfetada = "Reserva",
            RegistroId = reserva.Id.ToString(),
            Detalhes = $"Reserva cancelada por {solicitante.Nome} ({solicitante.Perfil}). Justificativa: {reserva.Justificativa}",
            IpOrigem = ipOrigem,
            DataHoraUtc = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();
    }

    private static ReservaDto MapearParaDto(Reserva reserva)
    {
        return new ReservaDto
        {
            Id = reserva.Id,
            LaboratorioId = reserva.LaboratorioId,
            LaboratorioNome = reserva.Laboratorio?.Nome ?? $"Laboratório {reserva.LaboratorioId}",
            UsuarioId = reserva.UsuarioId,
            UsuarioNome = reserva.Usuario?.Nome ?? string.Empty,
            UsuarioEmail = reserva.Usuario?.Email ?? string.Empty,
            DataInicio = reserva.DataInicio,
            DataFim = reserva.DataFim,
            Finalidade = reserva.Finalidade,
            Status = reserva.Status,
            RecorrenciaGrupoId = reserva.RecorrenciaGrupoId,
            Justificativa = reserva.Justificativa,
            Observacao = reserva.Observacao,
            CriadoEm = reserva.CriadoEm,
            ResolvidoPorCoordenadorId = reserva.ResolvidoPorCoordenadorId,
            Equipamentos = reserva.ReservasEquipamentos?
                .Where(re => re.Equipamento != null)
                .Select(re => re.Equipamento.Id)
                .ToList() ?? new List<string>()
        };
    }
}
