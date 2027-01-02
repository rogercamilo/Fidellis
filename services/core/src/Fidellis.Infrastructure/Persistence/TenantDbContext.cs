using Fidellis.Infrastructure.TenantData;
using Fidellis.SharedKernel;
using Microsoft.EntityFrameworkCore;

namespace Fidellis.Infrastructure.Persistence;

/// <summary>
/// DbContext dos dados operacionais de UM tenant. O schema (<c>t_&lt;slug&gt;</c>) é resolvido
/// por request via <see cref="ITenantContext"/>. O modelo compilado é cacheado por schema
/// através de <see cref="SchemaModelCacheKeyFactory"/>.
/// </summary>
public sealed class TenantDbContext(
    DbContextOptions<TenantDbContext> options,
    ITenantContext tenantContext) : DbContext(options)
{
    public string Schema => tenantContext.SchemaName
        ?? throw new InvalidOperationException(
            "Nenhum tenant resolvido para o request; TenantDbContext exige um tenant.");

    public DbSet<Organization> Organizations => Set<Organization>();
    public DbSet<OrgMember> OrgMembers => Set<OrgMember>();
    public DbSet<Account> Accounts => Set<Account>();
    public DbSet<Transaction> Transactions => Set<Transaction>();
    public DbSet<AccountingEntry> AccountingEntries => Set<AccountingEntry>();
    public DbSet<Entry> Entries => Set<Entry>();
    public DbSet<Donor> Donors => Set<Donor>();
    public DbSet<Campaign> Campaigns => Set<Campaign>();
    public DbSet<PspRecipient> PspRecipients => Set<PspRecipient>();
    public DbSet<PaymentEvent> PaymentEvents => Set<PaymentEvent>();
    public DbSet<RecurringDonation> RecurringDonations => Set<RecurringDonation>();
    public DbSet<LedgerAccount> LedgerAccounts => Set<LedgerAccount>();
    public DbSet<Receipt> Receipts => Set<Receipt>();
    public DbSet<CostCenter> CostCenters => Set<CostCenter>();
    public DbSet<Fund> Funds => Set<Fund>();
    public DbSet<Project> Projects => Set<Project>();
    public DbSet<FinanceSettings> FinanceSettings => Set<FinanceSettings>();
    public DbSet<DonorType> DonorTypes => Set<DonorType>();
    public DbSet<FinanceCategory> FinanceCategories => Set<FinanceCategory>();
    public DbSet<IdempotencyKey> IdempotencyKeys => Set<IdempotencyKey>();
    public DbSet<TreasuryAccount> TreasuryAccounts => Set<TreasuryAccount>();
    public DbSet<TreasuryMovement> TreasuryMovements => Set<TreasuryMovement>();
    public DbSet<Receivable> Receivables => Set<Receivable>();
    public DbSet<Payee> Payees => Set<Payee>();
    public DbSet<Payable> Payables => Set<Payable>();
    public DbSet<PayableAllocation> PayableAllocations => Set<PayableAllocation>();
    public DbSet<ApprovalTier> ApprovalTiers => Set<ApprovalTier>();
    public DbSet<PayableApproval> PayableApprovals => Set<PayableApproval>();
    public DbSet<CashSession> CashSessions => Set<CashSession>();
    public DbSet<AccountingPeriod> AccountingPeriods => Set<AccountingPeriod>();
    public DbSet<BankStatement> BankStatements => Set<BankStatement>();
    public DbSet<BankStatementLine> BankStatementLines => Set<BankStatementLine>();
    public DbSet<Budget> Budgets => Set<Budget>();
    public DbSet<VolunteerWork> VolunteerWork => Set<VolunteerWork>();
    public DbSet<StatementSnapshot> StatementSnapshots => Set<StatementSnapshot>();
    public DbSet<FiscalDocument> FiscalDocuments => Set<FiscalDocument>();
    public DbSet<IntegrationCredential> IntegrationCredentials => Set<IntegrationCredential>();
    public DbSet<IntegrationConnection> IntegrationConnections => Set<IntegrationConnection>();
    public DbSet<OutboxMessage> Messages => Set<OutboxMessage>();
    public DbSet<AuditLogEntry> AuditLog => Set<AuditLogEntry>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // Schemaless (DT-05): uma única base de migrações serve a todos os tenants; o schema alvo
        // (t_<slug>) é escolhido em runtime via SET search_path (TenantSearchPathInterceptor).

        modelBuilder.Entity<Organization>(b =>
        {
            b.ToTable("organizations");
            b.HasKey(x => x.Id);
        });

        modelBuilder.Entity<OrgMember>(b =>
        {
            b.ToTable("org_members");
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.UserId, x.OrganizationId }).IsUnique();
            b.HasIndex(x => x.OrganizationId);
        });

        modelBuilder.Entity<Account>(b =>
        {
            b.ToTable("accounts");
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.OrganizationId);
        });

        modelBuilder.Entity<Transaction>(b =>
        {
            b.ToTable("transactions");
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.AccountId);
            b.Property(x => x.Amount).HasPrecision(18, 2);
        });

        modelBuilder.Entity<AccountingEntry>(b =>
        {
            b.ToTable("accounting_entries");
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.TransactionId);
            b.HasIndex(x => x.LedgerAccountId);
            b.Property(x => x.Debit).HasPrecision(18, 2);
            b.Property(x => x.Credit).HasPrecision(18, 2);
        });

        modelBuilder.Entity<LedgerAccount>(b =>
        {
            b.ToTable("ledger_accounts");
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.Code).IsUnique();
        });

        modelBuilder.Entity<Receipt>(b =>
        {
            b.ToTable("receipts");
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.DonationId).IsUnique();
            b.HasIndex(x => new { x.OrganizationId, x.Number }).IsUnique();
            b.Property(x => x.Amount).HasPrecision(18, 2);
        });

        modelBuilder.Entity<OutboxMessage>(b =>
        {
            b.ToTable("messages");
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.DedupeKey).IsUnique();
            b.HasIndex(x => x.Status);
            b.HasIndex(x => x.DonorId);
        });

        modelBuilder.Entity<AuditLogEntry>(b =>
        {
            b.ToTable("audit_log");
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.CreatedAt);
        });

        modelBuilder.Entity<Entry>(b =>
        {
            b.ToTable("donations");
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.OrganizationId);
            b.HasIndex(x => x.PspChargeId);
            b.Property(x => x.Amount).HasPrecision(18, 2);
        });

        modelBuilder.Entity<Donor>(b =>
        {
            b.ToTable("donors");
            b.HasKey(x => x.Id);
            // Identidade federada (#80): vínculo autoritativo por (origem, id externo).
            b.HasIndex(x => new { x.Source, x.ExternalId });
        });

        modelBuilder.Entity<Campaign>(b =>
        {
            b.ToTable("campaigns");
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.OrganizationId);
            b.Property(x => x.GoalAmount).HasPrecision(18, 2);
        });

        modelBuilder.Entity<PspRecipient>(b =>
        {
            b.ToTable("psp_recipients");
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.OrganizationId);
        });

        modelBuilder.Entity<PaymentEvent>(b =>
        {
            b.ToTable("payment_events");
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.ProviderEventId).IsUnique();
            b.Property(x => x.Payload).HasColumnType("jsonb");
        });

        modelBuilder.Entity<RecurringDonation>(b =>
        {
            b.ToTable("recurring_donations");
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.Status, x.NextChargeAt });
            b.HasIndex(x => x.OrganizationId);
            b.Property(x => x.Amount).HasPrecision(18, 2);
        });

        modelBuilder.Entity<CostCenter>(b =>
        {
            b.ToTable("cost_centers");
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.Code).IsUnique();
        });

        modelBuilder.Entity<Fund>(b =>
        {
            b.ToTable("funds");
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.Code).IsUnique();
        });

        modelBuilder.Entity<Project>(b =>
        {
            b.ToTable("projects");
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.Code).IsUnique();
            b.Property(x => x.BudgetAmount).HasPrecision(18, 2);
        });

        modelBuilder.Entity<FinanceSettings>(b =>
        {
            b.ToTable("finance_settings");
            b.HasKey(x => x.Id);
        });

        modelBuilder.Entity<DonorType>(b =>
        {
            b.ToTable("donor_types");
            b.HasKey(x => x.Id);
        });

        modelBuilder.Entity<FinanceCategory>(b =>
        {
            b.ToTable("finance_categories");
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.Kind);
        });

        modelBuilder.Entity<IdempotencyKey>(b =>
        {
            b.ToTable("idempotency_keys");
            b.HasKey(x => x.Key);
        });

        modelBuilder.Entity<TreasuryAccount>(b =>
        {
            b.ToTable("treasury_accounts");
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.OrganizationId);
            b.Property(x => x.OpeningBalance).HasPrecision(18, 2);
        });

        modelBuilder.Entity<TreasuryMovement>(b =>
        {
            b.ToTable("treasury_movements");
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.AccountId, x.OccurredAt });
            b.Property(x => x.Amount).HasPrecision(18, 2);
        });

        modelBuilder.Entity<Receivable>(b =>
        {
            b.ToTable("receivables");
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.Status, x.DueDate });
            b.HasIndex(x => x.OrganizationId);
            b.Property(x => x.Amount).HasPrecision(18, 2);
            b.Property(x => x.ReceivedAmount).HasPrecision(18, 2);
        });

        modelBuilder.Entity<Payee>(b =>
        {
            b.ToTable("payees");
            b.HasKey(x => x.Id);
        });

        modelBuilder.Entity<Payable>(b =>
        {
            b.ToTable("payables");
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.Status, x.DueDate });
            b.HasIndex(x => x.PayeeId);
            b.Property(x => x.Amount).HasPrecision(18, 2);
        });

        modelBuilder.Entity<PayableAllocation>(b =>
        {
            b.ToTable("payable_allocations");
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.PayableId);
            b.Property(x => x.Amount).HasPrecision(18, 2);
        });

        modelBuilder.Entity<ApprovalTier>(b =>
        {
            b.ToTable("approval_tiers");
            b.HasKey(x => x.Id);
            b.Property(x => x.MinAmount).HasPrecision(18, 2);
            b.Property(x => x.MaxAmount).HasPrecision(18, 2);
        });

        modelBuilder.Entity<PayableApproval>(b =>
        {
            b.ToTable("payable_approvals");
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.PayableId, x.ApproverId }).IsUnique();
        });

        modelBuilder.Entity<CashSession>(b =>
        {
            b.ToTable("cash_sessions");
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.AccountId, x.Status });
            b.Property(x => x.CountedAmount).HasPrecision(18, 2);
            b.Property(x => x.AmountCredit).HasPrecision(18, 2);
            b.Property(x => x.AmountDebit).HasPrecision(18, 2);
            b.Property(x => x.AmountPix).HasPrecision(18, 2);
        });

        modelBuilder.Entity<AccountingPeriod>(b =>
        {
            b.ToTable("accounting_periods");
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.Year, x.Month }).IsUnique();
        });

        modelBuilder.Entity<BankStatement>(b =>
        {
            b.ToTable("bank_statements");
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.AccountId);
        });

        modelBuilder.Entity<BankStatementLine>(b =>
        {
            b.ToTable("bank_statement_lines");
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.StatementId, x.Status });
            b.Property(x => x.Amount).HasPrecision(18, 2);
            b.Property(x => x.MatchedAmount).HasPrecision(18, 2);
        });

        modelBuilder.Entity<Budget>(b =>
        {
            b.ToTable("budgets");
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.Year, x.Kind });
            b.Property(x => x.Amount).HasPrecision(18, 2);
        });

        modelBuilder.Entity<VolunteerWork>(b =>
        {
            b.ToTable("volunteer_work");
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.OrganizationId);
            b.Property(x => x.FairValue).HasPrecision(18, 2);
        });

        modelBuilder.Entity<StatementSnapshot>(b =>
        {
            b.ToTable("statement_snapshots");
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.Year, x.Quarter });
        });

        modelBuilder.Entity<FiscalDocument>(b =>
        {
            b.ToTable("fiscal_documents");
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.OrganizationId);
            b.HasIndex(x => x.ReceivableId);
            b.Property(x => x.Amount).HasPrecision(18, 2);
        });

        modelBuilder.Entity<IntegrationCredential>(b =>
        {
            b.ToTable("integration_credentials");
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.Source).IsUnique();
        });

        modelBuilder.Entity<IntegrationConnection>(b =>
        {
            b.ToTable("integration_connections");
            b.HasKey(x => x.Id);
            b.HasIndex(x => x.Source).IsUnique();
        });

        // Preserva o default do DDL legado: toda coluna created_at nasce com now() no servidor,
        // de modo que um schema recém-criado por migração fique idêntico ao provisionado pela DDL.
        foreach (var entity in modelBuilder.Model.GetEntityTypes())
        {
            var createdAt = entity.FindProperty(nameof(Organization.CreatedAt));
            if (createdAt is not null)
                createdAt.SetDefaultValueSql("now()");
        }
    }
}
