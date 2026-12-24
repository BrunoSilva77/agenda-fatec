namespace AgendaFatec.Application.Options;

/// <summary>
/// Configurações de disparo de e-mail SMTP (seção "Email" do appsettings.json).
/// Quando Habilitado = false ou Host vazio, os envios são apenas registrados em log
/// para não interromper o uso local ou em homologação sem servidor SMTP.
/// </summary>
public class EmailSettings
{
    public const string Secao = "Email";

    public bool Habilitado { get; set; } = false;
    public string Host { get; set; } = string.Empty;
    public int Porta { get; set; } = 587;
    public bool UsarSsl { get; set; } = true;
    public string Usuario { get; set; } = string.Empty;
    public string Senha { get; set; } = string.Empty;
    public string RemetenteEmail { get; set; } = "nao-responda@fatec.sp.gov.br";
    public string RemetenteNome { get; set; } = "Agenda Fatec Araçatuba";

    /// <summary>
    /// E-mail padrão do técnico (fallback quando o equipamento solicitado não tem
    /// e-mails de notificação próprios cadastrados).
    /// </summary>
    public string? EmailTecnicoPadrao { get; set; }
}
