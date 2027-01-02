using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Assignments;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Files;
using ScrumDone.Api.DTOs.Messages;
using ScrumDone.Api.DTOs.Notifications;
using ScrumDone.Api.DTOs.Projects;
using ScrumDone.Api.Services;
using ScrumDone.Api.Tests.Common;
using ScrumDone.Api.Tests.Permissions;
using Xunit;

namespace ScrumDone.Api.Tests.Notifications;

// Who is notified about what, and above all who is not.
// Runs on a real Postgres (Docker has to be running), so that the recipient queries are really translated to SQL.
public class NotificationsTests(PostgresFixture postgres) : IClassFixture<PostgresFixture>
{
    // ─────────────────────────────────────────────────────────
    // Helpers
    // ─────────────────────────────────────────────────────────

    // manager, anna and bob are members of the project, outsider is not. Nobody is assigned to the seeded task.
    private sealed record Setup(
        ScrumDoneApiFactory App, SeededProject Project, Guid Manager, Guid Anna, Guid Bob, Guid Outsider, Guid BlockedStatusId)
        : IDisposable
    {
        public string TaskUrl => $"/api/assignments/{Project.AssignmentId}";

        public Task<HttpClient> LoginAsync(string userName) => TestAuth.CreateLoggedInClientAsync(App, userName);

        // types of all notifications of the user
        public Task<List<string>> TypesAsync(Guid userId) => PermissionSeed.QueryAsync(App, db =>
            db.Notifications.Where(n => n.NotifiedId == userId).OrderBy(n => n.CreatedAt).Select(n => n.NotificationType.Name).ToListAsync());

        // what the notifications of the user mention, oldest notification first
        public async Task<List<NotificationItemDto>> ItemsAsync(string userName)
        {
            using var client = await LoginAsync(userName);
            var page = await client.GetFromJsonAsync<PagedResultDto<NotificationDto>>("/api/notifications");
            return page!.Items.Reverse().SelectMany(n => n.Items).ToList();
        }

        public Task AssignAsync(params Guid[] userIds) => App.SeedDatabaseAsync(db =>
        {
            db.AssignmentUserMTMTable.AddRange(userIds.Select(id =>
                new AssignmentUserMTMRelation { AssignmentId = Project.AssignmentId, UserId = id }));
            return Task.CompletedTask;
        });

        public async Task<Guid> AddMessageAsync(Guid authorId)
        {
            var id = Guid.NewGuid();
            await App.SeedDatabaseAsync(db =>
            {
                db.Messages.Add(new Message { Id = id, Text = "Hi", AuthorId = authorId, AssignmentId = Project.AssignmentId });
                return Task.CompletedTask;
            });
            return id;
        }

        public void Dispose() => App.Dispose();
    }

    private static readonly string[] TypeNames = typeof(NotificationTypeNames).GetFields()
        .Select(f => (string)f.GetRawConstantValue()!).ToArray();

    private static NotificationItemDto AssignmentItem(Guid id, string name) =>
        new(NotificationResourceType.Assignment, id, name, null, null);

    private async Task<Setup> CreateAsync()
    {
        var app = new ScrumDoneApiFactory(postgres.ConnectionString);
        var blockedId = Guid.NewGuid();
        await app.SeedDatabaseAsync(db =>
        {
            foreach (var name in TypeNames)
                db.NotificationTypes.Add(new NotificationType { Name = name, HexColor = "#000000" });
            db.AssignmentStatuses.Add(new AssignmentStatus { Id = blockedId, Name = "Blocked", HexColor = "#FF0000", Order = 4 });
            return Task.CompletedTask;
        });

        var manager = await TestAuth.SeedUserWithPasswordAsync(app, "manager", "Manager", AppRoles.Manager);
        var anna = await TestAuth.SeedUserWithPasswordAsync(app, "anna", "Anna", AppRoles.Standard);
        var bob = await TestAuth.SeedUserWithPasswordAsync(app, "bob", "Bob", AppRoles.Standard);
        var outsider = await TestAuth.SeedUserWithPasswordAsync(app, "outsider", "Outsider", AppRoles.Standard);
        var project = await PermissionSeed.SeedProjectAsync(app, "P", manager, anna, bob);

        return new Setup(app, project, manager, anna, bob, outsider, blockedId);
    }

    // ─────────────────────────────────────────────────────────
    // Assignments
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task UpdateAssignees_NotifiesOnlyAddedAndRemovedPeople()
    {
        using var s = await CreateAsync();
        await s.AssignAsync(s.Anna);
        using var client = await s.LoginAsync("manager");

        // the manager also assigns themselves, which needs no notification
        await client.PutAsJsonAsync($"{s.TaskUrl}/assignees", new AssignmentAssigneesUpdateDto { UserIds = [s.Anna, s.Bob, s.Manager] });
        Assert.Empty(await s.TypesAsync(s.Anna));

        await client.PutAsJsonAsync($"{s.TaskUrl}/assignees", new AssignmentAssigneesUpdateDto { UserIds = [s.Bob, s.Manager] });

        Assert.Equal([NotificationTypeNames.AssignmentUnassigned], await s.TypesAsync(s.Anna));
        Assert.Equal([NotificationTypeNames.AssignmentAssigned], await s.TypesAsync(s.Bob));
        Assert.Empty(await s.TypesAsync(s.Manager));
    }

    [Fact]
    public async Task CreateAndDeleteAssignment_NotifiesAssignees()
    {
        using var s = await CreateAsync();
        using var client = await s.LoginAsync("manager");

        var response = await client.PostAsJsonAsync("/api/assignments",
            new AssignmentCreateDto { Name = "New", ProjectId = s.Project.ProjectId, AssigneeIds = [s.Anna] });
        var created = await TestResponse.ReadJsonAsync<AssignmentDetailDto>(response);
        await client.DeleteAsync($"/api/assignments/{created.Id}");

        Assert.Equal([NotificationTypeNames.AssignmentAssigned, NotificationTypeNames.AssignmentDeleted], await s.TypesAsync(s.Anna));
        // a deleted assignment leads to its project
        Assert.Equal(
            [AssignmentItem(created.Id, "New"), new(NotificationResourceType.Assignment, null, "New", null, s.Project.ProjectId)],
            await s.ItemsAsync("anna"));
        Assert.Empty(await s.TypesAsync(s.Bob));
    }

    [Fact]
    public async Task Assign_PersonOutsideTheProject_ReturnsBadRequest()
    {
        using var s = await CreateAsync();
        using var client = await s.LoginAsync("manager");

        var updated = await client.PutAsJsonAsync($"{s.TaskUrl}/assignees",
            new AssignmentAssigneesUpdateDto { UserIds = [s.Anna, s.Outsider] });
        var created = await client.PostAsJsonAsync("/api/assignments",
            new AssignmentCreateDto { Name = "New", ProjectId = s.Project.ProjectId, AssigneeIds = [s.Outsider] });

        Assert.Equal(HttpStatusCode.BadRequest, updated.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, created.StatusCode);
        Assert.Empty(await s.TypesAsync(s.Anna));
        Assert.Empty(await s.TypesAsync(s.Outsider));
    }

    [Fact]
    public async Task UpdateAssignment_DueDateChange_NotifiesAssigneesOnce_OtherFieldsNever()
    {
        using var s = await CreateAsync();
        await s.AssignAsync(s.Anna);
        using var client = await s.LoginAsync("manager");

        await client.PatchAsJsonAsync(s.TaskUrl, new { description = "New", timeEstimate = 5, statusId = s.Project.DoneStatusId });
        await client.PatchAsJsonAsync(s.TaskUrl, new { dueDate = "2030-01-01T00:00:00Z" });   // finished task
        Assert.Empty(await s.TypesAsync(s.Anna));

        await client.PatchAsJsonAsync(s.TaskUrl, new { statusId = s.Project.TodoStatusId });
        await client.PatchAsJsonAsync(s.TaskUrl, new { dueDate = "2030-01-02T00:00:00Z" });
        await client.PatchAsJsonAsync(s.TaskUrl, new { dueDate = "2030-01-03T00:00:00Z" });   // the unread one is reused

        Assert.Equal([NotificationTypeNames.AssignmentDueDateChanged], await s.TypesAsync(s.Anna));
        Assert.Empty(await s.TypesAsync(s.Bob));
    }

    [Fact]
    public async Task UpdateAssignment_Blocked_NotifiesProjectManagersOnly()
    {
        using var s = await CreateAsync();
        await s.AssignAsync(s.Anna, s.Bob);
        await TestAuth.SeedUserWithPasswordAsync(s.App, "other-manager", "Other", AppRoles.Manager);
        using var client = await s.LoginAsync("anna");

        await client.PatchAsJsonAsync(s.TaskUrl, new { statusId = s.BlockedStatusId });

        Assert.Equal([NotificationTypeNames.AssignmentBlocked], await s.TypesAsync(s.Manager));
        Assert.Equal(1, await PermissionSeed.QueryAsync(s.App, db => db.Notifications.CountAsync()));
    }

    // ─────────────────────────────────────────────────────────
    // Messages and reactions
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task Comment_NotifiesAssigneesExceptAuthor_AndRepeatedOnesAreMerged()
    {
        using var s = await CreateAsync();
        await s.AssignAsync(s.Anna, s.Bob);
        using var client = await s.LoginAsync("anna");

        var first = await TestResponse.ReadJsonAsync<MessageDto>(
            await client.PostAsJsonAsync($"{s.TaskUrl}/messages", new MessageCreateDto { Text = "One" }));
        var last = await TestResponse.ReadJsonAsync<MessageDto>(
            await client.PostAsJsonAsync($"{s.TaskUrl}/messages", new MessageCreateDto { Text = "Two" }));

        Assert.Empty(await s.TypesAsync(s.Anna));
        Assert.Empty(await s.TypesAsync(s.Manager));
        Assert.Equal([NotificationTypeNames.MessageCreated], await s.TypesAsync(s.Bob));

        // the merged one still leads to both comments; once it is read, the next comment makes a new one
        Assert.Equal(
            new[] { first.Id, last.Id }.Select(id =>
                new NotificationItemDto(NotificationResourceType.Message, id, "P task", s.Project.AssignmentId, null)),
            await s.ItemsAsync("bob"));
        using var bob = await s.LoginAsync("bob");
        await bob.PutAsync("/api/notifications/read-all", null);
        await client.PostAsJsonAsync($"{s.TaskUrl}/messages", new MessageCreateDto { Text = "Three" });
        Assert.Equal(2, (await s.TypesAsync(s.Bob)).Count);
    }

    [Fact]
    public async Task Reply_NotifiesParentAuthorOnce_EvenWhenAlsoAssigned()
    {
        using var s = await CreateAsync();
        await s.AssignAsync(s.Anna, s.Bob);
        var parentId = await s.AddMessageAsync(s.Bob);
        using var client = await s.LoginAsync("manager");

        await client.PostAsJsonAsync($"{s.TaskUrl}/messages", new MessageCreateDto { Text = "Reply", ParentMessageId = parentId });

        Assert.Equal([NotificationTypeNames.MessageReply], await s.TypesAsync(s.Bob));
        Assert.Equal([NotificationTypeNames.MessageCreated], await s.TypesAsync(s.Anna));
    }

    [Fact]
    public async Task Reaction_NotifiesMessageAuthorOnly_NotForOwnReactionNorAfterLeaving()
    {
        using var s = await CreateAsync();
        await s.AssignAsync(s.Anna);
        var bobsMessage = await s.AddMessageAsync(s.Bob);
        var outsidersMessage = await s.AddMessageAsync(s.Outsider);   // left the project after writing it
        using var bob = await s.LoginAsync("bob");
        using var manager = await s.LoginAsync("manager");

        await bob.PostAsJsonAsync($"/api/messages/{bobsMessage}/reactions", new ReactionCreateDto { Emoji = "👍" });
        Assert.Empty(await s.TypesAsync(s.Bob));

        foreach (var emoji in new[] { "👍", "🎉" })
            (await manager.PostAsJsonAsync($"/api/messages/{bobsMessage}/reactions", new ReactionCreateDto { Emoji = emoji }))
                .EnsureSuccessStatusCode();
        await manager.PostAsJsonAsync($"/api/messages/{outsidersMessage}/reactions", new ReactionCreateDto { Emoji = "👍" });

        Assert.Equal([NotificationTypeNames.MessageReaction], await s.TypesAsync(s.Bob));
        Assert.Equal(
            [new(NotificationResourceType.Message, bobsMessage, "P task", s.Project.AssignmentId, null)],
            await s.ItemsAsync("bob"));
        Assert.Empty(await s.TypesAsync(s.Anna));
        Assert.Empty(await s.TypesAsync(s.Outsider));
    }

    // ─────────────────────────────────────────────────────────
    // Projects and files
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task ProjectMembership_NotifiesOnlyThePersonConcerned()
    {
        using var s = await CreateAsync();
        await s.AssignAsync(s.Anna);
        using var client = await s.LoginAsync("manager");

        await client.PostAsync($"/api/projects/{s.Project.ProjectId}/members/{s.Outsider}", null);
        await client.DeleteAsync($"/api/projects/{s.Project.ProjectId}/members/{s.Anna}");   // also unassigns, silently
        (await client.PostAsJsonAsync("/api/projects", new ProjectCreateDto
        {
            Name = "Second", Description = "D", HexColor = "#112233", TeamMemberIds = [s.Manager, s.Outsider]
        })).EnsureSuccessStatusCode();

        Assert.Equal([NotificationTypeNames.ProjectMemberAdded, NotificationTypeNames.ProjectMemberAdded], await s.TypesAsync(s.Outsider));
        Assert.Equal([NotificationTypeNames.ProjectMemberRemoved], await s.TypesAsync(s.Anna));
        Assert.Equal(s.Project.ProjectId, (await s.ItemsAsync("outsider"))[0].ResourceId);
        Assert.Equal([new(NotificationResourceType.Project, null, "P", null, null)], await s.ItemsAsync("anna"));
        Assert.Empty(await s.TypesAsync(s.Bob));
        Assert.Empty(await s.TypesAsync(s.Manager));
    }

    [Theory]
    [InlineData(false, 1)]
    [InlineData(true, 0)] // everybody could already see it
    public async Task FileAccess_NotifiesNewViewersOfPrivateFilesOnly(bool isPublic, int expected)
    {
        using var s = await CreateAsync();
        var fileId = Guid.NewGuid();
        await s.App.SeedDatabaseAsync(db =>
        {
            db.Files.Add(new ScrumDone.Api.Data.File
            {
                Id = fileId, OldFileName = "plan.pdf", FilePath = "key", IsPublic = isPublic,
                AuthorId = s.Manager, ProjectId = s.Project.ProjectId
            });
            return Task.CompletedTask;
        });
        using var client = await s.LoginAsync("manager");

        (await client.PatchAsJsonAsync($"/api/files/{fileId}/access", new FileAccessUpdateDto { Add = [s.Anna] }))
            .EnsureSuccessStatusCode();
        await client.PatchAsJsonAsync($"/api/files/{fileId}/access", new FileAccessUpdateDto { Remove = [s.Anna] });

        Assert.Equal(expected, (await s.TypesAsync(s.Anna)).Count(t => t == NotificationTypeNames.FileShared));
        Assert.Equal(
            Enumerable.Repeat(new NotificationItemDto(NotificationResourceType.File, fileId, "plan.pdf", null, s.Project.ProjectId), expected),
            await s.ItemsAsync("anna"));
        Assert.Empty(await s.TypesAsync(s.Bob));
    }

    // ─────────────────────────────────────────────────────────
    // Deadline reminders
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task DeadlineReminders_OneSummaryPerDay_OnlyUnfinishedTasksDueTomorrow()
    {
        using var s = await CreateAsync();
        var zone = TimeZoneInfo.FindSystemTimeZoneById("Europe/Warsaw");
        var today = TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, zone).Date;
        DateTimeOffset At(int day, int hour) => new(TimeZoneInfo.ConvertTimeToUtc(today.AddDays(day).AddHours(hour), zone));

        await s.App.SeedDatabaseAsync(db =>
        {
            void Add(string name, DateTimeOffset due, Guid statusId, params Guid[] assignees) => db.Assignments.Add(new Assignment
            {
                Name = name, DueDate = due, StatusId = statusId, ProjectId = s.Project.ProjectId,
                Assignees = assignees.Select(id => new AssignmentUserMTMRelation { UserId = id }).ToList()
            });
            Add("First", At(1, 0), s.Project.TodoStatusId, s.Anna, s.Bob);
            Add("Second", At(1, 23), s.Project.TodoStatusId, s.Anna);
            Add("Finished", At(1, 12), s.Project.DoneStatusId, s.Bob, s.Manager);
            Add("Today", At(0, 23), s.Project.TodoStatusId, s.Bob, s.Manager);
            Add("Later", At(2, 0), s.Project.TodoStatusId, s.Bob, s.Manager);
            return Task.CompletedTask;
        });

        async Task RemindAsync(int hour)
        {
            using var scope = s.App.Services.CreateScope();
            await scope.ServiceProvider.GetRequiredService<INotificationsService>().SendDeadlineRemindersAsync(At(0, hour));
        }

        await RemindAsync(6);
        Assert.Empty(await s.TypesAsync(s.Anna));

        await RemindAsync(7);
        using (var bob = await s.LoginAsync("bob")) await bob.PutAsync("/api/notifications/read-all", null);
        await RemindAsync(8);

        Assert.Equal([NotificationTypeNames.AssignmentsDueTomorrow], await s.TypesAsync(s.Anna));
        Assert.Equal([NotificationTypeNames.AssignmentsDueTomorrow], await s.TypesAsync(s.Bob));
        Assert.Empty(await s.TypesAsync(s.Manager));

        // every task of the summary can be opened
        var items = await s.ItemsAsync("anna");
        Assert.Equal(["First", "Second"], items.Select(i => i.Name));
        using var anna = await s.LoginAsync("anna");
        foreach (var item in items)
            Assert.Equal(HttpStatusCode.OK, (await anna.GetAsync($"/api/assignments/{item.ResourceId}")).StatusCode);
    }

    // ─────────────────────────────────────────────────────────
    // /api/notifications
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task Notifications_UserSeesAndMarksOnlyTheirOwn()
    {
        using var s = await CreateAsync();
        using var manager = await s.LoginAsync("manager");
        using var anna = await s.LoginAsync("anna");
        using var bob = await s.LoginAsync("bob");
        await manager.PutAsJsonAsync($"{s.TaskUrl}/assignees", new AssignmentAssigneesUpdateDto { UserIds = [s.Anna] });

        var page = await anna.GetFromJsonAsync<PagedResultDto<NotificationDto>>("/api/notifications?isRead=false");
        var notification = Assert.Single(page!.Items);
        Assert.Equal(NotificationTypeNames.AssignmentAssigned, notification.Type);
        Assert.Equal([AssignmentItem(s.Project.AssignmentId, "P task")], notification.Items);
        Assert.Equal(s.Manager, notification.AuthorProfile!.Id);
        Assert.Empty((await bob.GetFromJsonAsync<PagedResultDto<NotificationDto>>("/api/notifications"))!.Items);

        Assert.Equal(HttpStatusCode.NotFound, (await bob.PutAsync($"/api/notifications/{notification.Id}/read", null)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await anna.PutAsync($"/api/notifications/{notification.Id}/read", null)).StatusCode);
        Assert.Equal(0, (await anna.GetFromJsonAsync<PagedResultDto<NotificationDto>>("/api/notifications?isRead=false"))!.TotalCount);
        Assert.Equal(1, (await anna.GetFromJsonAsync<PagedResultDto<NotificationDto>>("/api/notifications?isRead=true"))!.TotalCount);
        Assert.Equal(HttpStatusCode.BadRequest, (await anna.GetAsync("/api/notifications?limit=101")).StatusCode);
    }

    [Fact]
    public async Task Seeder_AddsEveryType()
    {
        using var s = await CreateAsync();
        await s.App.SeedDatabaseAsync(async db => db.NotificationTypes.RemoveRange(await db.NotificationTypes.ToListAsync()));

        using var scope = s.App.Services.CreateScope();
        var services = scope.ServiceProvider;
        await DatabaseProdSeeder.Seed(
            services.GetRequiredService<AppDbContext>(), services.GetRequiredService<UserManager<User>>(),
            services.GetRequiredService<RoleManager<IdentityRole<Guid>>>(), new User(), "");

        var seeded = await PermissionSeed.QueryAsync(s.App, db => db.NotificationTypes.Select(t => t.Name).ToListAsync());
        Assert.Equal(TypeNames.Order(), seeded.Order());
    }

    [Fact]
    public async Task BlockedUser_IsNotNotified()
    {
        using var s = await CreateAsync();
        await s.App.SeedDatabaseAsync(async db =>
            (await db.Users.SingleAsync(u => u.Id == s.Anna)).LockoutEnd = DateTimeOffset.MaxValue);
        using var client = await s.LoginAsync("manager");

        await client.PutAsJsonAsync($"{s.TaskUrl}/assignees", new AssignmentAssigneesUpdateDto { UserIds = [s.Anna] });

        Assert.Empty(await s.TypesAsync(s.Anna));
    }

    [Fact]
    public async Task FailedNotification_DoesNotBreakTheAction()
    {
        using var s = await CreateAsync();
        await s.App.SeedDatabaseAsync(async db => db.NotificationTypes.RemoveRange(await db.NotificationTypes.ToListAsync()));
        using var client = await s.LoginAsync("manager");

        var response = await client.PutAsJsonAsync($"{s.TaskUrl}/assignees", new AssignmentAssigneesUpdateDto { UserIds = [s.Anna] });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
