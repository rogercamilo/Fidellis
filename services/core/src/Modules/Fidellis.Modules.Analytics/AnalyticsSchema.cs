using Fidellis.Infrastructure;
using Microsoft.Extensions.Logging;
using Npgsql;

namespace Fidellis.Modules.Analytics;

/// <summary>
/// Schema GLOBAL dedicado <c>analytics</c> (coluna <c>tenant</c>), separado do schema por-tenant
/// e do <c>catalog</c> de identidade. Criado por DDL idempotente no startup (padrão do SchemaProvisioner),
/// sem EF — o event store é append-only e simples. Nenhum dado pessoal/valor é persistido aqui.
/// </summary>
public sealed class AnalyticsSchema(InfrastructureOptions options, ILogger<AnalyticsSchema> logger)
{
    public const string Schema = "analytics";

    public async Task EnsureAsync(CancellationToken ct = default)
    {
        const string ddl = """
            CREATE SCHEMA IF NOT EXISTS "analytics";

            CREATE TABLE IF NOT EXISTS "analytics".events (
                id              BIGSERIAL PRIMARY KEY,
                tenant          TEXT NOT NULL,
                actor_pseudo_id TEXT NULL,
                event           TEXT NOT NULL,
                source          TEXT NOT NULL DEFAULT 'core',
                session_id      TEXT NULL,
                props           JSONB NOT NULL DEFAULT '{}'::jsonb,
                occurred_at     TIMESTAMPTZ NOT NULL,
                received_at     TIMESTAMPTZ NOT NULL DEFAULT now()
            );

            CREATE INDEX IF NOT EXISTS ix_analytics_events_tenant_time ON "analytics".events (tenant, occurred_at);
            CREATE INDEX IF NOT EXISTS ix_analytics_events_event_time  ON "analytics".events (event, occurred_at);
            """;

        try
        {
            await using var conn = new NpgsqlConnection(options.ConnectionString);
            await conn.OpenAsync(ct);
            await using var cmd = new NpgsqlCommand(ddl, conn);
            await cmd.ExecuteNonQueryAsync(ct);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Não foi possível garantir o schema analytics no startup (Postgres indisponível?).");
        }
    }
}
