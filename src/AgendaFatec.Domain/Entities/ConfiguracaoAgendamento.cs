namespace AgendaFatec.Domain.Entities;

/// <summary>
/// Configurações administrativas de agendamento.
/// </summary>
public class ConfiguracaoAgendamento
{
    public const int IdPadrao = 1;
    public const int LimitePadraoReservasFuturas = 20;

    public int Id { get; set; } = IdPadrao;

    /// <summary>
    /// Quantidade máxima de reservas futuras ativas por professor.
    /// Administradores ficam isentos do limite.
    /// </summary>
    public int LimiteAgendamentosFuturos { get; set; } = LimitePadraoReservasFuturas;

    public DateTime? AtualizadoEm { get; set; }
}
