using System.Net.Http.Json;
using System.Threading.Channels;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.SignalR.Client;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Assignments;
using ScrumDone.Api.DTOs.Auth;
using ScrumDone.Api.DTOs.Messages;
using ScrumDone.Api.DTOs.Notifications;
using ScrumDone.Api.Hubs;
using ScrumDone.Api.Tests.Common;
using ScrumDone.Api.Tests.Permissions;
using Xunit;

namespace ScrumDone.Api.Tests.Notifications;

public class LiveHubTests
{
    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(10);

    private static async Task<(ScrumDoneApiFactory App, SeededProject Project, Guid Anna)> CreateAppAsync()
    {
        var app = new ScrumDoneApiFactory();
        var anna = await TestAuth.SeedUserWithPasswordAsync(app, "anna", "Anna", AppRoles.Standard);
        var bob = await TestAuth.SeedUserWithPasswordAsync(app, "bob", "Bob", AppRoles.Standard);
        await TestAuth.SeedUserWithPasswordAsync(app, "outsider", "Outsider", AppRoles.Standard);
        var manager = await TestAuth.SeedUserWithPasswordAsync(app, "manager", "Manager", AppRoles.Manager);
        await app.SeedDatabaseAsync(db =>
        {
            db.NotificationTypes.Add(new NotificationType { Name = NotificationTypeNames.AssignmentAssigned, HexColor = "#000000" });
            return Task.CompletedTask;
        });
        return (app, await PermissionSeed.SeedProjectAsync(app, "P", anna, bob, manager), anna);
    }

    private static HubConnection BuildConnection(ScrumDoneApiFactory app, string? cookie) =>
        new HubConnectionBuilder()
            .WithUrl("http://localhost/hubs/live", options =>
            {
                options.HttpMessageHandlerFactory = _ => app.Server.CreateHandler();
                options.Transports = HttpTransportType.LongPolling;   // the in-memory server has no real sockets
                if (cookie != null) options.Headers["Cookie"] = cookie;
            })
            .Build();

    private static async Task<HubConnection> ConnectAsync(ScrumDoneApiFactory app, string userName)
    {
        using var client = app.CreateDefaultClient();   // keeps no cookies, so Set-Cookie can be read here
        var login = await client.PostAsJsonAsync("/api/auth/login", new LoginDto { UserName = userName, Password = TestAuth.Password });
        var cookie = string.Join("; ", login.Headers.GetValues("Set-Cookie").Select(c => c.Split(';')[0]));

        var connection = BuildConnection(app, cookie);
        await connection.StartAsync();
        return connection;
    }

    // every assignment event, in the order of arrival
    private static ChannelReader<(string Event, Guid AssignmentId, object Data)> Listen(HubConnection connection)
    {
        var events = Channel.CreateUnbounded<(string, Guid, object)>();
        void On<T>(string name) where T : notnull =>
            connection.On<Guid, T>(name, (assignmentId, data) => { events.Writer.TryWrite((name, assignmentId, data)); });

        On<MessageDto>(LiveEvents.MessageCreated);
        On<MessageEditedDto>(LiveEvents.MessageUpdated);
        On<Guid>(LiveEvents.MessageDeleted);
        On<ReactionEventDto>(LiveEvents.ReactionAdded);
        On<ReactionEventDto>(LiveEvents.ReactionRemoved);
        return events.Reader;
    }

    private static async Task<T> NextAsync<T>(
        ChannelReader<(string Event, Guid AssignmentId, object Data)> events, string name, Guid assignmentId)
    {
        var next = await events.ReadAsync().AsTask().WaitAsync(Timeout);
        Assert.Equal((name, assignmentId), (next.Event, next.AssignmentId));
        return Assert.IsType<T>(next.Data);
    }

    [Fact]
    public async Task Notification_IsPushedToTheNotifiedUser()
    {
        var (app, project, anna) = await CreateAppAsync();
        using var _ = app;
        await using var connection = await ConnectAsync(app, "anna");
        var received = new TaskCompletionSource<NotificationDto>();
        connection.On<NotificationDto>(LiveEvents.Notification, received.SetResult);
        using var manager = await TestAuth.CreateLoggedInClientAsync(app, "manager");

        await manager.PutAsJsonAsync($"/api/assignments/{project.AssignmentId}/assignees",
            new AssignmentAssigneesUpdateDto { UserIds = [anna] });

        var notification = await received.Task.WaitAsync(Timeout);
        Assert.Equal(NotificationTypeNames.AssignmentAssigned, notification.Type);
        Assert.Equal(project.AssignmentId, notification.Items.Single().ResourceId);
        Assert.False(notification.IsRead);
    }

    [Fact]
    public async Task OpenAssignment_ReceivesMessagesAndReactions_UntilItIsLeft()
    {
        var (app, project, _) = await CreateAppAsync();
        using var __ = app;
        var id = project.AssignmentId;
        await using var open = await ConnectAsync(app, "anna");
        await using var notOpen = await ConnectAsync(app, "manager");
        var events = Listen(open);
        var otherEvents = Listen(notOpen);
        await open.InvokeAsync(nameof(LiveHub.JoinAssignment), id);
        using var bob = await TestAuth.CreateLoggedInClientAsync(app, "bob");

        await bob.PostAsJsonAsync($"/api/assignments/{id}/messages", new MessageCreateDto { Text = "Hi" });
        var created = await NextAsync<MessageDto>(events, LiveEvents.MessageCreated, id);
        Assert.Equal("Hi", created.Text);
        Assert.Equal("Bob", created.AuthorProfile.Name);

        await bob.PatchAsJsonAsync($"/api/messages/{created.Id}", new MessageUpdateDto { Text = "Hello" });
        Assert.Equal("Hello", (await NextAsync<MessageEditedDto>(events, LiveEvents.MessageUpdated, id)).Text);

        await bob.PostAsJsonAsync($"/api/messages/{created.Id}/reactions", new ReactionCreateDto { Emoji = "👍" });
        var reaction = await NextAsync<ReactionEventDto>(events, LiveEvents.ReactionAdded, id);
        Assert.Equal((created.Id, "👍"), (reaction.MessageId, reaction.Emoji));

        await bob.DeleteAsync($"/api/messages/{created.Id}/reactions?emoji={Uri.EscapeDataString("👍")}");
        await NextAsync<ReactionEventDto>(events, LiveEvents.ReactionRemoved, id);

        await bob.DeleteAsync($"/api/messages/{created.Id}");
        Assert.Equal(created.Id, await NextAsync<Guid>(events, LiveEvents.MessageDeleted, id));

        // after leaving only the one who still has it open gets the message
        await open.InvokeAsync(nameof(LiveHub.LeaveAssignment), id);
        await notOpen.InvokeAsync(nameof(LiveHub.JoinAssignment), id);
        await bob.PostAsJsonAsync($"/api/assignments/{id}/messages", new MessageCreateDto { Text = "Later" });

        // also proves that nothing came before joining
        Assert.Equal("Later", (await NextAsync<MessageDto>(otherEvents, LiveEvents.MessageCreated, id)).Text);
        Assert.False(events.TryRead(out var unexpected), unexpected.Event);
    }

    [Fact]
    public async Task JoinAssignment_StandardUserOutsideTheProject_IsRejected()
    {
        var (app, project, _) = await CreateAppAsync();
        using var __ = app;
        await using var connection = await ConnectAsync(app, "outsider");

        await Assert.ThrowsAsync<HubException>(() =>
            connection.InvokeAsync(nameof(LiveHub.JoinAssignment), project.AssignmentId));
    }

    [Fact]
    public async Task Connect_WithoutSession_IsRejected()
    {
        var (app, _, _) = await CreateAppAsync();
        using var __ = app;
        await using var connection = BuildConnection(app, cookie: null);

        await Assert.ThrowsAsync<HttpRequestException>(() => connection.StartAsync());
    }
}
