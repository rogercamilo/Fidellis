using Fidellis.Api.Auth;
using Fidellis.Infrastructure;
using Fidellis.Infrastructure.Provisioning;
using Fidellis.Modules.Accounting;
using Fidellis.Modules.Analytics;
using Fidellis.Modules.Audit;
using Fidellis.Modules.Donations;
using Fidellis.Modules.Finance;
using Fidellis.Modules.Finance.Services;
using Fidellis.Modules.Reporting;
using Fidellis.Modules.Tenant;
using System.Threading.RateLimiting;
using StackExchange.Redis;

var builder = WebApplication.CreateBuilder(args);

var config = builder.Configuration;

var connectionString = config["DATABASE_URL"]
    ?? "Host=localhost;Port=5432;Database=fidellis;Username=fidellis;Password=fidellis_dev";
var redisConnection = NormalizeRedis(config["REDIS_URL"]);
var jwtSecret = config["JWT_SECRET"] ?? "change-me-in-prod-please-use-a-long-random-secret";
var webOrigin = config["NEXT_PUBLIC_BFF_URL"] ?? "http://localhost:4000";
var publicRateLimitPermits = int.TryParse(config["PUBLIC_RATE_LIMIT_PERMITS"], out var prp) ? prp : 10;
var publicRateLimitWindow = int.TryParse(config["PUBLIC_RATE_LIMIT_WINDOW_SECONDS"], out var prw) ? prw : 300;

builder.Services.AddInfrastructure(new InfrastructureOptions
{
    ConnectionString = connectionString,
    RedisConnection = redisConnection,
    PagarmeApiKey = config["PAGARME_API_KEY"],
    PagarmeBaseUrl = config["PAGARME_BASE_URL"] ?? "https://api.pagar.me/core/v5",
    PagarmeWebhookUser = config["PAGARME_WEBHOOK_USER"],
    PagarmeWebhookPassword = config["PAGARME_WEBHOOK_PASSWORD"],
    PagarmeWebhookSignatureSecret = config["PAGARME_WEBHOOK_SIGNATURE_SECRET"],
    ResendApiKey = config["RESEND_API_KEY"],
    MailFrom = config["MAIL_FROM"] ?? "Fidellis <onboarding@resend.dev>",
    ReactivationDays = int.TryParse(config["REACTIVATION_DAYS"], out var rd) ? rd : 90,
    AppSecret = jwtSecret,
    AppBaseUrl = config["APP_BASE_URL"] ?? "http://localhost:3000",
    SchemaStrategy = config["SCHEMA_STRATEGY"] ?? "migrations",
    StorageEndpoint = ResolveStorageEndpoint(config),
    StorageAccessKey = config["R2_ACCESS_KEY_ID"],
    StorageSecret = config["R2_SECRET_ACCESS_KEY"],
    StorageBucket = config["R2_BUCKET"],
    FormattioBaseUrl = config["FORMATTIO_BASE_URL"],
    FormattioPullSecret = config["FORMATTIO_PULL_SECRET"],
});

// Licença QuestPDF (Community): grátis p/ ONGs e empresas < US$1M/ano.
QuestPDF.Settings.License = QuestPDF.Infrastructure.LicenseType.Community;

builder.Services
    .AddTenantModule()
    .AddDonationsModule()
    .AddFinanceModule()
    .AddAccountingModule()
    .AddReportingModule()
    .AddAuditModule()
    .AddAnalyticsModule();

// Motor de recorrência/dunning: opções do ambiente + worker (desligado em testes/CI via BILLING_ENABLED=false).
var billingOptions = new BillingOptions
{
    Enabled = config["BILLING_ENABLED"] is not "false",
    IntervalSeconds = int.TryParse(config["BILLING_INTERVAL_SECONDS"], out var iv) ? iv : 300,
    DunningDays = ParseDunning(config["BILLING_DUNNING_DAYS"]),
    CycleExpirySeconds = int.TryParse(config["BILLING_CYCLE_EXPIRY_SECONDS"], out var ce) ? ce : 86400,
};
builder.Services.AddSingleton(billingOptions);
if (billingOptions.Enabled)
    builder.Services.AddHostedService<BillingWorker>();

builder.Services.AddCors(o => o.AddDefaultPolicy(p => p
    .WithOrigins(webOrigin)
    .AllowAnyHeader()
    .AllowAnyMethod()));

// Rate limiting dos endpoints públicos (RF-FIN-002): janela fixa por IP+tenant.
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("public", httpContext =>
    {
        var tenantKey = httpContext.Request.RouteValues.TryGetValue("tenant", out var t) ? t?.ToString() : null;
        var ip = httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        return RateLimitPartition.GetFixedWindowLimiter($"{ip}|{tenantKey ?? "?"}", _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = publicRateLimitPermits,
            Window = TimeSpan.FromSeconds(publicRateLimitWindow),
            QueueLimit = 0,
        });
    });
    options.OnRejected = (context, _) =>
    {
        if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter))
            context.HttpContext.Response.Headers.RetryAfter = ((int)retryAfter.TotalSeconds).ToString();
        return ValueTask.CompletedTask;
    };
});

var app = builder.Build();

// Bootstrap do schema catalog (best-effort: se o Postgres não estiver no ar, o app ainda
// sobe e /health/live responde — útil para CI e primeira execução).
await using (var scope = app.Services.CreateAsyncScope())
{
    var logger = app.Logger;
    try
    {
        var provisioner = scope.ServiceProvider.GetRequiredService<ISchemaProvisioner>();
        await provisioner.EnsureCatalogAsync();
        await provisioner.EnsureAllTenantsAsync();

        // Schema global de analytics (DDL idempotente, independente do EF).
        await scope.ServiceProvider.GetRequiredService<AnalyticsSchema>().EnsureAsync();
    }
    catch (Exception ex)
    {
        logger.LogWarning(ex, "Não foi possível garantir o schema catalog no startup (Postgres indisponível?).");
    }

    // Garante o bucket de recibos (best-effort) quando o storage S3/R2 está configurado.
    if (scope.ServiceProvider.GetRequiredService<Fidellis.Infrastructure.Storage.IObjectStorage>()
        is Fidellis.Infrastructure.Storage.S3ObjectStorage s3)
        await s3.EnsureBucketAsync();
}

app.UseCors();
app.UseRateLimiter();
app.UseTenantResolution(jwtSecret);

// Liveness: o processo está de pé (não toca dependências externas).
app.MapGet("/health/live", () => Results.Ok(new { status = "live" })).WithTags("Health");

// Readiness: dependências externas (Postgres, Redis) respondem.
app.MapGet("/health/ready", async (IServiceProvider sp, CancellationToken ct) =>
{
    var checks = new Dictionary<string, string>();
    var healthy = true;

    try
    {
        await using var conn = new Npgsql.NpgsqlConnection(connectionString);
        await conn.OpenAsync(ct);
        checks["postgres"] = "ok";
    }
    catch
    {
        checks["postgres"] = "down";
        healthy = false;
    }

    var mux = sp.GetService<IConnectionMultiplexer>();
    if (mux is not null)
    {
        try
        {
            await mux.GetDatabase().PingAsync();
            checks["redis"] = "ok";
        }
        catch
        {
            checks["redis"] = "down";
            healthy = false;
        }
    }

    return healthy
        ? Results.Ok(new { status = "ready", checks })
        : Results.Json(new { status = "unready", checks }, statusCode: 503);
}).WithTags("Health");

app.MapGet("/", () => Results.Ok(new { service = "Fidellis.Api", status = "ok" }));

app.MapTenantModule();
app.MapDonationsModule();
app.MapFinanceModule();
app.MapAccountingModule();
app.MapReportingModule();
app.MapAuditModule();
app.MapAnalyticsModule();

app.Run();

// Converte REDIS_URL (redis://host:port) para o formato do StackExchange (host:port).
static string? NormalizeRedis(string? url)
{
    if (string.IsNullOrWhiteSpace(url)) return null;
    return url.StartsWith("redis://", StringComparison.OrdinalIgnoreCase)
        ? url["redis://".Length..].TrimEnd('/')
        : url;
}

// Endpoint do storage S3/R2: usa R2_ENDPOINT se definido (ex.: MinIO local); senão deriva de
// R2_ACCOUNT_ID (https://<acct>.r2.cloudflarestorage.com). Vazio → storage desligado.
static string? ResolveStorageEndpoint(IConfiguration config)
{
    var endpoint = config["R2_ENDPOINT"];
    if (!string.IsNullOrWhiteSpace(endpoint)) return endpoint;
    var account = config["R2_ACCOUNT_ID"];
    return string.IsNullOrWhiteSpace(account) ? null : $"https://{account}.r2.cloudflarestorage.com";
}

// Parseia "1,3,5" -> [1,3,5]; vazio/ inválido usa a agenda padrão.
static int[] ParseDunning(string? csv)
{
    if (string.IsNullOrWhiteSpace(csv)) return [1, 3, 5];
    var days = csv.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
        .Select(s => int.TryParse(s, out var d) ? d : -1)
        .Where(d => d > 0)
        .ToArray();
    return days.Length > 0 ? days : [1, 3, 5];
}

// Exposto para o WebApplicationFactory nos testes de integração.
public partial class Program;
