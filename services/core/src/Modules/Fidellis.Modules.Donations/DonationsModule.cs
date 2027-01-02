using Fidellis.Infrastructure;
using Fidellis.Infrastructure.Audit;
using Fidellis.Infrastructure.Messaging;
using Fidellis.Infrastructure.Organizations;
using Fidellis.Infrastructure.Persistence;
using Fidellis.Infrastructure.Security;
using Fidellis.Infrastructure.TenantData;
using Fidellis.SharedKernel;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Fidellis.Modules.Donations;

/// <summary>
/// Módulo Donations — organizations (unidades Rede→Unidade) + campanhas/doações/doadores.
/// Neste passo expõe o CRUD mínimo de organizations para alimentar os formulários de cobrança.
/// </summary>
public static class DonationsModule
{
    public static IServiceCollection AddDonationsModule(this IServiceCollection services)
    {
        // Puller da integração federada (#80, Opção A): HttpClient tipado para chamar o Formattio.
        services.AddHttpClient<FormattioSyncService>();
        return services;
    }

    public static IEndpointRouteBuilder MapDonationsModule(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/donations").WithTags("Donations");

        // Demonstra o acesso por schema do tenant: conta doações no schema resolvido.
        group.MapGet("/ping", async (
            ITenantContext tenant,
            TenantDbContext db,
            CancellationToken ct) =>
        {
            if (!tenant.HasTenant)
                return Results.BadRequest(new { error = "Nenhum tenant no request (header X-Tenant ou claim)." });

            var count = await db.Entries.CountAsync(ct);
            return Results.Ok(new { module = "Donations", tenant = tenant.TenantId, schema = tenant.SchemaName, donations = count });
        });

        // Unidades (organizations) do tenant — usadas pelos formulários de cobrança/recorrência.
        var orgs = app.MapGroup("/api/organizations").WithTags("Organizations");

        // Todas as unidades do tenant (referência/admin).
        orgs.MapGet("/", async (ITenantContext tenant, TenantDbContext db, CancellationToken ct) =>
        {
            if (!tenant.HasTenant)
                return Results.BadRequest(new { error = "Nenhum tenant no request." });

            var list = await db.Organizations
                .OrderBy(o => o.Name)
                .Select(o => new { id = o.Id, name = o.Name, parentId = o.ParentId })
                .ToListAsync(ct);
            return Results.Ok(list);
        });

        // "Minhas unidades": as organizações do usuário + as filiais (descendentes por parent_id).
        orgs.MapGet("/mine", async (ITenantContext tenant, ICurrentUser user, TenantDbContext db, CancellationToken ct) =>
        {
            if (!tenant.HasTenant)
                return Results.BadRequest(new { error = "Nenhum tenant no request." });
            if (!user.HasUser)
                return Results.BadRequest(new { error = "Nenhum usuário no request (JWT sub ou header X-User)." });

            var all = await db.Organizations
                .Select(o => new { o.Id, o.ParentId, o.Name })
                .ToListAsync(ct);
            var memberIds = await db.OrgMembers
                .Where(m => m.UserId == user.UserId)
                .Select(m => m.OrganizationId)
                .ToListAsync(ct);

            var visible = OrgVisibility.VisibleOrgIds(memberIds, all.Select(o => (o.Id, o.ParentId)).ToList());

            var result = all.Where(o => visible.Contains(o.Id))
                .OrderBy(o => o.Name)
                .Select(o => new { id = o.Id, name = o.Name, parentId = o.ParentId });
            return Results.Ok(result);
        });

        // Cria uma unidade; o criador (se autenticado) entra como membro admin.
        orgs.MapPost("/", async (CreateOrganizationRequest req, ITenantContext tenant, ICurrentUser user, TenantDbContext db, IAuditLog audit, CancellationToken ct) =>
        {
            if (!tenant.HasTenant)
                return Results.BadRequest(new { error = "Nenhum tenant no request." });
            if (string.IsNullOrWhiteSpace(req.Name))
                return Results.BadRequest(new { error = "name é obrigatório." });

            // Sem parentId explícito, a nova unidade (ex.: casa de missão/empreendimento) nasce
            // ANINHADA sob a organização-raiz da comunidade — não como um nó-raiz solto. Assim ela
            // pertence à hierarquia e fica visível pela regra de descendência, além da membership.
            var parentId = req.ParentId;
            if (parentId is null)
            {
                var roots = db.Organizations.Where(o => o.ParentId == null);
                if (user.HasUser)
                {
                    var memberIds = await db.OrgMembers
                        .Where(m => m.UserId == user.UserId)
                        .Select(m => m.OrganizationId)
                        .ToListAsync(ct);
                    parentId = await roots.Where(o => memberIds.Contains(o.Id))
                        .Select(o => (Guid?)o.Id).FirstOrDefaultAsync(ct);
                }
                parentId ??= await roots.OrderBy(o => o.Name).Select(o => (Guid?)o.Id).FirstOrDefaultAsync(ct);
            }

            var org = new Organization { Name = req.Name.Trim(), ParentId = parentId };
            db.Organizations.Add(org);
            if (user.HasUser)
                db.OrgMembers.Add(new OrgMember { UserId = user.UserId!.Value, OrganizationId = org.Id, Role = "admin" });
            await db.SaveChangesAsync(ct);
            await audit.RecordAsync("organization.created", "organization", org.Id.ToString(), org.Name);
            return Results.Created($"/api/organizations/{org.Id}", new { id = org.Id, name = org.Name, parentId = org.ParentId });
        });

        // Vincula um usuário a uma unidade (por padrão, o usuário do request).
        orgs.MapPost("/{id:guid}/members", async (Guid id, AddMemberRequest req, ITenantContext tenant, ICurrentUser user, TenantDbContext db, CancellationToken ct) =>
        {
            if (!tenant.HasTenant)
                return Results.BadRequest(new { error = "Nenhum tenant no request." });

            var userId = req.UserId ?? user.UserId;
            if (userId is null)
                return Results.BadRequest(new { error = "userId é obrigatório (ou envie um JWT/X-User)." });
            if (!await db.Organizations.AnyAsync(o => o.Id == id, ct))
                return Results.NotFound(new { error = "Unidade não encontrada." });

            if (await db.OrgMembers.AnyAsync(m => m.UserId == userId && m.OrganizationId == id, ct))
                return Results.Ok(new { status = "already_member" });

            db.OrgMembers.Add(new OrgMember { UserId = userId.Value, OrganizationId = id, Role = req.Role ?? "member" });
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/organizations/{id}/members", new { organizationId = id, userId, role = req.Role ?? "member" });
        });

        // ---- CRM 360º do doador ----
        var crm = app.MapGroup("/api/crm").WithTags("CRM");

        crm.MapGet("/donors", async (ITenantContext tenant, ICurrentUser user, TenantDbContext db, CancellationToken ct) =>
        {
            if (!tenant.HasTenant) return Results.BadRequest(new { error = "Nenhum tenant no request." });
            var visible = await VisibleOrgsAsync(user, db, ct);

            var rows = await db.Entries
                .Where(d => d.DonorId != null && visible.Contains(d.OrganizationId))
                .Select(d => new { DonorId = d.DonorId!.Value, d.Status, d.Amount, d.PaidAt })
                .ToListAsync(ct);

            var byDonor = rows.GroupBy(r => r.DonorId).ToDictionary(g => g.Key, g => g.ToList());
            var ids = byDonor.Keys.ToList();
            var donors = await db.Donors.Where(d => ids.Contains(d.Id)).ToListAsync(ct);
            var activeRec = (await db.RecurringDonations
                .Where(r => r.Status == "active" && ids.Contains(r.DonorId))
                .Select(r => r.DonorId).ToListAsync(ct)).ToHashSet();

            var window = DateTimeOffset.UtcNow.AddDays(-90);
            var list = donors.Select(donor =>
            {
                var ds = byDonor[donor.Id];
                var paid = ds.Where(x => x.Status == "paid").ToList();
                DateTimeOffset? last = paid.Count > 0 ? paid.Max(x => x.PaidAt) : null;
                var situacao = activeRec.Contains(donor.Id) ? "recorrente"
                    : paid.Count == 0 ? "novo"
                    : last is { } l && l >= window ? "ativo"
                    : "inativo";
                return new
                {
                    id = donor.Id, name = donor.Name, email = donor.Email, document = donor.Document, phone = donor.Phone,
                    isMember = donor.IsMember,
                    totalPaid = paid.Sum(x => x.Amount), donations = paid.Count, lastPaidAt = last, situacao,
                };
            }).OrderByDescending(x => x.totalPaid).ToList();

            return Results.Ok(list);
        });

        crm.MapGet("/donors/{id:guid}", async (Guid id, ITenantContext tenant, ICurrentUser user, TenantDbContext db, CancellationToken ct) =>
        {
            if (!tenant.HasTenant) return Results.BadRequest(new { error = "Nenhum tenant no request." });
            var visible = await VisibleOrgsAsync(user, db, ct);

            var donor = await db.Donors.FirstOrDefaultAsync(d => d.Id == id, ct);
            if (donor is null) return Results.NotFound();

            var donations = await db.Entries
                .Where(d => d.DonorId == id && visible.Contains(d.OrganizationId))
                .OrderByDescending(d => d.CreatedAt)
                .Select(d => new { d.Id, d.Amount, d.Status, d.Method, d.CreatedAt, d.PaidAt })
                .ToListAsync(ct);
            var recurring = await db.RecurringDonations
                .Where(r => r.DonorId == id)
                .Select(r => new { r.Id, r.Amount, r.DayOfMonth, r.Status, r.NextChargeAt })
                .ToListAsync(ct);
            var messages = await db.Messages
                .Where(m => m.DonorId == id)
                .OrderByDescending(m => m.CreatedAt)
                .Select(m => new { m.Id, m.Channel, m.EventType, m.Status, m.Subject, m.CreatedAt, m.SentAt })
                .ToListAsync(ct);

            return Results.Ok(new
            {
                donor = new { donor.Id, donor.Name, donor.Email, donor.Document, donor.Phone, donor.IsMember, donor.ContactOptOut, donor.AnonymizedAt },
                donations,
                recurring,
                messages,
            });
        });

        // LGPD: exportar dados do doador (JSON).
        crm.MapGet("/donors/{id:guid}/export", async (Guid id, ITenantContext tenant, TenantDbContext db, IAuditLog audit, CancellationToken ct) =>
        {
            if (!tenant.HasTenant) return Results.BadRequest(new { error = "Nenhum tenant no request." });
            var donor = await db.Donors.FirstOrDefaultAsync(d => d.Id == id, ct);
            if (donor is null) return Results.NotFound();

            var donations = await db.Entries.Where(d => d.DonorId == id)
                .Select(d => new { d.Id, d.Amount, d.Status, d.Method, d.CreatedAt, d.PaidAt }).ToListAsync(ct);
            var recurring = await db.RecurringDonations.Where(r => r.DonorId == id)
                .Select(r => new { r.Id, r.Amount, r.DayOfMonth, r.Status }).ToListAsync(ct);
            var messages = await db.Messages.Where(m => m.DonorId == id)
                .Select(m => new { m.Channel, m.EventType, m.Status, m.CreatedAt }).ToListAsync(ct);

            await audit.RecordAsync("lgpd.export", "donor", id.ToString());
            return Results.Ok(new
            {
                donor = new { donor.Id, donor.Name, donor.Email, donor.Document, donor.Phone },
                donations, recurring, messages,
            });
        });

        // LGPD: anonimização (erasure de PII; mantém registros financeiros).
        crm.MapPost("/donors/{id:guid}/anonymize", async (Guid id, ITenantContext tenant, TenantDbContext db, IAuditLog audit, CancellationToken ct) =>
        {
            if (!tenant.HasTenant) return Results.BadRequest(new { error = "Nenhum tenant no request." });
            var donor = await db.Donors.FirstOrDefaultAsync(d => d.Id == id, ct);
            if (donor is null) return Results.NotFound();

            donor.Name = "Doador anonimizado";
            donor.Email = null;
            donor.Document = null;
            donor.Phone = null;
            donor.AnonymizedAt = DateTimeOffset.UtcNow;
            foreach (var d in await db.Entries.Where(x => x.DonorId == id).ToListAsync(ct))
                d.DonorName = "Anonimizado";

            await db.SaveChangesAsync(ct);
            await audit.RecordAsync("lgpd.anonymize", "donor", id.ToString());
            return Results.Ok(new { anonymized = true });
        });

        // LGPD: opt-out de comunicação (a régua passa a pular este doador).
        crm.MapPost("/donors/{id:guid}/opt-out", async (Guid id, ITenantContext tenant, TenantDbContext db, IAuditLog audit, CancellationToken ct) =>
        {
            if (!tenant.HasTenant) return Results.BadRequest(new { error = "Nenhum tenant no request." });
            var donor = await db.Donors.FirstOrDefaultAsync(d => d.Id == id, ct);
            if (donor is null) return Results.NotFound();

            donor.ContactOptOut = true;
            await db.SaveChangesAsync(ct);
            await audit.RecordAsync("lgpd.opt_out", "donor", id.ToString());
            return Results.Ok(new { optOut = true });
        });

        // Marca/desmarca o doador como MEMBRO da comunidade (#75) — habilita dízimo/oferta self-service.
        crm.MapPost("/donors/{id:guid}/member", async (
            Guid id, SetMemberRequest req, ITenantContext tenant, TenantDbContext db, IAuditLog audit, CancellationToken ct) =>
        {
            if (!tenant.HasTenant) return Results.BadRequest(new { error = "Nenhum tenant no request." });
            var donor = await db.Donors.FirstOrDefaultAsync(d => d.Id == id, ct);
            if (donor is null) return Results.NotFound();
            donor.IsMember = req.IsMember;
            await db.SaveChangesAsync(ct);
            await audit.RecordAsync(req.IsMember ? "donor.marked_member" : "donor.unmarked_member", "donor", id.ToString());
            return Results.Ok(new { id, isMember = donor.IsMember });
        });

        // Importação de identidade federada (#80 / ADR-0013): upsert idempotente por (source, externalId).
        // A origem federada IMPLICA membro (dec.8) → marca IsMember. Minimização: só id+origem+nome+email;
        // nada de formação/vocação. O vínculo é o externalId (o e-mail NÃO é chave — não é único na origem).
        crm.MapPost("/donors/federated", async (
            ImportFederatedRequest req, ITenantContext tenant, TenantDbContext db, IAuditLog audit, CancellationToken ct) =>
        {
            if (!tenant.HasTenant) return Results.BadRequest(new { error = "Nenhum tenant no request." });
            if (req.Members is null || req.Members.Count == 0)
                return Results.BadRequest(new { error = "members é obrigatório (lista não vazia)." });
            var source = string.IsNullOrWhiteSpace(req.Source) ? "formattio" : req.Source.Trim().ToLowerInvariant();

            var (created, updated) = await FederatedImport.ApplyAsync(db, source, req.Members, ct);
            await audit.RecordAsync("donor.federated_import", "donor", $"{source}:{created}c/{updated}u");
            return Results.Ok(new { source, created, updated });
        });

        // Sincronização puxada (#80, Opção A): o Fidellis chama o Formattio e faz o upsert dos membros
        // ativos. Config por env (FORMATTIO_BASE_URL/FORMATTIO_PULL_SECRET); organizacaoId (Formattio) no corpo.
        crm.MapPost("/donors/federated/sync", async (
            SyncFederatedRequest req, FormattioSyncService sync, ITenantContext tenant, IAuditLog audit, CancellationToken ct) =>
        {
            if (!tenant.HasTenant) return Results.BadRequest(new { error = "Nenhum tenant no request." });
            if (!await sync.HasConfigAsync(ct))
                return Results.Json(new { error = "Integração Formattio não configurada (conecte via código de pareamento)." }, statusCode: StatusCodes.Status501NotImplemented);
            try
            {
                // organizacaoId é opcional: quando há conexão estabelecida (P1b), vem dela.
                var r = await sync.SyncAsync(req.OrganizacaoId, ct);
                await audit.RecordAsync("donor.federated_sync", "donor", $"{req.OrganizacaoId}:{r.Created}c/{r.Updated}u");
                return Results.Ok(new { created = r.Created, updated = r.Updated, total = r.Total, skippedInactive = r.SkippedInactive });
            }
            catch (Exception ex)
            {
                return Results.Json(new { error = $"Falha ao sincronizar com o Formattio: {ex.Message}" }, statusCode: StatusCodes.Status502BadGateway);
            }
        });

        // ---- Público (portal do doador; tenant pelo path) ----
        var pub = app.MapGroup("/api/public/{tenant}").WithTags("Public");

        pub.MapGet("/organizations", async (string tenant, CatalogDbContext catalog, ITenantContext tc, TenantDbContext db, CancellationToken ct) =>
        {
            if (!await PublicTenant.TryResolveAsync(catalog, tc, tenant, ct)) return Results.NotFound();
            var list = await db.Organizations.OrderBy(o => o.Name)
                .Select(o => new { id = o.Id, name = o.Name, parentId = o.ParentId }).ToListAsync(ct);
            return Results.Ok(list);
        });

        pub.MapPost("/magic-link", async (
            string tenant, MagicLinkRequest req, CatalogDbContext catalog, ITenantContext tc,
            TenantDbContext db, MessageOutbox outbox, InfrastructureOptions opt, CancellationToken ct) =>
        {
            if (!await PublicTenant.TryResolveAsync(catalog, tc, tenant, ct)) return Results.NotFound();
            var email = (req.Email ?? "").Trim().ToLowerInvariant();
            var donor = await db.Donors.FirstOrDefaultAsync(d => d.Email == email, ct);
            if (donor is not null)
            {
                var slug = tenant.Trim().ToLowerInvariant();
                var token = DonorMagicToken.Sign(donor.Id, slug, DateTimeOffset.UtcNow.AddDays(30), opt.AppSecret);
                var link = $"{opt.AppBaseUrl}/portal/{slug}?token={token}";
                await outbox.EnqueueAsync(new EnqueueRequest(
                    "magic_link", email, "Seu acesso aos recibos — Fidellis",
                    $"Olá!\n\nAcesse seus recibos e histórico de doações neste link:\n{link}\n\nO link expira em 30 dias.",
                    DonorId: donor.Id), ct);
            }
            return Results.Ok(new { sent = true }); // não vaza existência do e-mail
        });

        pub.MapGet("/me", async (
            string tenant, string token, CatalogDbContext catalog, ITenantContext tc,
            TenantDbContext db, InfrastructureOptions opt, CancellationToken ct) =>
        {
            if (!await PublicTenant.TryResolveAsync(catalog, tc, tenant, ct)) return Results.NotFound();
            var valid = DonorMagicToken.Validate(token ?? "", opt.AppSecret, DateTimeOffset.UtcNow);
            if (valid is null || valid.Value.Tenant != tenant.Trim().ToLowerInvariant())
                return Results.Unauthorized();

            var donorId = valid.Value.DonorId;
            var donor = await db.Donors.Where(d => d.Id == donorId).Select(d => new { d.Name, d.Email, d.IsMember }).FirstOrDefaultAsync(ct);
            if (donor is null) return Results.NotFound();

            var donations = await db.Entries.Where(d => d.DonorId == donorId)
                .OrderByDescending(d => d.CreatedAt)
                .Select(d => new { d.Id, d.Amount, d.Status, d.Method, d.CreatedAt, d.PaidAt })
                .ToListAsync(ct);
            var donationIds = donations.Select(x => x.Id).ToList();
            var receipts = await db.Receipts.Where(r => donationIds.Contains(r.DonationId))
                .OrderByDescending(r => r.IssuedAt)
                .Select(r => new { r.Id, r.Number, r.Amount, r.IssuedAt })
                .ToListAsync(ct);

            return Results.Ok(new { donor, donations, receipts });
        });

        return app;
    }

    private static async Task<HashSet<Guid>> VisibleOrgsAsync(ICurrentUser user, TenantDbContext db, CancellationToken ct)
    {
        if (!user.HasUser) return [];
        var memberIds = await db.OrgMembers.Where(m => m.UserId == user.UserId).Select(m => m.OrganizationId).ToListAsync(ct);
        var all = await db.Organizations.Select(o => new { o.Id, o.ParentId }).ToListAsync(ct);
        return OrgVisibility.VisibleOrgIds(memberIds, all.Select(o => (o.Id, o.ParentId)).ToList());
    }
}

public sealed record CreateOrganizationRequest(string Name, Guid? ParentId = null);

public sealed record AddMemberRequest(Guid? UserId = null, string? Role = null);

public sealed record MagicLinkRequest(string Email);

public sealed record SetMemberRequest(bool IsMember);

// Importação de identidade federada (#80): lote de membros vindos da origem (ex.: export/organizacao do Formattio).
public sealed record ImportFederatedRequest(List<FederatedMember> Members, string? Source = null);
public sealed record FederatedMember(string ExternalId, string Name, string? Email = null);
public sealed record SyncFederatedRequest(string? OrganizacaoId = null);

/// <summary>
/// Upsert de identidade federada (#80 / ADR-0013): idempotente por <c>(source, externalId)</c>. A origem
/// federada implica membro (marca <see cref="Donor.IsMember"/>). Minimização: só id+origem+nome+e-mail; o
/// vínculo é o <c>externalId</c> (não o e-mail, que não é único na origem).
/// </summary>
public static class FederatedImport
{
    public static async Task<(int Created, int Updated)> ApplyAsync(
        TenantDbContext db, string source, IReadOnlyList<FederatedMember> members, CancellationToken ct = default)
    {
        int created = 0, updated = 0;
        foreach (var m in members)
        {
            if (string.IsNullOrWhiteSpace(m.ExternalId) || string.IsNullOrWhiteSpace(m.Name)) continue;
            var extId = m.ExternalId.Trim();
            var donor = await db.Donors.FirstOrDefaultAsync(d => d.Source == source && d.ExternalId == extId, ct);
            if (donor is null)
            {
                db.Donors.Add(new Donor
                {
                    Name = m.Name.Trim(), Email = m.Email, ExternalId = extId, Source = source, IsMember = true,
                });
                created++;
            }
            else
            {
                donor.Name = m.Name.Trim();
                if (!string.IsNullOrWhiteSpace(m.Email)) donor.Email = m.Email;
                donor.IsMember = true; // origem federada implica membro
                updated++;
            }
        }
        await db.SaveChangesAsync(ct);
        return (created, updated);
    }
}
