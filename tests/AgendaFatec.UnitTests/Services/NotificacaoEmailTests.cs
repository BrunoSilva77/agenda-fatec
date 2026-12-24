using AgendaFatec.Application.DTOs;
using AgendaFatec.Application.Interfaces;
using AgendaFatec.Application.Options;
using AgendaFatec.Application.Services;
using AgendaFatec.UnitTests.Helpers;
using FluentAssertions;
using Moq;
using Xunit;

namespace AgendaFatec.UnitTests.Services;

public class NotificacaoEmailTests
{
    private readonly Guid _professorId = Guid.Parse("11111111-1111-1111-1111-111111111111");
    private readonly Guid _coordenadorId = Guid.Parse("33333333-3333-3333-3333-333333333333");

    [Fact]
    public async Task CriarSolicitacaoPermissao_DeveNotificarAdministradoresPorEmail()
    {
        // Arrange
        var context = TestDbContextFactory.CreateInMemoryDbContext(nameof(CriarSolicitacaoPermissao_DeveNotificarAdministradoresPorEmail));
        var envios = new List<(List<string> Destinatarios, string Assunto, string Corpo)>();
        var emailMock = new Mock<IEmailService>();
        emailMock
            .Setup(e => e.EnviarAsync(
                It.IsAny<IEnumerable<string>>(),
                It.IsAny<string>(),
                It.IsAny<string>(),
                It.IsAny<string?>(),
                It.IsAny<CancellationToken>()))
            .Callback<IEnumerable<string>, string, string, string?, CancellationToken>((dest, assunto, corpo, _, _) =>
                envios.Add((dest.ToList(), assunto, corpo)))
            .Returns(Task.CompletedTask);

        var adminService = new AdminService(context, emailMock.Object);

        // Act
        await adminService.CriarSolicitacaoAsync(new CriarSolicitacaoPermissaoDto
        {
            UsuarioId = _professorId,
            Justificativa = "Preciso agendar aula de revisão para a turma do 6º ciclo."
        });

        // Assert
        envios.Should().HaveCount(1);
        envios[0].Destinatarios.Should().Contain("oliveira@fatec.sp.gov.br");
        envios[0].Assunto.Should().Contain("Reserva pendente");
        envios[0].Corpo.Should().Contain("Prof. Silva");
        envios[0].Corpo.Should().Contain("revisão para a turma");
    }

    [Fact]
    public async Task CriarReservaComCarrinho_DeveNotificarEmailsConfiguradosNoEquipamentoELaboratorioSemDuplicar()
    {
        // Arrange
        var context = TestDbContextFactory.CreateInMemoryDbContext(nameof(CriarReservaComCarrinho_DeveNotificarEmailsConfiguradosNoEquipamentoELaboratorioSemDuplicar));
        var equipService = new EquipamentoService(context);
        var labService = new LaboratorioService(context);

        await equipService.AtualizarAsync("carrinho-notebooks", new AtualizarEquipamentoDto
        {
            SolicitanteId = _coordenadorId,
            Nome = "Carrinho de notebooks",
            Detalhe = "Uso compartilhado",
            Exclusivo = true,
            EmailNotificacao1 = "tecnico1@fatec.sp.gov.br",
            EmailNotificacao2 = "tecnico2@fatec.sp.gov.br"
        });

        await labService.AtualizarAsync(9, new AtualizarLaboratorioDto
        {
            SolicitanteId = _coordenadorId,
            Nome = "Laboratório 9",
            Capacidade = 35,
            Perfil = "Fatec",
            EmailNotificacao1 = "tecnico2@fatec.sp.gov.br", // duplicado com o carrinho
            EmailNotificacao2 = "lab9@fatec.sp.gov.br"
        });

        var envios = new List<(List<string> Destinatarios, string Assunto, string Corpo)>();
        var emailMock = new Mock<IEmailService>();
        emailMock
            .Setup(e => e.EnviarAsync(
                It.IsAny<IEnumerable<string>>(),
                It.IsAny<string>(),
                It.IsAny<string>(),
                It.IsAny<string?>(),
                It.IsAny<CancellationToken>()))
            .Callback<IEnumerable<string>, string, string, string?, CancellationToken>((dest, assunto, corpo, _, _) =>
                envios.Add((dest.ToList(), assunto, corpo)))
            .Returns(Task.CompletedTask);

        var reservaService = new ReservaService(context, emailMock.Object);
        var amanha = DateTime.Today.AddDays(1);

        // Act
        await reservaService.CriarReservaAsync(new CriarReservaDto
        {
            LaboratorioId = 9,
            UsuarioId = _professorId,
            DataInicio = amanha.AddHours(8).AddMinutes(0),
            DataFim = amanha.AddHours(9).AddMinutes(40),
            Finalidade = "Aula",
            Equipamentos = new List<string> { "carrinho-notebooks" }
        });

        // Assert
        envios.Should().HaveCount(1);
        envios[0].Destinatarios.Should().BeEquivalentTo(new[]
        {
            "tecnico1@fatec.sp.gov.br",
            "tecnico2@fatec.sp.gov.br",
            "lab9@fatec.sp.gov.br"
        });
        envios[0].Assunto.Should().Contain("Carrinho");
        envios[0].Corpo.Should().Contain("Carrinho de notebooks");
        envios[0].Corpo.Should().Contain("Laboratório 9");
    }

    [Fact]
    public async Task CriarReservaComEquipamentoSemEmailProprio_DeveUsarEmailTecnicoPadraoDeFallback()
    {
        // Arrange
        var context = TestDbContextFactory.CreateInMemoryDbContext(nameof(CriarReservaComEquipamentoSemEmailProprio_DeveUsarEmailTecnicoPadraoDeFallback));
        var envios = new List<(List<string> Destinatarios, string Assunto, string Corpo)>();
        var emailMock = new Mock<IEmailService>();
        emailMock
            .Setup(e => e.EnviarAsync(
                It.IsAny<IEnumerable<string>>(),
                It.IsAny<string>(),
                It.IsAny<string>(),
                It.IsAny<string?>(),
                It.IsAny<CancellationToken>()))
            .Callback<IEnumerable<string>, string, string, string?, CancellationToken>((dest, assunto, corpo, _, _) =>
                envios.Add((dest.ToList(), assunto, corpo)))
            .Returns(Task.CompletedTask);

        var settings = new EmailSettings { EmailTecnicoPadrao = "suporte.padrao@fatec.sp.gov.br" };
        var reservaService = new ReservaService(context, emailMock.Object, settings);
        var amanha = DateTime.Today.AddDays(1);

        // Act
        await reservaService.CriarReservaAsync(new CriarReservaDto
        {
            LaboratorioId = 10,
            UsuarioId = _professorId,
            DataInicio = amanha.AddHours(19).AddMinutes(30),
            DataFim = amanha.AddHours(21).AddMinutes(10),
            Finalidade = "Aula",
            Equipamentos = new List<string> { "projetor" }
        });

        // Assert
        envios.Should().HaveCount(1);
        envios[0].Destinatarios.Should().ContainSingle().Which.Should().Be("suporte.padrao@fatec.sp.gov.br");
        envios[0].Assunto.Should().Contain("Equipamentos");
    }

    [Fact]
    public async Task CriarReservaSemEquipamentos_QuandoLaboratorioPossuiEmails_DeveNotificarLaboratorio()
    {
        // Arrange
        var context = TestDbContextFactory.CreateInMemoryDbContext(nameof(CriarReservaSemEquipamentos_QuandoLaboratorioPossuiEmails_DeveNotificarLaboratorio));
        var labService = new LaboratorioService(context);
        await labService.AtualizarAsync(10, new AtualizarLaboratorioDto
        {
            SolicitanteId = _coordenadorId,
            Nome = "Laboratório 10",
            Capacidade = 35,
            Perfil = "Fatec",
            EmailNotificacao1 = "coord.lab10@fatec.sp.gov.br"
        });

        var envios = new List<(List<string> Destinatarios, string Assunto, string Corpo)>();
        var emailMock = new Mock<IEmailService>();
        emailMock
            .Setup(e => e.EnviarAsync(
                It.IsAny<IEnumerable<string>>(),
                It.IsAny<string>(),
                It.IsAny<string>(),
                It.IsAny<string?>(),
                It.IsAny<CancellationToken>()))
            .Callback<IEnumerable<string>, string, string, string?, CancellationToken>((dest, assunto, corpo, _, _) =>
                envios.Add((dest.ToList(), assunto, corpo)))
            .Returns(Task.CompletedTask);

        var reservaService = new ReservaService(context, emailMock.Object);
        var amanha = DateTime.Today.AddDays(1);

        // Act
        await reservaService.CriarReservaAsync(new CriarReservaDto
        {
            LaboratorioId = 10,
            UsuarioId = _professorId,
            DataInicio = amanha.AddHours(9).AddMinutes(20),
            DataFim = amanha.AddHours(11).AddMinutes(0),
            Finalidade = "Aula"
        });

        // Assert
        envios.Should().HaveCount(1);
        envios[0].Destinatarios.Should().ContainSingle().Which.Should().Be("coord.lab10@fatec.sp.gov.br");
        envios[0].Assunto.Should().Contain("Nova reserva");
    }

    [Fact]
    public async Task FalhaNoServicoDeEmail_NaoDeveImpedirCriacaoDeReservaNemSolicitacao()
    {
        // Arrange
        var context = TestDbContextFactory.CreateInMemoryDbContext(nameof(FalhaNoServicoDeEmail_NaoDeveImpedirCriacaoDeReservaNemSolicitacao));
        var emailMock = new Mock<IEmailService>();
        emailMock
            .Setup(e => e.EnviarAsync(
                It.IsAny<IEnumerable<string>>(),
                It.IsAny<string>(),
                It.IsAny<string>(),
                It.IsAny<string?>(),
                It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("SMTP indisponível"));

        var adminService = new AdminService(context, emailMock.Object);
        var reservaService = new ReservaService(context, emailMock.Object, new EmailSettings { EmailTecnicoPadrao = "tec@fatec.sp.gov.br" });
        var amanha = DateTime.Today.AddDays(1);

        // Act
        var solicitacao = await adminService.CriarSolicitacaoAsync(new CriarSolicitacaoPermissaoDto
        {
            UsuarioId = _professorId,
            Justificativa = "Teste resiliência"
        });

        var reservas = (await reservaService.CriarReservaAsync(new CriarReservaDto
        {
            LaboratorioId = 9,
            UsuarioId = _professorId,
            DataInicio = amanha.AddHours(10).AddMinutes(0),
            DataFim = amanha.AddHours(11).AddMinutes(40),
            Finalidade = "Aula",
            Equipamentos = new List<string> { "carrinho-notebooks" }
        })).ToList();

        // Assert
        solicitacao.Id.Should().NotBeEmpty();
        reservas.Should().HaveCount(1);
    }

    [Fact]
    public async Task SmtpEmailService_QuandoDesabilitado_DeveFinalizarSemErro()
    {
        var service = new SmtpEmailService(new EmailSettings { Habilitado = false, Host = "" });
        var act = () => service.EnviarAsync(new[] { "teste@fatec.sp.gov.br" }, "Assunto", "Corpo");
        await act.Should().NotThrowAsync();
    }
}
