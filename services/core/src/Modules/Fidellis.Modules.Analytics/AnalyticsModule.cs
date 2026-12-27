using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;

namespace Fidellis.Modules.Analytics;

/// <summary>
/// Módulo Analytics — telemetria de uso do PRODUTO (hábitos por tenant, funis, desistência).
/// Schema global dedicado; SQL puro; sem PII/valores. Consumo pelo super-admin (via BFF).
/// Ver vault: "Spec — Módulo Analytics (requisitos)".
/// </summary>
public static class AnalyticsModule
{
    public static IServiceCollection AddAnalyticsModule(this IServiceCollection services)
    {
        services.AddSingleton<AnalyticsSchema>();
        services.AddScoped<AnalyticsRepository>();
        services.AddScoped<Fidellis.SharedKernel.IAnalyticsEmitter, AnalyticsEmitter>();
        return services;
    }

    public static IEndpointRouteBuilder MapAnalyticsModule(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/analytics").WithTags("Analytics");

        group.MapGet("/ping", () => Results.Ok(new { module = "Analytics", schema = AnalyticsSchema.Schema }));

        // Ingestão (interna; protegida na borda/BFF). Aceita lote de eventos do catálogo.
        group.MapPost("/events", async (AnalyticsEventInput[] events, AnalyticsRepository repo, CancellationToken ct) =>
        {
            if (events is null || events.Length == 0)
                return Results.BadRequest(new { error = "Nenhum evento." });
            var result = await repo.IngestAsync(events, ct);
            return Results.Accepted(value: result);
        });

        // Visão geral: contagem por evento + adoção por seção (nav.screen_viewed) + atores distintos.
        group.MapGet("/overview", async (AnalyticsRepository repo, string? from, string? to, string? tenant, CancellationToken ct) =>
        {
            var (f, t) = ResolveRange(from, to);
            return Results.Ok(await repo.OverviewAsync(f, t, Norm(tenant), ct));
        });

        // Funil (v1: onboarding | caixa): etapas com conversão e drop-off.
        group.MapGet("/funnel", async (AnalyticsRepository repo, string funnel, string? from, string? to, string? tenant, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(funnel) || !AnalyticsCatalog.Funnels.ContainsKey(funnel))
                return Results.BadRequest(new { error = "Funil desconhecido.", disponiveis = AnalyticsCatalog.Funnels.Keys });
            var (f, t) = ResolveRange(from, to);
            return Results.Ok(await repo.FunnelAsync(funnel, f, t, Norm(tenant), ct));
        });

        // Parecer automático da plataforma (todos os tenants): status + findings.
        group.MapGet("/assessment", async (AnalyticsRepository repo, string? from, string? to, CancellationToken ct) =>
        {
            var (f, t) = ResolveRange(from, to);
            return Results.Ok(await repo.AssessAsync(f, t, ct));
        });

        // Lista de todos os tenants com atividade no período (para o drilldown).
        group.MapGet("/tenants", async (AnalyticsRepository repo, string? from, string? to, CancellationToken ct) =>
        {
            var (f, t) = ResolveRange(from, to);
            return Results.Ok(await repo.ListTenantsAsync(f, t, ct));
        });

        // Catálogo vivo (eventos + funis) — contrato auto-documentado.
        group.MapGet("/catalog", () => Results.Ok(new
        {
            events = AnalyticsCatalog.Events.OrderBy(e => e),
            funnels = AnalyticsCatalog.Funnels,
        }));

        return app;
    }

    private static string? Norm(string? tenant) => string.IsNullOrWhiteSpace(tenant) ? null : tenant.Trim();

    private static (DateTimeOffset from, DateTimeOffset to) ResolveRange(string? from, string? to)
    {
        var now = DateTimeOffset.UtcNow;
        var t = DateTimeOffset.TryParse(to, out var parsedTo) ? parsedTo : now;
        var f = DateTimeOffset.TryParse(from, out var parsedFrom) ? parsedFrom : t.AddDays(-30);
        return (f, t);
    }
}
