using System.Security.Cryptography;
using System.Text;
using Fidellis.Infrastructure;
using Fidellis.SharedKernel;
using Microsoft.Extensions.Logging;

namespace Fidellis.Modules.Analytics;

/// <summary>
/// Implementação do <see cref="IAnalyticsEmitter"/>: resolve tenant + ator do request, pseudonimiza
/// o ator (HMAC-SHA256 com o segredo da app, sem PII) e grava via <see cref="AnalyticsRepository"/>.
/// Best-effort (swallow de erros) — telemetria jamais interrompe o negócio.
/// </summary>
public sealed class AnalyticsEmitter(
    ITenantContext tenant,
    ICurrentUser user,
    AnalyticsRepository repo,
    InfrastructureOptions options,
    ILogger<AnalyticsEmitter> logger) : IAnalyticsEmitter
{
    public async Task EmitAsync(string @event, IDictionary<string, object?>? props = null, CancellationToken ct = default)
    {
        try
        {
            if (!tenant.HasTenant || tenant.TenantId is not { } t) return;
            var actor = user.UserId is { } uid ? Pseudonymize(t, uid) : null;
            var input = new AnalyticsEventInput(
                @event, t, actor, "core", null,
                props is null ? null : new Dictionary<string, object?>(props),
                DateTimeOffset.UtcNow);
            await repo.IngestAsync(new[] { input }, ct);
        }
        catch (Exception ex)
        {
            logger.LogDebug(ex, "Emissão de analytics falhou (best-effort) para {Event}.", @event);
        }
    }

    private string Pseudonymize(string tenantId, Guid userId)
    {
        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(options.AppSecret));
        var hash = hmac.ComputeHash(Encoding.UTF8.GetBytes($"{tenantId}:{userId}"));
        return Convert.ToHexString(hash)[..16].ToLowerInvariant();
    }
}
