using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Assignments;
using ScrumDone.Api.Services;
using ScrumDone.Api.Tests.Common;
using ScrumDone.Api.Tests.Permissions;
using Xunit;

namespace ScrumDone.Api.Tests.Assignments;

// Runs on a real Postgres (Docker has to be running): the task family is loaded with raw SQL
public class AssignmentsSubtasksTests(PostgresFixture postgres) : IClassFixture<PostgresFixture>
{
    // ─────────────────────────────────────────────────────────
    // Helpers
    // ─────────────────────────────────────────────────────────

    // Schema, users (they must exist before they can be project members) and one project.
    // The seeded assignment is used as the root of the family.
    private async Task<(ScrumDoneApiFactory App, SeededProject Project)> CreateAppAsync()
    {
        var app = new ScrumDoneApiFactory(postgres.ConnectionString);
        await app.SeedDatabaseAsync(_ => Task.CompletedTask);

        var memberId = await TestAuth.SeedUserWithPasswordAsync(app, "member", "Member", AppRoles.Standard);
        await TestAuth.SeedUserWithPasswordAsync(app, "outsider", "Outsider", AppRoles.Standard);
        await TestAuth.SeedUserWithPasswordAsync(app, "manager", "Manager", AppRoles.Manager);

        return (app, await PermissionSeed.SeedProjectAsync(app, "Project", memberId));
    }

    private static async Task<Guid> AddTaskAsync(
        ScrumDoneApiFactory app, SeededProject project, string name, Guid? parentId = null, Guid? statusId = null)
    {
        var id = Guid.NewGuid();
        await app.SeedDatabaseAsync(db =>
        {
            db.Assignments.Add(new Assignment
            {
                Id = id,
                Name = name,
                ProjectId = project.ProjectId,
                StatusId = statusId ?? project.TodoStatusId,
                ParentAssignmentId = parentId
            });
            return Task.CompletedTask;
        });
        return id;
    }

    private static Task AddSubtasksAsync(ScrumDoneApiFactory app, SeededProject project, Guid parentId, int count) =>
        app.SeedDatabaseAsync(db =>
        {
            db.Assignments.AddRange(Enumerable.Range(0, count).Select(i => new Assignment
            {
                Name = $"Subtask {i}",
                ProjectId = project.ProjectId,
                StatusId = project.TodoStatusId,
                ParentAssignmentId = parentId
            }));
            return Task.CompletedTask;
        });

    private static Task<Assignment> LoadTaskAsync(ScrumDoneApiFactory app, Guid id) =>
        PermissionSeed.QueryAsync(app, db => db.Assignments.SingleAsync(a => a.Id == id));

    private static Task<HttpResponseMessage> SetParentAsync(HttpClient client, Guid id, Guid? parentId) =>
        client.PatchAsJsonAsync($"/api/assignments/{id}", new { parentAssignmentId = parentId });

    private static Task<HttpResponseMessage> SetStatusAsync(HttpClient client, Guid id, Guid statusId) =>
        client.PatchAsJsonAsync($"/api/assignments/{id}", new { statusId });

    private static Task<HttpResponseMessage> CreateSubtaskAsync(HttpClient client, SeededProject project, Guid parentId) =>
        client.PostAsJsonAsync("/api/assignments",
            new AssignmentCreateDto { Name = "New", ProjectId = project.ProjectId, ParentAssignmentId = parentId });

    // ─────────────────────────────────────────────────────────
    // GET /api/assignments/{id}/family
    // ─────────────────────────────────────────────────────────

    [Theory]
    [InlineData("member", HttpStatusCode.OK)]
    [InlineData("outsider", HttpStatusCode.Forbidden)]
    [InlineData("manager", HttpStatusCode.OK)] // managers see every project, as in GET /assignments/{id}
    public async Task GetFamily_StandardUserNeedsProjectMembership(string userName, HttpStatusCode expected)
    {
        var (app, project) = await CreateAppAsync();
        using var _ = app;
        using var client = await TestAuth.CreateLoggedInClientAsync(app, userName);

        var response = await client.GetAsync($"/api/assignments/{project.AssignmentId}/family");

        Assert.Equal(expected, response.StatusCode);
    }

    [Fact]
    public async Task GetFamily_FromAnyMember_ReturnsWholeTreeDepthFirst()
    {
        var (app, project) = await CreateAppAsync();
        using var _ = app;
        var b = await AddTaskAsync(app, project, "B", project.AssignmentId);
        var a = await AddTaskAsync(app, project, "A", project.AssignmentId);
        var grandchild = await AddTaskAsync(app, project, "C", a);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "member");

        var family = await client.GetFromJsonAsync<AssignmentFamilyDto>($"/api/assignments/{grandchild}/family");

        Assert.Equal(project.AssignmentId, family!.RootId);
        Assert.Equal(new[] { project.AssignmentId, a, grandchild, b }, family.Nodes.Select(n => n.Id));
        Assert.Equal(new[] { 0, 1, 2, 1 }, family.Nodes.Select(n => n.Depth));
    }

    // ─────────────────────────────────────────────────────────
    // Family size limit
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task CreateSubtask_UpToTheLimit_ThenReturnsConflict()
    {
        var (app, project) = await CreateAppAsync();
        using var _ = app;
        await AddSubtasksAsync(app, project, project.AssignmentId, AssignmentsService.MaxFamilySize - 2);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "manager");

        var last = await CreateSubtaskAsync(client, project, project.AssignmentId);
        var tooMany = await CreateSubtaskAsync(client, project, project.AssignmentId);

        Assert.Equal(HttpStatusCode.Created, last.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, tooMany.StatusCode);
    }

    [Fact]
    public async Task SetParent_SubtreeExceedingTheLimit_ReturnsConflict()
    {
        var (app, project) = await CreateAppAsync();
        using var _ = app;
        await AddSubtasksAsync(app, project, project.AssignmentId, AssignmentsService.MaxFamilySize - 2);
        var other = await AddTaskAsync(app, project, "Other");
        await AddTaskAsync(app, project, "Other child", other);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "manager");

        var response = await SetParentAsync(client, other, project.AssignmentId);

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Null((await LoadTaskAsync(app, other)).ParentAssignmentId);
    }

    // ─────────────────────────────────────────────────────────
    // Cycles
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task SetParent_ToItselfOrOwnSubtask_ReturnsBadRequest()
    {
        var (app, project) = await CreateAppAsync();
        using var _ = app;
        var child = await AddTaskAsync(app, project, "Child", project.AssignmentId);
        var grandchild = await AddTaskAsync(app, project, "Grandchild", child);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "manager");

        var self = await SetParentAsync(client, project.AssignmentId, project.AssignmentId);
        var descendant = await SetParentAsync(client, project.AssignmentId, grandchild);

        Assert.Equal(HttpStatusCode.BadRequest, self.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, descendant.StatusCode);
    }

    [Fact]
    public async Task SetParent_TwoOppositeRequestsAtOnce_OnlyOneSucceeds()
    {
        var (app, project) = await CreateAppAsync();
        using var _ = app;
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "manager");

        // a race does not show up every time, so try a few pairs
        for (var i = 0; i < 10; i++)
        {
            var a = await AddTaskAsync(app, project, $"A{i}");
            var b = await AddTaskAsync(app, project, $"B{i}");

            var responses = await Task.WhenAll(SetParentAsync(client, a, b), SetParentAsync(client, b, a));

            Assert.Equal(
                new[] { HttpStatusCode.OK, HttpStatusCode.BadRequest },
                responses.Select(r => r.StatusCode).Order());
        }
    }

    // ─────────────────────────────────────────────────────────
    // Status rule: a parent may not be further along than its subtask
    // ─────────────────────────────────────────────────────────

    [Theory]
    [InlineData("manager")]
    [InlineData("member")] // the standard user has a separate update path
    public async Task SetStatus_KeepsParentNotAheadOfSubtask(string userName)
    {
        var (app, project) = await CreateAppAsync();
        using var _ = app;
        var parent = project.AssignmentId;
        var child = await AddTaskAsync(app, project, "Child", parent);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, userName);

        var parentFirst = await SetStatusAsync(client, parent, project.DoneStatusId);
        var childDone = await SetStatusAsync(client, child, project.DoneStatusId);
        var parentDone = await SetStatusAsync(client, parent, project.DoneStatusId);
        var childBack = await SetStatusAsync(client, child, project.TodoStatusId);

        Assert.Equal(HttpStatusCode.Conflict, parentFirst.StatusCode);
        Assert.Equal(HttpStatusCode.OK, childDone.StatusCode);
        Assert.Equal(HttpStatusCode.OK, parentDone.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, childBack.StatusCode);
        Assert.NotNull((await LoadTaskAsync(app, parent)).CompletedAt);
        Assert.Equal(project.DoneStatusId, (await LoadTaskAsync(app, child)).StatusId);
    }

    [Fact]
    public async Task SetStatus_BlockedSubtask_IsExemptFromTheRule()
    {
        var (app, project) = await CreateAppAsync();
        using var _ = app;
        var blockedId = Guid.NewGuid();
        await app.SeedDatabaseAsync(db =>
        {
            db.AssignmentStatuses.Add(new AssignmentStatus
            {
                Id = blockedId, Name = "Blocked", HexColor = "#000000", Order = 2
            });
            return Task.CompletedTask;
        });
        await AddTaskAsync(app, project, "Child", project.AssignmentId, blockedId);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "manager");

        var response = await SetStatusAsync(client, project.AssignmentId, project.DoneStatusId);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task CreateOrMoveSubtask_BehindADoneParent_ReturnsConflict()
    {
        var (app, project) = await CreateAppAsync();
        using var _ = app;
        var done = await AddTaskAsync(app, project, "Done parent", statusId: project.DoneStatusId);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "manager");

        var created = await CreateSubtaskAsync(client, project, done);
        var moved = await SetParentAsync(client, project.AssignmentId, done);

        Assert.Equal(HttpStatusCode.Conflict, created.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, moved.StatusCode);
    }

    // ─────────────────────────────────────────────────────────
    // DELETE /api/assignments/{id}
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task Delete_Parent_MakesSubtasksRootsOfTheirOwnTrees()
    {
        var (app, project) = await CreateAppAsync();
        using var _ = app;
        var child = await AddTaskAsync(app, project, "Child", project.AssignmentId);
        var grandchild = await AddTaskAsync(app, project, "Grandchild", child);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "manager");

        var response = await client.DeleteAsync($"/api/assignments/{project.AssignmentId}");
        var family = await client.GetFromJsonAsync<AssignmentFamilyDto>($"/api/assignments/{grandchild}/family");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Null((await LoadTaskAsync(app, child)).ParentAssignmentId);
        Assert.Equal(child, family!.RootId);
        Assert.Equal(2, family.Size);
    }
}
