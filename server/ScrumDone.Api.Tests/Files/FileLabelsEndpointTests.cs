using System.Net;
using System.Net.Http.Json;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.DTOs.Files;
using ScrumDone.Api.Tests.Common;
using Xunit;

namespace ScrumDone.Api.Tests.Files;

public class FileLabelsEndpointTests
{
    [Fact]
    public async Task CreateAndList_ValidLabel_ReturnsCreatedLabel()
    {
        using var app = new ScrumDoneApiFactory();
        await TestAuth.SeedUserWithPasswordAsync(app, "author", "Author", AppRoles.Standard);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "author");

        var create = await client.PostAsJsonAsync("/api/file-labels", new FileLabelCreateDto
        {
            Name = "Spec",
            HexColor = "#112233"
        });
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);

        var created = await TestResponse.ReadJsonAsync<FileLabelDto>(create);
        Assert.Equal("Spec", created.Name);
        Assert.Equal("#112233", created.HexColor);

        var list = await client.GetAsync("/api/file-labels");
        Assert.Equal(HttpStatusCode.OK, list.StatusCode);
        var labels = await TestResponse.ReadJsonAsync<List<FileLabelDto>>(list);
        Assert.Contains(labels, l => l.Id == created.Id);
    }

    [Fact]
    public async Task Create_DuplicateName_ReturnsConflict()
    {
        using var app = new ScrumDoneApiFactory();
        await TestAuth.SeedUserWithPasswordAsync(app, "author", "Author", AppRoles.Standard);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "author");

        var dto = new FileLabelCreateDto { Name = "Dup", HexColor = "#abcdef" };
        Assert.Equal(HttpStatusCode.Created, (await client.PostAsJsonAsync("/api/file-labels", dto)).StatusCode);

        var duplicate = await client.PostAsJsonAsync("/api/file-labels", dto);
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);
    }

    [Fact]
    public async Task UpdateAndDelete_ExistingLabel_Succeeds()
    {
        using var app = new ScrumDoneApiFactory();
        await TestAuth.SeedUserWithPasswordAsync(app, "author", "Author", AppRoles.Standard);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "author");

        var createdResponse = await client.PostAsJsonAsync("/api/file-labels", new FileLabelCreateDto
        {
            Name = "Old",
            HexColor = "#000000"
        });
        var created = await TestResponse.ReadJsonAsync<FileLabelDto>(createdResponse);

        var patch = await client.PatchAsJsonAsync($"/api/file-labels/{created.Id}", new { name = "New" });
        Assert.Equal(HttpStatusCode.OK, patch.StatusCode);
        var updated = await TestResponse.ReadJsonAsync<FileLabelDto>(patch);
        Assert.Equal("New", updated.Name);

        var delete = await client.DeleteAsync($"/api/file-labels/{created.Id}");
        Assert.Equal(HttpStatusCode.NoContent, delete.StatusCode);

        var list = await TestResponse.ReadJsonAsync<List<FileLabelDto>>(await client.GetAsync("/api/file-labels"));
        Assert.DoesNotContain(list, l => l.Id == created.Id);
    }

    [Fact]
    public async Task List_Unauthenticated_ReturnsUnauthorized()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = app.CreateClient();

        var response = await client.GetAsync("/api/file-labels");
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}
