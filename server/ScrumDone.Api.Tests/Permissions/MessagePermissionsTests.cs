using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Messages;
using ScrumDone.Api.Tests.Common;
using Xunit;

namespace ScrumDone.Api.Tests.Permissions;

public class MessagePermissionsTests
{
    [Theory]
    [InlineData(AppRoles.Standard, true, HttpStatusCode.OK)]
    [InlineData(AppRoles.Standard, false, HttpStatusCode.Forbidden)]
    [InlineData(AppRoles.Manager, false, HttpStatusCode.OK)]
    public async Task GetMessages_StandardUserMustBeProjectMember(string role, bool isMember, HttpStatusCode expected)
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "caller", "Caller", role);
        var seed = await PermissionSeed.SeedProjectAsync(app, "Project", isMember ? [userId] : []);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "caller");

        var response = await client.GetAsync($"/api/assignments/{seed.AssignmentId}/messages");

        Assert.Equal(expected, response.StatusCode);
    }

    [Theory]
    [InlineData(AppRoles.Standard, true, HttpStatusCode.Created)]
    [InlineData(AppRoles.Standard, false, HttpStatusCode.Forbidden)]
    [InlineData(AppRoles.Manager, true, HttpStatusCode.Created)]
    [InlineData(AppRoles.Manager, false, HttpStatusCode.Forbidden)]
    public async Task CreateMessage_AuthorMustBeProjectMember(string role, bool isMember, HttpStatusCode expected)
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "caller", "Caller", role);
        var seed = await PermissionSeed.SeedProjectAsync(app, "Project", isMember ? [userId] : []);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "caller");

        var response = await client.PostAsJsonAsync(
            $"/api/assignments/{seed.AssignmentId}/messages", new MessageCreateDto { Text = "Hello" });

        Assert.Equal(expected, response.StatusCode);
        Assert.Equal(isMember, await PermissionSeed.QueryAsync(app, db => db.Messages.AnyAsync()));
    }

    [Theory]
    [InlineData(AppRoles.Standard, true, HttpStatusCode.OK)]
    [InlineData(AppRoles.Standard, false, HttpStatusCode.Forbidden)]
    [InlineData(AppRoles.Manager, true, HttpStatusCode.OK)]
    [InlineData(AppRoles.Manager, false, HttpStatusCode.Forbidden)]
    public async Task ReactToMessage_CallerMustBeProjectMember(string role, bool isMember, HttpStatusCode expected)
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "caller", "Caller", role);
        var authorId = await TestAuth.SeedUserWithPasswordAsync(app, "author", "Author", AppRoles.Standard);
        var seed = await PermissionSeed.SeedProjectAsync(app, "Project", isMember ? [authorId, userId] : [authorId]);
        var messageId = Guid.NewGuid();
        await app.SeedDatabaseAsync(db =>
        {
            db.Messages.Add(new Message
            {
                Id = messageId, AssignmentId = seed.AssignmentId, AuthorId = authorId, Text = "Secret text"
            });
            return Task.CompletedTask;
        });
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "caller");

        var response = await client.PostAsJsonAsync(
            $"/api/messages/{messageId}/reactions", new ReactionCreateDto { Emoji = "\U0001F44D" });

        Assert.Equal(expected, response.StatusCode);
        // The response of a successful reaction contains the message, so a rejected one must not leak it
        Assert.Equal(isMember, (await response.Content.ReadAsStringAsync()).Contains("Secret text"));
        Assert.Equal(isMember, await PermissionSeed.QueryAsync(app, db => db.Reactions.AnyAsync()));
    }

    // Everybody here is a project member, so only authorship decides
    private static async Task<Guid> SeedForeignMessageAsync(ScrumDoneApiFactory app, string callerRole)
    {
        var callerId = await TestAuth.SeedUserWithPasswordAsync(app, "caller", "Caller", callerRole);
        var authorId = await TestAuth.SeedUserWithPasswordAsync(app, "author", "Author", AppRoles.Standard);
        var seed = await PermissionSeed.SeedProjectAsync(app, "Project", callerId, authorId);
        var messageId = Guid.NewGuid();
        await app.SeedDatabaseAsync(db =>
        {
            db.Messages.Add(new Message
            {
                Id = messageId, AssignmentId = seed.AssignmentId, AuthorId = authorId, Text = "Original"
            });
            return Task.CompletedTask;
        });
        return messageId;
    }

    [Theory]
    [InlineData(AppRoles.Standard)]
    [InlineData(AppRoles.Manager)]
    [InlineData(AppRoles.Admin)]
    public async Task UpdateMessage_OfAnotherUser_ReturnsForbiddenForEveryRole(string role)
    {
        using var app = new ScrumDoneApiFactory();
        var messageId = await SeedForeignMessageAsync(app, role);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "caller");

        var response = await client.PatchAsJsonAsync($"/api/messages/{messageId}", new MessageUpdateDto { Text = "Changed" });

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal("Original", await PermissionSeed.QueryAsync(app, db =>
            db.Messages.Where(m => m.Id == messageId).Select(m => m.Text).SingleAsync()));
    }

    [Theory]
    [InlineData(AppRoles.Standard, HttpStatusCode.Forbidden)]
    [InlineData(AppRoles.Manager, HttpStatusCode.Forbidden)]
    [InlineData(AppRoles.Admin, HttpStatusCode.NoContent)]
    public async Task DeleteMessage_OfAnotherUser_IsAllowedOnlyForAdmin(string role, HttpStatusCode expected)
    {
        using var app = new ScrumDoneApiFactory();
        var messageId = await SeedForeignMessageAsync(app, role);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "caller");

        var response = await client.DeleteAsync($"/api/messages/{messageId}");

        Assert.Equal(expected, response.StatusCode);
        Assert.Equal(role != AppRoles.Admin, await PermissionSeed.QueryAsync(app, db => db.Messages.AnyAsync(m => m.Id == messageId)));
    }
}
