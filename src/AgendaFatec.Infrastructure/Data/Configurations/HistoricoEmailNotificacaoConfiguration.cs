using AgendaFatec.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace AgendaFatec.Infrastructure.Data.Configurations;

public class HistoricoEmailNotificacaoConfiguration : IEntityTypeConfiguration<HistoricoEmailNotificacao>
{
    public void Configure(EntityTypeBuilder<HistoricoEmailNotificacao> builder)
    {
        builder.ToTable("HistoricoEmailsNotificacao");

        builder.HasKey(h => h.Id);

        builder.Property(h => h.Id)
            .ValueGeneratedOnAdd();

        builder.Property(h => h.Email)
            .IsRequired()
            .HasMaxLength(150);

        builder.HasIndex(h => h.Email)
            .IsUnique();

        builder.Property(h => h.UltimoUsoEm)
            .IsRequired();
    }
}
