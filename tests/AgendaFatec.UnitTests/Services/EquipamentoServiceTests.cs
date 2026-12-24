using AgendaFatec.Application.DTOs;
using AgendaFatec.Application.Services;
using AgendaFatec.UnitTests.Helpers;
using FluentAssertions;
using Xunit;

namespace AgendaFatec.UnitTests.Services;

public class EquipamentoServiceTests
{
    private readonly Guid _professorId = Guid.Parse("11111111-1111-1111-1111-111111111111");
    private readonly Guid _coordenadorId = Guid.Parse("33333333-3333-3333-3333-333333333333");

    [Fact]
    public async Task AtualizarEquipamento_DeveSalvarAteDoisEmailsELembrarAntigosNoHistorico()
    {
        // Arrange
        var context = TestDbContextFactory.CreateInMemoryDbContext(nameof(AtualizarEquipamento_DeveSalvarAteDoisEmailsELembrarAntigosNoHistorico));
        var equipamentoService = new EquipamentoService(context);
        var adminService = new AdminService(context);

        // 1ª edição: define dois e-mails (um com maiúsculas para validar normalização)
        var primeiro = await equipamentoService.AtualizarAsync("carrinho-notebooks", new AtualizarEquipamentoDto
        {
            SolicitanteId = _coordenadorId,
            Nome = "Carrinho de notebooks",
            Detalhe = "Uso compartilhado entre as aulas",
            Exclusivo = true,
            EmailNotificacao1 = "Tecnico.Manha@fatec.sp.gov.br",
            EmailNotificacao2 = "tecnico.noite@fatec.sp.gov.br"
        });

        primeiro.EmailNotificacao1.Should().Be("tecnico.manha@fatec.sp.gov.br");
        primeiro.EmailNotificacao2.Should().Be("tecnico.noite@fatec.sp.gov.br");

        // 2ª edição: troca os e-mails — os antigos ainda devem continuar lembrados no histórico
        var segundo = await equipamentoService.AtualizarAsync("carrinho-notebooks", new AtualizarEquipamentoDto
        {
            SolicitanteId = _coordenadorId,
            Nome = "Carrinho de notebooks",
            Detalhe = "Retirar na sala técnica",
            Exclusivo = true,
            EmailNotificacao1 = "suporte.ti@fatec.sp.gov.br",
            EmailNotificacao2 = "SUPORTE.TI@fatec.sp.gov.br" // duplicado → deduplica
        });

        segundo.EmailNotificacao1.Should().Be("suporte.ti@fatec.sp.gov.br");
        segundo.EmailNotificacao2.Should().BeNull();

        var sugestoes = (await adminService.ListarEmailsNotificacaoAsync()).ToList();
        sugestoes.Should().Contain("suporte.ti@fatec.sp.gov.br");
        sugestoes.Should().Contain("tecnico.manha@fatec.sp.gov.br");
        sugestoes.Should().Contain("tecnico.noite@fatec.sp.gov.br");

        var auditorias = context.AuditoriasLgpd.Where(a => a.Acao == "EDICAO_EQUIPAMENTO").ToList();
        auditorias.Should().HaveCount(2);
    }

    [Fact]
    public async Task AtualizarEquipamento_QuandoSolicitanteForProfessor_DeveLancarUnauthorizedAccessException()
    {
        var context = TestDbContextFactory.CreateInMemoryDbContext(nameof(AtualizarEquipamento_QuandoSolicitanteForProfessor_DeveLancarUnauthorizedAccessException));
        var equipamentoService = new EquipamentoService(context);

        var act = () => equipamentoService.AtualizarAsync("carrinho-notebooks", new AtualizarEquipamentoDto
        {
            SolicitanteId = _professorId,
            Nome = "Carrinho",
            Exclusivo = true
        });

        await act.Should().ThrowAsync<UnauthorizedAccessException>();
    }
}
