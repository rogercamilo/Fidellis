using Fidellis.Infrastructure.Accounting;
using Fidellis.Infrastructure.Messaging;
using Fidellis.Infrastructure.Persistence;
using Fidellis.Infrastructure.TenantData;
using Fidellis.Modules.Finance.Notifications;
using Fidellis.Modules.Finance.Security;
using Fidellis.Modules.Finance.Services;
using Fidellis.SharedKernel;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Fidellis.IntegrationTests;

/// <summary>RT-01 (Reforma Tributária): natureza tributária imune × tributável das entradas.</summary>
public class TaxNatureTests
{
    private sealed class FixedClock(DateTimeOffset now) : IClock { public DateTimeOffset UtcNow { get; set; } = now; }
    private static readonly DateTimeOffset T0 = new(2026, 5, 20, 10, 0, 0, TimeSpan.Zero);

    private static TenantDbContext TDb(string db)
    {
        var tenant = new TenantContext();
        tenant.SetTenant("diocese-sp");
        return new TenantDbContext(new DbContextOptionsBuilder<TenantDbContext>().UseInMemoryDatabase(db).Options, tenant);
    }

    private static (ManualEntryService entries, TreasuryService treasury, EntryTaxService tax, PeriodService periods, StatementsService statements) Services(TenantDbContext tdb)
    {
        var clock = new FixedClock(T0);
        var treasury = new TreasuryService(tdb);
        var recon = new ReconciliationService(tdb, new ChartOfAccountsSeeder(tdb), new ReceiptService(tdb, clock),
            new OutboxNotifier(tdb, new MessageOutbox(tdb)), clock);
        var periods = new PeriodService(tdb, clock);
        return (new ManualEntryService(tdb, recon, clock), treasury, new EntryTaxService(tdb, periods, clock), periods, new StatementsService(tdb));
    }

    [Fact]
    public async Task Entries_default_to_immune()
    {
        var tdb = TDb($"tn_{Guid.NewGuid()}");
        var (entries, treasury, _, _, _) = Services(tdb);
        var banco = await treasury.CreateAccountAsync(Guid.NewGuid(), "Banco", "bank", 0m);

        var entry = await entries.CreateAsync(new ManualEntryCommand(
            banco.Id, 250m, "Maria", null, null, null, null, null, null));
        Assert.Equal(TaxNatures.Immune, entry.TaxNature); // contribuição nasce imune (RN-01)
    }

    [Fact]
    public async Task Manual_entry_can_be_marked_taxable()
    {
        var tdb = TDb($"tn_{Guid.NewGuid()}");
        var (entries, treasury, _, _, _) = Services(tdb);
        var banco = await treasury.CreateAccountAsync(Guid.NewGuid(), "Banco", "bank", 0m);

        var entry = await entries.CreateAsync(new ManualEntryCommand(
            banco.Id, 80m, "Bazar", null, null, null, null, null, null, EntryTypes.Donation, TaxNatures.Taxable));
        Assert.Equal(TaxNatures.Taxable, entry.TaxNature); // atividade econômica (RN-02)
    }

    [Fact]
    public async Task Reclassify_changes_nature_and_returns_previous()
    {
        var tdb = TDb($"tn_{Guid.NewGuid()}");
        var (entries, treasury, tax, _, _) = Services(tdb);
        var banco = await treasury.CreateAccountAsync(Guid.NewGuid(), "Banco", "bank", 0m);
        var entry = await entries.CreateAsync(new ManualEntryCommand(banco.Id, 200m, "Loja", null, null, null, null, null, null));

        var (from, updated) = await tax.ReclassifyAsync(entry.Id, TaxNatures.Taxable);
        Assert.Equal(TaxNatures.Immune, from);
        Assert.Equal(TaxNatures.Taxable, updated.TaxNature);
        Assert.Equal(TaxNatures.Taxable, (await tdb.Entries.FindAsync(entry.Id))!.TaxNature);
    }

    [Fact]
    public async Task Reclassify_rejects_invalid_value_and_closed_period()
    {
        var tdb = TDb($"tn_{Guid.NewGuid()}");
        var (entries, treasury, tax, periods, _) = Services(tdb);
        var banco = await treasury.CreateAccountAsync(Guid.NewGuid(), "Banco", "bank", 0m);
        var entry = await entries.CreateAsync(new ManualEntryCommand(banco.Id, 100m, null, null, null, null, null, null, null));

        await Assert.ThrowsAsync<InvalidOperationException>(() => tax.ReclassifyAsync(entry.Id, "xpto"));

        // Fecha o período da entrada (mai/2026) → reclassificar é bloqueado (RN-06).
        await periods.CloseAsync(2026, 5, Guid.NewGuid());
        await Assert.ThrowsAsync<InvalidOperationException>(() => tax.ReclassifyAsync(entry.Id, TaxNatures.Taxable));
    }

    [Fact]
    public async Task Summary_segregates_immune_and_taxable_reconciling_to_total()
    {
        var tdb = TDb($"tn_{Guid.NewGuid()}");
        var (entries, treasury, tax, _, statements) = Services(tdb);
        var banco = await treasury.CreateAccountAsync(Guid.NewGuid(), "Banco", "bank", 0m);

        await entries.CreateAsync(new ManualEntryCommand(banco.Id, 300m, "Dízimo", null, null, null, null, null, null, EntryTypes.Tithe)); // imune
        await entries.CreateAsync(new ManualEntryCommand(banco.Id, 100m, "Oferta", null, null, null, null, null, null, EntryTypes.Offering)); // imune
        var venda = await entries.CreateAsync(new ManualEntryCommand(banco.Id, 50m, "Bazar", null, null, null, null, null, null));
        await tax.ReclassifyAsync(venda.Id, TaxNatures.Taxable); // tributável

        var s = await statements.TaxNatureSummaryAsync(2026);
        Assert.Equal(400m, s.Immune.Total);
        Assert.Equal(2, s.Immune.Count);
        Assert.Equal(50m, s.Taxable.Total);
        Assert.Equal(1, s.Taxable.Count);
        Assert.Equal(450m, s.Total); // imune + tributável = receita total
    }
}
