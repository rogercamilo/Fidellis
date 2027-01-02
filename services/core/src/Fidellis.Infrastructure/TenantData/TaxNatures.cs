namespace Fidellis.Infrastructure.TenantData;

/// <summary>
/// Natureza tributária da receita (RT-01 — Reforma Tributária), como <b>chaves técnicas estáveis</b>.
/// Ortogonal ao <see cref="EntryTypes"/> (dízimo/oferta/doação): evidencia a imunidade dos templos
/// (CF art. 150, VI, "b"; CTN art. 9º/14) separando a contribuição da atividade econômica.
/// <list type="bullet">
/// <item><b>immune</b> — contribuição/liberalidade <b>sem contrapartida</b> (dízimo, oferta, doação,
/// coleta). Alcançada pela imunidade. É o <b>default</b> de toda contribuição.</item>
/// <item><b>taxable</b> — receita de <b>atividade econômica</b> com contrapartida (venda, serviço,
/// ingresso, aluguel). A imunidade não a alcança; entra no regime geral (IBS/CBS). Só por ação
/// explícita ou rubrica marcada.</item>
/// </list>
/// </summary>
public static class TaxNatures
{
    public const string Immune = "immune";
    public const string Taxable = "taxable";

    public static readonly IReadOnlyList<string> All = [Immune, Taxable];

    public static bool IsValid(string? value) => value is not null && All.Contains(value);
}
