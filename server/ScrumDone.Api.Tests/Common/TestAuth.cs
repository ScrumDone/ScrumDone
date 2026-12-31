using System.Net.Http.Json;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Auth;
using Xunit;

namespace ScrumDone.Api.Tests.Common;

// Logowanie w testach endpointów, które wymagają sesji (np. autor notatki = zalogowany użytkownik)
internal static class TestAuth
{
    public const string Password = "StrongPass_1!";

    // Tworzy użytkownika z hasłem przez UserManager (hash hasła, znormalizowane pola) i zwraca jego Id.
    // Bez podanej roli użytkownik może się zalogować, ale endpointy wymagające roli zwrócą mu 403.
    public static async Task<Guid> SeedUserWithPasswordAsync(
        ScrumDoneApiFactory app, string userName, string name, string? role = null)
    {
        using var scope = app.Services.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<User>>();
        var user = new User { Name = name, UserName = userName, Email = $"{userName}@example.com", EmailConfirmed = true };

        var result = await userManager.CreateAsync(user, Password);
        Assert.True(result.Succeeded, string.Join(" ", result.Errors.Select(e => e.Description)));

        if (role is not null)
        {
            await AddToRoleAsync(app, user.Id, role);
        }

        return user.Id;
    }

    // Nadaje rolę (AppRoles.*) istniejącemu użytkownikowi; tworzy ją, jeśli test jej jeszcze nie dodał
    public static async Task AddToRoleAsync(ScrumDoneApiFactory app, Guid userId, string role)
    {
        using var scope = app.Services.CreateScope();
        var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole<Guid>>>();
        if (!await roleManager.RoleExistsAsync(role))
        {
            var created = await roleManager.CreateAsync(new IdentityRole<Guid>(role));
            Assert.True(created.Succeeded, string.Join(" ", created.Errors.Select(e => e.Description)));
        }

        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<User>>();
        var user = await userManager.FindByIdAsync(userId.ToString());
        var result = await userManager.AddToRoleAsync(user!, role);
        Assert.True(result.Succeeded, string.Join(" ", result.Errors.Select(e => e.Description)));
    }

    // Klient po zalogowaniu - HttpClient z WebApplicationFactory sam przechowuje ciasteczko sesji
    public static async Task<HttpClient> CreateLoggedInClientAsync(ScrumDoneApiFactory app, string userName)
    {
        var client = app.CreateClient();
        var response = await client.PostAsJsonAsync("/api/auth/login", new LoginDto { UserName = userName, Password = Password });
        response.EnsureSuccessStatusCode();
        return client;
    }

    // Admin nie musi być członkiem projektu, więc pasuje do testów, które nie sprawdzają uprawnień.
    // Uwaga: dodaje do bazy jednego użytkownika.
    public static async Task<HttpClient> CreateAdminClientAsync(ScrumDoneApiFactory app)
    {
        await SeedUserWithPasswordAsync(app, "test-admin", "Test Admin", AppRoles.Admin);
        return await CreateLoggedInClientAsync(app, "test-admin");
    }
}
