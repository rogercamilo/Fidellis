using Fidellis.Infrastructure.Accounting;
using Fidellis.Infrastructure.Messaging;
using Fidellis.Infrastructure.Persistence;
using Fidellis.Infrastructure.TenantData;
using Fidellis.Modules.Finance.Notifications;
using Fidellis.Modules.Finance.Services;
using Fidellis.SharedKernel;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Fidellis.IntegrationTests;

/// <summary>Caixa físico (Onda 2 inc.2.5): abertura, fechamento com dupla conferência e depósito.</summary>
public class CashSessionTests
{
    private sealed class FixedClock(DateTimeOffset now) : IClock { public DateTimeOffset UtcNow { get; set; } = now; }
    private static readonly DateTimeOffset T0 = new(2026, 5, 20, 10, 0, 0, TimeSpan.Zero);

    private static TenantDbContext TDb(string db)
    {
        var tenant = new TenantContext();
        tenant.SetTenant("diocese-sp");
        return new TenantDbContext(new DbContextOptionsBuilder<TenantDbContext>().UseInMemoryDatabase(db).Options, tenant);
    }

    private static (CashSessionService sessions, TreasuryService treasury) Services(TenantDbContext tdb)
    {
        var clock = new FixedClock(T0);
        var treasury = new TreasuryService(tdb);
        var recon = new ReconciliationService(tdb, new ChartOfAccountsSeeder(tdb), new ReceiptService(tdb, clock),
            new OutboxNotifier(tdb, new MessageOutbox(tdb)), clock);
        return (new CashSessionService(tdb, treasury, recon, clock), treasury);
    }

    [Fact]
    public async Task Close_requires_a_second_person()
    {
        var tdb = TDb($"cs_{Guid.NewGuid()}");
        var (sessions, treasury) = Services(tdb);
        var caixa = await treasury.CreateAccountAsync(Guid.NewGuid(), "Caixa Missa", "cash", 0m);
        var opener = Guid.NewGuid();
        var s = await sessions.OpenAsync(caixa.Id, opener, "Missa dom 10h");

        // Mesmo responsável não pode conferir.
        await Assert.ThrowsAsync<InvalidOperationException>(() => sessions.CloseAsync(s.Id, 500m, opener));
    }

    [Fact]
    public async Task Close_with_second_person_adds_collection_to_cash_balance()
    {
        var tdb = TDb($"cs_{Guid.NewGuid()}");
        var (sessions, treasury) = Services(tdb);
        var caixa = await treasury.CreateAccountAsync(Guid.NewGuid(), "Caixa", "cash", 0m);
        var s = await sessions.OpenAsync(caixa.Id, Guid.NewGuid(), "Culto");

        var closed = await sessions.CloseAsync(s.Id, 500m, Guid.NewGuid());
        Assert.Equal("closed", closed.Status);
        Assert.Equal(500m, await treasury.AccountBalanceAsync(caixa.Id)); // coleta entrou no caixa
    }

    [Fact]
    public async Task Close_generates_a_first_class_cash_entry()
    {
        var tdb = TDb($"cs_{Guid.NewGuid()}");
        var (sessions, treasury) = Services(tdb);
        var caixa = await treasury.CreateAccountAsync(Guid.NewGuid(), "Caixa", "cash", 0m);
        var s = await sessions.OpenAsync(caixa.Id, Guid.NewGuid(), "Culto");
        await sessions.CloseAsync(s.Id, 500m, Guid.NewGuid());

        // D-05: a coleta vira entrada de 1ª classe — Entry (source=cash, paid) + partida dobrada.
        var entry = await tdb.Entries.SingleAsync();
        Assert.Equal("cash", entry.Source);
        Assert.Equal(EntryTypes.Offering, entry.EntryType);           // agregada default = oferta (D-06)
        Assert.Equal("paid", entry.Status);
        Assert.Equal(500m, entry.Amount);
        Assert.Equal(2, await tdb.AccountingEntries.CountAsync());     // débito Caixa / crédito Receita
        var caixaLedger = await tdb.LedgerAccounts.FirstAsync(a => a.Code == ChartOfAccounts.Cash);
        Assert.Equal(500m, await tdb.AccountingEntries.Where(e => e.LedgerAccountId == caixaLedger.Id).SumAsync(e => e.Debit));
        Assert.Empty(await tdb.Receipts.ToListAsync());               // coleta anônima: sem recibo (Q3)
    }

    [Fact]
    public async Task Close_discriminated_creates_one_entry_per_type()
    {
        var tdb = TDb($"cs_{Guid.NewGuid()}");
        var (sessions, treasury) = Services(tdb);
        var caixa = await treasury.CreateAccountAsync(Guid.NewGuid(), "Caixa", "cash", 0m);
        var s = await sessions.OpenAsync(caixa.Id, Guid.NewGuid(), "Culto");

        await sessions.CloseAsync(s.Id, 300m, Guid.NewGuid(), new[]
        {
            new CashEntryLine(EntryTypes.Tithe, 200m),
            new CashEntryLine(EntryTypes.Offering, 100m),
        });

        var entries = await tdb.Entries.ToListAsync();
        Assert.Equal(2, entries.Count);
        Assert.Contains(entries, e => e.EntryType == EntryTypes.Tithe && e.Amount == 200m);
        Assert.Contains(entries, e => e.EntryType == EntryTypes.Offering && e.Amount == 100m);
        Assert.Equal(300m, await treasury.AccountBalanceAsync(caixa.Id)); // Σ = conferido
    }

    [Fact]
    public async Task Close_discriminated_rejects_sum_mismatch()
    {
        var tdb = TDb($"cs_{Guid.NewGuid()}");
        var (sessions, treasury) = Services(tdb);
        var caixa = await treasury.CreateAccountAsync(Guid.NewGuid(), "Caixa", "cash", 0m);
        var s = await sessions.OpenAsync(caixa.Id, Guid.NewGuid(), null);

        await Assert.ThrowsAsync<InvalidOperationException>(() => sessions.CloseAsync(
            s.Id, 300m, Guid.NewGuid(), new[] { new CashEntryLine(EntryTypes.Tithe, 200m) }));
    }

    [Fact]
    public async Task Close_by_payment_method_posts_cash_to_drawer_and_card_pix_to_bank()
    {
        var tdb = TDb($"cs_{Guid.NewGuid()}");
        var (sessions, treasury) = Services(tdb);
        var org = Guid.NewGuid();
        var caixa = await treasury.CreateAccountAsync(org, "Caixa", "cash", 0m);
        var banco = await treasury.CreateAccountAsync(org, "Banco", "bank", 0m);
        var s = await sessions.OpenAsync(caixa.Id, Guid.NewGuid(), "Missa");

        // Entrada em 4 formas: espécie 100 (conferida), crédito 50, débito 30, PIX 20 → total 200.
        await sessions.CloseAsync(s.Id, 100m, Guid.NewGuid(), new[]
        {
            new CashEntryLine(EntryTypes.Offering, 100m, PaymentMethods.Cash),
            new CashEntryLine(EntryTypes.Offering, 50m, PaymentMethods.CreditCard),
            new CashEntryLine(EntryTypes.Offering, 30m, PaymentMethods.DebitCard),
            new CashEntryLine(EntryTypes.Tithe, 20m, PaymentMethods.Pix),
        }, destinationAccountId: banco.Id);

        // Uma Entry por (forma, tipo), com o Method certo.
        var entries = await tdb.Entries.ToListAsync();
        Assert.Equal(4, entries.Count);
        Assert.Contains(entries, e => e.Method == PaymentMethods.Cash && e.Amount == 100m);
        Assert.Contains(entries, e => e.Method == PaymentMethods.CreditCard && e.Amount == 50m);
        Assert.Contains(entries, e => e.Method == PaymentMethods.Pix && e.EntryType == EntryTypes.Tithe && e.Amount == 20m);

        // Só a espécie entra no caixa; cartão/PIX caem na conta destino (banco) — sem passar por depósito.
        Assert.Equal(100m, await treasury.AccountBalanceAsync(caixa.Id));
        Assert.Equal(100m, await treasury.AccountBalanceAsync(banco.Id)); // 50 + 30 + 20

        // Agregados por forma gravados na sessão; conta destino ancorada.
        var closed = await tdb.CashSessions.SingleAsync();
        Assert.Equal(100m, closed.CountedAmount);
        Assert.Equal(50m, closed.AmountCredit);
        Assert.Equal(30m, closed.AmountDebit);
        Assert.Equal(20m, closed.AmountPix);
        Assert.Equal(banco.Id, closed.DestinationAccountId);

        // Razão: espécie no Caixa, cartão/PIX no Banco.
        var caixaLedger = await tdb.LedgerAccounts.FirstAsync(a => a.Code == ChartOfAccounts.Cash);
        var bancoLedger = await tdb.LedgerAccounts.FirstAsync(a => a.Code == ChartOfAccounts.Bank);
        Assert.Equal(100m, await tdb.AccountingEntries.Where(e => e.LedgerAccountId == caixaLedger.Id).SumAsync(e => e.Debit));
        Assert.Equal(100m, await tdb.AccountingEntries.Where(e => e.LedgerAccountId == bancoLedger.Id).SumAsync(e => e.Debit));
    }

    [Fact]
    public async Task Close_with_card_requires_a_bank_destination_account()
    {
        var tdb = TDb($"cs_{Guid.NewGuid()}");
        var (sessions, treasury) = Services(tdb);
        var caixa = await treasury.CreateAccountAsync(Guid.NewGuid(), "Caixa", "cash", 0m);
        var s = await sessions.OpenAsync(caixa.Id, Guid.NewGuid(), "Culto");

        // PIX sem conta destino → rejeitado.
        await Assert.ThrowsAsync<InvalidOperationException>(() => sessions.CloseAsync(
            s.Id, 0m, Guid.NewGuid(), new[] { new CashEntryLine(EntryTypes.Offering, 40m, PaymentMethods.Pix) }));
    }

    [Fact]
    public async Task Close_pix_only_has_nothing_to_deposit()
    {
        var tdb = TDb($"cs_{Guid.NewGuid()}");
        var (sessions, treasury) = Services(tdb);
        var org = Guid.NewGuid();
        var caixa = await treasury.CreateAccountAsync(org, "Caixa", "cash", 0m);
        var banco = await treasury.CreateAccountAsync(org, "Banco", "bank", 0m);
        var s = await sessions.OpenAsync(caixa.Id, Guid.NewGuid(), "Culto");

        // Só PIX (sem espécie): conferido 0, cai no banco, nada no caixa.
        await sessions.CloseAsync(s.Id, 0m, Guid.NewGuid(),
            new[] { new CashEntryLine(EntryTypes.Offering, 60m, PaymentMethods.Pix) }, destinationAccountId: banco.Id);
        Assert.Equal(0m, await treasury.AccountBalanceAsync(caixa.Id));
        Assert.Equal(60m, await treasury.AccountBalanceAsync(banco.Id));

        // Sem espécie no caixa não há depósito a registrar.
        await Assert.ThrowsAsync<InvalidOperationException>(() => sessions.RegisterDepositAsync(s.Id, banco.Id, Guid.NewGuid()));
    }

    [Fact]
    public async Task Close_rejects_cash_lines_that_do_not_match_counted()
    {
        var tdb = TDb($"cs_{Guid.NewGuid()}");
        var (sessions, treasury) = Services(tdb);
        var org = Guid.NewGuid();
        var caixa = await treasury.CreateAccountAsync(org, "Caixa", "cash", 0m);
        var banco = await treasury.CreateAccountAsync(org, "Banco", "bank", 0m);
        var s = await sessions.OpenAsync(caixa.Id, Guid.NewGuid(), null);

        // Conferido 100 em espécie, mas só 80 de espécie nas linhas (o PIX não conta p/ o conferido).
        await Assert.ThrowsAsync<InvalidOperationException>(() => sessions.CloseAsync(
            s.Id, 100m, Guid.NewGuid(), new[]
            {
                new CashEntryLine(EntryTypes.Offering, 80m, PaymentMethods.Cash),
                new CashEntryLine(EntryTypes.Offering, 20m, PaymentMethods.Pix),
            }, destinationAccountId: banco.Id));
    }

    [Fact]
    public async Task Deposit_registers_in_transit_then_confirms()
    {
        var tdb = TDb($"cs_{Guid.NewGuid()}");
        var (sessions, treasury) = Services(tdb);
        var org = Guid.NewGuid();
        var caixa = await treasury.CreateAccountAsync(org, "Caixa", "cash", 0m);
        var banco = await treasury.CreateAccountAsync(org, "Banco", "bank", 0m);

        var s = await sessions.OpenAsync(caixa.Id, Guid.NewGuid(), "Missa");
        await sessions.CloseAsync(s.Id, 500m, Guid.NewGuid());

        // Fase 1: registrado (em trânsito) — a espécie sai do caixa e vai ao banco.
        var tesoureiro = Guid.NewGuid();
        var inTransit = await sessions.RegisterDepositAsync(s.Id, banco.Id, tesoureiro);
        Assert.Equal("in_transit", inTransit.DepositStatus);
        Assert.Equal(tesoureiro, inTransit.DepositedBy);
        Assert.NotNull(inTransit.DepositedMovementId);
        Assert.Equal(0m, await treasury.AccountBalanceAsync(caixa.Id));
        Assert.Equal(500m, await treasury.AccountBalanceAsync(banco.Id));

        // Fase 2: confirmado (conciliado com o extrato).
        var confirmado = await sessions.ConfirmDepositAsync(s.Id, Guid.NewGuid());
        Assert.Equal("confirmed", confirmado.DepositStatus);
        Assert.NotNull(confirmado.DepositConfirmedAt);
    }

    [Fact]
    public async Task Confirm_deposit_requires_an_in_transit_deposit()
    {
        var tdb = TDb($"cs_{Guid.NewGuid()}");
        var (sessions, treasury) = Services(tdb);
        var caixa = await treasury.CreateAccountAsync(Guid.NewGuid(), "Caixa", "cash", 0m);
        var s = await sessions.OpenAsync(caixa.Id, Guid.NewGuid(), "Missa");
        await sessions.CloseAsync(s.Id, 500m, Guid.NewGuid());

        // Sem registrar o depósito (fase 1), não dá para confirmar (fase 2).
        await Assert.ThrowsAsync<InvalidOperationException>(() => sessions.ConfirmDepositAsync(s.Id, Guid.NewGuid()));
    }

    [Fact]
    public async Task Open_records_origin_type_and_date()
    {
        var tdb = TDb($"cs_{Guid.NewGuid()}");
        var (sessions, treasury) = Services(tdb);
        var caixa = await treasury.CreateAccountAsync(Guid.NewGuid(), "Caixa", "cash", 0m);

        var when = new DateOnly(2026, 5, 18);
        var s = await sessions.OpenAsync(caixa.Id, Guid.NewGuid(), "Retiro de Carnaval", "retreat", when);
        Assert.Equal("retreat", s.OriginType);
        Assert.Equal(when, s.OriginOccurredAt);

        // Origem inválida é rejeitada (caixa separado, sem sessão aberta, para isolar a validação).
        var outro = await treasury.CreateAccountAsync(Guid.NewGuid(), "Caixa 2", "cash", 0m);
        await Assert.ThrowsAsync<InvalidOperationException>(
            () => sessions.OpenAsync(outro.Id, Guid.NewGuid(), null, "invalido"));
    }

    [Fact]
    public async Task Open_entry_can_be_edited_and_deleted_before_counting()
    {
        var tdb = TDb($"cs_{Guid.NewGuid()}");
        var (sessions, treasury) = Services(tdb);
        var caixa = await treasury.CreateAccountAsync(Guid.NewGuid(), "Caixa", "cash", 0m);
        var s = await sessions.OpenAsync(caixa.Id, Guid.NewGuid(), "Missa 10h", "collection", new DateOnly(2027, 1, 1));

        // Editar a identificação/origem enquanto ainda aberta.
        var edited = await sessions.UpdateAsync(s.Id, "Missa das 19h", "event", new DateOnly(2027, 1, 2));
        Assert.Equal("Missa das 19h", edited.EventLabel);
        Assert.Equal("event", edited.OriginType);
        Assert.Equal(new DateOnly(2027, 1, 2), edited.OriginOccurredAt);

        // Excluir enquanto ainda aberta (nada no razão/tesouraria ainda).
        await sessions.CancelAsync(s.Id);
        Assert.Empty(await tdb.CashSessions.ToListAsync());
    }

    [Fact]
    public async Task Closed_entry_cannot_be_edited_or_deleted()
    {
        var tdb = TDb($"cs_{Guid.NewGuid()}");
        var (sessions, treasury) = Services(tdb);
        var caixa = await treasury.CreateAccountAsync(Guid.NewGuid(), "Caixa", "cash", 0m);
        var s = await sessions.OpenAsync(caixa.Id, Guid.NewGuid(), "Missa");
        await sessions.CloseAsync(s.Id, 100m, Guid.NewGuid());

        await Assert.ThrowsAsync<InvalidOperationException>(() => sessions.UpdateAsync(s.Id, "x", "event", null));
        await Assert.ThrowsAsync<InvalidOperationException>(() => sessions.CancelAsync(s.Id));
    }

    [Fact]
    public async Task Cannot_open_on_a_bank_account_or_twice()
    {
        var tdb = TDb($"cs_{Guid.NewGuid()}");
        var (sessions, treasury) = Services(tdb);
        var banco = await treasury.CreateAccountAsync(Guid.NewGuid(), "Banco", "bank", 0m);
        await Assert.ThrowsAsync<InvalidOperationException>(() => sessions.OpenAsync(banco.Id, Guid.NewGuid(), null));

        var caixa = await treasury.CreateAccountAsync(Guid.NewGuid(), "Caixa", "cash", 0m);
        await sessions.OpenAsync(caixa.Id, Guid.NewGuid(), null);
        await Assert.ThrowsAsync<InvalidOperationException>(() => sessions.OpenAsync(caixa.Id, Guid.NewGuid(), null)); // já aberta
    }
}
