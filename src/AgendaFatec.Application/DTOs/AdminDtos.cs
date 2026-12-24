using AgendaFatec.Domain.Enums;

namespace AgendaFatec.Application.DTOs;

public class UsuarioDto
{
    public Guid Id { get; set; }
    public string Nome { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public PerfilUsuario Perfil { get; set; }
    public bool Ativo { get; set; }
}

public class AlterarPerfilUsuarioDto
{
    public Guid SolicitanteId { get; set; }
    public PerfilUsuario Perfil { get; set; }
}

public class ConfiguracaoAgendamentoDto
{
    public int LimiteAgendamentosFuturos { get; set; }
}

public class AtualizarConfiguracaoAgendamentoDto
{
    public Guid SolicitanteId { get; set; }
    public int LimiteAgendamentosFuturos { get; set; }
}

public class CriarSolicitacaoPermissaoDto
{
    public Guid UsuarioId { get; set; }
    public string? Justificativa { get; set; }
}

public class ResolverSolicitacaoPermissaoDto
{
    public Guid AdministradorId { get; set; }
    public bool Aprovar { get; set; }
    public string? Justificativa { get; set; }
}

public class SolicitacaoPermissaoDto
{
    public Guid Id { get; set; }
    public Guid UsuarioId { get; set; }
    public string UsuarioNome { get; set; } = string.Empty;
    public string UsuarioEmail { get; set; } = string.Empty;
    public StatusSolicitacaoPermissao Status { get; set; }
    public DateTime CriadaEm { get; set; }
    public DateTime? ProcessadaEm { get; set; }
    public DateTime? UtilizadaEm { get; set; }
    public string? Justificativa { get; set; }
}
