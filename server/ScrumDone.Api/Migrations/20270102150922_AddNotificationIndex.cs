using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ScrumDone.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddNotificationIndex : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Notifications_NotifiedId",
                table: "Notifications");

            migrationBuilder.CreateIndex(
                name: "IX_Notifications_NotifiedId_IsRead",
                table: "Notifications",
                columns: new[] { "NotifiedId", "IsRead" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Notifications_NotifiedId_IsRead",
                table: "Notifications");

            migrationBuilder.CreateIndex(
                name: "IX_Notifications_NotifiedId",
                table: "Notifications",
                column: "NotifiedId");
        }
    }
}
