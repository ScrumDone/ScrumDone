using System.Net.Http.Json;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Auth;
using Xunit;

namespace ScrumDone.Api.Tests.Common;

// Logowanie w testach endpointów, które wymagają sesji (np. autor notatki = zalogowany użytkownik)
internal static class TestAuth
{
    public const string Password = "StrongPass_1!";

    // Tworzy użytkownika z hasłem przez UserManager (hash hasła, znormalizowane pola) i zwraca jego Id
    public static async Task<Guid> SeedUserWithPasswordAsync(ScrumDoneApiFactory app, string userName, string name)
    {
        using var scope = app.Services.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<User>>();
        var user = new User { Name = name, UserName = userName, Email = $"{userName}@example.com", EmailConfirmed = true };

        var result = await userManager.CreateAsync(user, Password);
        Assert.True(result.Succeeded, string.Join(" ", result.Errors.Select(e => e.Description)));

        return user.Id;
    }

    // Klient po zalogowaniu - HttpClient z WebApplicationFactory sam przechowuje ciasteczko sesji
    public static async Task<HttpClient> CreateLoggedInClientAsync(ScrumDoneApiFactory app, string userName)
    {
        var client = app.CreateClient();
        var response = await client.PostAsJsonAsync("/api/auth/login", new LoginDto { UserName = userName, Password = Password });
        response.EnsureSuccessStatusCode();
        return client;
    }
}
