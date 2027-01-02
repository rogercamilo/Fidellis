using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Fidellis.Infrastructure.Migrations.Tenant
{
    /// <inheritdoc />
    public partial class CashSessionOriginAndDeposit : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "deposit_confirmed_at",
                table: "cash_sessions",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "deposit_confirmed_by",
                table: "cash_sessions",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "deposit_status",
                table: "cash_sessions",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "deposited_at",
                table: "cash_sessions",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "deposited_by",
                table: "cash_sessions",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "origin_occurred_at",
                table: "cash_sessions",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "origin_type",
                table: "cash_sessions",
                type: "text",
                nullable: false,
                defaultValue: "");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "deposit_confirmed_at",
                table: "cash_sessions");

            migrationBuilder.DropColumn(
                name: "deposit_confirmed_by",
                table: "cash_sessions");

            migrationBuilder.DropColumn(
                name: "deposit_status",
                table: "cash_sessions");

            migrationBuilder.DropColumn(
                name: "deposited_at",
                table: "cash_sessions");

            migrationBuilder.DropColumn(
                name: "deposited_by",
                table: "cash_sessions");

            migrationBuilder.DropColumn(
                name: "origin_occurred_at",
                table: "cash_sessions");

            migrationBuilder.DropColumn(
                name: "origin_type",
                table: "cash_sessions");
        }
    }
}
