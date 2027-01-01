using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Files;
using ScrumDone.Api.DTOs.Users;
using ScrumDone.Api.Tests.Common;
using Xunit;
using StoredFile = ScrumDone.Api.Data.File;

namespace ScrumDone.Api.Tests.Permissions;

public class FilePermissionsTests
{
    private static async Task<Guid> SeedFileAsync(
        ScrumDoneApiFactory app, string name, Guid authorId, Guid? projectId = null, Guid? assignmentId = null, Guid? messageId = null, bool isPublic = true)
    {
        var id = Guid.NewGuid();
        await app.SeedDatabaseAsync(db =>
        {
            db.Files.Add(new StoredFile
            {
                Id = id, OldFileName = name, FilePath = $"files/{id:N}", SizeBytes = 1, IsPublic = isPublic,
                AuthorId = authorId, ProjectId = projectId, AssignmentId = assignmentId, MessageId = messageId
            });
            return Task.CompletedTask;
        });
        return id;
    }

    [Theory]
    [InlineData(AppRoles.Standard, true, HttpStatusCode.Created)]
    [InlineData(AppRoles.Standard, false, HttpStatusCode.Forbidden)]
    [InlineData(AppRoles.Manager, true, HttpStatusCode.Created)]
    [InlineData(AppRoles.Manager, false, HttpStatusCode.Forbidden)]
    public async Task Upload_ToProjectOrAssignment_RequiresProjectMembership(string role, bool isMember, HttpStatusCode expected)
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "caller", "Caller", role);
        var seed = await PermissionSeed.SeedProjectAsync(app, "Project", isMember ? [userId] : []);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "caller");

        foreach (var (field, id) in new[] { ("projectId", seed.ProjectId), ("assignmentId", seed.AssignmentId) })
        {
            using var form = new MultipartFormDataContent
            {
                { new StringContent("content"), "file", "notes.txt" },
                { new StringContent(id.ToString()), field }
            };
            var response = await client.PostAsync("/api/files", form);
            Assert.True(expected == response.StatusCode, $"{field}: {response.StatusCode}, expected {expected}");
        }

        Assert.Equal(isMember ? 2 : 0, await PermissionSeed.QueryAsync(app, db => db.Files.CountAsync()));
    }

    [Theory]
    [InlineData(AppRoles.Standard, new[] { "foreign-standalone", "my-assignment", "my-project", "my-standalone" })]
    [InlineData(AppRoles.Manager, new[] { "foreign-assignment", "foreign-project", "foreign-standalone", "my-assignment", "my-project", "my-standalone" })]
    [InlineData(AppRoles.Admin, new[] { "foreign-assignment", "foreign-project", "foreign-standalone", "my-assignment", "my-project", "my-standalone" })]
    public async Task List_StandardUserSeesOwnFilesAndFilesOfOwnProjects(string role, string[] expected)
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "caller", "Caller", role);
        var otherId = await TestAuth.SeedUserWithPasswordAsync(app, "other", "Other");
        var mine = await PermissionSeed.SeedProjectAsync(app, "Mine", userId);
        var foreign = await PermissionSeed.SeedProjectAsync(app, "Foreign", otherId);
        await SeedFileAsync(app, "my-standalone", userId);
        await SeedFileAsync(app, "my-project", otherId, projectId: mine.ProjectId);
        await SeedFileAsync(app, "my-assignment", otherId, assignmentId: mine.AssignmentId);
        await SeedFileAsync(app, "foreign-standalone", otherId);
        await SeedFileAsync(app, "foreign-project", otherId, projectId: foreign.ProjectId);
        await SeedFileAsync(app, "foreign-assignment", otherId, assignmentId: foreign.AssignmentId);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "caller");

        // Like the frontend: standalone and attached files are two separate queries
        var standalone = await TestResponse.ReadJsonAsync<PagedResultDto<FileDto>>(
            await client.GetAsync("/api/files?standalone=true"));
        var attached = await TestResponse.ReadJsonAsync<PagedResultDto<FileDto>>(
            await client.GetAsync("/api/files?standalone=false"));

        Assert.Equal(expected, standalone.Items.Concat(attached.Items).Select(f => f.Name).Order());
    }

    [Fact]
    public async Task List_MessageAttachments_AreHiddenUnlessRequestedByMessageIds()
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "caller", "Caller", AppRoles.Standard);
        var seed = await PermissionSeed.SeedProjectAsync(app, "Project", userId);
        var messageId = Guid.NewGuid();
        await PermissionSeed.QueryAsync(app, async db =>
        {
            db.Messages.Add(new Message
            {
                Id = messageId,
                AssignmentId = seed.AssignmentId,
                AuthorId = userId,
                Text = "Hello"
            });
            await db.SaveChangesAsync();
            return true;
        });
        await SeedFileAsync(app, "project-file", userId, projectId: seed.ProjectId);
        await SeedFileAsync(app, "message-file", userId, messageId: messageId);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "caller");

        var attached = await TestResponse.ReadJsonAsync<PagedResultDto<FileDto>>(
            await client.GetAsync("/api/files?standalone=false"));
        var byProject = await TestResponse.ReadJsonAsync<PagedResultDto<FileDto>>(
            await client.GetAsync($"/api/files?projectIds={seed.ProjectId}"));
        var byMessage = await TestResponse.ReadJsonAsync<PagedResultDto<FileDto>>(
            await client.GetAsync($"/api/files?messageIds={messageId}"));

        Assert.Equal(new[] { "project-file" }, attached.Items.Select(f => f.Name).Order());
        Assert.Equal(new[] { "project-file" }, byProject.Items.Select(f => f.Name).Order());
        Assert.Equal(new[] { "message-file" }, byMessage.Items.Select(f => f.Name).Order());
    }

    [Theory]
    [InlineData(AppRoles.Standard, true, HttpStatusCode.OK)]
    [InlineData(AppRoles.Standard, false, HttpStatusCode.Forbidden)]
    [InlineData(AppRoles.Manager, false, HttpStatusCode.OK)]
    [InlineData(AppRoles.Admin, false, HttpStatusCode.OK)]
    public async Task Download_FileOfAnotherUser_StandardUserMustBeProjectMember(string role, bool isMember, HttpStatusCode expected)
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "caller", "Caller", role);
        var otherId = await TestAuth.SeedUserWithPasswordAsync(app, "other", "Other");
        var seed = await PermissionSeed.SeedProjectAsync(app, "Project", isMember ? [otherId, userId] : [otherId]);
        var projectFile = await SeedFileAsync(app, "project", otherId, projectId: seed.ProjectId);
        var assignmentFile = await SeedFileAsync(app, "assignment", otherId, assignmentId: seed.AssignmentId);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "caller");

        Assert.Equal(expected, (await client.GetAsync($"/api/files/{projectFile}")).StatusCode);
        Assert.Equal(expected, (await client.GetAsync($"/api/files/{assignmentFile}")).StatusCode);
    }

    [Fact]
    public async Task Download_PublicStandaloneFile_IsVisibleToAuthenticatedUsers()
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "caller", "Caller", AppRoles.Standard);
        var otherId = await TestAuth.SeedUserWithPasswordAsync(app, "other", "Other");
        var own = await SeedFileAsync(app, "own", userId);
        var foreign = await SeedFileAsync(app, "foreign", otherId);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "caller");

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync($"/api/files/{own}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync($"/api/files/{foreign}")).StatusCode);
    }

    [Fact]
    public async Task PrivateProjectFile_IsHiddenUntilAuthorGrantsAccess()
    {
        using var app = new ScrumDoneApiFactory();
        var memberId = await TestAuth.SeedUserWithPasswordAsync(app, "member", "Member", AppRoles.Standard);
        var authorId = await TestAuth.SeedUserWithPasswordAsync(app, "author", "Author", AppRoles.Standard);
        var outsiderId = await TestAuth.SeedUserWithPasswordAsync(app, "outsider", "Outsider", AppRoles.Standard);
        var seed = await PermissionSeed.SeedProjectAsync(app, "Project", memberId, authorId);
        var fileId = await SeedFileAsync(app, "private-project", authorId, projectId: seed.ProjectId, isPublic: false);
        using var author = await TestAuth.CreateLoggedInClientAsync(app, "author");
        using var member = await TestAuth.CreateLoggedInClientAsync(app, "member");
        using var outsider = await TestAuth.CreateLoggedInClientAsync(app, "outsider");

        Assert.Equal(HttpStatusCode.Forbidden, (await member.GetAsync($"/api/files/{fileId}")).StatusCode);

        var listed = await TestResponse.ReadJsonAsync<PagedResultDto<FileDto>>(
            await member.GetAsync($"/api/files?projectIds={seed.ProjectId}"));
        Assert.DoesNotContain(listed.Items, f => f.Id == fileId);

        var deniedOutsider = await author.PatchAsJsonAsync($"/api/files/{fileId}/access", new FileAccessUpdateDto
        {
            Add = [outsiderId]
        });
        Assert.Equal(HttpStatusCode.BadRequest, deniedOutsider.StatusCode);

        var granted = await author.PatchAsJsonAsync($"/api/files/{fileId}/access", new FileAccessUpdateDto
        {
            Add = [memberId]
        });
        Assert.Equal(HttpStatusCode.OK, granted.StatusCode);
        var access = await TestResponse.ReadJsonAsync<List<UserSummaryDto>>(granted);
        Assert.Contains(access, u => u.Id == memberId);

        Assert.Equal(HttpStatusCode.OK, (await member.GetAsync($"/api/files/{fileId}")).StatusCode);
        var visible = await TestResponse.ReadJsonAsync<PagedResultDto<FileDto>>(
            await member.GetAsync($"/api/files?projectIds={seed.ProjectId}"));
        Assert.Contains(visible.Items, f => f.Id == fileId);

        var revoked = await author.PatchAsJsonAsync($"/api/files/{fileId}/access", new FileAccessUpdateDto
        {
            Remove = [memberId]
        });
        Assert.Equal(HttpStatusCode.OK, revoked.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await member.GetAsync($"/api/files/{fileId}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await outsider.GetAsync($"/api/files/{fileId}")).StatusCode);

        var memberPatch = await member.PatchAsJsonAsync($"/api/files/{fileId}/access", new FileAccessUpdateDto
        {
            Add = [memberId]
        });
        Assert.Equal(HttpStatusCode.Forbidden, memberPatch.StatusCode);
    }

    [Fact]
    public async Task PrivateStandaloneFile_CanBeSharedWithAnyAuthenticatedUser()
    {
        using var app = new ScrumDoneApiFactory();
        var authorId = await TestAuth.SeedUserWithPasswordAsync(app, "author", "Author", AppRoles.Standard);
        var otherId = await TestAuth.SeedUserWithPasswordAsync(app, "other", "Other", AppRoles.Standard);
        var fileId = await SeedFileAsync(app, "private-standalone", authorId, isPublic: false);
        using var author = await TestAuth.CreateLoggedInClientAsync(app, "author");
        using var other = await TestAuth.CreateLoggedInClientAsync(app, "other");

        Assert.Equal(HttpStatusCode.Forbidden, (await other.GetAsync($"/api/files/{fileId}")).StatusCode);

        var granted = await author.PatchAsJsonAsync($"/api/files/{fileId}/access", new FileAccessUpdateDto
        {
            Add = [otherId]
        });
        Assert.Equal(HttpStatusCode.OK, granted.StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await other.GetAsync($"/api/files/{fileId}")).StatusCode);

        var access = await TestResponse.ReadJsonAsync<List<UserSummaryDto>>(
            await author.GetAsync($"/api/files/{fileId}/access"));
        Assert.Contains(access, u => u.Id == otherId);
    }

    [Fact]
    public async Task Admin_SeesPrivateFilesOfOtherUsers()
    {
        using var app = new ScrumDoneApiFactory();
        var authorId = await TestAuth.SeedUserWithPasswordAsync(app, "author", "Author", AppRoles.Standard);
        await TestAuth.SeedUserWithPasswordAsync(app, "admin", "Admin", AppRoles.Admin);
        var fileId = await SeedFileAsync(app, "secret", authorId, isPublic: false);
        using var admin = await TestAuth.CreateLoggedInClientAsync(app, "admin");

        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync($"/api/files/{fileId}")).StatusCode);

        var list = await TestResponse.ReadJsonAsync<PagedResultDto<FileDto>>(
            await admin.GetAsync("/api/files?standalone=true"));
        Assert.Contains(list.Items, f => f.Id == fileId);
    }

    // The caller is a project member, so only authorship (or the Admin role) decides
    [Theory]
    [InlineData(AppRoles.Standard, true, HttpStatusCode.NoContent)]
    [InlineData(AppRoles.Standard, false, HttpStatusCode.Forbidden)]
    [InlineData(AppRoles.Manager, false, HttpStatusCode.Forbidden)]
    [InlineData(AppRoles.Admin, false, HttpStatusCode.NoContent)]
    public async Task Delete_IsAllowedOnlyForAuthorAndAdmin(string role, bool isAuthor, HttpStatusCode expected)
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "caller", "Caller", role);
        var otherId = await TestAuth.SeedUserWithPasswordAsync(app, "other", "Other");
        var seed = await PermissionSeed.SeedProjectAsync(app, "Project", userId, otherId);
        var fileId = await SeedFileAsync(app, "file", isAuthor ? userId : otherId, projectId: seed.ProjectId);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "caller");

        var response = await client.DeleteAsync($"/api/files/{fileId}");

        Assert.Equal(expected, response.StatusCode);
        Assert.Equal(expected == HttpStatusCode.Forbidden,
            await PermissionSeed.QueryAsync(app, db => db.Files.AnyAsync(f => f.Id == fileId)));
    }
}
