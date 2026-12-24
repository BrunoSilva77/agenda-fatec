namespace AgendaFatec.Application.Interfaces;

/// <summary>
/// Abstração para envio de e-mails de notificação (admin e técnicos de recursos).
/// </summary>
public interface IEmailService
{
    Task EnviarAsync(
        IEnumerable<string> destinatarios,
        string assunto,
        string corpoTexto,
        string? corpoHtml = null,
        CancellationToken cancellationToken = default);
}
