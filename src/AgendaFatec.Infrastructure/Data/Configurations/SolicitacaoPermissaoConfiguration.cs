using AgendaFatec.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace AgendaFatec.Infrastructure.Data.Configurations;

public class SolicitacaoPermissaoConfiguration : IEntityTypeConfiguration<SolicitacaoPermissao>
{
    public void Configure(EntityTypeBuilder<SolicitacaoPermissao> builder)
    {
        builder.ToTable("SolicitacoesPermissao");
        builder.HasKey(s => s.Id);

        builder.Property(s => s.Status)
            .HasConversion<int>()
            .IsRequired();

        builder.Property(s => s.Justificativa)
            .HasMaxLength(500);

        builder.HasOne(s => s.Usuario)
            .WithMany()
            .HasForeignKey(s => s.UsuarioId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(s => s.UsuarioId);
    }
}
