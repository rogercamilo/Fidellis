namespace Fidellis.Modules.Analytics;

/// <summary>
/// Catálogo canônico de eventos e definição dos funis (v1: F-ONB e F-CAIXA).
/// Allowlist: eventos fora daqui são descartados na ingestão (detecta instrumentação quebrada).
/// Ver spec no vault: "Spec — Módulo Analytics (requisitos)".
/// </summary>
public static class AnalyticsCatalog
{
    public static readonly IReadOnlySet<string> Events = new HashSet<string>(StringComparer.Ordinal)
    {
        "nav.screen_viewed",
        "onboarding.started",
        "onboarding.completed",
        "team.invite_sent",
        "entry.cash_session_opened",
        "entry.cash_session_closed",
        "entry.manual_created",
        "entry.charge_created",
        "recurring.pledge_created",
        "receipt.generated",
        "receipt.pdf_downloaded",
        "report.statement_viewed",
        "report.exported",
    };

    /// <summary>Funis da v1: nome -> sequência ordenada de eventos (etapas).</summary>
    public static readonly IReadOnlyDictionary<string, string[]> Funnels = new Dictionary<string, string[]>(StringComparer.Ordinal)
    {
        // F-ONB (eventos emitidos server-side hoje): convidou equipe → concluiu onboarding → 1ª entrada.
        // (onboarding.started depende de emissão no BFF/front — a adicionar depois.)
        ["onboarding"] = ["team.invite_sent", "onboarding.completed", "entry.manual_created"],
        ["caixa"] = ["entry.cash_session_opened", "entry.cash_session_closed"],
    };

    public static bool IsKnown(string evt) => Events.Contains(evt);

    /// <summary>Rótulos legíveis (linguagem do produto) por evento — o que o super-admin lê no lugar da chave técnica.</summary>
    public static readonly IReadOnlyDictionary<string, string> EventLabels = new Dictionary<string, string>(StringComparer.Ordinal)
    {
        ["nav.screen_viewed"] = "Navegação (telas)",
        ["onboarding.started"] = "Onboarding iniciado",
        ["onboarding.completed"] = "Onboarding concluído",
        ["team.invite_sent"] = "Convite de equipe enviado",
        ["entry.cash_session_opened"] = "Abertura de caixa",
        ["entry.cash_session_closed"] = "Fechamento de caixa",
        ["entry.manual_created"] = "Lançamento manual de entrada",
        ["entry.charge_created"] = "Cobrança gerada",
        ["recurring.pledge_created"] = "Recorrência (dízimo) criada",
        ["receipt.generated"] = "Recibo emitido",
        ["receipt.pdf_downloaded"] = "Recibo baixado (PDF)",
        ["report.statement_viewed"] = "Demonstração/relatório visto",
        ["report.exported"] = "Relatório exportado",
    };

    /// <summary>Rótulos das páginas (segmento da rota /dashboard/&lt;screen&gt; → nome que o usuário vê).</summary>
    public static readonly IReadOnlyDictionary<string, string> ScreenLabels = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        ["dashboard"] = "Início",
        ["cobranca"] = "Cobrança",
        ["recorrencia"] = "Recorrência",
        ["caixa"] = "Caixa",
        ["doadores"] = "Doadores",
        ["recibos"] = "Recibos",
        ["contabilidade"] = "Contabilidade",
        ["demonstracoes"] = "Demonstrações",
        ["conciliacao"] = "Conciliação",
        ["orcamento"] = "Orçamento",
        ["fechamento"] = "Fechamento",
        ["tesouraria"] = "Tesouraria",
        ["pagar"] = "Contas a pagar",
        ["receber"] = "Contas a receber",
        ["relatorios"] = "Relatórios",
        ["auditoria"] = "Auditoria",
        ["campanhas"] = "Campanhas",
        ["projetos"] = "Projetos & Voluntariado",
        ["equipe"] = "Equipe",
        ["configuracoes"] = "Configurações",
        ["faturamento"] = "Faturamento",
    };

    /// <summary>Rótulos dos funis (processos) — nome amigável do processo.</summary>
    public static readonly IReadOnlyDictionary<string, string> FunnelLabels = new Dictionary<string, string>(StringComparer.Ordinal)
    {
        ["onboarding"] = "Primeiros passos (até a 1ª entrada)",
        ["caixa"] = "Fechamento de caixa",
    };

    public static string EventLabel(string evt) => EventLabels.TryGetValue(evt, out var l) ? l : Humanize(evt);
    public static string ScreenLabel(string screen) => ScreenLabels.TryGetValue(screen, out var l) ? l : Humanize(screen);
    public static string FunnelLabel(string funnel) => FunnelLabels.TryGetValue(funnel, out var l) ? l : Humanize(funnel);

    /// <summary>Fallback: transforma uma chave técnica num rótulo apresentável (ex.: "report.exported" → "Report exported").</summary>
    private static string Humanize(string key)
    {
        if (string.IsNullOrWhiteSpace(key)) return key;
        var cleaned = key.Replace('.', ' ').Replace('_', ' ').Replace('-', ' ').Trim();
        return char.ToUpperInvariant(cleaned[0]) + cleaned[1..];
    }
}
