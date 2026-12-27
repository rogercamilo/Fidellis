namespace Fidellis.SharedKernel;

/// <summary>
/// Emite eventos de telemetria de USO (produto) de dentro dos fluxos do core.
/// Best-effort: falha nunca quebra o fluxo de negócio. Nunca inclua PII/valores nos props.
/// Tenant e ator (pseudonimizado) são resolvidos pela implementação a partir do contexto do request.
/// </summary>
public interface IAnalyticsEmitter
{
    Task EmitAsync(string @event, IDictionary<string, object?>? props = null, CancellationToken ct = default);
}
