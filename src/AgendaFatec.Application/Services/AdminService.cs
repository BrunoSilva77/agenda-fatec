using AgendaFatec.Application.DTOs;
using AgendaFatec.Application.Helpers;
using AgendaFatec.Application.Interfaces;
using AgendaFatec.Domain.Entities;
using AgendaFatec.Domain.Enums;
using AgendaFatec.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace AgendaFatec.Application.Services;

public class AdminService : IAdminService
{
    private readonly AgendaFatecDbContext _context;
    private readonly IEmailService? _emailService;

    public AdminService(AgendaFatecDbContext context, IEmailService? emailService = null)
    {
        _context = context;
        _emailService = emailService;
    }

    public async Task<IEnumerable<UsuarioDto>> ListarUsuariosAsync()
    {
        var usuarios = await _context.Usuarios
            .AsNoTracking()
            .OrderBy(u => u.Nome)
            .ToListAsync();

        return usuarios.Select(MapearUsuario);
    }

    public async Task<UsuarioDto> AlterarPerfilAsync(Guid usuarioId, AlterarPerfilUsuarioDto dto, string? ipOrigem = null)
    {
        var solicitante = await ObterAdministradorAsync(dto.SolicitanteId);

        if (usuarioId == solicitante.Id)
            throw new InvalidOperationException("Não é possível alterar a própria permissão.");

        if (!Enum.IsDefined(typeof(PerfilUsuario), dto.Perfil))
            throw new ArgumentException("Perfil informado é inválido.");

        var usuario = await _context.Usuarios.FindAsync(usuarioId)
            ?? throw new KeyNotFoundException("Usuário não encontrado.");

        var perfilAnterior = usuario.Perfil;
        if (perfilAnterior == dto.Perfil)
            return MapearUsuario(usuario);

        usuario.Perfil = dto.Perfil;

        await _context.AuditoriasLgpd.AddAsync(new AuditoriaLgpd
        {
            UsuarioId = solicitante.Id,
            UsuarioEmail = solicitante.Email,
            Acao = "ALTERACAO_PERMISSAO_USUARIO",
            EntidadeAfetada = "Usuario",
            RegistroId = usuario.Id.ToString(),
            Detalhes = $"Permissão de {usuario.Nome} alterada de {perfilAnterior} para {dto.Perfil} por {solicitante.Nome}.",
            IpOrigem = ipOrigem,
            DataHoraUtc = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();
        return MapearUsuario(usuario);
    }

    public async Task<ConfiguracaoAgendamentoDto> ObterConfiguracaoAsync()
    {
        var config = await _context.ConfiguracoesAgendamento
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == ConfiguracaoAgendamento.IdPadrao);

        return new ConfiguracaoAgendamentoDto
        {
            LimiteAgendamentosFuturos = config?.LimiteAgendamentosFuturos
                ?? ConfiguracaoAgendamento.LimitePadraoReservasFuturas
        };
    }

    public async Task<ConfiguracaoAgendamentoDto> AtualizarConfiguracaoAsync(AtualizarConfiguracaoAgendamentoDto dto, string? ipOrigem = null)
    {
        var solicitante = await ObterAdministradorAsync(dto.SolicitanteId);

        if (dto.LimiteAgendamentosFuturos < 1 || dto.LimiteAgendamentosFuturos > 999)
            throw new ArgumentException("O limite de agendamentos futuros deve estar entre 1 e 999.");

        var config = await _context.ConfiguracoesAgendamento
            .FirstOrDefaultAsync(c => c.Id == ConfiguracaoAgendamento.IdPadrao);

        if (config == null)
        {
            config = new ConfiguracaoAgendamento { Id = ConfiguracaoAgendamento.IdPadrao };
            await _context.ConfiguracoesAgendamento.AddAsync(config);
        }

        var limiteAnterior = config.LimiteAgendamentosFuturos;
        config.LimiteAgendamentosFuturos = dto.LimiteAgendamentosFuturos;
        config.AtualizadoEm = DateTime.UtcNow;

        await _context.AuditoriasLgpd.AddAsync(new AuditoriaLgpd
        {
            UsuarioId = solicitante.Id,
            UsuarioEmail = solicitante.Email,
            Acao = "ALTERACAO_LIMITE_AGENDAMENTOS",
            EntidadeAfetada = "ConfiguracaoAgendamento",
            RegistroId = config.Id.ToString(),
            Detalhes = $"Limite de agendamentos futuros alterado de {limiteAnterior} para {config.LimiteAgendamentosFuturos} por {solicitante.Nome}.",
            IpOrigem = ipOrigem,
            DataHoraUtc = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();
        return new ConfiguracaoAgendamentoDto { LimiteAgendamentosFuturos = config.LimiteAgendamentosFuturos };
    }

    public async Task<IEnumerable<SolicitacaoPermissaoDto>> ListarSolicitacoesAsync(Guid solicitanteId)
    {
        await ObterAdministradorAsync(solicitanteId);

        var solicitacoes = await _context.SolicitacoesPermissao
            .Include(s => s.Usuario)
            .AsNoTracking()
            .OrderBy(s => s.Status == StatusSolicitacaoPermissao.Pendente ? 0 : 1)
            .ThenByDescending(s => s.CriadaEm)
            .ToListAsync();

        return solicitacoes.Select(MapearSolicitacao);
    }

    public async Task<SolicitacaoPermissaoDto> CriarSolicitacaoAsync(CriarSolicitacaoPermissaoDto dto, string? ipOrigem = null)
    {
        var usuario = await _context.Usuarios.FindAsync(dto.UsuarioId)
            ?? throw new KeyNotFoundException("Usuário não encontrado.");

        if (usuario.Perfil == PerfilUsuario.Coordenador)
            throw new InvalidOperationException("Administradores não precisam solicitar permissão para agendar.");

        var jaPendente = await _context.SolicitacoesPermissao.AnyAsync(s =>
            s.UsuarioId == usuario.Id &&
            s.Status == StatusSolicitacaoPermissao.Pendente);

        if (jaPendente)
            throw new InvalidOperationException("Já existe uma solicitação de permissão pendente para este usuário.");

        var solicitacao = new SolicitacaoPermissao
        {
            Id = Guid.NewGuid(),
            UsuarioId = usuario.Id,
            Status = StatusSolicitacaoPermissao.Pendente,
            CriadaEm = DateTime.UtcNow,
            Justificativa = string.IsNullOrWhiteSpace(dto.Justificativa)
                ? "Solicitação para agendar além do limite futuro."
                : dto.Justificativa.Trim()
        };

        await _context.SolicitacoesPermissao.AddAsync(solicitacao);

        await _context.AuditoriasLgpd.AddAsync(new AuditoriaLgpd
        {
            UsuarioId = usuario.Id,
            UsuarioEmail = usuario.Email,
            Acao = "SOLICITACAO_PERMISSAO_AGENDAMENTO",
            EntidadeAfetada = "SolicitacaoPermissao",
            RegistroId = solicitacao.Id.ToString(),
            Detalhes = $"Solicitação de permissão para exceder o limite de agendamentos futuros. Justificativa: {solicitacao.Justificativa}",
            IpOrigem = ipOrigem,
            DataHoraUtc = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();
        solicitacao.Usuario = usuario;

        await NotificarAdminsSolicitacaoPendenteAsync(usuario, solicitacao);

        return MapearSolicitacao(solicitacao);
    }

    private async Task NotificarAdminsSolicitacaoPendenteAsync(Usuario solicitante, SolicitacaoPermissao solicitacao)
    {
        if (_emailService == null)
            return;

        try
        {
            var emailsAdmins = await _context.Usuarios
                .AsNoTracking()
                .Where(u => u.Ativo && u.Perfil == PerfilUsuario.Coordenador && !string.IsNullOrWhiteSpace(u.Email))
                .Select(u => u.Email)
                .ToListAsync();

            if (emailsAdmins.Count == 0)
                return;

            var assunto = $"[Agenda FATEC] Reserva pendente — Solicitação de permissão ({solicitante.Nome})";
            var dataLocal = solicitacao.CriadaEm.ToLocalTime().ToString("dd/MM/yyyy HH:mm");
            var corpoTexto =
                "Há uma nova solicitação de permissão pendente no sistema de agendamento de laboratórios.\n\n" +
                $"Solicitante: {solicitante.Nome} ({solicitante.Email})\n" +
                $"Data/hora da solicitação: {dataLocal}\n" +
                $"Justificativa: {solicitacao.Justificativa}\n\n" +
                "Acesse o Painel do Coordenador para aprovar ou recusar esta solicitação.";

            await _emailService.EnviarAsync(emailsAdmins, assunto, corpoTexto);
        }
        catch
        {
            // Não impede o retorno da solicitação já persistida no banco.
        }
    }

    public async Task<SolicitacaoPermissaoDto> ResolverSolicitacaoAsync(Guid id, ResolverSolicitacaoPermissaoDto dto, string? ipOrigem = null)
    {
        var administrador = await ObterAdministradorAsync(dto.AdministradorId);

        var solicitacao = await _context.SolicitacoesPermissao
            .Include(s => s.Usuario)
            .FirstOrDefaultAsync(s => s.Id == id)
            ?? throw new KeyNotFoundException("Solicitação de permissão não encontrada.");

        if (solicitacao.Status != StatusSolicitacaoPermissao.Pendente)
            throw new InvalidOperationException("Esta solicitação já foi processada.");

        solicitacao.Status = dto.Aprovar
            ? StatusSolicitacaoPermissao.Aprovada
            : StatusSolicitacaoPermissao.Recusada;
        solicitacao.ProcessadaPorAdminId = administrador.Id;
        solicitacao.ProcessadaEm = DateTime.UtcNow;
        if (!string.IsNullOrWhiteSpace(dto.Justificativa))
            solicitacao.Justificativa = dto.Justificativa.Trim();

        await _context.AuditoriasLgpd.AddAsync(new AuditoriaLgpd
        {
            UsuarioId = administrador.Id,
            UsuarioEmail = administrador.Email,
            Acao = "RESOLUCAO_SOLICITACAO_PERMISSAO",
            EntidadeAfetada = "SolicitacaoPermissao",
            RegistroId = solicitacao.Id.ToString(),
            Detalhes = $"Solicitação de {solicitacao.Usuario.Nome} {(dto.Aprovar ? "aprovada" : "recusada")} por {administrador.Nome}.",
            IpOrigem = ipOrigem,
            DataHoraUtc = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();
        return MapearSolicitacao(solicitacao);
    }

    public async Task<IEnumerable<string>> ListarEmailsNotificacaoAsync()
    {
        return await EmailNotificacaoHelper.ListarSugestoesAsync(_context);
    }

    private async Task<Usuario> ObterAdministradorAsync(Guid solicitanteId)
    {
        var solicitante = await _context.Usuarios.FindAsync(solicitanteId)
            ?? throw new UnauthorizedAccessException("Solicitante não identificado.");

        if (solicitante.Perfil != PerfilUsuario.Coordenador)
            throw new UnauthorizedAccessException("Apenas administradores podem executar esta ação.");

        return solicitante;
    }

    private static UsuarioDto MapearUsuario(Usuario usuario) => new()
    {
        Id = usuario.Id,
        Nome = usuario.Nome,
        Email = usuario.Email,
        Perfil = usuario.Perfil,
        Ativo = usuario.Ativo
    };

    private static SolicitacaoPermissaoDto MapearSolicitacao(SolicitacaoPermissao solicitacao) => new()
    {
        Id = solicitacao.Id,
        UsuarioId = solicitacao.UsuarioId,
        UsuarioNome = solicitacao.Usuario?.Nome ?? string.Empty,
        UsuarioEmail = solicitacao.Usuario?.Email ?? string.Empty,
        Status = solicitacao.Status,
        CriadaEm = solicitacao.CriadaEm,
        ProcessadaEm = solicitacao.ProcessadaEm,
        UtilizadaEm = solicitacao.UtilizadaEm,
        Justificativa = solicitacao.Justificativa
    };
}
