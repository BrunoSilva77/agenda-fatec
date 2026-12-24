using System.Net;
using System.Net.Mail;
using System.Net.Mime;
using System.Text;
using AgendaFatec.Application.Interfaces;
using AgendaFatec.Application.Options;
using Microsoft.Extensions.Logging;

namespace AgendaFatec.Application.Services;

/// <summary>
/// Implementação SMTP padrão do envio de e-mails institucionais.
/// Em ambiente sem SMTP configurado (Habilitado = false ou Host vazio),
/// apenas registra o conteúdo em log sem lançar exceções.
/// </summary>
public class SmtpEmailService : IEmailService
{
    private readonly EmailSettings _settings;
    private readonly ILogger<SmtpEmailService>? _logger;

    public SmtpEmailService(EmailSettings settings, ILogger<SmtpEmailService>? logger = null)
    {
        _settings = settings;
        _logger = logger;
    }

    public async Task EnviarAsync(
        IEnumerable<string> destinatarios,
        string assunto,
        string corpoTexto,
        string? corpoHtml = null,
        CancellationToken cancellationToken = default)
    {
        var lista = destinatarios
            .Where(d => !string.IsNullOrWhiteSpace(d))
            .Select(d => d.Trim())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        if (lista.Count == 0)
            return;

        if (!_settings.Habilitado || string.IsNullOrWhiteSpace(_settings.Host))
        {
            _logger?.LogInformation(
                "[EMAIL SIMULADO - SMTP DESABILITADO] Para: {Destinatarios} | Assunto: {Assunto} | Mensagem: {Corpo}",
                string.Join(", ", lista),
                assunto,
                corpoTexto);
            return;
        }

        try
        {
            using var mensagem = new MailMessage
            {
                From = new MailAddress(_settings.RemetenteEmail, _settings.RemetenteNome, Encoding.UTF8),
                Subject = assunto,
                SubjectEncoding = Encoding.UTF8,
                Body = corpoTexto,
                BodyEncoding = Encoding.UTF8,
                IsBodyHtml = false
            };

            foreach (var destino in lista)
                mensagem.To.Add(destino);

            if (!string.IsNullOrWhiteSpace(corpoHtml))
            {
                var viewHtml = AlternateView.CreateAlternateViewFromString(
                    corpoHtml,
                    Encoding.UTF8,
                    MediaTypeNames.Text.Html);
                mensagem.AlternateViews.Add(viewHtml);
            }

            using var smtp = new SmtpClient(_settings.Host, _settings.Porta)
            {
                EnableSsl = _settings.UsarSsl,
                DeliveryMethod = SmtpDeliveryMethod.Network,
                Timeout = 10000
            };

            if (!string.IsNullOrWhiteSpace(_settings.Usuario))
            {
                smtp.UseDefaultCredentials = false;
                smtp.Credentials = new NetworkCredential(_settings.Usuario, _settings.Senha);
            }

            await smtp.SendMailAsync(mensagem, cancellationToken);

            _logger?.LogInformation(
                "E-mail de notificação enviado para {Destinatarios} | Assunto: {Assunto}",
                string.Join(", ", lista),
                assunto);
        }
        catch (Exception ex)
        {
            // Falha de rede/SMTP não deve reverter ou travar reservas/solicitações já salvas.
            _logger?.LogError(
                ex,
                "Falha ao enviar e-mail de notificação para {Destinatarios} | Assunto: {Assunto}",
                string.Join(", ", lista),
                assunto);
        }
    }
}
