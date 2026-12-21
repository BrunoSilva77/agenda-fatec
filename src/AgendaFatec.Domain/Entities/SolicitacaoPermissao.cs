using AgendaFatec.Domain.Enums;

namespace AgendaFatec.Domain.Entities;

/// <summary>
/// Solicitação de um professor para agendar além do limite futuro configurado.
/// Ao ser aprovada, libera uma reserva adicional além do limite.
/// </summary>
public class SolicitacaoPermissao
{
    public Guid Id { get; set; }
    public Guid UsuarioId { get; set; }
    public StatusSolicitacaoPermissao Status { get; set; } = StatusSolicitacaoPermissao.Pendente;
    public DateTime CriadaEm { get; set; } = DateTime.UtcNow;
    public Guid? ProcessadaPorAdminId { get; set; }
    public DateTime? ProcessadaEm { get; set; }
    public DateTime? UtilizadaEm { get; set; }
    public string? Justificativa { get; set; }

    public virtual Usuario Usuario { get; set; } = null!;
}
