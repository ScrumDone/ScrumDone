using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Files;
using ScrumDone.Api.Tests.Common;
using Xunit;

namespace ScrumDone.Api.Tests.Files;

public class FilesEndpointTests
{
    private sealed record SeedWorld(
        Guid ProjectId,
        Guid OtherProjectId,
        Guid AssignmentId,
        Guid MessageId,
        Guid StatusId);

    [Fact]
    public async Task UploadAndList_StandaloneFile_ReturnsUploadedFile()
    {
        using var app = new ScrumDoneApiFactory();
        await SeedWorldAsync(app);
        using var client = await LoginAsync(app, "member");

        var uploaded = await UploadAsync(client, "notes.txt", "hello standalone");
        Assert.Equal("notes.txt", uploaded.Name);
        Assert.Null(uploaded.ProjectId);
        Assert.Null(uploaded.AssignmentId);
        Assert.Null(uploaded.MessageId);
        Assert.True(uploaded.IsPublic);

        var list = await ListAsync(client, "/api/files?standalone=true");
        Assert.Contains(list.Items, f => f.Id == uploaded.Id);
    }

    [Fact]
    public async Task Upload_AssignmentFile_FillsProjectIdAndAppearsInProjectList()
    {
        using var app = new ScrumDoneApiFactory();
        var world = await SeedWorldAsync(app);
        using var client = await LoginAsync(app, "member");

        var uploaded = await UploadAsync(client, "task.txt", "task file", assignmentId: world.AssignmentId);
        Assert.Equal(world.AssignmentId, uploaded.AssignmentId);
        Assert.Equal(world.ProjectId, uploaded.ProjectId);

        var byProject = await ListAsync(client, $"/api/files?projectIds={world.ProjectId}");
        Assert.Contains(byProject.Items, f => f.Id == uploaded.Id);

        var unassigned = await ListAsync(client, $"/api/files?projectIds={world.ProjectId}&unassigned=true");
        Assert.DoesNotContain(unassigned.Items, f => f.Id == uploaded.Id);

        var byAssignment = await ListAsync(client, $"/api/files?assignmentIds={world.AssignmentId}");
        Assert.Contains(byAssignment.Items, f => f.Id == uploaded.Id);
    }

    [Fact]
    public async Task Upload_MismatchedProjectAndAssignment_ReturnsBadRequest()
    {
        using var app = new ScrumDoneApiFactory();
        var world = await SeedWorldAsync(app);
        using var client = await LoginAsync(app, "member");

        using var content = FileContent("bad.txt", "nope");
        content.Add(new StringContent(world.AssignmentId.ToString()), "AssignmentId");
        content.Add(new StringContent(world.OtherProjectId.ToString()), "ProjectId");

        var response = await client.PostAsync("/api/files", content);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Upload_MessageFile_AppearsInMessageList()
    {
        using var app = new ScrumDoneApiFactory();
        var world = await SeedWorldAsync(app);
        using var client = await LoginAsync(app, "member");

        var uploaded = await UploadAsync(client, "chat.txt", "attachment", messageId: world.MessageId);
        Assert.Equal(world.MessageId, uploaded.MessageId);
        Assert.Equal(world.ProjectId, uploaded.ProjectId);
        Assert.Null(uploaded.AssignmentId);

        var byMessage = await ListAsync(client, $"/api/files?messageIds={world.MessageId}");
        Assert.Contains(byMessage.Items, f => f.Id == uploaded.Id);

        var byAssignment = await ListAsync(client, $"/api/files?assignmentIds={world.AssignmentId}");
        Assert.DoesNotContain(byAssignment.Items, f => f.Id == uploaded.Id);

        var byProject = await ListAsync(client, $"/api/files?projectIds={world.ProjectId}");
        Assert.DoesNotContain(byProject.Items, f => f.Id == uploaded.Id);

        var attached = await ListAsync(client, "/api/files?standalone=false");
        Assert.DoesNotContain(attached.Items, f => f.Id == uploaded.Id);
    }

    [Fact]
    public async Task List_ProjectUnassigned_ReturnsOnlyProjectFilesWithoutAssignment()
    {
        using var app = new ScrumDoneApiFactory();
        var world = await SeedWorldAsync(app);
        using var client = await LoginAsync(app, "member");

        var projectFile = await UploadAsync(client, "project.txt", "project file", projectId: world.ProjectId);
        var assignmentFile = await UploadAsync(client, "task.txt", "task file", assignmentId: world.AssignmentId);
        var messageFile = await UploadAsync(client, "chat.txt", "attachment", messageId: world.MessageId);

        var unassigned = await ListAsync(client, $"/api/files?projectIds={world.ProjectId}&unassigned=true");
        Assert.Contains(unassigned.Items, f => f.Id == projectFile.Id);
        Assert.DoesNotContain(unassigned.Items, f => f.Id == assignmentFile.Id);
        Assert.DoesNotContain(unassigned.Items, f => f.Id == messageFile.Id);

        var assigned = await ListAsync(client, $"/api/files?projectIds={world.ProjectId}&unassigned=false");
        Assert.DoesNotContain(assigned.Items, f => f.Id == projectFile.Id);
        Assert.Contains(assigned.Items, f => f.Id == assignmentFile.Id);
        Assert.DoesNotContain(assigned.Items, f => f.Id == messageFile.Id);
    }

    [Fact]
    public async Task Labels_AttachAndFilter_ReturnsMatchingFile()
    {
        using var app = new ScrumDoneApiFactory();
        await SeedWorldAsync(app);
        using var client = await LoginAsync(app, "member");

        var labelResponse = await client.PostAsJsonAsync("/api/file-labels", new FileLabelCreateDto
        {
            Name = "Review",
            HexColor = "#445566"
        });
        var label = await TestResponse.ReadJsonAsync<FileLabelDto>(labelResponse);

        using var content = FileContent("labeled.txt", "with label");
        content.Add(new StringContent(label.Id.ToString()), "LabelIds");
        var uploadResponse = await client.PostAsync("/api/files", content);
        Assert.Equal(HttpStatusCode.Created, uploadResponse.StatusCode);
        var uploaded = await TestResponse.ReadJsonAsync<FileDto>(uploadResponse);
        Assert.Contains(uploaded.Labels, l => l.Id == label.Id);

        var filtered = await ListAsync(client, $"/api/files?standalone=true&labelIds={label.Id}");
        Assert.Contains(filtered.Items, f => f.Id == uploaded.Id);

        var replacement = await client.PutAsJsonAsync(
            $"/api/files/{uploaded.Id}/labels",
            new FileLabelsUpdateDto { LabelIds = [] });
        Assert.Equal(HttpStatusCode.OK, replacement.StatusCode);
        var remaining = await TestResponse.ReadJsonAsync<List<FileLabelDto>>(replacement);
        Assert.Empty(remaining);
    }

    [Fact]
    public async Task Download_ProjectMember_ReturnsFile_OutsiderGetsForbidden()
    {
        using var app = new ScrumDoneApiFactory();
        var world = await SeedWorldAsync(app);
        using var member = await LoginAsync(app, "member");
        using var outsider = await LoginAsync(app, "outsider");

        var uploaded = await UploadAsync(member, "shared.txt", "project-bytes", projectId: world.ProjectId);

        var download = await member.GetAsync($"/api/files/{uploaded.Id}");
        Assert.Equal(HttpStatusCode.OK, download.StatusCode);
        Assert.Equal("project-bytes", await download.Content.ReadAsStringAsync());

        var denied = await outsider.GetAsync($"/api/files/{uploaded.Id}");
        Assert.Equal(HttpStatusCode.Forbidden, denied.StatusCode);

        var outsiderList = await ListAsync(outsider, $"/api/files?projectIds={world.ProjectId}");
        Assert.DoesNotContain(outsiderList.Items, f => f.Id == uploaded.Id);
    }

    [Fact]
    public async Task Download_AssignmentFile_ProjectMemberSucceeds()
    {
        using var app = new ScrumDoneApiFactory();
        var world = await SeedWorldAsync(app);
        using var member = await LoginAsync(app, "member");
        using var outsider = await LoginAsync(app, "outsider");

        var uploaded = await UploadAsync(member, "task.txt", "task-bytes", assignmentId: world.AssignmentId);

        var download = await member.GetAsync($"/api/files/{uploaded.Id}");
        Assert.Equal(HttpStatusCode.OK, download.StatusCode);
        Assert.Equal("task-bytes", await download.Content.ReadAsStringAsync());

        var denied = await outsider.GetAsync($"/api/files/{uploaded.Id}");
        Assert.Equal(HttpStatusCode.Forbidden, denied.StatusCode);
    }

    [Fact]
    public async Task Download_MessageFile_ProjectMemberSucceeds()
    {
        using var app = new ScrumDoneApiFactory();
        var world = await SeedWorldAsync(app);
        using var member = await LoginAsync(app, "member");
        using var outsider = await LoginAsync(app, "outsider");

        var uploaded = await UploadAsync(member, "chat.txt", "chat-bytes", messageId: world.MessageId);

        var download = await member.GetAsync($"/api/files/{uploaded.Id}");
        Assert.Equal(HttpStatusCode.OK, download.StatusCode);
        Assert.Equal("chat-bytes", await download.Content.ReadAsStringAsync());

        var denied = await outsider.GetAsync($"/api/files/{uploaded.Id}");
        Assert.Equal(HttpStatusCode.Forbidden, denied.StatusCode);

        using var content = FileContent("nope.txt", "nope");
        content.Add(new StringContent(world.MessageId.ToString()), "MessageId");
        var uploadDenied = await outsider.PostAsync("/api/files", content);
        Assert.Equal(HttpStatusCode.Forbidden, uploadDenied.StatusCode);
    }

    [Fact]
    public async Task Patch_DescriptionAndVisibility_UpdatesMetadata()
    {
        using var app = new ScrumDoneApiFactory();
        await SeedWorldAsync(app);
        using var client = await LoginAsync(app, "member");

        var uploaded = await UploadAsync(client, "meta.txt", "meta");
        var patch = await client.PatchAsJsonAsync($"/api/files/{uploaded.Id}", new
        {
            description = "updated",
            isPublic = false
        });
        Assert.Equal(HttpStatusCode.OK, patch.StatusCode);

        var updated = await TestResponse.ReadJsonAsync<FileDto>(patch);
        Assert.Equal("updated", updated.Description);
        Assert.False(updated.IsPublic);
    }

    [Fact]
    public async Task Delete_Author_RemovesFile()
    {
        using var app = new ScrumDoneApiFactory();
        await SeedWorldAsync(app);
        using var client = await LoginAsync(app, "member");

        var uploaded = await UploadAsync(client, "gone.txt", "bye");
        var delete = await client.DeleteAsync($"/api/files/{uploaded.Id}");
        Assert.Equal(HttpStatusCode.NoContent, delete.StatusCode);

        var download = await client.GetAsync($"/api/files/{uploaded.Id}");
        Assert.Equal(HttpStatusCode.NotFound, download.StatusCode);
    }

    [Fact]
    public async Task Upload_OutsiderToProject_ReturnsForbidden()
    {
        using var app = new ScrumDoneApiFactory();
        var world = await SeedWorldAsync(app);
        using var outsider = await LoginAsync(app, "outsider");

        using var content = FileContent("nope.txt", "nope");
        content.Add(new StringContent(world.ProjectId.ToString()), "ProjectId");
        var response = await outsider.PostAsync("/api/files", content);
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task List_Unauthenticated_ReturnsUnauthorized()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = app.CreateClient();

        var response = await client.GetAsync("/api/files?standalone=true");
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Admin_SeesProjectFileWithoutMembership()
    {
        using var app = new ScrumDoneApiFactory();
        var world = await SeedWorldAsync(app);
        using var member = await LoginAsync(app, "member");
        using var admin = await LoginAsync(app, "admin");

        var uploaded = await UploadAsync(member, "admin-see.txt", "secret", projectId: world.ProjectId);

        var list = await ListAsync(admin, $"/api/files?projectIds={world.ProjectId}");
        Assert.Contains(list.Items, f => f.Id == uploaded.Id);

        var download = await admin.GetAsync($"/api/files/{uploaded.Id}");
        Assert.Equal(HttpStatusCode.OK, download.StatusCode);
    }

    [Theory]
    [InlineData("search=RAPORT", "Raport.PDF")]
    [InlineData("search=kwartal", "Raport.PDF")]
    [InlineData("search=100%25", "100%.txt")]
    [InlineData("extensions=pdf&extensions=png", "Raport.PDF,photo.png")]
    [InlineData("excludedExtensions=pdf&excludedExtensions=png", "100%.txt,README")]
    [InlineData("search=raport&extensions=png", "")]
    public async Task List_SearchAndTypeFilters_ReturnMatchingFiles(string query, string expected)
    {
        using var app = new ScrumDoneApiFactory();
        await SeedWorldAsync(app);
        using var client = await LoginAsync(app, "member");

        var report = await UploadAsync(client, "Raport.PDF", "a");
        await client.PatchAsJsonAsync($"/api/files/{report.Id}", new { description = "Trzeci kwartal" });
        await UploadAsync(client, "photo.png", "b");
        await UploadAsync(client, "100%.txt", "c");
        await UploadAsync(client, "README", "d");

        var list = await ListAsync(client, $"/api/files?standalone=true&{query}");

        Assert.Equal(
            expected.Split(',', StringSplitOptions.RemoveEmptyEntries).Order(),
            list.Items.Select(f => f.Name).Order());
        Assert.Equal(list.Items.Count(), list.TotalCount);
    }

    [Fact]
    public async Task List_InvalidExtension_ReturnsBadRequest()
    {
        using var app = new ScrumDoneApiFactory();
        await SeedWorldAsync(app);
        using var client = await LoginAsync(app, "member");

        var response = await client.GetAsync("/api/files?extensions=.pdf");
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Thumbnail_FollowsFileAccess_AndIsRemovedWithTheFile()
    {
        using var app = new ScrumDoneApiFactory();
        var world = await SeedWorldAsync(app);
        using var member = await LoginAsync(app, "member");
        using var outsider = await LoginAsync(app, "outsider");

        using var content = FileContent("photo.png", "large image");
        content.Add(new ByteArrayContent(Encoding.UTF8.GetBytes("small image")), "Thumbnail", "thumbnail");
        content.Add(new StringContent(world.ProjectId.ToString()), "ProjectId");
        var upload = await member.PostAsync("/api/files", content);
        Assert.Equal(HttpStatusCode.Created, upload.StatusCode);
        var file = await TestResponse.ReadJsonAsync<FileDto>(upload);

        var url = $"/api/files/{file.Id}/thumbnail";
        Assert.Equal("small image", await member.GetStringAsync(url));
        Assert.Equal(HttpStatusCode.Forbidden, (await outsider.GetAsync(url)).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await member.DeleteAsync($"/api/files/{file.Id}")).StatusCode);
        Assert.Empty(app.Storage.Keys);
    }

    [Fact]
    public async Task Thumbnail_Missing_ReturnsNotFound()
    {
        using var app = new ScrumDoneApiFactory();
        await SeedWorldAsync(app);
        using var client = await LoginAsync(app, "member");

        var file = await UploadAsync(client, "notes.txt", "no preview");

        var response = await client.GetAsync($"/api/files/{file.Id}/thumbnail");
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Upload_TooLargeThumbnail_ReturnsBadRequest()
    {
        using var app = new ScrumDoneApiFactory();
        await SeedWorldAsync(app);
        using var client = await LoginAsync(app, "member");

        using var content = FileContent("photo.png", "image");
        content.Add(new ByteArrayContent(new byte[200 * 1024 + 1]), "Thumbnail", "thumbnail");

        var response = await client.PostAsync("/api/files", content);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Empty(app.Storage.Keys);
    }

    private static async Task<SeedWorld> SeedWorldAsync(ScrumDoneApiFactory app)
    {
        var memberId = await TestAuth.SeedUserWithPasswordAsync(app, "member", "Member", AppRoles.Standard);
        await TestAuth.SeedUserWithPasswordAsync(app, "outsider", "Outsider", AppRoles.Standard);
        var adminId = await SeedAdminAsync(app);

        var world = new SeedWorld(Guid.Empty, Guid.Empty, Guid.Empty, Guid.Empty, Guid.Empty);
        await app.SeedDatabaseAsync(db =>
        {
            var statusId = Guid.NewGuid();
            var projectId = Guid.NewGuid();
            var otherProjectId = Guid.NewGuid();
            var assignmentId = Guid.NewGuid();
            var messageId = Guid.NewGuid();

            db.AssignmentStatuses.Add(new AssignmentStatus
            {
                Id = statusId,
                Name = "To Do",
                HexColor = "#808080",
                Order = 0
            });
            db.Projects.AddRange(
                new Project { Id = projectId, Name = "Main", Description = "Main", HexColor = "#AAAAAA" },
                new Project { Id = otherProjectId, Name = "Other", Description = "Other", HexColor = "#BBBBBB" });
            db.Assignments.Add(new Assignment
            {
                Id = assignmentId,
                Name = "Task",
                ProjectId = projectId,
                StatusId = statusId
            });
            db.ProjectUserMTMTable.Add(new ProjectUserMTMRelation
            {
                Id = Guid.NewGuid(),
                ProjectId = projectId,
                UserId = memberId
            });
            db.Messages.Add(new Message
            {
                Id = messageId,
                AssignmentId = assignmentId,
                AuthorId = memberId,
                Text = "Hello"
            });

            world = new SeedWorld(projectId, otherProjectId, assignmentId, messageId, statusId);
            return Task.CompletedTask;
        });

        _ = adminId;
        return world;
    }

    private static Task<Guid> SeedAdminAsync(ScrumDoneApiFactory app) =>
        TestAuth.SeedUserWithPasswordAsync(app, "admin", "Admin", AppRoles.Admin);

    private static async Task<HttpClient> LoginAsync(ScrumDoneApiFactory app, string userName) =>
        await TestAuth.CreateLoggedInClientAsync(app, userName);

    private static MultipartFormDataContent FileContent(string fileName, string body)
    {
        var content = new MultipartFormDataContent();
        var file = new ByteArrayContent(Encoding.UTF8.GetBytes(body));
        file.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
        content.Add(file, "File", fileName);
        return content;
    }

    private static async Task<FileDto> UploadAsync(
        HttpClient client,
        string fileName,
        string body,
        Guid? projectId = null,
        Guid? assignmentId = null,
        Guid? messageId = null)
    {
        using var content = FileContent(fileName, body);
        if (projectId != null)
            content.Add(new StringContent(projectId.Value.ToString()), "ProjectId");
        if (assignmentId != null)
            content.Add(new StringContent(assignmentId.Value.ToString()), "AssignmentId");
        if (messageId != null)
            content.Add(new StringContent(messageId.Value.ToString()), "MessageId");

        var response = await client.PostAsync("/api/files", content);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return await TestResponse.ReadJsonAsync<FileDto>(response);
    }

    private static async Task<PagedResultDto<FileDto>> ListAsync(HttpClient client, string url)
    {
        var response = await client.GetAsync(url);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await TestResponse.ReadJsonAsync<PagedResultDto<FileDto>>(response);
    }
}
