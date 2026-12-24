using AgendaFatec.Application.DTOs;
using AgendaFatec.Application.Helpers;
using AgendaFatec.Application.Interfaces;
using AgendaFatec.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace AgendaFatec.Application.Services;

public class LaboratorioService : ILaboratorioService
{
    private readonly AgendaFatecDbContext _context;

    public LaboratorioService(AgendaFatecDbContext context)
    {
        _context = context;
    }

    public async Task<IEnumerable<LaboratorioDto>> ListarLaboratoriosAsync()
    {
        var labs = await _context.Laboratorios
            .AsNoTracking()
            .OrderBy(l => l.Id)
            .ToListAsync();

        return labs.Select(MapearParaDto);
    }

    public async Task<LaboratorioDto?> ObterPorIdAsync(int id)
    {
        var lab = await _context.Laboratorios.FindAsync(id);
        return lab == null ? null : MapearParaDto(lab);
    }

    public async Task<LaboratorioDto> CriarAsync(CriarLaboratorioDto dto, string? ipOrigem = null)
    {
        // Autorização: somente Coordenador/Administrador (identidade vinda do SIGA) pode cadastrar salas
        var solicitante = await _context.Usuarios.FindAsync(dto.SolicitanteId);
        if (solicitante == null || solicitante.Perfil != Domain.Enums.PerfilUsuario.Coordenador)
            throw new UnauthorizedAccessException("Apenas usuários com perfil de Coordenador/Administrador possuem autorização para cadastrar novas salas.");

        var nome = dto.Nome?.Trim();
        if (string.IsNullOrWhiteSpace(nome)) throw new ArgumentException("Informe o nome do laboratório.");
        if (nome.Length > 100) throw new ArgumentException("O nome do laboratório deve ter no máximo 100 caracteres.");
        if (dto.Capacidade < 1) throw new ArgumentException("A capacidade deve ser maior que zero.");

        var duplicado = await _context.Laboratorios
            .AsNoTracking()
            .AnyAsync(l => l.Nome.ToLower() == nome.ToLower());
        if (duplicado)
            throw new InvalidOperationException($"Já existe uma sala cadastrada com o nome \"{nome}\".");

        var perfilNormalizado = NormalizarPerfil(dto.Perfil, dto.CompartilhadoEtec);
        var (email1, email2) = EmailNotificacaoHelper.NormalizarParEmails(dto.EmailNotificacao1, dto.EmailNotificacao2);

        var laboratorio = new AgendaFatec.Domain.Entities.Laboratorio
        {
            Nome = nome,
            Capacidade = dto.Capacidade,
            CompartilhadoEtec = !string.Equals(perfilNormalizado, "Fatec", StringComparison.OrdinalIgnoreCase),
            Perfil = perfilNormalizado,
            Cor = NormalizarCor(dto.Cor),
            Ativo = true,
            EmailNotificacao1 = email1,
            EmailNotificacao2 = email2
        };

        _context.Laboratorios.Add(laboratorio);
        await EmailNotificacaoHelper.RegistrarHistoricoAsync(_context, email1, email2);
        await _context.SaveChangesAsync();

        await _context.AuditoriasLgpd.AddAsync(new AgendaFatec.Domain.Entities.AuditoriaLgpd
        {
            UsuarioId = solicitante.Id,
            UsuarioEmail = solicitante.Email,
            Acao = "CADASTRO_LABORATORIO",
            EntidadeAfetada = "Laboratorio",
            RegistroId = laboratorio.Id.ToString(),
            Detalhes = $"Sala \"{laboratorio.Nome}\" (id {laboratorio.Id}) cadastrada pela Coordenação (capacidade {laboratorio.Capacidade}, perfil {laboratorio.Perfil}).",
            IpOrigem = ipOrigem,
            DataHoraUtc = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();

        return MapearParaDto(laboratorio);
    }

    public async Task<LaboratorioDto> AtualizarAsync(int id, AtualizarLaboratorioDto dto, string? ipOrigem = null)
    {
        var solicitante = await _context.Usuarios.FindAsync(dto.SolicitanteId);
        if (solicitante == null || solicitante.Perfil != Domain.Enums.PerfilUsuario.Coordenador)
            throw new UnauthorizedAccessException("Apenas usuários com perfil de Coordenador/Administrador possuem autorização para editar salas.");

        var laboratorio = await _context.Laboratorios.FindAsync(id)
            ?? throw new KeyNotFoundException($"Laboratório {id} não encontrado.");

        var nome = dto.Nome?.Trim();
        if (string.IsNullOrWhiteSpace(nome)) throw new ArgumentException("Informe o nome do laboratório.");
        if (nome.Length > 100) throw new ArgumentException("O nome do laboratório deve ter no máximo 100 caracteres.");
        if (dto.Capacidade < 1) throw new ArgumentException("A capacidade deve ser maior que zero.");

        var duplicado = await _context.Laboratorios
            .AsNoTracking()
            .AnyAsync(l => l.Id != id && l.Nome.ToLower() == nome.ToLower());
        if (duplicado)
            throw new InvalidOperationException($"Já existe outra sala cadastrada com o nome \"{nome}\".");

        var perfilNormalizado = NormalizarPerfil(dto.Perfil, dto.CompartilhadoEtec);
        var corNormalizada = NormalizarCor(dto.Cor);
        var (email1, email2) = EmailNotificacaoHelper.NormalizarParEmails(dto.EmailNotificacao1, dto.EmailNotificacao2);

        var nomeAnterior = laboratorio.Nome;
        laboratorio.Nome = nome;
        laboratorio.Capacidade = dto.Capacidade;
        laboratorio.Perfil = perfilNormalizado;
        laboratorio.CompartilhadoEtec = !string.Equals(perfilNormalizado, "Fatec", StringComparison.OrdinalIgnoreCase);
        laboratorio.Cor = corNormalizada;
        laboratorio.EmailNotificacao1 = email1;
        laboratorio.EmailNotificacao2 = email2;

        await EmailNotificacaoHelper.RegistrarHistoricoAsync(_context, email1, email2);

        await _context.AuditoriasLgpd.AddAsync(new AgendaFatec.Domain.Entities.AuditoriaLgpd
        {
            UsuarioId = solicitante.Id,
            UsuarioEmail = solicitante.Email,
            Acao = "EDICAO_LABORATORIO",
            EntidadeAfetada = "Laboratorio",
            RegistroId = laboratorio.Id.ToString(),
            Detalhes = $"Sala \"{nomeAnterior}\" (id {laboratorio.Id}) atualizada pela Coordenação para \"{laboratorio.Nome}\" " +
                $"(capacidade {laboratorio.Capacidade}, perfil {laboratorio.Perfil}).",
            IpOrigem = ipOrigem,
            DataHoraUtc = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();
        return MapearParaDto(laboratorio);
    }

    private static LaboratorioDto MapearParaDto(AgendaFatec.Domain.Entities.Laboratorio l) => new()
    {
        Id = l.Id,
        Nome = l.Nome,
        CompartilhadoEtec = l.CompartilhadoEtec,
        Capacidade = l.Capacidade,
        Ativo = l.Ativo,
        Perfil = l.Perfil,
        Cor = l.Cor,
        EmailNotificacao1 = l.EmailNotificacao1,
        EmailNotificacao2 = l.EmailNotificacao2
    };

    /// <summary>Perfil aceito: "Fatec", "ETEC" ou "Fatec/ETEC" (case-insensitive). Inválido → deriva de CompartilhadoEtec.</summary>
    private static string NormalizarPerfil(string? perfil, bool compartilhadoEtec)
    {
        var valor = perfil?.Trim();
        if (string.Equals(valor, "ETEC", StringComparison.OrdinalIgnoreCase)) return "ETEC";
        if (string.Equals(valor, "Fatec/ETEC", StringComparison.OrdinalIgnoreCase)) return "Fatec/ETEC";
        if (string.Equals(valor, "Fatec", StringComparison.OrdinalIgnoreCase)) return "Fatec";
        return compartilhadoEtec ? "Fatec/ETEC" : "Fatec";
    }

    /// <summary>Cor aceita no formato #rrggbb. Vazia → null (cor institucional fixa).</summary>
    private static string? NormalizarCor(string? cor)
    {
        var valor = cor?.Trim();
        if (string.IsNullOrEmpty(valor)) return null;
        if (!System.Text.RegularExpressions.Regex.IsMatch(valor, "^#[0-9a-fA-F]{6}$"))
            throw new ArgumentException("A cor da sala deve estar no formato hexadecimal #rrggbb.");
        return valor.ToLowerInvariant();
    }
    public async Task<IEnumerable<SlotHorarioDto>> ObterGradeLaboratorioAsync(int laboratorioId)
    {
        var lab = await _context.Laboratorios
            .Include(l => l.SlotsHorario)
            .FirstOrDefaultAsync(l => l.Id == laboratorioId)
            ?? throw new KeyNotFoundException($"Laboratório {laboratorioId} não encontrado.");

        var slotsCustomizados = lab.SlotsHorario.Where(s => s.Ativo).OrderBy(s => s.HoraInicio).ToList();

        // Se tem grade customizada (ex: horários ETEC), retorna os slots específicos
        if (slotsCustomizados.Any())
        {
            return slotsCustomizados.Select(s => new SlotHorarioDto
            {
                Id = s.Id,
                LaboratorioId = s.LaboratorioId,
                Turno = s.Turno,
                HoraInicio = s.HoraInicio,
                HoraFim = s.HoraFim,
                Descricao = s.Descricao,
                ExclusivoEtec = s.ExclusivoEtec,
                Ativo = s.Ativo
            });
        }

        // Caso contrário, retorna a grade padrão global da Fatec (mais os blocos ETEC da tarde
        // quando a sala é compartilhada com a ETEC)
        // Ordenação em memória: o SQLite não suporta ORDER BY em TimeSpan
        var slotsPadrao = await _context.SlotsHorario
            .Where(s => s.LaboratorioId == null && s.Ativo &&
                        (!s.ExclusivoEtec || lab.CompartilhadoEtec))
            .ToListAsync();

        slotsPadrao = slotsPadrao.OrderBy(s => s.HoraInicio).ToList();

        return slotsPadrao.Select(s => new SlotHorarioDto
        {
            Id = s.Id,
            LaboratorioId = s.LaboratorioId,
            Turno = s.Turno,
            HoraInicio = s.HoraInicio,
            HoraFim = s.HoraFim,
            Descricao = s.Descricao,
            ExclusivoEtec = s.ExclusivoEtec,
            Ativo = s.Ativo
        });
    }

    public async Task ExcluirAsync(int laboratorioId, Guid solicitanteId, string? ipOrigem)
    {
        // Autorização: somente Coordenador/Administrador (identidade vinda do SIGA) pode excluir salas
        var solicitante = await _context.Usuarios.FindAsync(solicitanteId);
        if (solicitante == null || solicitante.Perfil != Domain.Enums.PerfilUsuario.Coordenador)
            throw new UnauthorizedAccessException("Apenas usuários com perfil de Coordenador/Administrador possuem autorização para excluir salas.");

        var laboratorio = await _context.Laboratorios.FindAsync(laboratorioId)
            ?? throw new KeyNotFoundException($"Laboratório {laboratorioId} não encontrado.");

        // O FK LaboratorioId em Reservas é DeleteBehavior.Restrict: o banco recusa a
        // exclusão da sala enquanto existir QUALQUER reserva apontando para ela —
        // inclusive as canceladas, que fazem parte da trilha de auditoria LGPD.
        var totalReservas = await _context.Reservas
            .CountAsync(r => r.LaboratorioId == laboratorioId);

        if (totalReservas > 0)
        {
            var ativas = await _context.Reservas
                .CountAsync(r => r.LaboratorioId == laboratorioId && r.Status != Domain.Enums.StatusReserva.Cancelada);

            throw new InvalidOperationException(
                $"A sala \"{laboratorio.Nome}\" possui {totalReservas} reserva(s) no histórico" +
                (ativas > 0 ? $", das quais {ativas} ainda ativa(s)" : string.Empty) +
                ". O histórico é preservado para a auditoria LGPD, então a sala não pode ser excluída.");
        }

        // Grade customizada da sala (ex: blocos ETEC) — some junto, senão fica órfã.
        // O FK de SlotsHorario é Cascade, então o banco também removeria em cascata.
        var slotsCustomizados = await _context.SlotsHorario
            .Where(s => s.LaboratorioId == laboratorioId)
            .ToListAsync();
        if (slotsCustomizados.Count > 0)
            _context.SlotsHorario.RemoveRange(slotsCustomizados);

        _context.Laboratorios.Remove(laboratorio);

        // Trilha de Auditoria LGPD — registra a remoção estrutural da sala
        await _context.AuditoriasLgpd.AddAsync(new AgendaFatec.Domain.Entities.AuditoriaLgpd
        {
            UsuarioId = solicitante.Id,
            UsuarioEmail = solicitante.Email,
            Acao = "EXCLUSAO_LABORATORIO",
            EntidadeAfetada = "Laboratorio",
            RegistroId = laboratorio.Id.ToString(),
            Detalhes = $"Sala \"{laboratorio.Nome}\" (id {laboratorio.Id}) excluída pela Coordenação. " +
                $"Grade customizada removida: {slotsCustomizados.Count} slot(s). " +
                "Sem reservas no histórico (exigência do FK Restrict).",
            IpOrigem = ipOrigem,
            DataHoraUtc = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();
    }
}
