using System.Text;
using Microsoft.Extensions.DependencyInjection;
using ScrumDone.Api.Data;
using ScrumDone.Api.Tests.Common;

namespace ScrumDone.Api.Tests.Permissions;

internal sealed record SeededProject(
    Guid ProjectId, Guid SprintId, Guid AssignmentId, Guid LabelId, Guid TodoStatusId, Guid DoneStatusId);

internal static class PermissionSeed
{
    // Scrum project with one current sprint, one assignment in it and one label
    public static async Task<SeededProject> SeedProjectAsync(ScrumDoneApiFactory app, string name, params Guid[] memberIds)
    {
        var seed = new SeededProject(
            Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());

        await app.SeedDatabaseAsync(db =>
        {
            db.AssignmentStatuses.AddRange(
                new AssignmentStatus { Id = seed.TodoStatusId, Name = "To Do", HexColor = "#808080", Order = 0 },
                new AssignmentStatus { Id = seed.DoneStatusId, Name = "Done", HexColor = "#00FF00", Order = 1 });
            db.Projects.Add(new Project
            {
                Id = seed.ProjectId,
                Name = name,
                Description = "",
                HexColor = "#0072B2",
                IsSetToScrum = true,
                TeamMembers = memberIds.Select(id => new ProjectUserMTMRelation { UserId = id }).ToList()
            });
            db.Sprints.Add(new Sprint
            {
                Id = seed.SprintId,
                ProjectId = seed.ProjectId,
                Name = "Sprint 1",
                StartDate = DateTimeOffset.UtcNow.AddDays(-1),
                EndDate = DateTimeOffset.UtcNow.AddDays(13)
            });
            db.AssignmentLabels.Add(new AssignmentLabel
            {
                Id = seed.LabelId, ProjectId = seed.ProjectId, Name = "Label", HexColor = "#FF0000"
            });
            db.Assignments.Add(new Assignment
            {
                Id = seed.AssignmentId,
                Name = $"{name} task",
                ProjectId = seed.ProjectId,
                SprintId = seed.SprintId,
                StatusId = seed.TodoStatusId
            });
            return Task.CompletedTask;
        });

        return seed;
    }

    public static async Task<T> QueryAsync<T>(ScrumDoneApiFactory app, Func<AppDbContext, Task<T>> query)
    {
        using var scope = app.Services.CreateScope();
        return await query(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    public static StringContent Json(string raw) => new(raw, Encoding.UTF8, "application/json");
}
