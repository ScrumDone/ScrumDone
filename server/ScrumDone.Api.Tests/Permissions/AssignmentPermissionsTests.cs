using System.Net;
using Microsoft.EntityFrameworkCore;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.DTOs.Assignments;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.Tests.Common;
using Xunit;

namespace ScrumDone.Api.Tests.Permissions;

public class AssignmentPermissionsTests
{
    [Theory]
    [InlineData(AppRoles.Standard, new[] { "Mine task" })]
    [InlineData(AppRoles.Manager, new[] { "Foreign task", "Mine task" })]
    [InlineData(AppRoles.Admin, new[] { "Foreign task", "Mine task" })]
    public async Task GetAssignments_StandardUserSeesOnlyOwnProjects(string role, string[] expected)
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "caller", "Caller", role);
        await PermissionSeed.SeedProjectAsync(app, "Mine", userId);
        await PermissionSeed.SeedProjectAsync(app, "Foreign");
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "caller");

        var page = await TestResponse.ReadJsonAsync<PagedResultDto<AssignmentListItemDto>>(
            await client.GetAsync("/api/assignments"));

        Assert.Equal(expected, page.Items.Select(a => a.Name).Order());
        Assert.Equal(expected.Length, page.TotalCount);
    }

    [Theory]
    [InlineData(AppRoles.Standard, true, HttpStatusCode.OK)]
    [InlineData(AppRoles.Standard, false, HttpStatusCode.Forbidden)]
    [InlineData(AppRoles.Manager, false, HttpStatusCode.OK)]
    public async Task GetAssignment_StandardUserMustBeProjectMember(string role, bool isMember, HttpStatusCode expected)
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "caller", "Caller", role);
        var seed = await PermissionSeed.SeedProjectAsync(app, "Project", isMember ? [userId] : []);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "caller");

        var response = await client.GetAsync($"/api/assignments/{seed.AssignmentId}");

        Assert.Equal(expected, response.StatusCode);
    }

    [Theory]
    [InlineData(true, HttpStatusCode.OK)]
    [InlineData(false, HttpStatusCode.Forbidden)]
    public async Task UpdateStatus_AsStandardUser_RequiresProjectMembership(bool isMember, HttpStatusCode expected)
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "caller", "Caller", AppRoles.Standard);
        var seed = await PermissionSeed.SeedProjectAsync(app, "Project", isMember ? [userId] : []);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "caller");

        var response = await client.PatchAsync($"/api/assignments/{seed.AssignmentId}",
            PermissionSeed.Json($$"""{"statusId":"{{seed.DoneStatusId}}"}"""));

        Assert.Equal(expected, response.StatusCode);
        var saved = await PermissionSeed.QueryAsync(app, db => db.Assignments.SingleAsync(a => a.Id == seed.AssignmentId));
        Assert.Equal(isMember ? seed.DoneStatusId : seed.TodoStatusId, saved.StatusId);
        Assert.Equal(isMember, saved.CompletedAt.HasValue);
    }

    [Theory]
    [InlineData("\"name\":\"Changed\"")]
    [InlineData("\"description\":\"Changed\"")]
    [InlineData("\"dueDate\":\"2030-01-01T00:00:00Z\"")]
    [InlineData("\"timeEstimate\":5")]
    [InlineData("\"priorityId\":null")]
    [InlineData("\"sprintId\":null")]
    public async Task UpdateAssignment_StandardUserSendsFieldOtherThanStatus_ReturnsForbiddenAndChangesNothing(string field)
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "caller", "Caller", AppRoles.Standard);
        var seed = await PermissionSeed.SeedProjectAsync(app, "Project", userId);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "caller");

        // The allowed status change is sent along, and must be rejected with the rest
        var response = await client.PatchAsync($"/api/assignments/{seed.AssignmentId}",
            PermissionSeed.Json($$"""{"statusId":"{{seed.DoneStatusId}}",{{field}}}"""));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        var saved = await PermissionSeed.QueryAsync(app, db => db.Assignments.SingleAsync(a => a.Id == seed.AssignmentId));
        Assert.Equal("Project task", saved.Name);
        Assert.Null(saved.Description);
        Assert.Null(saved.DueDate);
        Assert.Null(saved.TimeEstimate);
        Assert.Equal(seed.SprintId, saved.SprintId);
        Assert.Equal(seed.TodoStatusId, saved.StatusId);
    }

    [Fact]
    public async Task UpdateAssignment_ManagerInProject_CanChangeOtherFields()
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "caller", "Caller", AppRoles.Manager);
        var seed = await PermissionSeed.SeedProjectAsync(app, "Project", userId);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "caller");

        var response = await client.PatchAsync($"/api/assignments/{seed.AssignmentId}",
            PermissionSeed.Json("""{"name":"Changed"}"""));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var updated = await TestResponse.ReadJsonAsync<AssignmentDetailDto>(response);
        Assert.Equal("Changed", updated.Name);
    }
}
