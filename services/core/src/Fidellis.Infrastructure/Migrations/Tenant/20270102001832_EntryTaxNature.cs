using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Fidellis.Infrastructure.Migrations.Tenant
{
    /// <inheritdoc />
    public partial class EntryTaxNature : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "default_tax_nature",
                table: "finance_categories",
                type: "text",
                nullable: true);

            // Backfill conservador (RN-01): toda entrada existente é contribuição → imune.
            migrationBuilder.AddColumn<string>(
                name: "tax_nature",
                table: "donations",
                type: "text",
                nullable: false,
                defaultValue: "immune");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "default_tax_nature",
                table: "finance_categories");

            migrationBuilder.DropColumn(
                name: "tax_nature",
                table: "donations");
        }
    }
}
