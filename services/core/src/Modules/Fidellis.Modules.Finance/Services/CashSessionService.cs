using Fidellis.Infrastructure.Accounting;
using Fidellis.Infrastructure.Persistence;
using Fidellis.Infrastructure.TenantData;
using Fidellis.SharedKernel;
using Microsoft.EntityFrameworkCore;

namespace Fidellis.Modules.Finance.Services;

/// <summary>
/// Caixa físico (RF-FIN-132): abre uma sessão num caixa (conta de tesouraria <c>cash</c>), fecha com o
/// valor conferido e a <b>dupla conferência</b> (2º responsável ≠ de quem abriu — decisão D6), e
/// deposita (transferência do caixa para a conta bancária). No fechamento, a coleta em espécie vira uma
/// <b>entrada de 1ª classe</b> (receita + dimensão + tesouraria — D-05), não só um saldo de caixa.
/// Roda no schema do tenant.
/// </summary>
public sealed class CashSessionService(TenantDbContext db, TreasuryService treasury, ReconciliationService reconciliation, IClock clock)
{
    private static readonly HashSet<string> OriginTypes = ["collection", "event", "retreat", "campaign", "other"];

    public async Task<CashSession> OpenAsync(
        Guid accountId, Guid openedBy, string? eventLabel,
        string originType = "collection", DateOnly? originOccurredAt = null, CancellationToken ct = default)
    {
        var account = await db.TreasuryAccounts.FirstOrDefaultAsync(a => a.Id == accountId, ct)
            ?? throw new InvalidOperationException("Conta de tesouraria inexistente.");
        if (account.Kind != "cash")
            throw new InvalidOperationException("Sessão de caixa só abre em conta do tipo 'cash'.");
        if (await db.CashSessions.AnyAsync(s => s.AccountId == accountId && s.Status == "open", ct))
            throw new InvalidOperationException("Já existe uma sessão aberta neste caixa.");
        if (!OriginTypes.Contains(originType))
            throw new InvalidOperationException("Tipo de origem inválido.");

        var session = new CashSession
        {
            AccountId = accountId, OpenedBy = openedBy, OpenedAt = clock.UtcNow, EventLabel = eventLabel,
            OriginType = originType, OriginOccurredAt = originOccurredAt,
        };
        db.CashSessions.Add(session);
        await db.SaveChangesAsync(ct);
        return session;
    }

    /// <summary>
    /// Edita a identificação/origem de uma entrada <b>ainda aberta</b> (antes da contagem). Depois de
    /// contada e conferida não se edita — vira histórico auditável.
    /// </summary>
    public async Task<CashSession> UpdateAsync(
        Guid sessionId, string? eventLabel, string originType, DateOnly? originOccurredAt, CancellationToken ct = default)
    {
        var session = await db.CashSessions.FirstOrDefaultAsync(s => s.Id == sessionId, ct)
            ?? throw new InvalidOperationException("Sessão não encontrada.");
        if (session.Status != "open")
            throw new InvalidOperationException("Só uma entrada ainda não contada pode ser editada.");
        if (!OriginTypes.Contains(originType))
            throw new InvalidOperationException("Tipo de origem inválido.");

        session.EventLabel = eventLabel;
        session.OriginType = originType;
        session.OriginOccurredAt = originOccurredAt;
        await db.SaveChangesAsync(ct);
        return session;
    }

    /// <summary>
    /// Exclui uma entrada <b>ainda aberta</b> (antes da contagem) — nada foi lançado no razão/tesouraria
    /// ainda, então a remoção é limpa. Entrada já contada/conferida não se exclui (vira histórico).
    /// </summary>
    public async Task CancelAsync(Guid sessionId, CancellationToken ct = default)
    {
        var session = await db.CashSessions.FirstOrDefaultAsync(s => s.Id == sessionId, ct)
            ?? throw new InvalidOperationException("Sessão não encontrada.");
        if (session.Status != "open")
            throw new InvalidOperationException("Só uma entrada ainda não contada pode ser excluída.");

        db.CashSessions.Remove(session);
        await db.SaveChangesAsync(ct);
    }

    /// <summary>
    /// Fecha a sessão com o valor conferido; exige um segundo responsável (dupla conferência). A coleta
    /// pode ser <b>discriminada</b> em linhas por tipo/finalidade (D-06 — Σ das linhas == conferido); sem
    /// linhas, gera uma entrada agregada de <c>oferta</c>.
    /// </summary>
    public async Task<CashSession> CloseAsync(
        Guid sessionId, decimal countedAmount, Guid confirmedBy, IReadOnlyList<CashEntryLine>? lines = null,
        Guid? destinationAccountId = null, CancellationToken ct = default)
    {
        var session = await db.CashSessions.FirstOrDefaultAsync(s => s.Id == sessionId, ct)
            ?? throw new InvalidOperationException("Sessão não encontrada.");
        if (session.Status != "open")
            throw new InvalidOperationException("Sessão já fechada.");
        if (countedAmount < 0)
            throw new InvalidOperationException("O valor conferido não pode ser negativo.");
        if (confirmedBy == session.OpenedBy)
            throw new InvalidOperationException("A dupla conferência exige um segundo responsável (diferente de quem abriu).");

        // Camada 2: monta o breakdown por forma × tipo. Sem linhas = uma oferta agregada em espécie (compat).
        IReadOnlyList<CashEntryLine> entryLines;
        if (lines is { Count: > 0 })
        {
            if (lines.Any(l => l.Amount <= 0))
                throw new InvalidOperationException("Cada linha da coleta deve ter valor positivo.");
            if (lines.Any(l => !EntryTypes.IsValid(l.EntryType)))
                throw new InvalidOperationException("Tipo de entrada inválido numa das linhas da coleta.");
            if (lines.Any(l => !PaymentMethods.IsValid(l.Method)))
                throw new InvalidOperationException("Forma de recebimento inválida numa das linhas da coleta.");
            // Só a espécie é "conferida" na contagem física: a Σ das linhas em espécie = valor conferido.
            if (lines.Where(l => PaymentMethods.IsCash(l.Method)).Sum(l => l.Amount) != countedAmount)
                throw new InvalidOperationException("A soma das linhas em espécie deve ser igual ao valor conferido.");
            entryLines = lines;
        }
        else if (countedAmount > 0)
        {
            entryLines = [new CashEntryLine(EntryTypes.Offering, countedAmount)];
        }
        else
        {
            entryLines = [];
        }

        session.CountedAmount = countedAmount;
        session.ConfirmedBy = confirmedBy;
        session.ClosedAt = clock.UtcNow;
        session.Status = "closed";
        session.AmountCredit = entryLines.Where(l => l.Method == PaymentMethods.CreditCard).Sum(l => l.Amount);
        session.AmountDebit = entryLines.Where(l => l.Method == PaymentMethods.DebitCard).Sum(l => l.Amount);
        session.AmountPix = entryLines.Where(l => l.Method == PaymentMethods.Pix).Sum(l => l.Amount);

        // Cartão/PIX caem numa conta bancária escolhida no fechamento (decisão PO). Só exigida/validada
        // quando há forma não-espécie; serve de âncora para a conciliação futura.
        TreasuryAccount? destination = null;
        if (entryLines.Any(l => !PaymentMethods.IsCash(l.Method)))
        {
            if (destinationAccountId is not { } destId)
                throw new InvalidOperationException("Indique a conta destino onde cartão/PIX caíram.");
            destination = await db.TreasuryAccounts.FirstOrDefaultAsync(a => a.Id == destId, ct)
                ?? throw new InvalidOperationException("Conta destino inexistente.");
            if (destination.Kind != "bank")
                throw new InvalidOperationException("A conta destino de cartão/PIX deve ser uma conta bancária.");
            session.DestinationAccountId = destId;
        }

        // D-05/D-06: cada linha vira uma ENTRADA de 1ª classe (receita + dimensão + tesouraria). Espécie
        // debita o Caixa (conta da sessão) e segue para o depósito; cartão/PIX debitam o Banco na conta
        // destino e já nascem "em conta" (sem depósito, vão à conciliação). Sem recibo (coleta anônima).
        if (entryLines.Count > 0)
        {
            var cashAccount = await db.TreasuryAccounts.FirstAsync(a => a.Id == session.AccountId, ct);
            var defaultCc = await db.CostCenters.Where(c => c.IsDefault).Select(c => (Guid?)c.Id).FirstOrDefaultAsync(ct);
            var defaultFund = await db.Funds.Where(f => f.IsDefault).Select(f => (Guid?)f.Id).FirstOrDefaultAsync(ct);
            var label = string.IsNullOrWhiteSpace(session.EventLabel) ? "Coleta" : $"Coleta — {session.EventLabel}";

            foreach (var line in entryLines)
            {
                var entry = new Entry
                {
                    OrganizationId = cashAccount.OrganizationId,
                    Amount = line.Amount,
                    Method = line.Method,
                    Source = "cash",
                    EntryType = line.EntryType,
                    Status = "paid",
                    PaidAt = clock.UtcNow,
                    DonorName = label,
                    CostCenterId = line.CostCenterId ?? defaultCc,
                    ProjectId = line.ProjectId,
                    FundId = line.FundId ?? defaultFund,
                };
                db.Entries.Add(entry);
                var (treasuryAccount, ledger) = PaymentMethods.IsCash(line.Method)
                    ? (cashAccount, ChartOfAccounts.Cash)
                    : (destination!, ChartOfAccounts.Bank);
                await reconciliation.PostEntryAsync(entry, treasuryAccount, ledger, ct);
            }
        }

        await db.SaveChangesAsync(ct);
        return session;
    }

    /// <summary>
    /// Fase 1 do depósito: registra que a espécie foi/será levada ao banco (transferência caixa→banco) e
    /// marca como <b>em trânsito</b> — aguardando confirmação da efetivação no extrato. Não é o mesmo que
    /// o dinheiro já ter caído: a fase 2 (<see cref="ConfirmDepositAsync"/>) concilia.
    /// </summary>
    public async Task<CashSession> RegisterDepositAsync(Guid sessionId, Guid bankAccountId, Guid depositedBy, CancellationToken ct = default)
    {
        var session = await db.CashSessions.FirstOrDefaultAsync(s => s.Id == sessionId, ct)
            ?? throw new InvalidOperationException("Sessão não encontrada.");
        if (session.Status != "closed")
            throw new InvalidOperationException("Só sessão fechada pode ser depositada.");
        if (session.DepositedMovementId is not null)
            throw new InvalidOperationException("Sessão já depositada.");
        if (session.CountedAmount is not { } amount || amount <= 0)
            throw new InvalidOperationException("Sessão sem valor a depositar.");

        var (outflow, _) = await treasury.TransferAsync(session.AccountId, bankAccountId, amount, "Depósito de caixa", ct);
        session.DepositedMovementId = outflow.Id;
        session.DepositStatus = "in_transit";
        session.DepositedBy = depositedBy;
        session.DepositedAt = clock.UtcNow;
        await db.SaveChangesAsync(ct);
        return session;
    }

    /// <summary>Fase 2 do depósito: confirma a efetivação no banco (conciliação manual com o extrato).</summary>
    public async Task<CashSession> ConfirmDepositAsync(Guid sessionId, Guid confirmedBy, CancellationToken ct = default)
    {
        var session = await db.CashSessions.FirstOrDefaultAsync(s => s.Id == sessionId, ct)
            ?? throw new InvalidOperationException("Sessão não encontrada.");
        if (session.DepositStatus != "in_transit")
            throw new InvalidOperationException("Só um depósito em trânsito pode ser confirmado.");

        session.DepositStatus = "confirmed";
        session.DepositConfirmedBy = confirmedBy;
        session.DepositConfirmedAt = clock.UtcNow;
        await db.SaveChangesAsync(ct);
        return session;
    }
}

/// <summary>
/// Linha discriminada da coleta de caixa (D-06): <b>forma de recebimento</b> (Camada 2) + tipo + valor +
/// finalidade (dimensões). A forma é ortogonal ao tipo: cada (forma, tipo) vira uma <see cref="Entry"/>.
/// </summary>
public sealed record CashEntryLine(
    string EntryType, decimal Amount, string Method = PaymentMethods.Cash,
    Guid? CostCenterId = null, Guid? ProjectId = null, Guid? FundId = null);
