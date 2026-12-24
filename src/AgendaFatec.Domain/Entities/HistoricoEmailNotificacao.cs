namespace AgendaFatec.Domain.Entities;

/// <summary>
/// Histórico de e-mails já utilizados nos campos de notificação de recursos
/// (laboratórios e equipamentos), permitindo sugerir endereços anteriores ao administrador.
/// </summary>
public class HistoricoEmailNotificacao
{
    public int Id { get; set; }

    /// <summary>
    /// Endereço de e-mail normalizado em minúsculas (único no histórico).
    /// </summary>
    public string Email { get; set; } = string.Empty;

    /// <summary>
    /// Data/hora UTC do uso mais recente deste endereço em algum recurso.
    /// </summary>
    public DateTime UltimoUsoEm { get; set; } = DateTime.UtcNow;
}
