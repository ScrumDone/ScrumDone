using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ScrumDone.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddNotificationItems : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // old notifications have only a text and mention nothing that could be opened, new types are added by SeederProdDb
            migrationBuilder.Sql("""DELETE FROM "Notifications"; DELETE FROM "NotificationTypes";""");

            migrationBuilder.DropColumn(
                name: "Message",
                table: "Notifications");

            migrationBuilder.DropColumn(
                name: "ResourceType",
                table: "Notifications");

            migrationBuilder.DropColumn(
                name: "SecondResourceId",
                table: "Notifications");

            migrationBuilder.DropColumn(
                name: "SecondResourceType",
                table: "Notifications");

            migrationBuilder.AddColumn<string>(
                name: "Items",
                table: "Notifications",
                type: "jsonb",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Items",
                table: "Notifications");

            migrationBuilder.AddColumn<string>(
                name: "Message",
                table: "Notifications",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<int>(
                name: "ResourceType",
                table: "Notifications",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<Guid>(
                name: "SecondResourceId",
                table: "Notifications",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "SecondResourceType",
                table: "Notifications",
                type: "integer",
                nullable: true);
        }
    }
}
