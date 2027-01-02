using Fidellis.Infrastructure.Persistence;
using Fidellis.Infrastructure.TenantData;
using Fidellis.SharedKernel;
using Microsoft.EntityFrameworkCore;

namespace Fidellis.Modules.Finance.Services;

/// <summary>
/// Classificação tributária de entradas (RT-01): reclassifica a natureza (imune × tributável) de uma
/// entrada de 1ª classe, respeitando o fechamento de período (não reclassifica mês fechado) e devolvendo
/// o valor anterior para trilha de auditoria. Roda no schema do tenant.
/// </summary>
public sealed class EntryTaxService(TenantDbContext db, PeriodService periods, IClock clock)
{
    /// <summary>Reclassifica a natureza tributária; retorna (natureza anterior, entrada).</summary>
    public async Task<(string From, Entry Entry)> ReclassifyAsync(Guid entryId, string taxNature, CancellationToken ct = default)
    {
        if (!TaxNatures.IsValid(taxNature))
            throw new InvalidOperationException("Natureza tributária inválida (use 'immune' ou 'taxable').");

        var entry = await db.Entries.FirstOrDefaultAsync(e => e.Id == entryId, ct)
            ?? throw new InvalidOperationException("Entrada não encontrada.");

        // Competência (RN-06): não reclassifica entrada em período já fechado.
        var date = DateOnly.FromDateTime((entry.PaidAt ?? clock.UtcNow).UtcDateTime);
        await periods.EnsureOpenAsync(date, ct);

        var from = entry.TaxNature;
        entry.TaxNature = taxNature;
        await db.SaveChangesAsync(ct);
        return (from, entry);
    }
}
