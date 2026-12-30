using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ScrumDone.Api.Migrations
{
    /// <inheritdoc />
    public partial class ModifyReports : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Raports_AspNetUsers_AuthorId",
                table: "Raports");

            migrationBuilder.RenameColumn(
                name: "UpdatedAt",
                table: "Raports",
                newName: "ExpiresAt");

            migrationBuilder.AddColumn<string>(
                name: "DataJson",
                table: "Raports",
                type: "jsonb",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<bool>(
                name: "IsSaved",
                table: "Raports",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "ParametersJson",
                table: "Raports",
                type: "jsonb",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "SavedAt",
                table: "Raports",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Type",
                table: "Raports",
                type: "character varying(50)",
                maxLength: 50,
                nullable: false,
                defaultValue: "");

            migrationBuilder.CreateIndex(
                name: "IX_Raports_IsSaved_ExpiresAt",
                table: "Raports",
                columns: new[] { "IsSaved", "ExpiresAt" });

            migrationBuilder.AddForeignKey(
                name: "FK_Raports_AspNetUsers_AuthorId",
                table: "Raports",
                column: "AuthorId",
                principalTable: "AspNetUsers",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Raports_AspNetUsers_AuthorId",
                table: "Raports");

            migrationBuilder.DropIndex(
                name: "IX_Raports_IsSaved_ExpiresAt",
                table: "Raports");

            migrationBuilder.DropColumn(
                name: "DataJson",
                table: "Raports");

            migrationBuilder.DropColumn(
                name: "IsSaved",
                table: "Raports");

            migrationBuilder.DropColumn(
                name: "ParametersJson",
                table: "Raports");

            migrationBuilder.DropColumn(
                name: "SavedAt",
                table: "Raports");

            migrationBuilder.DropColumn(
                name: "Type",
                table: "Raports");

            migrationBuilder.RenameColumn(
                name: "ExpiresAt",
                table: "Raports",
                newName: "UpdatedAt");

            migrationBuilder.AddForeignKey(
                name: "FK_Raports_AspNetUsers_AuthorId",
                table: "Raports",
                column: "AuthorId",
                principalTable: "AspNetUsers",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }
    }
}
