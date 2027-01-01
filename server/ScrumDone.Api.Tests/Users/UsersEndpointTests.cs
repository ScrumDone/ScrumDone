using System.Net;
using System.Net.Http.Json;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Auth;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Users;
using ScrumDone.Api.Tests.Common;
using Xunit;

namespace ScrumDone.Api.Tests.Users;

public class UsersEndpointTests
{
    private const string ValidPassword = "StrongPass_1!";

    // ─────────────────────────────────────────────────────────
    // Helpers
    // ─────────────────────────────────────────────────────────

    private static async Task<User> SeedUser(
        ScrumDoneApiFactory app,
        string userName = "johndoe",
        string email = "johndoe@example.com",
        string name = "John Doe",
        string password = ValidPassword)
    {
        using var scope = app.Services.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<User>>();

        var user = new User
        {
            Id = Guid.NewGuid(),
            Name = name,
            UserName = userName,
            Email = email,
            EmailConfirmed = true
        };

        var result = await userManager.CreateAsync(user, password);
        Assert.True(result.Succeeded, string.Join(" ", result.Errors.Select(e => e.Description)));

        return user;
    }

    private static async Task SeedUserWithPassword(
        ScrumDoneApiFactory app, string userName, string email, string password)
    {
        using var scope = app.Services.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<User>>();
        var result = await userManager.CreateAsync(
            new User { Name = "Existing", UserName = userName, Email = email, EmailConfirmed = true },
            password);
        Assert.True(result.Succeeded, string.Join(" ", result.Errors.Select(e => e.Description)));
    }

    private static async Task<HttpClient> CreateAuthenticatedClient(
        ScrumDoneApiFactory app,
        string userName = "johndoe",
        string password = ValidPassword)
    {
        var client = app.CreateClient();

        var loginDto = new LoginDto { UserName = userName, Password = password };
        var loginResponse = await client.PostAsJsonAsync("/api/auth/login", loginDto);
        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);

        return client;
    }

    private static Guid AddRole(AppDbContext db)
    {
        var id = Guid.NewGuid();
        var name = $"Role-{id:N}";
        db.Roles.Add(new IdentityRole<Guid>
        {
            Id = id,
            Name = name,
            NormalizedName = name.ToUpperInvariant()
        });
        return id;
    }

    private static StringContent Json(string raw) =>
        new(raw, Encoding.UTF8, "application/json");

    // ─────────────────────────────────────────────────────────
    // GET /api/users
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task GetUsers_OnlyCallerInDatabase_ReturnsOnlyCaller()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = await TestAuth.CreateAdminClientAsync(app);

        var response = await client.GetAsync("/api/users");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var page = await TestResponse.ReadJsonAsync<PagedResultDto<UserSummaryDto>>(response);
        var user = Assert.Single(page.Items);
        Assert.Equal("Test Admin", user.Name);
        Assert.Equal(1, page.TotalCount);
        Assert.False(page.HasNextPage);
        Assert.False(page.HasPreviousPage);
    }

    [Fact]
    public async Task GetUsers_WithPaging_ReturnsPagedUsers()
    {
        using var app = new ScrumDoneApiFactory();
        var user1Id = Guid.NewGuid();
        var user2Id = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            db.Users.AddRange(
                new User { Id = user1Id, Name = "Alice Developer", Email = "test1@example.com", UserName = "test1@example.com" },
                new User { Id = user2Id, Name = "Bob ScrumMaster", Email = "test2@example.com", UserName = "test2example.com" }
            );
            return Task.CompletedTask;
        });

        using var client = await TestAuth.CreateAdminClientAsync(app);

        var response = await client.GetAsync("/api/users?page=1&limit=1");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var page = await TestResponse.ReadJsonAsync<PagedResultDto<UserSummaryDto>>(response);
        Assert.Equal(1, page.Page);
        Assert.Equal(1, page.PageSize);
        Assert.Equal(3, page.TotalCount); // two seeded users + the logged-in admin
        Assert.Equal(3, page.TotalPages);
        Assert.True(page.HasNextPage);
        Assert.False(page.HasPreviousPage);

        var user = Assert.Single(page.Items);
        Assert.NotEqual(Guid.Empty, user.Id);
        Assert.False(string.IsNullOrEmpty(user.Name));
    }

    [Fact]
    public async Task GetUsers_SecondPage_HasPreviousPage()
    {
        using var app = new ScrumDoneApiFactory();

        await app.SeedDatabaseAsync(db =>
        {
            db.Users.AddRange(
                new User { Id = Guid.NewGuid(), Name = "Alice Developer", Email = "test1@example.com", UserName = "test1@example.com" },
                new User { Id = Guid.NewGuid(), Name = "Bob ScrumMaster", Email = "test2@example.com", UserName = "test2example.com" }
            );
            return Task.CompletedTask;
        });

        using var client = await TestAuth.CreateAdminClientAsync(app);

        var response = await client.GetAsync("/api/users?page=2&limit=2");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var page = await TestResponse.ReadJsonAsync<PagedResultDto<UserSummaryDto>>(response);
        Assert.True(page.HasPreviousPage);
        Assert.False(page.HasNextPage);
        Assert.Single(page.Items); // third of three users (two seeded + the logged-in admin)
    }

    [Fact]
    public async Task GetUsers_WithInvalidPaging_ReturnsBadRequestProblem()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = await TestAuth.CreateAdminClientAsync(app);

        var response = await client.GetAsync("/api/users?page=0&limit=101");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ValidationProblemDetails>(response);
        Assert.Equal(400, problem.Status);

        Assert.True(
            TestResponse.HasValidationError(problem, "Page") ||
            TestResponse.HasValidationError(problem, "Limit"));
    }

    // ─────────────────────────────────────────────────────────
    // GET /api/users/{id}
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task GetUser_ExistingId_ReturnsUserSummaryDto()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, userName: "targetuser", email: "target@example.com", name: "Target User");
        using var client = await TestAuth.CreateAdminClientAsync(app);

        var response = await client.GetAsync($"/api/users/{user.Id}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var result = await TestResponse.ReadJsonAsync<UserSummaryDto>(response);
        Assert.NotNull(result);
        Assert.Equal(user.Id, result.Id);
        Assert.Equal("Target User", result.Name);
    }

    [Fact]
    public async Task GetUser_NonExistentId_ReturnsNotFoundProblem()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = await TestAuth.CreateAdminClientAsync(app);

        var response = await client.GetAsync($"/api/users/{Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ProblemDetails>(response);
        Assert.Equal(404, problem.Status);
    }

    // ─────────────────────────────────────────────────────────
    // GET /api/users/current
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task GetCurrentUser_Unauthenticated_ReturnsUnauthorized()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = app.CreateClient();

        var response = await client.GetAsync("/api/users/current");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task GetCurrentUser_AuthenticatedUser_ReturnsUserDetails()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, userName: "alice", email: "alice@example.com", name: "Alice Wonderland");
        await TestAuth.AddToRoleAsync(app, user.Id, AppRoles.Standard);
        using var client = await CreateAuthenticatedClient(app, "alice");

        var response = await client.GetAsync("/api/users/current");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var result = await TestResponse.ReadJsonAsync<UserSummaryDto>(response);
        Assert.NotNull(result);
        Assert.Equal(user.Id, result.Id);
        Assert.Equal("Alice Wonderland", result.Name);
        Assert.Null(result.ProfilePictureUrl);
    }

    // ─────────────────────────────────────────────────────────
    // PATCH /api/users/current
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task EditCurrentUser_Unauthenticated_ReturnsUnauthorized()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = app.CreateClient();

        var response = await client.PatchAsync("/api/users/current", Json("{\"Name\":\"New Name\"}"));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task EditCurrentUser_UpdateName_UpdatesNameAndPreservesOtherFields()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, userName: "bob", name: "Original Bob");
        await TestAuth.AddToRoleAsync(app, user.Id, AppRoles.Standard);
        using var client = await CreateAuthenticatedClient(app, "bob");

        var response = await client.PatchAsync("/api/users/current", Json("{\"Name\":\"Updated Bob\"}"));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var updated = await TestResponse.ReadJsonAsync<UserSummaryDto>(response);
        Assert.Equal("Updated Bob", updated.Name);

        using var scope = app.Services.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<User>>();
        var dbUser = await userManager.FindByIdAsync(user.Id.ToString());
        Assert.NotNull(dbUser);
        Assert.Equal("Updated Bob", dbUser!.Name);
    }

    [Fact]
    public async Task EditCurrentUser_EmptyName_ReturnsBadRequestProblem()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, userName: "eve", name: "Eve");
        await TestAuth.AddToRoleAsync(app, user.Id, AppRoles.Standard);
        using var client = await CreateAuthenticatedClient(app, "eve");

        var response = await client.PatchAsync("/api/users/current", Json("{\"Name\":\"\"}"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ValidationProblemDetails>(response);
        Assert.Equal(400, problem.Status);
        Assert.True(TestResponse.HasValidationError(problem, "Name"));
    }

    // ─────────────────────────────────────────────────────────
    // PATCH /api/users/{id}  — admin edit (was /{id}/admin)
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task AdminEditUser_WithValidName_UpdatesNameOnly()
    {
        using var app = new ScrumDoneApiFactory();
        var targetUser = await SeedUser(app, userName: "employee", email: "emp@example.com", name: "Old Name");
        using var client = await TestAuth.CreateAdminClientAsync(app);

        var response = await client.PatchAsync($"/api/users/{targetUser.Id}", Json("{\"Name\":\"Admin Updated Name\"}"));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var updated = await TestResponse.ReadJsonAsync<UserSummaryDto>(response);
        Assert.Equal(targetUser.Id, updated.Id);
        Assert.Equal("Admin Updated Name", updated.Name);

        using var scope = app.Services.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<User>>();
        var dbUser = await userManager.FindByIdAsync(targetUser.Id.ToString());
        Assert.Equal("Admin Updated Name", dbUser!.Name);
        Assert.Equal("employee", dbUser.UserName);        // unchanged
        Assert.Equal("emp@example.com", dbUser.Email);    // unchanged
    }

    [Fact]
    public async Task AdminEditUser_WithValidUserName_UpdatesUserNameOnly()
    {
        using var app = new ScrumDoneApiFactory();
        var targetUser = await SeedUser(app, userName: "oldusername", email: "emp@example.com", name: "Emp Name");
        using var client = await TestAuth.CreateAdminClientAsync(app);

        var response = await client.PatchAsync($"/api/users/{targetUser.Id}", Json("{\"UserName\":\"newusername\"}"));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        using var scope = app.Services.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<User>>();
        var dbUser = await userManager.FindByIdAsync(targetUser.Id.ToString());
        Assert.Equal("newusername", dbUser!.UserName);
        Assert.Equal("Emp Name", dbUser.Name);          // unchanged
        Assert.Equal("emp@example.com", dbUser.Email);  // unchanged
    }

    [Fact]
    public async Task AdminEditUser_WithValidEmail_UpdatesEmailOnly()
    {
        using var app = new ScrumDoneApiFactory();
        var targetUser = await SeedUser(app, userName: "empid", email: "old@example.com", name: "Emp Name");
        using var client = await TestAuth.CreateAdminClientAsync(app);

        var response = await client.PatchAsync($"/api/users/{targetUser.Id}", Json("{\"Email\":\"new@example.com\"}"));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        using var scope = app.Services.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<User>>();
        var dbUser = await userManager.FindByIdAsync(targetUser.Id.ToString());
        Assert.Equal("new@example.com", dbUser!.Email);
        Assert.Equal("empid", dbUser.UserName);   // unchanged
        Assert.Equal("Emp Name", dbUser.Name);    // unchanged
    }

    [Fact]
    public async Task AdminEditUser_WithAllFields_UpdatesAll()
    {
        using var app = new ScrumDoneApiFactory();
        var targetUser = await SeedUser(app, userName: "oldid", email: "old@example.com", name: "Old Name");
        using var client = await TestAuth.CreateAdminClientAsync(app);

        var response = await client.PatchAsync(
            $"/api/users/{targetUser.Id}",
            Json("{\"Name\":\"New Name\",\"UserName\":\"newid\",\"Email\":\"new@example.com\"}"));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        using var scope = app.Services.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<User>>();
        var dbUser = await userManager.FindByIdAsync(targetUser.Id.ToString());
        Assert.Equal("New Name", dbUser!.Name);
        Assert.Equal("newid", dbUser.UserName);
        Assert.Equal("new@example.com", dbUser.Email);
    }

    [Fact]
    public async Task AdminEditUser_WithEmptyName_ReturnsBadRequestProblem()
    {
        using var app = new ScrumDoneApiFactory();
        var targetUser = await SeedUser(app, userName: "employee2", email: "emp2@example.com", name: "Valid Name");
        using var client = await TestAuth.CreateAdminClientAsync(app);

        var response = await client.PatchAsync($"/api/users/{targetUser.Id}", Json("{\"Name\":\"\"}"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ValidationProblemDetails>(response);
        Assert.Equal(400, problem.Status);
        Assert.True(TestResponse.HasValidationError(problem, "Name"));
    }

    [Fact]
    public async Task AdminEditUser_WithNameExceeding50Chars_ReturnsBadRequestProblem()
    {
        using var app = new ScrumDoneApiFactory();
        var targetUser = await SeedUser(app, userName: "longname", email: "long@example.com");
        using var client = await TestAuth.CreateAdminClientAsync(app);

        var longName = new string('A', 51);
        var response = await client.PatchAsync(
            $"/api/users/{targetUser.Id}",
            Json($"{{\"Name\":\"{longName}\"}}"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ValidationProblemDetails>(response);
        Assert.Equal(400, problem.Status);
        Assert.True(TestResponse.HasValidationError(problem, "Name"));
    }

    [Fact]
    public async Task AdminEditUser_NonExistentId_ReturnsNotFoundProblem()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = await TestAuth.CreateAdminClientAsync(app);

        var response = await client.PatchAsync($"/api/users/{Guid.NewGuid()}", Json("{\"Name\":\"Ghost User\"}"));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ProblemDetails>(response);
        Assert.Equal(404, problem.Status);
    }

    [Fact]
    public async Task AdminEditUser_WithDuplicateUserName_ReturnsConflict()
    {
        using var app = new ScrumDoneApiFactory();
        var targetUser = await SeedUser(app, userName: "targetone", email: "t1@example.com");
        await SeedUser(app, userName: "alreadyexists", email: "t2@example.com");
        using var client = await TestAuth.CreateAdminClientAsync(app);

        var response = await client.PatchAsync(
            $"/api/users/{targetUser.Id}",
            Json("{\"UserName\":\"alreadyexists\"}"));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);

        using var scope = app.Services.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<User>>();
        var dbUser = await userManager.FindByIdAsync(targetUser.Id.ToString());
        Assert.Equal("targetone", dbUser!.UserName); // unchanged
    }

    [Fact]
    public async Task AdminEditUser_WithDuplicateEmail_ReturnsConflict()
    {
        using var app = new ScrumDoneApiFactory();
        var targetUser = await SeedUser(app, userName: "targettwo", email: "t3@example.com");
        await SeedUser(app, userName: "other", email: "occupied@example.com");
        using var client = await TestAuth.CreateAdminClientAsync(app);

        var response = await client.PatchAsync(
            $"/api/users/{targetUser.Id}",
            Json("{\"Email\":\"occupied@example.com\"}"));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);

        using var scope = app.Services.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<User>>();
        var dbUser = await userManager.FindByIdAsync(targetUser.Id.ToString());
        Assert.Equal("t3@example.com", dbUser!.Email); // unchanged
    }

    // ─────────────────────────────────────────────────────────
    // PUT /api/users/{id}/block  (was PATCH /block/{id})
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task BlockUser_ExistingId_LocksUserOutAndLoginReturnsBadRequest()
    {
        using var app = new ScrumDoneApiFactory();
        await SeedUserWithPassword(app, "toblock", "toblock@example.com", ValidPassword);

        Guid targetUserId;
        using (var scope = app.Services.CreateScope())
        {
            var userManager = scope.ServiceProvider.GetRequiredService<UserManager<User>>();
            var user = await userManager.FindByNameAsync("toblock");
            targetUserId = user!.Id;
        }

        using var client = await TestAuth.CreateAdminClientAsync(app);

        // 1. Block via new PUT route
        var blockResponse = await client.PutAsync($"/api/users/{targetUserId}/block", null);
        Assert.Equal(HttpStatusCode.OK, blockResponse.StatusCode);

        // 2. Verify DB state — lockout end should be far in the future
        using (var scope = app.Services.CreateScope())
        {
            var userManager = scope.ServiceProvider.GetRequiredService<UserManager<User>>();
            var user = await userManager.FindByIdAsync(targetUserId.ToString());
            Assert.NotNull(user);
            Assert.True(await userManager.GetLockoutEnabledAsync(user!));
            var lockoutEnd = await userManager.GetLockoutEndDateAsync(user!);
            Assert.NotNull(lockoutEnd);
            Assert.True(lockoutEnd > DateTimeOffset.UtcNow.AddYears(100));
        }

        // 3. Login must fail — now generically 400, no longer 409 "User is blocked"
        var loginDto = new LoginDto { UserName = "toblock", Password = ValidPassword };
        using var blockedClient = app.CreateClient(); // separate client, without the admin's cookie
        var loginResponse = await blockedClient.PostAsJsonAsync("/api/auth/login", loginDto);

        Assert.Equal(HttpStatusCode.BadRequest, loginResponse.StatusCode);
        Assert.False(loginResponse.Headers.Contains("Set-Cookie"));
    }

    // ─────────────────────────────────────────────────────────
    // PATCH /api/users/remove/{id}  (unchanged)
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task RemoveUser_NonExistentId_ReturnsNotFoundProblem()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = app.CreateClient();

        var response = await client.PatchAsync($"/api/users/remove/{Guid.NewGuid()}", null);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ProblemDetails>(response);
        Assert.Equal(404, problem.Status);
    }

    // ─────────────────────────────────────────────────────────
    // PUT /api/users/{id}/roles  — now returns RoleDto list
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task PutRoles_ValidRoles_ReturnsAssignedRoles()
    {
        using var app = new ScrumDoneApiFactory();
        var targetUser = await SeedUser(app, userName: "roleuser", email: "roles@example.com");
        Guid roleA = Guid.Empty;
        Guid roleB = Guid.Empty;

        await app.SeedDatabaseAsync(async db =>
        {
            roleA = AddRole(db);
            roleB = AddRole(db);
            await db.SaveChangesAsync();
        });

        using var client = await TestAuth.CreateAdminClientAsync(app);
        var dto = new UserAddRolesDto
        {
            RolesIds = new List<Guid> { roleA, roleB }
        };

        var response = await client.PutAsJsonAsync($"/api/users/{targetUser.Id}/roles", dto);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        // Response body must contain the assigned roles
        var assignedRoles = await TestResponse.ReadJsonAsync<List<RoleDto>>(response);
        Assert.NotNull(assignedRoles);
        Assert.Equal(2, assignedRoles.Count);
        Assert.Contains(assignedRoles, r => r.Id == roleA);
        Assert.Contains(assignedRoles, r => r.Id == roleB);

        // And DB state matches
        using var scope = app.Services.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<User>>();
        var dbUser = await userManager.FindByIdAsync(targetUser.Id.ToString());
        var roles = await userManager.GetRolesAsync(dbUser!);
        Assert.Equal(2, roles.Count);
    }

    [Fact]
    public async Task PutRoles_ReplacesRoles_AssignsProvidedAndRemovesUnlisted()
    {
        using var app = new ScrumDoneApiFactory();
        var targetUser = await SeedUser(app, userName: "replaceuser", email: "replace@example.com");
        Guid roleToKeepId = Guid.Empty;
        Guid roleToRemoveId = Guid.Empty;
        Guid roleToAddId = Guid.Empty;

        await app.SeedDatabaseAsync(async db =>
        {
            roleToKeepId = AddRole(db);
            roleToRemoveId = AddRole(db);
            roleToAddId = AddRole(db);
            await db.SaveChangesAsync();
        });

        string keepRoleName = "";
        string removeRoleName = "";
        string addRoleName = "";

        using (var scope = app.Services.CreateScope())
        {
            var userManager = scope.ServiceProvider.GetRequiredService<UserManager<User>>();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var dbUser = await userManager.FindByIdAsync(targetUser.Id.ToString());

            var roleKeep = await db.Roles.FindAsync(roleToKeepId);
            var roleRemove = await db.Roles.FindAsync(roleToRemoveId);
            var roleAdd = await db.Roles.FindAsync(roleToAddId);

            keepRoleName = roleKeep!.Name!;
            removeRoleName = roleRemove!.Name!;
            addRoleName = roleAdd!.Name!;

            await userManager.AddToRolesAsync(dbUser!, new[] { keepRoleName, removeRoleName });
        }

        using var client = await TestAuth.CreateAdminClientAsync(app);

        var dto = new UserAddRolesDto
        {
            RolesIds = new List<Guid> { roleToKeepId, roleToAddId }
        };

        var response = await client.PutAsJsonAsync($"/api/users/{targetUser.Id}/roles", dto);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var assignedRoles = await TestResponse.ReadJsonAsync<List<RoleDto>>(response);
        Assert.NotNull(assignedRoles);
        Assert.Equal(2, assignedRoles.Count);
        Assert.Contains(assignedRoles, r => r.Id == roleToKeepId);
        Assert.Contains(assignedRoles, r => r.Id == roleToAddId);
        Assert.DoesNotContain(assignedRoles, r => r.Id == roleToRemoveId);

        using (var scope = app.Services.CreateScope())
        {
            var userManager = scope.ServiceProvider.GetRequiredService<UserManager<User>>();
            var dbUser = await userManager.FindByIdAsync(targetUser.Id.ToString());
            var currentRoles = await userManager.GetRolesAsync(dbUser!);

            Assert.Equal(2, currentRoles.Count);
            Assert.Contains(keepRoleName, currentRoles);
            Assert.Contains(addRoleName, currentRoles);
            Assert.DoesNotContain(removeRoleName, currentRoles);
        }
    }

    [Fact]
    public async Task PutRoles_EmptyList_ReturnsBadRequestProblem()
    {
        using var app = new ScrumDoneApiFactory();
        var targetUser = await SeedUser(app, userName: "emptyrolesuser", email: "emptyroles@example.com");
        using var client = await TestAuth.CreateAdminClientAsync(app);

        var dto = new UserAddRolesDto { RolesIds = new List<Guid>() };

        var response = await client.PutAsJsonAsync($"/api/users/{targetUser.Id}/roles", dto);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ValidationProblemDetails>(response);
        Assert.Equal(400, problem.Status);
        Assert.True(TestResponse.HasValidationError(problem, "RolesIds"));
    }

    [Fact]
    public async Task PutRoles_NonExistentUser_ReturnsNotFoundProblem()
    {
        using var app = new ScrumDoneApiFactory();
        Guid roleId = Guid.Empty;

        await app.SeedDatabaseAsync(async db =>
        {
            roleId = AddRole(db);
            await db.SaveChangesAsync();
        });

        using var client = await TestAuth.CreateAdminClientAsync(app);
        var dto = new UserAddRolesDto { RolesIds = new List<Guid> { roleId } };

        var response = await client.PutAsJsonAsync($"/api/users/{Guid.NewGuid()}/roles", dto);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ProblemDetails>(response);
        Assert.Equal(404, problem.Status);
    }

    [Fact]
    public async Task PutRoles_NonExistentRole_ReturnsNotFoundOrBadRequest()
    {
        using var app = new ScrumDoneApiFactory();
        var targetUser = await SeedUser(app, userName: "badroleuser", email: "badrole@example.com");
        using var client = await TestAuth.CreateAdminClientAsync(app);

        var dto = new UserAddRolesDto { RolesIds = new List<Guid> { Guid.NewGuid() } };

        var response = await client.PutAsJsonAsync($"/api/users/{targetUser.Id}/roles", dto);

        Assert.True(
            response.StatusCode == HttpStatusCode.NotFound || response.StatusCode == HttpStatusCode.BadRequest,
            $"Expected 404 or 400, but got {response.StatusCode}");
    }

    // ─────────────────────────────────────────────────────────
    // GET /api/users/{id}/roles + blokada odebrania sobie roli Admin
    // ─────────────────────────────────────────────────────────

    private static async Task<Guid> SeedNamedRole(ScrumDoneApiFactory app, string name)
    {
        var id = Guid.NewGuid();
        await app.SeedDatabaseAsync(async db =>
        {
            db.Roles.Add(new IdentityRole<Guid> { Id = id, Name = name, NormalizedName = name.ToUpperInvariant() });
            await db.SaveChangesAsync();
        });
        return id;
    }

    private static async Task AddUserToRoles(ScrumDoneApiFactory app, User user, params string[] roles)
    {
        using var scope = app.Services.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<User>>();
        var dbUser = await userManager.FindByIdAsync(user.Id.ToString());
        var result = await userManager.AddToRolesAsync(dbUser!, roles);
        Assert.True(result.Succeeded, string.Join(" ", result.Errors.Select(e => e.Description)));
    }

    private static async Task<IList<string>> GetDbRoles(ScrumDoneApiFactory app, Guid userId)
    {
        using var scope = app.Services.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<User>>();
        var dbUser = await userManager.FindByIdAsync(userId.ToString());
        return await userManager.GetRolesAsync(dbUser!);
    }

    [Fact]
    public async Task GetRolesOfUser_ExistingUser_ReturnsCurrentRoles()
    {
        using var app = new ScrumDoneApiFactory();
        var adminRoleId = await SeedNamedRole(app, "Admin");
        var pmRoleId = await SeedNamedRole(app, "ProjectManager");
        await SeedNamedRole(app, "StandardUser");
        var user = await SeedUser(app, userName: "rolesreader", email: "rolesreader@example.com");
        await AddUserToRoles(app, user, "Admin", "ProjectManager");

        using var client = await TestAuth.CreateAdminClientAsync(app);
        var response = await client.GetAsync($"/api/users/{user.Id}/roles");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var roles = await TestResponse.ReadJsonAsync<List<RoleDto>>(response);
        Assert.Equal(2, roles.Count);
        Assert.Contains(roles, r => r.Id == adminRoleId && r.Name == "Admin");
        Assert.Contains(roles, r => r.Id == pmRoleId && r.Name == "ProjectManager");
    }

    [Fact]
    public async Task GetRolesOfUser_NonExistentUser_ReturnsNotFoundProblem()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = await TestAuth.CreateAdminClientAsync(app);

        var response = await client.GetAsync($"/api/users/{Guid.NewGuid()}/roles");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        var problem = await TestResponse.ReadJsonAsync<ProblemDetails>(response);
        Assert.Equal(404, problem.Status);
    }

    [Fact]
    public async Task PutRoles_RemovingOwnAdminRole_ReturnsBadRequestAndKeepsRoles()
    {
        using var app = new ScrumDoneApiFactory();
        await SeedNamedRole(app, "Admin");
        var standardRoleId = await SeedNamedRole(app, "StandardUser");
        var me = await SeedUser(app, userName: "selfadmin", email: "selfadmin@example.com");
        await AddUserToRoles(app, me, "Admin");
        using var client = await CreateAuthenticatedClient(app, "selfadmin");

        var dto = new UserAddRolesDto { RolesIds = new List<Guid> { standardRoleId } };
        var response = await client.PutAsJsonAsync($"/api/users/{me.Id}/roles", dto);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await TestResponse.ReadJsonAsync<ProblemDetails>(response);
        Assert.Equal("You cannot remove your own Admin role.", problem.Detail);

        // Nic się nie zmieniło: dalej tylko Admin, StandardUser nie został dodany.
        var roles = await GetDbRoles(app, me.Id);
        Assert.Equal(new[] { "Admin" }, roles);
    }

    [Fact]
    public async Task PutRoles_OwnRolesKeepingAdmin_ReturnsOk()
    {
        using var app = new ScrumDoneApiFactory();
        var adminRoleId = await SeedNamedRole(app, "Admin");
        var pmRoleId = await SeedNamedRole(app, "ProjectManager");
        var me = await SeedUser(app, userName: "selfadmin2", email: "selfadmin2@example.com");
        await AddUserToRoles(app, me, "Admin");
        using var client = await CreateAuthenticatedClient(app, "selfadmin2");

        var dto = new UserAddRolesDto { RolesIds = new List<Guid> { adminRoleId, pmRoleId } };
        var response = await client.PutAsJsonAsync($"/api/users/{me.Id}/roles", dto);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var roles = await GetDbRoles(app, me.Id);
        Assert.Contains("Admin", roles);
        Assert.Contains("ProjectManager", roles);
    }

    [Fact]
    public async Task PutRoles_RemovingAdminFromOtherUser_ReturnsOk()
    {
        using var app = new ScrumDoneApiFactory();
        await SeedNamedRole(app, "Admin");
        var standardRoleId = await SeedNamedRole(app, "StandardUser");
        var me = await SeedUser(app, userName: "adminme", email: "adminme@example.com");
        var other = await SeedUser(app, userName: "adminother", email: "adminother@example.com");
        await AddUserToRoles(app, me, "Admin");
        await AddUserToRoles(app, other, "Admin");
        using var client = await CreateAuthenticatedClient(app, "adminme");

        var dto = new UserAddRolesDto { RolesIds = new List<Guid> { standardRoleId } };
        var response = await client.PutAsJsonAsync($"/api/users/{other.Id}/roles", dto);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var roles = await GetDbRoles(app, other.Id);
        Assert.Equal(new[] { "StandardUser" }, roles);
    }
}
