using AgendaFatec.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace AgendaFatec.Infrastructure.Data.Configurations;

public class ConfiguracaoAgendamentoConfiguration : IEntityTypeConfiguration<ConfiguracaoAgendamento>
{
    public void Configure(EntityTypeBuilder<ConfiguracaoAgendamento> builder)
    {
        builder.ToTable("ConfiguracoesAgendamento");
        builder.HasKey(c => c.Id);

        builder.Property(c => c.Id)
            .ValueGeneratedNever();

        builder.Property(c => c.LimiteAgendamentosFuturos)
            .IsRequired();

        builder.Property(c => c.AtualizadoEm);
    }
}
