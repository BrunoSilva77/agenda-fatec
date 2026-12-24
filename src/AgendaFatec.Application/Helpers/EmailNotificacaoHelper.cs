using System.Net.Mail;
using AgendaFatec.Domain.Entities;
using AgendaFatec.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace AgendaFatec.Application.Helpers;

/// <summary>
/// Validação, normalização e histórico dos até dois e-mails de notificação por recurso.
/// </summary>
public static class EmailNotificacaoHelper
{
    private const int TamanhoMaximoEmail = 150;

    /// <summary>
    /// Normaliza e valida até dois e-mails opcionais de notificação.
    /// - Trim + lowercase
    /// - Promove email2 para email1 se email1 vier vazio
    /// - Remove duplicata caso ambos sejam iguais
    /// </summary>
    public static (string? Email1, string? Email2) NormalizarParEmails(string? email1, string? email2)
    {
        var e1 = NormalizarEValidar(email1);
        var e2 = NormalizarEValidar(email2);

        if (e1 == null && e2 != null)
        {
            e1 = e2;
            e2 = null;
        }

        if (e1 != null && e2 != null && string.Equals(e1, e2, StringComparison.OrdinalIgnoreCase))
            e2 = null;

        return (e1, e2);
    }

    public static string? NormalizarEValidar(string? valor)
    {
        var limpo = valor?.Trim().ToLowerInvariant();
        if (string.IsNullOrEmpty(limpo))
            return null;

        if (limpo.Length > TamanhoMaximoEmail)
            throw new ArgumentException($"O e-mail de notificação deve ter no máximo {TamanhoMaximoEmail} caracteres.");

        try
        {
            var parsed = new MailAddress(limpo);
            var partes = limpo.Split('@');
            if (!string.Equals(parsed.Address, limpo, StringComparison.OrdinalIgnoreCase) ||
                partes.Length != 2 ||
                !partes[1].Contains('.') ||
                partes[1].StartsWith('.') ||
                partes[1].EndsWith('.'))
            {
                throw new ArgumentException($"E-mail de notificação inválido: \"{valor?.Trim()}\".");
            }
        }
        catch (FormatException)
        {
            throw new ArgumentException($"E-mail de notificação inválido: \"{valor?.Trim()}\".");
        }

        return limpo;
    }

    /// <summary>
    /// Registra ou atualiza os e-mails utilizados no histórico para sugestões futuras.
    /// Não chama SaveChangesAsync — persiste junto da operação principal.
    /// </summary>
    public static async Task RegistrarHistoricoAsync(AgendaFatecDbContext context, params string?[] emails)
    {
        var unicos = emails
            .Where(e => !string.IsNullOrWhiteSpace(e))
            .Select(e => e!.Trim().ToLowerInvariant())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        if (unicos.Count == 0)
            return;

        var existentes = await context.HistoricoEmailsNotificacao
            .Where(h => unicos.Contains(h.Email))
            .ToListAsync();

        var agora = DateTime.UtcNow;
        foreach (var email in unicos)
        {
            var registro = existentes.FirstOrDefault(h =>
                string.Equals(h.Email, email, StringComparison.OrdinalIgnoreCase));

            if (registro != null)
            {
                registro.UltimoUsoEm = agora;
            }
            else
            {
                await context.HistoricoEmailsNotificacao.AddAsync(new HistoricoEmailNotificacao
                {
                    Email = email,
                    UltimoUsoEm = agora
                });
            }
        }
    }

    /// <summary>
    /// Retorna e-mails já cadastrados anteriormente (histórico + e-mails atualmente vinculados
    /// em laboratórios e equipamentos), ordenados pelos mais recentes primeiro.
    /// </summary>
    public static async Task<List<string>> ListarSugestoesAsync(AgendaFatecDbContext context)
    {
        var historico = await context.HistoricoEmailsNotificacao
            .AsNoTracking()
            .OrderByDescending(h => h.UltimoUsoEm)
            .Select(h => h.Email)
            .ToListAsync();

        var labs = await context.Laboratorios
            .AsNoTracking()
            .Where(l => l.EmailNotificacao1 != null || l.EmailNotificacao2 != null)
            .Select(l => new { l.EmailNotificacao1, l.EmailNotificacao2 })
            .ToListAsync();

        var equipamentos = await context.Equipamentos
            .AsNoTracking()
            .Where(e => e.EmailNotificacao1 != null || e.EmailNotificacao2 != null)
            .Select(e => new { e.EmailNotificacao1, e.EmailNotificacao2 })
            .ToListAsync();

        var resultado = new List<string>();
        var vistos = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        void Adicionar(string? email)
        {
            var limpo = email?.Trim().ToLowerInvariant();
            if (!string.IsNullOrEmpty(limpo) && vistos.Add(limpo))
                resultado.Add(limpo);
        }

        foreach (var email in historico) Adicionar(email);
        foreach (var lab in labs)
        {
            Adicionar(lab.EmailNotificacao1);
            Adicionar(lab.EmailNotificacao2);
        }
        foreach (var eq in equipamentos)
        {
            Adicionar(eq.EmailNotificacao1);
            Adicionar(eq.EmailNotificacao2);
        }

        return resultado;
    }
}
