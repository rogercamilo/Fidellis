namespace Fidellis.Infrastructure.TenantData;

/// <summary>
/// Forma de recebimento de uma entrada de caixa (Camada 2 — rework Entradas), como <b>chaves técnicas
/// estáveis</b> (o instrumento em <see cref="Entry.Method"/>). Ortogonal ao <see cref="EntryTypes"/>
/// (dízimo/oferta/doação):
/// <list type="bullet">
/// <item><b>cash</b> (espécie) — entra no caixa físico; passa pelo depósito em 2 fases.</item>
/// <item><b>credit_card</b> / <b>debit_card</b> — caem na conta/adquirente; sem depósito, vão à conciliação.</item>
/// <item><b>pix</b> — cai na conta; sem depósito, vai à conciliação.</item>
/// </list>
/// Total da entrada = espécie + crédito + débito + PIX.
/// </summary>
public static class PaymentMethods
{
    public const string Cash = "cash";
    public const string CreditCard = "credit_card";
    public const string DebitCard = "debit_card";
    public const string Pix = "pix";

    public static readonly IReadOnlyList<string> All = [Cash, CreditCard, DebitCard, Pix];

    public static bool IsValid(string? method) => method is not null && All.Contains(method);

    /// <summary>Só a espécie entra no caixa físico (e passa pelo depósito). As demais já nascem "em conta".</summary>
    public static bool IsCash(string method) => method == Cash;
}
