using ScrumDone.Api.DTOs.Auth;
using ScrumDone.Api.Tests.Common;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit;

namespace ScrumDone.Api.Tests.Utils;

public class UtilsEndpointTests
{
    [Fact]
    public async Task GetHealth_ReturnsHealthyStatus()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = app.CreateClient();

        var response = await client.GetAsync("/api/utils/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Healthy", body.GetProperty("status").GetString());
    }

    [Fact]
    public async Task Responses_IncludeNoSniffHeader()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = app.CreateClient();

        var ok = await client.GetAsync("/api/auth/roles");
        Assert.Equal("nosniff", ok.Headers.GetValues("X-Content-Type-Options").Single());

        var error = await client.PostAsJsonAsync("/api/auth/login", new LoginDto { UserName = "ghost", Password = "x" });
        Assert.Equal("nosniff", error.Headers.GetValues("X-Content-Type-Options").Single());
    }
}
