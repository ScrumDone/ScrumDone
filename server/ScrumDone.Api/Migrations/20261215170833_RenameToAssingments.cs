using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ScrumDone.Api.Migrations
{
    /// <inheritdoc />
    public partial class RenameToAssingments : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Assignment_AssignmentPriorities_PriorityId",
                table: "Assignment");

            migrationBuilder.DropForeignKey(
                name: "FK_Assignment_AssignmentStatuses_StatusId",
                table: "Assignment");

            migrationBuilder.DropForeignKey(
                name: "FK_Assignment_Assignment_ParentAssignmentId",
                table: "Assignment");

            migrationBuilder.DropForeignKey(
                name: "FK_Assignment_Projects_ProjectId",
                table: "Assignment");

            migrationBuilder.DropForeignKey(
                name: "FK_Assignment_Sprints_SprintId",
                table: "Assignment");

            migrationBuilder.DropForeignKey(
                name: "FK_AssignmentAssignmentLabelMTMTable_Assignment_AssignmentId",
                table: "AssignmentAssignmentLabelMTMTable");

            migrationBuilder.DropForeignKey(
                name: "FK_AssignmentUserMTMTable_Assignment_AssignmentId",
                table: "AssignmentUserMTMTable");

            migrationBuilder.DropForeignKey(
                name: "FK_Files_Assignment_AssignmentId",
                table: "Files");

            migrationBuilder.DropForeignKey(
                name: "FK_Messages_Assignment_AssignmentId",
                table: "Messages");

            migrationBuilder.DropPrimaryKey(
                name: "PK_Assignment",
                table: "Assignment");

            migrationBuilder.RenameTable(
                name: "Assignment",
                newName: "Assignments");

            migrationBuilder.RenameIndex(
                name: "IX_Assignment_StatusId",
                table: "Assignments",
                newName: "IX_Assignments_StatusId");

            migrationBuilder.RenameIndex(
                name: "IX_Assignment_SprintId",
                table: "Assignments",
                newName: "IX_Assignments_SprintId");

            migrationBuilder.RenameIndex(
                name: "IX_Assignment_ProjectId",
                table: "Assignments",
                newName: "IX_Assignments_ProjectId");

            migrationBuilder.RenameIndex(
                name: "IX_Assignment_PriorityId",
                table: "Assignments",
                newName: "IX_Assignments_PriorityId");

            migrationBuilder.RenameIndex(
                name: "IX_Assignment_ParentAssignmentId",
                table: "Assignments",
                newName: "IX_Assignments_ParentAssignmentId");

            migrationBuilder.RenameIndex(
                name: "IX_Assignment_DueDate",
                table: "Assignments",
                newName: "IX_Assignments_DueDate");

            migrationBuilder.AddPrimaryKey(
                name: "PK_Assignments",
                table: "Assignments",
                column: "Id");

            migrationBuilder.AddForeignKey(
                name: "FK_AssignmentAssignmentLabelMTMTable_Assignments_AssignmentId",
                table: "AssignmentAssignmentLabelMTMTable",
                column: "AssignmentId",
                principalTable: "Assignments",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_Assignments_AssignmentPriorities_PriorityId",
                table: "Assignments",
                column: "PriorityId",
                principalTable: "AssignmentPriorities",
                principalColumn: "Id");

            migrationBuilder.AddForeignKey(
                name: "FK_Assignments_AssignmentStatuses_StatusId",
                table: "Assignments",
                column: "StatusId",
                principalTable: "AssignmentStatuses",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_Assignments_Assignments_ParentAssignmentId",
                table: "Assignments",
                column: "ParentAssignmentId",
                principalTable: "Assignments",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Assignments_Projects_ProjectId",
                table: "Assignments",
                column: "ProjectId",
                principalTable: "Projects",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_Assignments_Sprints_SprintId",
                table: "Assignments",
                column: "SprintId",
                principalTable: "Sprints",
                principalColumn: "Id");

            migrationBuilder.AddForeignKey(
                name: "FK_AssignmentUserMTMTable_Assignments_AssignmentId",
                table: "AssignmentUserMTMTable",
                column: "AssignmentId",
                principalTable: "Assignments",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_Files_Assignments_AssignmentId",
                table: "Files",
                column: "AssignmentId",
                principalTable: "Assignments",
                principalColumn: "Id");

            migrationBuilder.AddForeignKey(
                name: "FK_Messages_Assignments_AssignmentId",
                table: "Messages",
                column: "AssignmentId",
                principalTable: "Assignments",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_AssignmentAssignmentLabelMTMTable_Assignments_AssignmentId",
                table: "AssignmentAssignmentLabelMTMTable");

            migrationBuilder.DropForeignKey(
                name: "FK_Assignments_AssignmentPriorities_PriorityId",
                table: "Assignments");

            migrationBuilder.DropForeignKey(
                name: "FK_Assignments_AssignmentStatuses_StatusId",
                table: "Assignments");

            migrationBuilder.DropForeignKey(
                name: "FK_Assignments_Assignments_ParentAssignmentId",
                table: "Assignments");

            migrationBuilder.DropForeignKey(
                name: "FK_Assignments_Projects_ProjectId",
                table: "Assignments");

            migrationBuilder.DropForeignKey(
                name: "FK_Assignments_Sprints_SprintId",
                table: "Assignments");

            migrationBuilder.DropForeignKey(
                name: "FK_AssignmentUserMTMTable_Assignments_AssignmentId",
                table: "AssignmentUserMTMTable");

            migrationBuilder.DropForeignKey(
                name: "FK_Files_Assignments_AssignmentId",
                table: "Files");

            migrationBuilder.DropForeignKey(
                name: "FK_Messages_Assignments_AssignmentId",
                table: "Messages");

            migrationBuilder.DropPrimaryKey(
                name: "PK_Assignments",
                table: "Assignments");

            migrationBuilder.RenameTable(
                name: "Assignments",
                newName: "Assignment");

            migrationBuilder.RenameIndex(
                name: "IX_Assignments_StatusId",
                table: "Assignment",
                newName: "IX_Assignment_StatusId");

            migrationBuilder.RenameIndex(
                name: "IX_Assignments_SprintId",
                table: "Assignment",
                newName: "IX_Assignment_SprintId");

            migrationBuilder.RenameIndex(
                name: "IX_Assignments_ProjectId",
                table: "Assignment",
                newName: "IX_Assignment_ProjectId");

            migrationBuilder.RenameIndex(
                name: "IX_Assignments_PriorityId",
                table: "Assignment",
                newName: "IX_Assignment_PriorityId");

            migrationBuilder.RenameIndex(
                name: "IX_Assignments_ParentAssignmentId",
                table: "Assignment",
                newName: "IX_Assignment_ParentAssignmentId");

            migrationBuilder.RenameIndex(
                name: "IX_Assignments_DueDate",
                table: "Assignment",
                newName: "IX_Assignment_DueDate");

            migrationBuilder.AddPrimaryKey(
                name: "PK_Assignment",
                table: "Assignment",
                column: "Id");

            migrationBuilder.AddForeignKey(
                name: "FK_Assignment_AssignmentPriorities_PriorityId",
                table: "Assignment",
                column: "PriorityId",
                principalTable: "AssignmentPriorities",
                principalColumn: "Id");

            migrationBuilder.AddForeignKey(
                name: "FK_Assignment_AssignmentStatuses_StatusId",
                table: "Assignment",
                column: "StatusId",
                principalTable: "AssignmentStatuses",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_Assignment_Assignment_ParentAssignmentId",
                table: "Assignment",
                column: "ParentAssignmentId",
                principalTable: "Assignment",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Assignment_Projects_ProjectId",
                table: "Assignment",
                column: "ProjectId",
                principalTable: "Projects",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_Assignment_Sprints_SprintId",
                table: "Assignment",
                column: "SprintId",
                principalTable: "Sprints",
                principalColumn: "Id");

            migrationBuilder.AddForeignKey(
                name: "FK_AssignmentAssignmentLabelMTMTable_Assignment_AssignmentId",
                table: "AssignmentAssignmentLabelMTMTable",
                column: "AssignmentId",
                principalTable: "Assignment",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_AssignmentUserMTMTable_Assignment_AssignmentId",
                table: "AssignmentUserMTMTable",
                column: "AssignmentId",
                principalTable: "Assignment",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_Files_Assignment_AssignmentId",
                table: "Files",
                column: "AssignmentId",
                principalTable: "Assignment",
                principalColumn: "Id");

            migrationBuilder.AddForeignKey(
                name: "FK_Messages_Assignment_AssignmentId",
                table: "Messages",
                column: "AssignmentId",
                principalTable: "Assignment",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }
    }
}
