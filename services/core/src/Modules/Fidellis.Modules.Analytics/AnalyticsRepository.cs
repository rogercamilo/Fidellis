using System.Text.Json;
using Fidellis.Infrastructure;
using Npgsql;
using NpgsqlTypes;

namespace Fidellis.Modules.Analytics;

public sealed record AnalyticsEventInput(
    string Event,
    string Tenant,
    string? ActorPseudoId,
    string? Source,
    string? SessionId,
    Dictionary<string, object?>? Props,
    DateTimeOffset? OccurredAt);

public sealed record IngestResult(int Accepted, int Rejected, string[] UnknownEvents);

public sealed record EventCount(string Event, string Label, long Total, long Actors);
public sealed record SectionCount(string Screen, string Label, long Views, long Actors);
public sealed record OverviewResult(long TotalEvents, long DistinctActors, IReadOnlyList<EventCount> ByEvent, IReadOnlyList<SectionCount> BySection);

public sealed record FunnelStep(string Step, string Event, string Label, long Actors, double ConversionFromFirst, double DropoffFromPrev);
public sealed record FunnelResult(string Funnel, string Label, IReadOnlyList<FunnelStep> Steps);

public sealed record Finding(string Severity, string Area, string Message);
public sealed record AssessmentResult(
    string Status, int Score, string Headline,
    long TotalEvents, long DistinctActors, int ActiveTenants,
    IReadOnlyList<Finding> Findings);

public sealed record TenantSummary(string Slug, string Name, long Events, long Actors, DateTimeOffset? LastActivity);

/// <summary>Acesso ao event store (SQL puro). Sem EF; schema global <c>analytics</c>.</summary>
public sealed class AnalyticsRepository(InfrastructureOptions options)
{
    private NpgsqlConnection Connect() => new(options.ConnectionString);

    public async Task<IngestResult> IngestAsync(IReadOnlyList<AnalyticsEventInput> events, CancellationToken ct)
    {
        var accepted = 0;
        var unknown = new List<string>();
        await using var conn = Connect();
        await conn.OpenAsync(ct);
        await using var tx = await conn.BeginTransactionAsync(ct);

        foreach (var e in events)
        {
            if (string.IsNullOrWhiteSpace(e.Event) || !AnalyticsCatalog.IsKnown(e.Event))
            {
                if (!string.IsNullOrWhiteSpace(e.Event)) unknown.Add(e.Event);
                continue;
            }
            if (string.IsNullOrWhiteSpace(e.Tenant)) { continue; }

            const string sql = """
                INSERT INTO "analytics".events (tenant, actor_pseudo_id, event, source, session_id, props, occurred_at)
                VALUES (@tenant, @actor, @event, @source, @session, @props::jsonb, @occurred)
                """;
            await using var cmd = new NpgsqlCommand(sql, conn, tx);
            cmd.Parameters.AddWithValue("tenant", e.Tenant);
            cmd.Parameters.AddWithValue("actor", (object?)e.ActorPseudoId ?? DBNull.Value);
            cmd.Parameters.AddWithValue("event", e.Event);
            cmd.Parameters.AddWithValue("source", (object?)e.Source ?? "core");
            cmd.Parameters.AddWithValue("session", (object?)e.SessionId ?? DBNull.Value);
            var propsJson = JsonSerializer.Serialize(e.Props ?? new Dictionary<string, object?>());
            cmd.Parameters.AddWithValue("props", NpgsqlDbType.Text, propsJson);
            cmd.Parameters.AddWithValue("occurred", e.OccurredAt?.UtcDateTime ?? DateTime.UtcNow);
            await cmd.ExecuteNonQueryAsync(ct);
            accepted++;
        }

        await tx.CommitAsync(ct);
        return new IngestResult(accepted, events.Count - accepted, unknown.Distinct().ToArray());
    }

    public async Task<OverviewResult> OverviewAsync(DateTimeOffset from, DateTimeOffset to, string? tenant, CancellationToken ct)
    {
        await using var conn = Connect();
        await conn.OpenAsync(ct);

        var byEvent = new List<EventCount>();
        const string sqlEvents = """
            SELECT event, count(*) AS total, count(DISTINCT actor_pseudo_id) AS actors
              FROM "analytics".events
             WHERE occurred_at >= @from AND occurred_at < @to
               AND (@tenant IS NULL OR tenant = @tenant)
             GROUP BY event ORDER BY total DESC
            """;
        await using (var cmd = new NpgsqlCommand(sqlEvents, conn))
        {
            BindRange(cmd, from, to, tenant);
            await using var r = await cmd.ExecuteReaderAsync(ct);
            while (await r.ReadAsync(ct))
            {
                var evt = r.GetString(0);
                byEvent.Add(new EventCount(evt, AnalyticsCatalog.EventLabel(evt), r.GetInt64(1), r.GetInt64(2)));
            }
        }

        var bySection = new List<SectionCount>();
        const string sqlSections = """
            SELECT COALESCE(props->>'screen', '(sem tela)') AS screen,
                   count(*) AS views, count(DISTINCT actor_pseudo_id) AS actors
              FROM "analytics".events
             WHERE event = 'nav.screen_viewed'
               AND occurred_at >= @from AND occurred_at < @to
               AND (@tenant IS NULL OR tenant = @tenant)
             GROUP BY screen ORDER BY views DESC
            """;
        await using (var cmd = new NpgsqlCommand(sqlSections, conn))
        {
            BindRange(cmd, from, to, tenant);
            await using var r = await cmd.ExecuteReaderAsync(ct);
            while (await r.ReadAsync(ct))
            {
                var screen = r.GetString(0);
                bySection.Add(new SectionCount(screen, AnalyticsCatalog.ScreenLabel(screen), r.GetInt64(1), r.GetInt64(2)));
            }
        }

        long total = byEvent.Sum(e => e.Total);
        long actors = await ScalarActorsAsync(conn, from, to, tenant, ct);
        return new OverviewResult(total, actors, byEvent, bySection);
    }

    public async Task<FunnelResult> FunnelAsync(string funnel, DateTimeOffset from, DateTimeOffset to, string? tenant, CancellationToken ct)
    {
        if (!AnalyticsCatalog.Funnels.TryGetValue(funnel, out var steps))
            return new FunnelResult(funnel, AnalyticsCatalog.FunnelLabel(funnel), []);

        await using var conn = Connect();
        await conn.OpenAsync(ct);

        var perEvent = new Dictionary<string, long>(StringComparer.Ordinal);
        const string sql = """
            SELECT event, count(DISTINCT actor_pseudo_id) AS actors
              FROM "analytics".events
             WHERE event = ANY(@steps)
               AND occurred_at >= @from AND occurred_at < @to
               AND (@tenant IS NULL OR tenant = @tenant)
             GROUP BY event
            """;
        await using (var cmd = new NpgsqlCommand(sql, conn))
        {
            cmd.Parameters.AddWithValue("steps", steps);
            BindRange(cmd, from, to, tenant);
            await using var r = await cmd.ExecuteReaderAsync(ct);
            while (await r.ReadAsync(ct))
                perEvent[r.GetString(0)] = r.GetInt64(1);
        }

        var result = new List<FunnelStep>();
        long first = 0;
        long prev = 0;
        for (var i = 0; i < steps.Length; i++)
        {
            var evt = steps[i];
            perEvent.TryGetValue(evt, out var actors);
            if (i == 0) { first = actors; prev = actors; }
            var convFromFirst = first > 0 ? Math.Round(100.0 * actors / first, 1) : 0;
            var dropFromPrev = prev > 0 ? Math.Round(100.0 * (prev - actors) / prev, 1) : 0;
            result.Add(new FunnelStep($"{i + 1}", evt, AnalyticsCatalog.EventLabel(evt), actors, convFromFirst, dropFromPrev));
            prev = actors;
        }
        return new FunnelResult(funnel, AnalyticsCatalog.FunnelLabel(funnel), result);
    }

    /// <summary>Lista TODOS os tenants (de catalog) com atividade no período (0 = nunca usou — sinal forte).</summary>
    public async Task<IReadOnlyList<TenantSummary>> ListTenantsAsync(DateTimeOffset from, DateTimeOffset to, CancellationToken ct)
    {
        await using var conn = Connect();
        await conn.OpenAsync(ct);
        const string sql = """
            SELECT t.slug, t.name,
                   COALESCE(e.events, 0) AS events,
                   COALESCE(e.actors, 0) AS actors,
                   e.last_activity
              FROM "catalog".tenants t
              LEFT JOIN (
                   SELECT tenant, count(*) AS events, count(DISTINCT actor_pseudo_id) AS actors, max(occurred_at) AS last_activity
                     FROM "analytics".events
                    WHERE occurred_at >= @from AND occurred_at < @to
                    GROUP BY tenant
              ) e ON e.tenant = t.slug
             ORDER BY events DESC, t.slug
            """;
        var list = new List<TenantSummary>();
        await using var cmd = new NpgsqlCommand(sql, conn);
        cmd.Parameters.AddWithValue("from", from.UtcDateTime);
        cmd.Parameters.AddWithValue("to", to.UtcDateTime);
        await using var r = await cmd.ExecuteReaderAsync(ct);
        while (await r.ReadAsync(ct))
        {
            DateTimeOffset? last = r.IsDBNull(4) ? null : new DateTimeOffset(r.GetDateTime(4), TimeSpan.Zero);
            list.Add(new TenantSummary(r.GetString(0), r.GetString(1), r.GetInt64(2), r.GetInt64(3), last));
        }
        return list;
    }

    /// <summary>Parecer automático da plataforma (todos os tenants): regras sobre drop-off e adoção.</summary>
    public async Task<AssessmentResult> AssessAsync(DateTimeOffset from, DateTimeOffset to, CancellationToken ct)
    {
        var overview = await OverviewAsync(from, to, null, ct);
        var findings = new List<Finding>();
        var score = 100;

        // 1) Funis: desistência entre etapas.
        foreach (var key in AnalyticsCatalog.Funnels.Keys)
        {
            var f = await FunnelAsync(key, from, to, null, ct);
            var funnelLabel = AnalyticsCatalog.FunnelLabel(key);
            if (f.Steps.Count == 0 || f.Steps[0].Actors == 0)
            {
                findings.Add(new Finding("info", $"Processo: {funnelLabel}", $"Sem dados suficientes no processo '{funnelLabel}' no período."));
                continue;
            }
            for (var i = 1; i < f.Steps.Count; i++)
            {
                var s = f.Steps[i];
                var prev = f.Steps[i - 1];
                if (s.DropoffFromPrev >= 40)
                {
                    findings.Add(new Finding("bad", $"Processo: {funnelLabel}", $"{s.DropoffFromPrev}% desistem entre '{prev.Label}' e '{s.Label}' — gargalo no processo."));
                    score -= 20;
                }
                else if (s.DropoffFromPrev >= 20)
                {
                    findings.Add(new Finding("warn", $"Processo: {funnelLabel}", $"{s.DropoffFromPrev}% desistem entre '{prev.Label}' e '{s.Label}' — avaliar a etapa."));
                    score -= 10;
                }
            }
        }

        // 2) Features de valor sem uso (descoberta/usabilidade).
        var used = overview.ByEvent.ToDictionary(e => e.Event, e => e.Total, StringComparer.Ordinal);
        var watch = new (string Event, string Label)[]
        {
            ("receipt.generated", "Emissão de recibos"),
            ("report.statement_viewed", "Demonstrações / prestação de contas"),
            ("recurring.pledge_created", "Recorrência (dízimo)"),
        };
        foreach (var (evt, label) in watch)
        {
            if (!used.TryGetValue(evt, out var c) || c == 0)
            {
                findings.Add(new Finding("warn", "Funcionalidade", $"'{label}' sem uso no período — avaliar descoberta e usabilidade."));
                score -= 8;
            }
        }

        // 3) Páginas pouco acessadas (requer nav.screen_viewed). Guarda de volume p/ evitar ruído:
        //    só avalia com >= 3 seções observadas e a mais usada com >= 10 views.
        if (overview.BySection.Count >= 3)
        {
            var topViews = overview.BySection.Max(s => s.Views);
            if (topViews >= 10)
            {
                var threshold = topViews * 0.15;
                var topLabel = overview.BySection.OrderByDescending(s => s.Views).First().Label;
                foreach (var s in overview.BySection.Where(s => s.Views <= threshold))
                {
                    findings.Add(new Finding("warn", $"Página: {s.Label}",
                        $"Página '{s.Label}' pouco acessada ({s.Views} acessos, contra {topViews} de '{topLabel}') — avaliar descoberta/relevância."));
                    score -= 5;
                }
            }
        }

        // 4) Atividade geral.
        if (overview.DistinctActors <= 1)
            findings.Add(new Finding("info", "atividade", "Baixa atividade de usuários no período."));

        var activeTenants = await ScalarActiveTenantsAsync(from, to, ct);
        score = Math.Clamp(score, 0, 100);
        var status = findings.Any(f => f.Severity == "bad") ? "atenção"
                   : findings.Any(f => f.Severity == "warn") ? "observar"
                   : "saudável";
        var headline = status switch
        {
            "atenção" => "Há gargalos relevantes de processo a corrigir.",
            "observar" => "Plataforma funcional, com pontos de melhoria a observar.",
            _ => "Sem sinais de problema relevantes no período.",
        };
        return new AssessmentResult(status, score, headline, overview.TotalEvents, overview.DistinctActors, activeTenants, findings);
    }

    private async Task<int> ScalarActiveTenantsAsync(DateTimeOffset from, DateTimeOffset to, CancellationToken ct)
    {
        await using var conn = Connect();
        await conn.OpenAsync(ct);
        const string sql = """
            SELECT count(DISTINCT tenant) FROM "analytics".events
             WHERE occurred_at >= @from AND occurred_at < @to
            """;
        await using var cmd = new NpgsqlCommand(sql, conn);
        cmd.Parameters.AddWithValue("from", from.UtcDateTime);
        cmd.Parameters.AddWithValue("to", to.UtcDateTime);
        var val = await cmd.ExecuteScalarAsync(ct);
        return val is long l ? (int)l : 0;
    }

    private static async Task<long> ScalarActorsAsync(NpgsqlConnection conn, DateTimeOffset from, DateTimeOffset to, string? tenant, CancellationToken ct)
    {
        const string sql = """
            SELECT count(DISTINCT actor_pseudo_id) FROM "analytics".events
             WHERE occurred_at >= @from AND occurred_at < @to AND (@tenant IS NULL OR tenant = @tenant)
            """;
        await using var cmd = new NpgsqlCommand(sql, conn);
        BindRange(cmd, from, to, tenant);
        var val = await cmd.ExecuteScalarAsync(ct);
        return val is long l ? l : 0;
    }

    private static void BindRange(NpgsqlCommand cmd, DateTimeOffset from, DateTimeOffset to, string? tenant)
    {
        cmd.Parameters.AddWithValue("from", from.UtcDateTime);
        cmd.Parameters.AddWithValue("to", to.UtcDateTime);
        // Tipo explícito: com DBNull sem tipo o Postgres não infere o tipo em "@tenant IS NULL".
        cmd.Parameters.Add(new NpgsqlParameter("tenant", NpgsqlDbType.Text) { Value = (object?)tenant ?? DBNull.Value });
    }
}
