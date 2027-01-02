using Fidellis.Infrastructure.Persistence;
using Fidellis.Modules.Finance.Security;
using Fidellis.Modules.Finance.Services;
using Fidellis.SharedKernel;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;

namespace Fidellis.Modules.Finance.CashSessions;

/// <summary>
/// Endpoints de caixa físico (Onda 2 inc.2.5): abrir/fechar sessão (dupla conferência) e depositar.
/// O usuário do request é quem abre (opened_by) e quem confere no fechamento (confirmed_by).
/// Mutações passam pelo <see cref="FinanceWriteFilter"/>.
/// </summary>
public static class CashSessionEndpoints
{
    public static IEndpointRouteBuilder MapCashSessions(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/finance/cash-sessions").WithTags("Finance/CashSessions").AddEndpointFilter<FinanceWriteFilter>();

        g.MapGet("/", async (string? status, TenantDbContext db, CancellationToken ct) =>
        {
            var q = db.CashSessions.AsQueryable();
            if (status is { Length: > 0 }) q = q.Where(s => s.Status == status);
            var list = await q.OrderByDescending(s => s.OpenedAt).Select(CashSessionDto.Projection).ToListAsync(ct);
            return Results.Ok(list);
        });

        g.MapPost("/open", async (
            OpenCashSessionRequest req, CashSessionService sessions, ICurrentUser user, IAnalyticsEmitter analytics, CancellationToken ct) =>
        {
            if (user.UserId is not { } uid) return Results.BadRequest(new { error = "Usuário do request não identificado." });
            try
            {
                var s = await sessions.OpenAsync(req.AccountId, uid, req.EventLabel, req.OriginType ?? "collection", req.OriginOccurredAt, ct);
                await analytics.EmitAsync("entry.cash_session_opened", ct: ct);
                return Results.Created($"/api/finance/cash-sessions/{s.Id}", CashSessionDto.From(s));
            }
            catch (InvalidOperationException ex) { return Results.BadRequest(new { error = ex.Message }); }
        });

        // Editar identificação/origem de uma entrada ainda aberta (antes da contagem).
        g.MapPatch("/{id:guid}", async (
            Guid id, UpdateCashSessionRequest req, CashSessionService sessions, ICurrentUser user, CancellationToken ct) =>
        {
            if (user.UserId is null) return Results.BadRequest(new { error = "Usuário do request não identificado." });
            try
            {
                var s = await sessions.UpdateAsync(id, req.EventLabel, req.OriginType ?? "collection", req.OriginOccurredAt, ct);
                return Results.Ok(CashSessionDto.From(s));
            }
            catch (InvalidOperationException ex) { return Results.BadRequest(new { error = ex.Message }); }
        });

        // Excluir uma entrada ainda aberta (antes da contagem).
        g.MapDelete("/{id:guid}", async (Guid id, CashSessionService sessions, ICurrentUser user, CancellationToken ct) =>
        {
            if (user.UserId is null) return Results.BadRequest(new { error = "Usuário do request não identificado." });
            try
            {
                await sessions.CancelAsync(id, ct);
                return Results.NoContent();
            }
            catch (InvalidOperationException ex) { return Results.BadRequest(new { error = ex.Message }); }
        });

        g.MapPost("/{id:guid}/close", async (
            Guid id, CloseCashSessionRequest req, CashSessionService sessions, ICurrentUser user, IAnalyticsEmitter analytics, CancellationToken ct) =>
        {
            if (user.UserId is not { } uid) return Results.BadRequest(new { error = "Usuário do request não identificado." });
            try
            {
                var lines = req.Lines?
                    .Select(l => new CashEntryLine(l.EntryType, l.Amount, l.Method ?? "cash", l.CostCenterId, l.ProjectId, l.FundId))
                    .ToList();
                var s = await sessions.CloseAsync(id, req.CountedAmount, uid, lines, req.DestinationAccountId, ct);
                await analytics.EmitAsync("entry.cash_session_closed", new Dictionary<string, object?> { ["discriminated"] = lines is { Count: > 0 } }, ct);
                return Results.Ok(CashSessionDto.From(s));
            }
            catch (InvalidOperationException ex) { return Results.BadRequest(new { error = ex.Message }); }
        });

        // Fase 1 do depósito: registra (em trânsito).
        g.MapPost("/{id:guid}/deposit", async (
            Guid id, DepositCashSessionRequest req, CashSessionService sessions, ICurrentUser user, CancellationToken ct) =>
        {
            if (user.UserId is not { } uid) return Results.BadRequest(new { error = "Usuário do request não identificado." });
            try
            {
                var s = await sessions.RegisterDepositAsync(id, req.BankAccountId, uid, ct);
                return Results.Ok(CashSessionDto.From(s));
            }
            catch (InvalidOperationException ex) { return Results.BadRequest(new { error = ex.Message }); }
        });

        // Fase 2 do depósito: confirma a efetivação no banco (conciliação manual).
        g.MapPost("/{id:guid}/confirm-deposit", async (
            Guid id, CashSessionService sessions, ICurrentUser user, CancellationToken ct) =>
        {
            if (user.UserId is not { } uid) return Results.BadRequest(new { error = "Usuário do request não identificado." });
            try
            {
                var s = await sessions.ConfirmDepositAsync(id, uid, ct);
                return Results.Ok(CashSessionDto.From(s));
            }
            catch (InvalidOperationException ex) { return Results.BadRequest(new { error = ex.Message }); }
        });

        return app;
    }
}

public sealed record CashSessionDto(
    Guid Id, Guid AccountId, string? EventLabel, string OriginType, DateOnly? OriginOccurredAt,
    string Status, decimal? CountedAmount, decimal AmountCredit, decimal AmountDebit, decimal AmountPix,
    Guid? DestinationAccountId, Guid OpenedBy, DateTimeOffset OpenedAt, Guid? ConfirmedBy,
    DateTimeOffset? ClosedAt, Guid? DepositedMovementId, string DepositStatus,
    Guid? DepositedBy, DateTimeOffset? DepositedAt, Guid? DepositConfirmedBy, DateTimeOffset? DepositConfirmedAt)
{
    public static readonly System.Linq.Expressions.Expression<Func<Infrastructure.TenantData.CashSession, CashSessionDto>> Projection =
        s => new CashSessionDto(s.Id, s.AccountId, s.EventLabel, s.OriginType, s.OriginOccurredAt,
            s.Status, s.CountedAmount, s.AmountCredit, s.AmountDebit, s.AmountPix, s.DestinationAccountId,
            s.OpenedBy, s.OpenedAt, s.ConfirmedBy, s.ClosedAt, s.DepositedMovementId,
            s.DepositStatus, s.DepositedBy, s.DepositedAt, s.DepositConfirmedBy, s.DepositConfirmedAt);

    public static CashSessionDto From(Infrastructure.TenantData.CashSession s) => Projection.Compile()(s);
}

public sealed record OpenCashSessionRequest(Guid AccountId, string? EventLabel = null, string? OriginType = null, DateOnly? OriginOccurredAt = null);
public sealed record UpdateCashSessionRequest(string? EventLabel = null, string? OriginType = null, DateOnly? OriginOccurredAt = null);
public sealed record CloseCashSessionRequest(decimal CountedAmount, List<CashEntryLineDto>? Lines = null, Guid? DestinationAccountId = null);
public sealed record CashEntryLineDto(string EntryType, decimal Amount, string? Method = null, Guid? CostCenterId = null, Guid? ProjectId = null, Guid? FundId = null);
public sealed record DepositCashSessionRequest(Guid BankAccountId);
