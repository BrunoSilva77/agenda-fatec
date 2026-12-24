namespace AgendaFatec.Domain.Enums;

/// <summary>
/// Status do ciclo de vida de uma solicitação de reserva de laboratório.
/// </summary>
public enum StatusReserva
{
    /// <summary>
    /// Reserva confirmada e garantida (modelo First-Come, First-Served).
    /// </summary>
    Confirmada = 1,

    /// <summary>
    /// Legado: mantido apenas por compatibilidade com registros antigos no banco.
    /// Novos conflitos de horário são sempre recusados na criação.
    /// </summary>
    EmConflito = 2,

    /// <summary>
    /// Reserva cancelada pelo solicitante ou revogada pela coordenação.
    /// </summary>
    Cancelada = 3,

    /// <summary>
    /// Reserva pendente de autorização especial quando aplicável.
    /// </summary>
    PendenteCoordenacao = 4
}
