using System.Net;
using Microsoft.EntityFrameworkCore;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Projects;
using ScrumDone.Api.Tests.Common;
using Xunit;

namespace ScrumDone.Api.Tests.Permissions;

public class ProjectPermissionsTests
{
    [Theory]
    [InlineData(AppRoles.Standard, new[] { "Mine" })]
    [InlineData(AppRoles.Manager, new[] { "Foreign", "Mine" })]
    [InlineData(AppRoles.Admin, new[] { "Foreign", "Mine" })]
    public async Task GetProjects_StandardUserSeesOnlyOwnProjects(string role, string[] expected)
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "caller", "Caller", role);
        await PermissionSeed.SeedProjectAsync(app, "Mine", userId);
        await PermissionSeed.SeedProjectAsync(app, "Foreign");
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "caller");

        var page = await TestResponse.ReadJsonAsync<PagedResultDto<ProjectListItemDto>>(
            await client.GetAsync("/api/projects"));

        Assert.Equal(expected, page.Items.Select(p => p.Name).Order());
        Assert.Equal(expected.Length, page.TotalCount);
    }

    [Theory]
    [InlineData(AppRoles.Standard, true, HttpStatusCode.OK)]
    [InlineData(AppRoles.Standard, false, HttpStatusCode.Forbidden)]
    [InlineData(AppRoles.Manager, false, HttpStatusCode.OK)]
    public async Task ReadProject_StandardUserMustBeMember(string role, bool isMember, HttpStatusCode expected)
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "caller", "Caller", role);
        var seed = await PermissionSeed.SeedProjectAsync(app, "Project", isMember ? [userId] : []);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "caller");

        foreach (var path in new[] { "", "/members", "/sprints", "/sprints/current" })
        {
            var response = await client.GetAsync($"/api/projects/{seed.ProjectId}{path}");
            Assert.True(expected == response.StatusCode, $"GET project{path}: {response.StatusCode}, expected {expected}");
        }
    }

    [Theory]
    [InlineData(AppRoles.Manager, true, HttpStatusCode.OK)]
    [InlineData(AppRoles.Manager, false, HttpStatusCode.Forbidden)]
    [InlineData(AppRoles.Admin, false, HttpStatusCode.OK)]
    public async Task UpdateProject_ManagerMustBeMember(string role, bool isMember, HttpStatusCode expected)
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "caller", "Caller", role);
        var seed = await PermissionSeed.SeedProjectAsync(app, "Project", isMember ? [userId] : []);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "caller");

        var response = await client.PatchAsync($"/api/projects/{seed.ProjectId}", PermissionSeed.Json("""{"name":"Changed"}"""));

        Assert.Equal(expected, response.StatusCode);
        var name = await PermissionSeed.QueryAsync(app, db =>
            db.Projects.Where(p => p.Id == seed.ProjectId).Select(p => p.Name).SingleAsync());
        Assert.Equal(expected == HttpStatusCode.OK ? "Changed" : "Project", name);
    }

    [Theory]
    [InlineData(AppRoles.Manager, true, true)]
    [InlineData(AppRoles.Manager, false, false)]
    [InlineData(AppRoles.Admin, false, true)]
    public async Task ChangeMembers_ManagerMustBeMember(string role, bool isMember, bool allowed)
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "caller", "Caller", role);
        var existingId = await TestAuth.SeedUserWithPasswordAsync(app, "existing", "Existing");
        var newId = await TestAuth.SeedUserWithPasswordAsync(app, "new", "New");
        var seed = await PermissionSeed.SeedProjectAsync(app, "Project", isMember ? [existingId, userId] : [existingId]);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "caller");

        var add = await client.PostAsync($"/api/projects/{seed.ProjectId}/members/{newId}", null);
        var remove = await client.DeleteAsync($"/api/projects/{seed.ProjectId}/members/{existingId}");

        Assert.Equal(allowed ? HttpStatusCode.Created : HttpStatusCode.Forbidden, add.StatusCode);
        Assert.Equal(allowed ? HttpStatusCode.NoContent : HttpStatusCode.Forbidden, remove.StatusCode);

        var members = await PermissionSeed.QueryAsync(app, db =>
            db.Projects.Where(p => p.Id == seed.ProjectId).SelectMany(p => p.TeamMembers).Select(m => m.UserId).ToListAsync());
        Assert.Equal(allowed, members.Contains(newId));
        Assert.Equal(!allowed, members.Contains(existingId));
    }

    [Theory]
    [InlineData(AppRoles.Manager, true, true)]
    [InlineData(AppRoles.Manager, false, false)]
    [InlineData(AppRoles.Admin, false, true)]
    public async Task ChangeProjectLabels_ManagerMustBeMember(string role, bool isMember, bool allowed)
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "caller", "Caller", role);
        var seed = await PermissionSeed.SeedProjectAsync(app, "Project", isMember ? [userId] : []);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "caller");
        var url = $"/api/projects/{seed.ProjectId}/assignment-labels";

        var create = await client.PostAsync(url, PermissionSeed.Json("""{"name":"New","hexColor":"#00FF00"}"""));
        var update = await client.PatchAsync($"{url}/{seed.LabelId}", PermissionSeed.Json("""{"name":"Changed"}"""));
        var delete = await client.DeleteAsync($"{url}/{seed.LabelId}");

        Assert.Equal(allowed ? HttpStatusCode.Created : HttpStatusCode.Forbidden, create.StatusCode);
        Assert.Equal(allowed ? HttpStatusCode.OK : HttpStatusCode.Forbidden, update.StatusCode);
        Assert.Equal(allowed ? HttpStatusCode.NoContent : HttpStatusCode.Forbidden, delete.StatusCode);

        var labels = await PermissionSeed.QueryAsync(app, db =>
            db.AssignmentLabels.Where(l => l.ProjectId == seed.ProjectId).Select(l => l.Name).ToListAsync());
        Assert.Equal(allowed ? "New" : "Label", Assert.Single(labels));
    }
}
