using AgendaFatec.Application.DTOs;

namespace AgendaFatec.Application.Interfaces;

public interface IAdminService
{
    Task<IEnumerable<UsuarioDto>> ListarUsuariosAsync();
    Task<UsuarioDto> AlterarPerfilAsync(Guid usuarioId, AlterarPerfilUsuarioDto dto, string? ipOrigem = null);
    Task<ConfiguracaoAgendamentoDto> ObterConfiguracaoAsync();
    Task<ConfiguracaoAgendamentoDto> AtualizarConfiguracaoAsync(AtualizarConfiguracaoAgendamentoDto dto, string? ipOrigem = null);
    Task<IEnumerable<SolicitacaoPermissaoDto>> ListarSolicitacoesAsync(Guid solicitanteId);
    Task<SolicitacaoPermissaoDto> CriarSolicitacaoAsync(CriarSolicitacaoPermissaoDto dto, string? ipOrigem = null);
    Task<SolicitacaoPermissaoDto> ResolverSolicitacaoAsync(Guid id, ResolverSolicitacaoPermissaoDto dto, string? ipOrigem = null);
    Task<IEnumerable<string>> ListarEmailsNotificacaoAsync();
}
