using Fidellis.SharedKernel;

namespace Fidellis.Infrastructure.TenantData;

/// <summary>
/// Sessão de caixa físico (RF-FIN-132): coleta/oferta em espécie (ex.: missa/culto). Abre num caixa
/// (conta de tesouraria <c>kind=cash</c>), fecha com o valor conferido e a <b>dupla conferência</b>
/// (um segundo responsável, ≠ de quem abriu). O depósito vira transferência para a conta bancária.
/// Reside no schema do tenant.
/// </summary>
public sealed class CashSession : Entity
{
    public required Guid AccountId { get; set; }
    public required Guid OpenedBy { get; set; }
    public DateTimeOffset OpenedAt { get; set; } = DateTimeOffset.UtcNow;
    public string? EventLabel { get; set; }

    /// <summary>
    /// Origem estruturada da entrada: <c>collection</c> (coleta) | <c>event</c> | <c>retreat</c> (retiro) |
    /// <c>campaign</c> | <c>other</c>. A descrição livre segue em <see cref="EventLabel"/>.
    /// </summary>
    public string OriginType { get; set; } = "collection";

    /// <summary>Data em que a arrecadação de fato ocorreu (informada pelo usuário; ≠ data do registro).</summary>
    public DateOnly? OriginOccurredAt { get; set; }

    /// <summary>Valor <b>em espécie</b> conferido no fechamento (só a espécie entra no caixa e é depositada).</summary>
    public decimal? CountedAmount { get; set; }

    // ---- Formas de recebimento (Camada 2): total da entrada = espécie + crédito + débito + PIX. ----
    /// <summary>Total recebido em cartão de crédito (cai na conta/adquirente — não passa por depósito).</summary>
    public decimal AmountCredit { get; set; }

    /// <summary>Total recebido em cartão de débito (cai na conta/adquirente — não passa por depósito).</summary>
    public decimal AmountDebit { get; set; }

    /// <summary>Total recebido em PIX (cai na conta — não passa por depósito).</summary>
    public decimal AmountPix { get; set; }

    /// <summary>
    /// Conta bancária onde cartão/PIX caíram, escolhida no fechamento (decisão PO: conta destino por
    /// entrada). Âncora da conciliação. Nula quando a entrada foi só em espécie.
    /// </summary>
    public Guid? DestinationAccountId { get; set; }

    /// <summary>Segundo responsável que confere o fechamento (dupla conferência).</summary>
    public Guid? ConfirmedBy { get; set; }

    public DateTimeOffset? ClosedAt { get; set; }

    /// <summary>open | closed.</summary>
    public string Status { get; set; } = "open";

    /// <summary>Movimento de saída (transferência) gerado no depósito para a conta bancária.</summary>
    public Guid? DepositedMovementId { get; set; }

    // ---- Depósito em 2 fases (conciliação): registrado (em trânsito) → confirmado no banco. ----
    /// <summary>none | in_transit (registrado, aguardando confirmação) | confirmed (conciliado).</summary>
    public string DepositStatus { get; set; } = "none";

    /// <summary>Quem registrou o depósito (fase 1) e quando.</summary>
    public Guid? DepositedBy { get; set; }
    public DateTimeOffset? DepositedAt { get; set; }

    /// <summary>Quem confirmou a efetivação no banco (fase 2) e quando.</summary>
    public Guid? DepositConfirmedBy { get; set; }
    public DateTimeOffset? DepositConfirmedAt { get; set; }
}
