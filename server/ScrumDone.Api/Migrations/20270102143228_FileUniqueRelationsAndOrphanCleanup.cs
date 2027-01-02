using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ScrumDone.Api.Migrations
{
    /// <inheritdoc />
    public partial class FileUniqueRelationsAndOrphanCleanup : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Duplicates would make the unique indexes below fail. Down() does not bring the cleaned rows back.
            migrationBuilder.Sql("""
                UPDATE "FileFileLabelMTMTable" SET "IsDeleted" = true, "DeletedAt" = now()
                WHERE "Id" IN (
                    SELECT "Id" FROM (
                        SELECT "Id", row_number() OVER (PARTITION BY "FileId", "FileLabelId" ORDER BY "CreatedAt", "Id") AS copy
                        FROM "FileFileLabelMTMTable" WHERE "IsDeleted" = false) AS numbered
                    WHERE copy > 1);
                """);

            migrationBuilder.Sql("""
                UPDATE "FileAccessMTMTable" SET "IsDeleted" = true, "DeletedAt" = now()
                WHERE "Id" IN (
                    SELECT "Id" FROM (
                        SELECT "Id", row_number() OVER (PARTITION BY "FileId", "UserId" ORDER BY "CreatedAt", "Id") AS copy
                        FROM "FileAccessMTMTable" WHERE "IsDeleted" = false) AS numbered
                    WHERE copy > 1);
                """);

            // Files left behind by projects, assignments and messages deleted before files were removed with them
            migrationBuilder.Sql("""
                UPDATE "Files" AS f SET "IsDeleted" = true, "DeletedAt" = now()
                WHERE f."IsDeleted" = false AND (
                    EXISTS (SELECT 1 FROM "Projects" p WHERE p."Id" = f."ProjectId" AND p."IsDeleted")
                    OR EXISTS (SELECT 1 FROM "Assignments" a JOIN "Projects" p ON p."Id" = a."ProjectId"
                               WHERE a."Id" = f."AssignmentId" AND (a."IsDeleted" OR p."IsDeleted"))
                    OR EXISTS (SELECT 1 FROM "Messages" m JOIN "Assignments" a ON a."Id" = m."AssignmentId"
                               JOIN "Projects" p ON p."Id" = a."ProjectId"
                               WHERE m."Id" = f."MessageId" AND (m."IsDeleted" OR a."IsDeleted" OR p."IsDeleted")));
                """);

            migrationBuilder.DropIndex(
                name: "IX_FileFileLabelMTMTable_FileId",
                table: "FileFileLabelMTMTable");

            migrationBuilder.DropIndex(
                name: "IX_FileAccessMTMTable_FileId",
                table: "FileAccessMTMTable");

            migrationBuilder.CreateIndex(
                name: "IX_FileFileLabelMTMTable_FileId_FileLabelId",
                table: "FileFileLabelMTMTable",
                columns: new[] { "FileId", "FileLabelId" },
                unique: true,
                filter: "\"IsDeleted\" = false");

            migrationBuilder.CreateIndex(
                name: "IX_FileAccessMTMTable_FileId_UserId",
                table: "FileAccessMTMTable",
                columns: new[] { "FileId", "UserId" },
                unique: true,
                filter: "\"IsDeleted\" = false");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_FileFileLabelMTMTable_FileId_FileLabelId",
                table: "FileFileLabelMTMTable");

            migrationBuilder.DropIndex(
                name: "IX_FileAccessMTMTable_FileId_UserId",
                table: "FileAccessMTMTable");

            migrationBuilder.CreateIndex(
                name: "IX_FileFileLabelMTMTable_FileId",
                table: "FileFileLabelMTMTable",
                column: "FileId");

            migrationBuilder.CreateIndex(
                name: "IX_FileAccessMTMTable_FileId",
                table: "FileAccessMTMTable",
                column: "FileId");
        }
    }
}
