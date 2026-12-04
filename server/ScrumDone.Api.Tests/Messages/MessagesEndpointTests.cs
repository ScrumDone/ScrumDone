using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Auth;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Messages;
using ScrumDone.Api.Tests.Common;
using Xunit;

namespace ScrumDone.Api.Tests.Messages;

public class MessagesEndpointTests
{
    private const string ValidPassword = "StrongPass_1!";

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

        return user;
    }

    private static async Task<HttpClient> CreateAuthenticatedClient(
        ScrumDoneApiFactory app,
        string userName = "testuser",
        string password = ValidPassword)
    {
        var client = app.CreateClient(); // Zachowuje stan ciasteczek pomiędzy wywołaniami

        var loginDto = new LoginDto { UserName = userName, Password = password };
        var loginResponse = await client.PostAsJsonAsync("/api/auth/login", loginDto);
        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);

        return client;
    }

    private static Guid SeedAssignment(AppDbContext db)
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
            HexColor = "#AAAAAA"
        });

        db.Assignment.Add(new Assignment
        {
            Id = assignmentId,
            Name = "Task for Messages",
            ProjectId = projectId,
            StatusId = statusId
        });

        return assignmentId;
    }

    // ─────────────────────────────────────────────────────────
    // GET /api/assignments/{assignmentId}/messages
    // (now served by AssignmentsController, same URL)
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task GetMessages_ValidQuery_ReturnsPagedMessages()
    {
        using var app = new ScrumDoneApiFactory();
        var assignmentId = Guid.Empty;

        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db);
            return Task.CompletedTask;
        });

        using var client = app.CreateClient();

        var response = await client.GetAsync($"/api/assignments/{assignmentId}/messages?page=1&limit=20");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var page = await TestResponse.ReadJsonAsync<PagedResultDto<MessageDto>>(response);
        Assert.NotNull(page);
    }

    [Fact]
    public async Task GetMessages_DefaultQueryParams_ReturnsOk()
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

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task GetMessages_PageLessThanOne_ReturnsBadRequestProblem()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = app.CreateClient();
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
        using var client = app.CreateClient();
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
            assignmentId = SeedAssignment(db);

            db.Set<Message>().Add(new Message
            {
                Id = messageId,
                AssignmentId = assignmentId,
                AuthorId = user.Id,
                Text = "original text that should be hidden",
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow
                // NOTE: leave IsDeleted at its default (false).
                // The soft-delete interceptor resets IsDeleted on Added entities,
                // so the only reliable way to get a soft-deleted row is via the
                // DELETE endpoint below — same path production uses.
            });

            return Task.CompletedTask;
        });

        using var client = app.CreateClient();

        var deleteResponse = await client.DeleteAsync($"/api/messages/{messageId}");
        Assert.Equal(HttpStatusCode.NoContent, deleteResponse.StatusCode);

        var response = await client.GetAsync($"/api/assignments/{assignmentId}/messages");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var page = await TestResponse.ReadJsonAsync<PagedResultDto<MessageDto>>(response);
        Assert.NotNull(page);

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
            assignmentId = SeedAssignment(db);

            db.Set<Message>().AddRange(
                new Message
                {
                    Id = parentId,
                    AssignmentId = assignmentId,
                    AuthorId = user.Id,
                    Text = "parent to be soft-deleted",
                    CreatedAt = DateTimeOffset.UtcNow.AddMinutes(-1),
                    UpdatedAt = DateTimeOffset.UtcNow.AddMinutes(-1)
                },
                new Message
                {
                    Id = replyId,
                    AssignmentId = assignmentId,
                    ParentMessageId = parentId,
                    AuthorId = user.Id,
                    Text = "a reply that must stay visible",
                    CreatedAt = DateTimeOffset.UtcNow,
                    UpdatedAt = DateTimeOffset.UtcNow
                });

            return Task.CompletedTask;
        });

        using var client = app.CreateClient();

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
    }

    // ─────────────────────────────────────────────────────────
    // POST /api/assignments/{assignmentId}/messages
    // (now served by AssignmentsController, same URL)
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task CreateMessage_Unauthenticated_ReturnsUnauthorized()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = app.CreateClient(); // Brak zalogowania -> brak ciasteczka auth
        var assignmentId = Guid.NewGuid();

        var request = new MessageCreateDto { Text = "Unauthorized attempt" };

        var response = await client.PostAsJsonAsync($"/api/assignments/{assignmentId}/messages", request);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task CreateMessage_WithValidData_ReturnsCreatedMessage()
    {
        using var app = new ScrumDoneApiFactory();
        await SeedUser(app, "alice", "alice@example.com");
        var assignmentId = Guid.Empty;

        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db);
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
            assignmentId = SeedAssignment(db);

            db.Set<Message>().Add(new Message
            {
                Id = parentMessageId,
                AssignmentId = assignmentId,
                AuthorId = user.Id,
                Text = "Original parent discussion message",
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow
            });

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
        await SeedUser(app, "alice", "alice@example.com");
        var assignmentId = Guid.Empty;

        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db);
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

    // ─────────────────────────────────────────────────────────
    // PATCH /api/messages/{id}
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task UpdateMessage_WithValidData_ReturnsUpdatedMessage()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var messageId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            var assignmentId = SeedAssignment(db);

            db.Set<Message>().Add(new Message
            {
                Id = messageId,
                AssignmentId = assignmentId,
                AuthorId = user.Id,
                Text = "Initial message content",
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow
            });

            return Task.CompletedTask;
        });

        using var client = app.CreateClient();

        var request = new MessageUpdateDto { Text = "Content has been revised." };

        var response = await client.PatchAsJsonAsync($"/api/messages/{messageId}", request);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var updated = await TestResponse.ReadJsonAsync<MessageDto>(response);
        Assert.Equal(request.Text, updated.Text);
        Assert.True(updated.IsEdited);
        Assert.False(updated.IsDeleted);
    }

    [Fact]
    public async Task UpdateMessage_WithEmptyText_ReturnsBadRequestProblem()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = app.CreateClient();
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
        using var client = app.CreateClient();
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
        using var client = app.CreateClient();

        var request = new MessageUpdateDto { Text = "Valid update payload" };
        var response = await client.PatchAsJsonAsync($"/api/messages/{Guid.NewGuid()}", request);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ProblemDetails>(response);
        Assert.Equal(404, problem.Status);
    }

    // ─────────────────────────────────────────────────────────
    // DELETE /api/messages/{id}  (soft delete via interceptor)
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task DeleteMessage_ExistingId_ReturnsNoContent()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var messageId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            var assignmentId = SeedAssignment(db);

            db.Set<Message>().Add(new Message
            {
                Id = messageId,
                AssignmentId = assignmentId,
                AuthorId = user.Id,
                Text = "Message to be deleted",
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow
            });

            return Task.CompletedTask;
        });

        using var client = app.CreateClient();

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
            assignmentId = SeedAssignment(db);

            db.Set<Message>().Add(new Message
            {
                Id = messageId,
                AssignmentId = assignmentId,
                AuthorId = user.Id,
                Text = "Message that must be soft-deleted",
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow
            });

            return Task.CompletedTask;
        });

        using var client = app.CreateClient();

        var deleteResponse = await client.DeleteAsync($"/api/messages/{messageId}");
        Assert.Equal(HttpStatusCode.NoContent, deleteResponse.StatusCode);

        // Soft delete: row must still exist in the DB, flagged IsDeleted = true.
        // IgnoreQueryFilters bypasses the global !IsDeleted filter so we can see it.
        using (var scope = app.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var row = await db.Set<Message>()
                .IgnoreQueryFilters()
                .FirstOrDefaultAsync(m => m.Id == messageId);

            Assert.NotNull(row);
            Assert.True(row.IsDeleted);
        }

        // GET with IgnoreQueryFilters still surfaces it, blanked and flagged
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
        using var client = app.CreateClient();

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

        var request = new ReactionCreateDto { Emoji = "👍" };

        var response = await client.PostAsJsonAsync($"/api/messages/{messageId}/reactions", request);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task ReactToMessage_WithValidEmoji_ReturnsOkAndPersistsReaction()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var messageId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            var assignmentId = SeedAssignment(db);

            db.Set<Message>().Add(new Message
            {
                Id = messageId,
                AssignmentId = assignmentId,
                AuthorId = user.Id,
                Text = "Message to react to",
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow
            });

            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClient(app, "alice");

        var request = new ReactionCreateDto { Emoji = "👍" };

        var response = await client.PostAsJsonAsync($"/api/messages/{messageId}/reactions", request);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var saved = await db.Reactions.SingleOrDefaultAsync(r => r.MessageId == messageId && r.AuthorId == user.Id);

        Assert.NotNull(saved);
        Assert.Equal("👍", saved.Emoji);
    }

    [Theory]
    [InlineData("")]
    [InlineData("not-an-emoji")]
    [InlineData("🚀")]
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
    public async Task ReactToMessage_NonExistentMessageId_ReturnsNotFound()
    {
        using var app = new ScrumDoneApiFactory();
        await SeedUser(app, "alice", "alice@example.com");
        using var client = await CreateAuthenticatedClient(app, "alice");

        var request = new ReactionCreateDto { Emoji = "🔥" };

        var response = await client.PostAsJsonAsync($"/api/messages/{Guid.NewGuid()}/reactions", request);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    // ─────────────────────────────────────────────────────────
    // DELETE /api/messages/reactions/{reactionId}
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task RemoveReaction_ExistingId_ReturnsNoContentAndRemovesFromDatabase()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "alice", "alice@example.com");
        var messageId = Guid.NewGuid();
        var reactionId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            var assignmentId = SeedAssignment(db);

            db.Set<Message>().Add(new Message
            {
                Id = messageId,
                AssignmentId = assignmentId,
                AuthorId = user.Id,
                Text = "Message with reaction",
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow
            });

            db.Reactions.Add(new Reaction
            {
                Id = reactionId,
                AuthorId = user.Id,
                MessageId = messageId,
                Emoji = "❤️",
                CreatedAt = DateTimeOffset.UtcNow
            });

            return Task.CompletedTask;
        });

        using var client = app.CreateClient();

        var response = await client.DeleteAsync($"/api/messages/reactions/{reactionId}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);

        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var exists = await db.Reactions.AnyAsync(r => r.Id == reactionId);
        Assert.False(exists);
    }

    [Fact]
    public async Task RemoveReaction_NonExistentId_ReturnsNotFoundProblem()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = app.CreateClient();

        var response = await client.DeleteAsync($"/api/messages/reactions/{Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ProblemDetails>(response);
        Assert.Equal(404, problem.Status);
    }

    // ─────────────────────────────────────────────────────────
    // GET /api/assignments/{assignmentId}/messages (Reactions)
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task GetMessages_WithReactions_ReturnsGroupedReactionCounts()
    {
        using var app = new ScrumDoneApiFactory();
        var alice = await SeedUser(app, "alice", "alice@example.com");
        var bob = await SeedUser(app, "bob", "bob@example.com");
        var assignmentId = Guid.Empty;
        var messageId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            assignmentId = SeedAssignment(db);

            db.Set<Message>().Add(new Message
            {
                Id = messageId,
                AssignmentId = assignmentId,
                AuthorId = alice.Id,
                Text = "Popular message",
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow
            });

            return Task.CompletedTask;
        });

        using var aliceClient = await CreateAuthenticatedClient(app, "alice");
        using var bobClient = await CreateAuthenticatedClient(app, "bob");

        Assert.Equal(HttpStatusCode.OK, (await aliceClient.PostAsJsonAsync($"/api/messages/{messageId}/reactions", new ReactionCreateDto { Emoji = "👍" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await bobClient.PostAsJsonAsync($"/api/messages/{messageId}/reactions", new ReactionCreateDto { Emoji = "👍" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await bobClient.PostAsJsonAsync($"/api/messages/{messageId}/reactions", new ReactionCreateDto { Emoji = "🔥" })).StatusCode);

        var response = await aliceClient.GetAsync($"/api/assignments/{assignmentId}/messages");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var page = await TestResponse.ReadJsonAsync<PagedResultDto<MessageDto>>(response);
        var message = Assert.Single(page.Items);

        Assert.NotNull(message.Reactions);
        Assert.Equal(2, message.Reactions.reactionCounts.Count);
        Assert.Contains(message.Reactions.reactionCounts, r => r.Emoji == "👍" && r.Count == 2);
        Assert.Contains(message.Reactions.reactionCounts, r => r.Emoji == "🔥" && r.Count == 1);
    }
}