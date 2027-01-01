using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Auth;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Files;
using ScrumDone.Api.DTOs.Messages;
using ScrumDone.Api.Tests.Common;
using Xunit;

namespace ScrumDone.Api.Tests.Messages;

public class MessagesEndpointTests
{
    private const string ValidPassword = "StrongPass_1!";

    // Emoji written as escapes so the source file encoding can never change them
    private const string ThumbsUp = "\U0001F44D";
    private const string Fire = "\U0001F525";
    private const string RedHeart = "\u2764\uFE0F";   // with variation selector (fully qualified)

    // ─────────────────────────────────────────────────────────
    // Helpers
    // ─────────────────────────────────────────────────────────

    private static async Task<User> SeedUser(
        ScrumDoneApiFactory app,
        string userName = "testuser",
        string email = "testuser@example.com",
        string password = ValidPassword)
    {
        using var scope = app.Services.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<User>>();

        var user = new User
        {
            Id = Guid.NewGuid(),
            Name = "Test User",
            UserName = userName,
            Email = email,
            EmailConfirmed = true
        };

        var result = await userManager.CreateAsync(user, password);
        Assert.True(result.Succeeded, string.Join(" ", result.Errors.Select(e => e.Description)));

        await TestAuth.AddToRoleAsync(app, user.Id, AppRoles.Standard);

        return user;
    }

    private static async Task<HttpClient> CreateAuthenticatedClient(
        ScrumDoneApiFactory app,
        string userName = "testuser",
        string password = ValidPassword)
    {
        var client = app.CreateClient(); // keeps cookies between calls

        var loginDto = new LoginDto { UserName = userName, Password = password };
        var loginResponse = await client.PostAsJsonAsync("/api/auth/login", loginDto);
        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);

        return client;
    }

    // Reading (as a StandardUser) and writing messages requires membership in the assignment's project
    private static Guid SeedAssignment(AppDbContext db, params Guid[] memberIds)
    {
        var statusId = Guid.NewGuid();
        var projectId = Guid.NewGuid();
        var assignmentId = Guid.NewGuid();

        db.AssignmentStatuses.Add(new AssignmentStatus
        {
            Id = statusId,
            Name = "To Do",
            HexColor = "#808080",
            Order = 0
        });

        db.Projects.Add(new Project
        {
            Id = projectId,
            Name = "Test Project",
            Description = "Test description",
            HexColor = "#AAAAAA",
            TeamMembers = memberIds.Select(id => new ProjectUserMTMRelation { UserId = id }).ToList()
        });

        db.Assignments.Add(new Assignment
        {
            Id = assignmentId,
            Name = "Task for Messages",
            ProjectId = projectId,
            StatusId = statusId
        });

        return assignmentId;
    }

    private static Message NewMessage(
        Guid assignmentId, Guid authorId, string text, Guid? id = null, Guid? parentId = null)
    {
        var now = DateTimeOffset.UtcNow;
        return new Message
        {
            Id = id ?? Guid.NewGuid(),
            AssignmentId = assignmentId,
            AuthorId = authorId,
            ParentMessageId = parentId,
            Text = text,
            CreatedAt = now,
            UpdatedAt = now
        };
    }

    private static Reaction NewReaction(Guid messageId, Guid authorId, string emoji, Guid? id = null) =>
        new()
        {
            Id = id ?? Guid.NewGuid(),
            MessageId = messageId,
            AuthorId = authorId,
            Emoji = emoji,
            CreatedAt = DateTimeOffset.UtcNow
        };

    private static string ReactionsUrl(Guid messageId, string emoji) =>
        $"/api/messages/{messageId}/reactions?emoji={Uri.EscapeDataString(emoji)}";

    // ─────────────────────────────────────────────────────────
    // GET /api/assignments/{assignmentId}/messages
    // The endpoint needs the caller (for ReactedByMe), so it requires a login.
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task GetMessages_Unauthenticated_ReturnsUnauthorized()
    {
        using var app = new ScrumDoneApiFactory();
        var assignmentId = Guid.Empty;

        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db);
            return Task.CompletedTask;
        });

        using var client = app.CreateClient();

        var response = await client.GetAsync($"/api/assignments/{assignmentId}/messages");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task GetMessages_ValidQuery_ReturnsPagedMessages()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var assignmentId = Guid.Empty;

        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db, user.Id);
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");

        var response = await client.GetAsync($"/api/assignments/{assignmentId}/messages?page=1&limit=20");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var page = await TestResponse.ReadJsonAsync<PagedResultDto<MessageDto>>(response);
        Assert.NotNull(page);
    }

    [Fact]
    public async Task GetMessages_DefaultQueryParams_ReturnsOk()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var assignmentId = Guid.Empty;

        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db, user.Id);
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");

        var response = await client.GetAsync($"/api/assignments/{assignmentId}/messages");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    // Validation runs before the assignment/message lookup, so nothing else needs to exist.
    [Fact]
    public async Task GetMessages_PageLessThanOne_ReturnsBadRequestProblem()
    {
        using var app = new ScrumDoneApiFactory();
        await SeedUser(app, "alice", "alice@example.com");
        using var client = await CreateAuthenticatedClient(app, "alice");
        var assignmentId = Guid.NewGuid();

        var response = await client.GetAsync($"/api/assignments/{assignmentId}/messages?page=0&limit=50");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ValidationProblemDetails>(response);
        Assert.Equal(400, problem.Status);
        Assert.True(TestResponse.HasValidationError(problem, "Page"));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(101)]
    public async Task GetMessages_LimitOutOfRange_ReturnsBadRequestProblem(int invalidLimit)
    {
        using var app = new ScrumDoneApiFactory();
        await SeedUser(app, "alice", "alice@example.com");
        using var client = await CreateAuthenticatedClient(app, "alice");
        var assignmentId = Guid.NewGuid();

        var response = await client.GetAsync($"/api/assignments/{assignmentId}/messages?page=1&limit={invalidLimit}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ValidationProblemDetails>(response);
        Assert.Equal(400, problem.Status);
        Assert.True(TestResponse.HasValidationError(problem, "Limit"));
    }

    [Fact]
    public async Task GetMessages_SoftDeletedMessage_IsReturnedWithBlankTextAndFlagged()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var assignmentId = Guid.Empty;
        var messageId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db, user.Id);
            // IsDeleted is reset on Added entities, so the row is soft-deleted through
            // the DELETE endpoint below, the same path production uses.
            db.Set<Message>().Add(NewMessage(assignmentId, user.Id, "original text that should be hidden", messageId));
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");

        var deleteResponse = await client.DeleteAsync($"/api/messages/{messageId}");
        Assert.Equal(HttpStatusCode.NoContent, deleteResponse.StatusCode);

        var response = await client.GetAsync($"/api/assignments/{assignmentId}/messages");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var page = await TestResponse.ReadJsonAsync<PagedResultDto<MessageDto>>(response);
        Assert.NotNull(page);

        // NOTE: this encodes the CURRENT behavior (every deleted message is returned).
        // If you add the "hide deleted messages without a visible reply" step, a deleted
        // leaf disappears and this assertion has to become Assert.Empty(page.Items).
        var message = Assert.Single(page.Items);
        Assert.True(message.IsDeleted);
        Assert.Equal(string.Empty, message.Text);
    }

    [Fact]
    public async Task GetMessages_WhenParentIsSoftDeleted_RepliesAreStillReturned()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var assignmentId = Guid.Empty;
        var parentId = Guid.NewGuid();
        var replyId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db, user.Id);

            db.Set<Message>().AddRange(
                NewMessage(assignmentId, user.Id, "parent to be soft-deleted", parentId),
                NewMessage(assignmentId, user.Id, "a reply that must stay visible", replyId, parentId));

            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");

        var deleteResponse = await client.DeleteAsync($"/api/messages/{parentId}");
        Assert.Equal(HttpStatusCode.NoContent, deleteResponse.StatusCode);

        var response = await client.GetAsync($"/api/assignments/{assignmentId}/messages");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var page = await TestResponse.ReadJsonAsync<PagedResultDto<MessageDto>>(response);
        Assert.NotNull(page);

        var items = page.Items.ToList();
        Assert.Equal(2, items.Count);

        var parent = items.Single(m => m.Id == parentId);
        var reply = items.Single(m => m.Id == replyId);

        Assert.True(parent.IsDeleted);
        Assert.Equal(string.Empty, parent.Text);
        Assert.Equal(parentId, reply.ParentMessageId);
        Assert.Equal("a reply that must stay visible", reply.Text);
        Assert.False(reply.IsDeleted);
    }

    [Fact]
    public async Task GetMessages_SoftDeletedMessage_HidesItsReactions()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var assignmentId = Guid.Empty;
        var messageId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db, user.Id);
            db.Set<Message>().Add(NewMessage(assignmentId, user.Id, "message with a reaction", messageId));
            db.Reactions.Add(NewReaction(messageId, user.Id, ThumbsUp));
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");

        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/messages/{messageId}")).StatusCode);

        var response = await client.GetAsync($"/api/assignments/{assignmentId}/messages");
        var page = await TestResponse.ReadJsonAsync<PagedResultDto<MessageDto>>(response);

        var message = Assert.Single(page.Items);
        Assert.True(message.IsDeleted);
        Assert.Empty(message.Reactions.reactionCounts);
    }

    // ─────────────────────────────────────────────────────────
    // POST /api/assignments/{assignmentId}/messages
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task CreateMessage_Unauthenticated_ReturnsUnauthorized()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = app.CreateClient(); // no login -> no auth cookie
        var assignmentId = Guid.NewGuid();

        var request = new MessageCreateDto { Text = "Unauthorized attempt" };

        var response = await client.PostAsJsonAsync($"/api/assignments/{assignmentId}/messages", request);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task CreateMessage_WithValidData_ReturnsCreatedMessage()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var assignmentId = Guid.Empty;

        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db, user.Id);
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");

        var request = new MessageCreateDto
        {
            Text = "Here is the new update on task progress.",
            ParentMessageId = null
        };

        var response = await client.PostAsJsonAsync($"/api/assignments/{assignmentId}/messages", request);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        var created = await TestResponse.ReadJsonAsync<MessageDto>(response);
        Assert.NotEqual(Guid.Empty, created.Id);
        Assert.Equal(request.Text, created.Text);
        Assert.Null(created.ParentMessageId);
        Assert.False(created.IsEdited);
        Assert.False(created.IsDeleted);

        // The mapper needs the author. If Author is not loaded after Add(), this fails.
        Assert.NotNull(created.AuthorProfile);
        Assert.Equal(user.Id, created.AuthorProfile.Id);

        Assert.NotNull(created.Reactions);
        Assert.Empty(created.Reactions.reactionCounts);
    }

    [Fact]
    public async Task CreateMessage_WithParentMessageId_ReturnsCreatedMessage()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var assignmentId = Guid.Empty;
        var parentMessageId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db, user.Id);
            db.Set<Message>().Add(NewMessage(assignmentId, user.Id, "Original parent discussion message", parentMessageId));
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");

        var request = new MessageCreateDto
        {
            Text = "Replying directly to parent comment",
            ParentMessageId = parentMessageId
        };

        var response = await client.PostAsJsonAsync($"/api/assignments/{assignmentId}/messages", request);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        var created = await TestResponse.ReadJsonAsync<MessageDto>(response);
        Assert.Equal(parentMessageId, created.ParentMessageId);
        Assert.Equal(request.Text, created.Text);
    }

    [Fact]
    public async Task CreateMessage_WithEmptyText_ReturnsBadRequestProblem()
    {
        using var app = new ScrumDoneApiFactory();
        var assignmentId = Guid.Empty;

        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db);
            return Task.CompletedTask;
        });

        await SeedUser(app, "alice", "alice@example.com");
        using var client = await CreateAuthenticatedClient(app, "alice");

        var request = new MessageCreateDto { Text = "" };

        var response = await client.PostAsJsonAsync($"/api/assignments/{assignmentId}/messages", request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ValidationProblemDetails>(response);
        Assert.Equal(400, problem.Status);
        Assert.True(TestResponse.HasValidationError(problem, "Text"));
    }

    [Fact]
    public async Task CreateMessage_WithTextExceeding1000Chars_ReturnsBadRequestProblem()
    {
        using var app = new ScrumDoneApiFactory();
        var assignmentId = Guid.Empty;

        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db);
            return Task.CompletedTask;
        });

        await SeedUser(app, "alice", "alice@example.com");
        using var client = await CreateAuthenticatedClient(app, "alice");

        var request = new MessageCreateDto { Text = new string('A', 1001) };

        var response = await client.PostAsJsonAsync($"/api/assignments/{assignmentId}/messages", request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ValidationProblemDetails>(response);
        Assert.Equal(400, problem.Status);
        Assert.True(TestResponse.HasValidationError(problem, "Text"));
    }

    [Fact]
    public async Task CreateMessage_WithMaxLengthText_ReturnsCreated()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var assignmentId = Guid.Empty;

        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db, user.Id);
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");

        var request = new MessageCreateDto { Text = new string('A', 1000) };

        var response = await client.PostAsJsonAsync($"/api/assignments/{assignmentId}/messages", request);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    [Fact]
    public async Task CreateMessage_NonExistentAssignmentId_ReturnsNotFound()
    {
        using var app = new ScrumDoneApiFactory();
        await SeedUser(app, "alice", "alice@example.com");
        using var client = await CreateAuthenticatedClient(app, "alice");

        var request = new MessageCreateDto { Text = "Message for missing assignment" };

        var response = await client.PostAsJsonAsync($"/api/assignments/{Guid.NewGuid()}/messages", request);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task CreateMessage_MultipartWithFiles_CreatesMessageAndAttachments()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var assignmentId = Guid.Empty;

        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db, user.Id);
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");
        using var content = new MultipartFormDataContent
        {
            { new StringContent("Message with attachments"), "Text" }
        };
        content.Add(FilePart("notes.txt", "hello notes"), "Files", "notes.txt");
        content.Add(FilePart("photo.txt", "hello photo"), "Files", "photo.txt");

        var response = await client.PostAsync($"/api/assignments/{assignmentId}/messages", content);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var created = await TestResponse.ReadJsonAsync<MessageDto>(response);
        Assert.Equal("Message with attachments", created.Text);

        var filesResponse = await client.GetAsync($"/api/files?messageIds={created.Id}");
        Assert.Equal(HttpStatusCode.OK, filesResponse.StatusCode);
        var files = await TestResponse.ReadJsonAsync<PagedResultDto<FileDto>>(filesResponse);
        Assert.Equal(2, files.Items.Count());
        Assert.All(files.Items, f => Assert.Equal(created.Id, f.MessageId));
        Assert.Contains(files.Items, f => f.Name == "notes.txt");
        Assert.Contains(files.Items, f => f.Name == "photo.txt");
    }

    [Fact]
    public async Task CreateMessage_MultipartWithInvalidFile_DoesNotLeaveMessage()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var assignmentId = Guid.Empty;

        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db, user.Id);
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");
        using var content = new MultipartFormDataContent
        {
            { new StringContent("Should not stay"), "Text" }
        };
        content.Add(FilePart("ok.txt", "kept until rollback"), "Files", "ok.txt");
        content.Add(FilePart("empty.txt", ""), "Files", "empty.txt");

        var response = await client.PostAsync($"/api/assignments/{assignmentId}/messages", content);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.False(await db.Messages.AnyAsync(m => m.AssignmentId == assignmentId));
        Assert.False(await db.Files.AnyAsync());
    }

    [Fact]
    public async Task CreateMessage_StorageFailure_LeavesNothingBehind()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var assignmentId = Guid.Empty;
        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db, user.Id);
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");
        using var content = new MultipartFormDataContent { { new StringContent("Should not stay"), "Text" } };
        content.Add(FilePart("ok.txt", "stored before the failure"), "Files", "ok.txt");
        content.Add(FilePart("bad.txt", FakeS3Client.FailingContent), "Files", "bad.txt");

        var response = await client.PostAsync($"/api/assignments/{assignmentId}/messages", content);

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        // Soft-deleted rows count too: they would show up as "message deleted"
        Assert.False(await db.Messages.IgnoreQueryFilters().AnyAsync(m => m.AssignmentId == assignmentId));
        Assert.False(await db.Files.IgnoreQueryFilters().AnyAsync());
        Assert.Empty(app.Storage.Keys);
    }

    [Fact]
    public async Task DeleteMessage_WithAttachments_RemovesThemToo()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var assignmentId = Guid.Empty;
        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db, user.Id);
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");
        using var content = new MultipartFormDataContent { { new StringContent("With attachment"), "Text" } };
        content.Add(FilePart("notes.txt", "hello"), "Files", "notes.txt");
        var created = await TestResponse.ReadJsonAsync<MessageDto>(
            await client.PostAsync($"/api/assignments/{assignmentId}/messages", content));
        Assert.Single(app.Storage.Keys);

        var response = await client.DeleteAsync($"/api/messages/{created.Id}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.False(await PermissionlessFilesExistAsync(app, created.Id));
        Assert.Empty(app.Storage.Keys);
    }

    [Fact]
    public async Task CreateMessage_JsonStillWorksWithoutFiles()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var assignmentId = Guid.Empty;

        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db, user.Id);
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");
        var response = await client.PostAsJsonAsync(
            $"/api/assignments/{assignmentId}/messages",
            new MessageCreateDto { Text = "JSON message stays available" });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var created = await TestResponse.ReadJsonAsync<MessageDto>(response);
        Assert.Equal("JSON message stays available", created.Text);
        Assert.False(await PermissionlessFilesExistAsync(app, created.Id));
    }

    private static ByteArrayContent FilePart(string fileName, string body)
    {
        var file = new ByteArrayContent(System.Text.Encoding.UTF8.GetBytes(body));
        file.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue("application/octet-stream");
        _ = fileName;
        return file;
    }

    private static async Task<bool> PermissionlessFilesExistAsync(ScrumDoneApiFactory app, Guid messageId)
    {
        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return await db.Files.AnyAsync(f => f.MessageId == messageId);
    }

    // ─────────────────────────────────────────────────────────
    // PATCH /api/messages/{id}
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task UpdateMessage_Unauthenticated_ReturnsUnauthorized()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = app.CreateClient();

        var request = new MessageUpdateDto { Text = "Valid update payload" };
        var response = await client.PatchAsJsonAsync($"/api/messages/{Guid.NewGuid()}", request);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task UpdateMessage_WithValidData_ReturnsUpdatedMessage()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var messageId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            var assignmentId = SeedAssignment(db, user.Id);
            db.Set<Message>().Add(NewMessage(assignmentId, user.Id, "Initial message content", messageId));
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");

        var request = new MessageUpdateDto { Text = "Content has been revised." };

        var response = await client.PatchAsJsonAsync($"/api/messages/{messageId}", request);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var updated = await TestResponse.ReadJsonAsync<MessageDto>(response);
        Assert.Equal(request.Text, updated.Text);
        Assert.True(updated.IsEdited);
        Assert.False(updated.IsDeleted);
    }

    // Validation runs before the assignment/message lookup, so nothing else needs to exist.
    [Fact]
    public async Task UpdateMessage_WithEmptyText_ReturnsBadRequestProblem()
    {
        using var app = new ScrumDoneApiFactory();
        await SeedUser(app, "alice", "alice@example.com");
        using var client = await CreateAuthenticatedClient(app, "alice");
        var messageId = Guid.NewGuid();

        var request = new MessageUpdateDto { Text = "" };

        var response = await client.PatchAsJsonAsync($"/api/messages/{messageId}", request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ValidationProblemDetails>(response);
        Assert.Equal(400, problem.Status);
        Assert.True(TestResponse.HasValidationError(problem, "Text"));
    }

    [Fact]
    public async Task UpdateMessage_WithTextExceeding1000Chars_ReturnsBadRequestProblem()
    {
        using var app = new ScrumDoneApiFactory();
        await SeedUser(app, "alice", "alice@example.com");
        using var client = await CreateAuthenticatedClient(app, "alice");
        var messageId = Guid.NewGuid();

        var request = new MessageUpdateDto { Text = new string('A', 1001) };

        var response = await client.PatchAsJsonAsync($"/api/messages/{messageId}", request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ValidationProblemDetails>(response);
        Assert.True(TestResponse.HasValidationError(problem, "Text"));
    }

    [Fact]
    public async Task UpdateMessage_NonExistentId_ReturnsNotFoundProblem()
    {
        using var app = new ScrumDoneApiFactory();
        await SeedUser(app, "alice", "alice@example.com");
        using var client = await CreateAuthenticatedClient(app, "alice");

        var request = new MessageUpdateDto { Text = "Valid update payload" };
        var response = await client.PatchAsJsonAsync($"/api/messages/{Guid.NewGuid()}", request);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ProblemDetails>(response);
        Assert.Equal(404, problem.Status);
    }

    // ─────────────────────────────────────────────────────────
    // DELETE /api/messages/{id}  (soft delete via SaveChanges override)
    // Only the author (or an Admin) may delete a message.
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task DeleteMessage_ExistingId_ReturnsNoContent()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var messageId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            var assignmentId = SeedAssignment(db, user.Id);
            db.Set<Message>().Add(NewMessage(assignmentId, user.Id, "Message to be deleted", messageId));
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");

        var response = await client.DeleteAsync($"/api/messages/{messageId}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    [Fact]
    public async Task DeleteMessage_ExistingId_SoftDeletesAndKeepsRowInDatabase()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var messageId = Guid.NewGuid();
        var assignmentId = Guid.Empty;

        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db, user.Id);
            db.Set<Message>().Add(NewMessage(assignmentId, user.Id, "Message that must be soft-deleted", messageId));
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");

        var deleteResponse = await client.DeleteAsync($"/api/messages/{messageId}");
        Assert.Equal(HttpStatusCode.NoContent, deleteResponse.StatusCode);

        // Soft delete: the row must still exist, flagged IsDeleted = true.
        using (var scope = app.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var row = await db.Set<Message>()
                .IgnoreQueryFilters()
                .FirstOrDefaultAsync(m => m.Id == messageId);

            Assert.NotNull(row);
            Assert.True(row.IsDeleted);
        }

        // The list still surfaces it, blanked and flagged.
        var getResponse = await client.GetAsync($"/api/assignments/{assignmentId}/messages");
        Assert.Equal(HttpStatusCode.OK, getResponse.StatusCode);

        var page = await TestResponse.ReadJsonAsync<PagedResultDto<MessageDto>>(getResponse);
        Assert.NotNull(page);

        var message = Assert.Single(page.Items);
        Assert.True(message.IsDeleted);
        Assert.Equal(string.Empty, message.Text);
    }

    [Fact]
    public async Task DeleteMessage_NonExistentId_ReturnsNotFoundProblem()
    {
        using var app = new ScrumDoneApiFactory();
        await SeedUser(app, "alice", "alice@example.com");
        using var client = await CreateAuthenticatedClient(app, "alice");

        var response = await client.DeleteAsync($"/api/messages/{Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ProblemDetails>(response);
        Assert.Equal(404, problem.Status);
    }

    // ─────────────────────────────────────────────────────────
    // POST /api/messages/{id}/reactions
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task ReactToMessage_Unauthenticated_ReturnsUnauthorized()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = app.CreateClient();
        var messageId = Guid.NewGuid();

        var request = new ReactionCreateDto { Emoji = ThumbsUp };

        var response = await client.PostAsJsonAsync($"/api/messages/{messageId}/reactions", request);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task ReactToMessage_WithValidEmoji_ReturnsMessageWithCountsAndPersistsReaction()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var messageId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            var assignmentId = SeedAssignment(db, user.Id);
            db.Set<Message>().Add(NewMessage(assignmentId, user.Id, "Message to react to", messageId));
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");

        var response = await client.PostAsJsonAsync(
            $"/api/messages/{messageId}/reactions", new ReactionCreateDto { Emoji = ThumbsUp });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        // the response is the updated message
        var message = await TestResponse.ReadJsonAsync<MessageDto>(response);
        Assert.Equal(messageId, message.Id);
        var count = Assert.Single(message.Reactions.reactionCounts);
        Assert.Equal(ThumbsUp, count.Emoji);
        Assert.Equal(1, count.Count);
        Assert.True(count.ReactedByMe);

        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var saved = await db.Reactions.SingleOrDefaultAsync(r => r.MessageId == messageId && r.AuthorId == user.Id);

        Assert.NotNull(saved);
        Assert.Equal(ThumbsUp, saved.Emoji);
    }

    // The old allowlist (6 emoji) is gone: any single RGI emoji is accepted.
    [Theory]
    [InlineData("\U0001F44D")]                // 👍
    [InlineData("\U0001F680")]                // 🚀 (rejected by the old allowlist)
    [InlineData("\u2764\uFE0F")]              // ❤️
    [InlineData("\U0001F1F5\U0001F1F1")]      // 🇵🇱 flag (two code points)
    [InlineData("\U0001F44D\U0001F3FD")]      // 👍🏽 with skin tone
    public async Task ReactToMessage_WithAnySingleEmoji_ReturnsOk(string emoji)
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var messageId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            var assignmentId = SeedAssignment(db, user.Id);
            db.Set<Message>().Add(NewMessage(assignmentId, user.Id, "Message to react to", messageId));
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");

        var response = await client.PostAsJsonAsync(
            $"/api/messages/{messageId}/reactions", new ReactionCreateDto { Emoji = emoji });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    // Validation runs before the message lookup, so no message needs to exist.
    [Theory]
    [InlineData("")]
    [InlineData("not-an-emoji")]
    [InlineData("a")]
    [InlineData("1")]
    [InlineData("\U0001F600\U0001F600")]      // two emoji, not one
    public async Task ReactToMessage_WithInvalidEmoji_ReturnsBadRequestProblem(string invalidEmoji)
    {
        using var app = new ScrumDoneApiFactory();
        await SeedUser(app, "alice", "alice@example.com");
        using var client = await CreateAuthenticatedClient(app, "alice");

        var request = new ReactionCreateDto { Emoji = invalidEmoji };

        var response = await client.PostAsJsonAsync($"/api/messages/{Guid.NewGuid()}/reactions", request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ValidationProblemDetails>(response);
        Assert.Equal(400, problem.Status);
        Assert.True(TestResponse.HasValidationError(problem, "Emoji"));
    }

    [Fact]
    public async Task ReactToMessage_EmojiTooLong_ReturnsBadRequestProblem()
    {
        using var app = new ScrumDoneApiFactory();
        await SeedUser(app, "alice", "alice@example.com");
        using var client = await CreateAuthenticatedClient(app, "alice");

        var request = new ReactionCreateDto { Emoji = new string('x', 33) };

        var response = await client.PostAsJsonAsync($"/api/messages/{Guid.NewGuid()}/reactions", request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ValidationProblemDetails>(response);
        Assert.True(TestResponse.HasValidationError(problem, "Emoji"));
    }

    [Fact]
    public async Task ReactToMessage_SameEmojiTwice_SecondAttemptReturnsBadRequest()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var messageId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            var assignmentId = SeedAssignment(db, user.Id);
            db.Set<Message>().Add(NewMessage(assignmentId, user.Id, "Message to react to", messageId));
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");
        var request = new ReactionCreateDto { Emoji = ThumbsUp };

        var first = await client.PostAsJsonAsync($"/api/messages/{messageId}/reactions", request);
        Assert.Equal(HttpStatusCode.OK, first.StatusCode);

        var second = await client.PostAsJsonAsync($"/api/messages/{messageId}/reactions", request);
        Assert.Equal(HttpStatusCode.BadRequest, second.StatusCode);

        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.Equal(1, await db.Reactions.CountAsync(r => r.MessageId == messageId));
    }

    [Fact]
    public async Task ReactToMessage_NonExistentMessageId_ReturnsNotFound()
    {
        using var app = new ScrumDoneApiFactory();
        await SeedUser(app, "alice", "alice@example.com");
        using var client = await CreateAuthenticatedClient(app, "alice");

        var request = new ReactionCreateDto { Emoji = Fire };

        var response = await client.PostAsJsonAsync($"/api/messages/{Guid.NewGuid()}/reactions", request);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task ReactToMessage_SoftDeletedMessage_ReturnsNotFound()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var messageId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            var assignmentId = SeedAssignment(db, user.Id);
            db.Set<Message>().Add(NewMessage(assignmentId, user.Id, "Soon deleted", messageId));
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");
        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/messages/{messageId}")).StatusCode);

        var response = await client.PostAsJsonAsync(
            $"/api/messages/{messageId}/reactions", new ReactionCreateDto { Emoji = ThumbsUp });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    // ─────────────────────────────────────────────────────────
    // DELETE /api/messages/{id}/reactions?emoji=...
    // A reaction is identified by (message, caller, emoji), so users can only
    // ever remove their own.
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task RemoveReaction_Unauthenticated_ReturnsUnauthorized()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = app.CreateClient();

        var response = await client.DeleteAsync(ReactionsUrl(Guid.NewGuid(), ThumbsUp));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task RemoveReaction_OwnReaction_ReturnsNoContentAndRemovesFromDatabase()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var messageId = Guid.NewGuid();
        var reactionId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            var assignmentId = SeedAssignment(db, user.Id);
            db.Set<Message>().Add(NewMessage(assignmentId, user.Id, "Message with reaction", messageId));
            db.Reactions.Add(NewReaction(messageId, user.Id, RedHeart, reactionId));
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");

        var response = await client.DeleteAsync(ReactionsUrl(messageId, RedHeart));

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);

        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.False(await db.Reactions.AnyAsync(r => r.Id == reactionId));
    }

    [Fact]
    public async Task RemoveReaction_OtherUsersReaction_ReturnsNotFoundAndKeepsIt()
    {
        using var app = new ScrumDoneApiFactory();
        var alice = await SeedUser(app, "alice", "alice@example.com");
        var bob = await SeedUser(app, "bob", "bob@example.com");
        var messageId = Guid.NewGuid();
        var reactionId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            var assignmentId = SeedAssignment(db, alice.Id, bob.Id);
            db.Set<Message>().Add(NewMessage(assignmentId, alice.Id, "Alice's message", messageId));
            db.Reactions.Add(NewReaction(messageId, alice.Id, ThumbsUp, reactionId));
            return Task.CompletedTask;
        });

        // Bob tries to remove Alice's reaction
        using var bobClient = await CreateAuthenticatedClient(app, "bob");

        var response = await bobClient.DeleteAsync(ReactionsUrl(messageId, ThumbsUp));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);

        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.True(await db.Reactions.AnyAsync(r => r.Id == reactionId));
    }

    [Fact]
    public async Task RemoveReaction_NonExistentReaction_ReturnsNotFoundProblem()
    {
        using var app = new ScrumDoneApiFactory();
        await SeedUser(app, "alice", "alice@example.com");
        using var client = await CreateAuthenticatedClient(app, "alice");

        var response = await client.DeleteAsync(ReactionsUrl(Guid.NewGuid(), ThumbsUp));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ProblemDetails>(response);
        Assert.Equal(404, problem.Status);
    }

    // Needs a validator registered for ReactionRemoveDto. If this returns 500, it is missing.
    [Fact]
    public async Task RemoveReaction_InvalidEmoji_ReturnsBadRequestProblem()
    {
        using var app = new ScrumDoneApiFactory();
        await SeedUser(app, "alice", "alice@example.com");
        using var client = await CreateAuthenticatedClient(app, "alice");

        var response = await client.DeleteAsync(ReactionsUrl(Guid.NewGuid(), "not-an-emoji"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ValidationProblemDetails>(response);
        Assert.True(TestResponse.HasValidationError(problem, "Emoji"));
    }

    // ─────────────────────────────────────────────────────────
    // GET /api/assignments/{assignmentId}/messages (Reactions)
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task GetMessages_WithReactions_ReturnsGroupedCountsAndReactedByMePerCaller()
    {
        using var app = new ScrumDoneApiFactory();
        var alice = await SeedUser(app, "alice", "alice@example.com");
        var bob = await SeedUser(app, "bob", "bob@example.com");
        var assignmentId = Guid.Empty;
        var messageId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db, alice.Id, bob.Id);
            db.Set<Message>().Add(NewMessage(assignmentId, alice.Id, "Popular message", messageId));
            return Task.CompletedTask;
        });

        using var aliceClient = await CreateAuthenticatedClient(app, "alice");
        using var bobClient = await CreateAuthenticatedClient(app, "bob");

        Assert.Equal(HttpStatusCode.OK, (await aliceClient.PostAsJsonAsync($"/api/messages/{messageId}/reactions", new ReactionCreateDto { Emoji = ThumbsUp })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await bobClient.PostAsJsonAsync($"/api/messages/{messageId}/reactions", new ReactionCreateDto { Emoji = ThumbsUp })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await bobClient.PostAsJsonAsync($"/api/messages/{messageId}/reactions", new ReactionCreateDto { Emoji = Fire })).StatusCode);

        // Alice: reacted with 👍 only
        var aliceView = await TestResponse.ReadJsonAsync<PagedResultDto<MessageDto>>(
            await aliceClient.GetAsync($"/api/assignments/{assignmentId}/messages"));
        var aliceMessage = Assert.Single(aliceView.Items);

        Assert.Equal(2, aliceMessage.Reactions.reactionCounts.Count);
        Assert.Contains(aliceMessage.Reactions.reactionCounts, r => r.Emoji == ThumbsUp && r.Count == 2 && r.ReactedByMe);
        Assert.Contains(aliceMessage.Reactions.reactionCounts, r => r.Emoji == Fire && r.Count == 1 && !r.ReactedByMe);

        // Bob: reacted with both
        var bobView = await TestResponse.ReadJsonAsync<PagedResultDto<MessageDto>>(
            await bobClient.GetAsync($"/api/assignments/{assignmentId}/messages"));
        var bobMessage = Assert.Single(bobView.Items);

        Assert.Contains(bobMessage.Reactions.reactionCounts, r => r.Emoji == ThumbsUp && r.Count == 2 && r.ReactedByMe);
        Assert.Contains(bobMessage.Reactions.reactionCounts, r => r.Emoji == Fire && r.Count == 1 && r.ReactedByMe);
    }

    [Fact]
    public async Task GetMessages_AfterRemovingReaction_CountDropsAndReactedByMeClears()
    {
        using var app = new ScrumDoneApiFactory();
        var alice = await SeedUser(app, "alice", "alice@example.com");
        var assignmentId = Guid.Empty;
        var messageId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db, alice.Id);
            db.Set<Message>().Add(NewMessage(assignmentId, alice.Id, "Message", messageId));
            db.Reactions.Add(NewReaction(messageId, alice.Id, ThumbsUp));
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");

        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync(ReactionsUrl(messageId, ThumbsUp))).StatusCode);

        var view = await TestResponse.ReadJsonAsync<PagedResultDto<MessageDto>>(
            await client.GetAsync($"/api/assignments/{assignmentId}/messages"));

        var message = Assert.Single(view.Items);
        Assert.Empty(message.Reactions.reactionCounts);
    }
}