using System.Net;
using System.Net.Http.Headers;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.DTOs.Users;
using ScrumDone.Api.Tests.Common;
using Xunit;

namespace ScrumDone.Api.Tests.Users;

public class ProfilePicturesEndpointTests
{
    // 1x1 PNG
    private static readonly byte[] PngBytes = Convert.FromBase64String(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==");

    [Fact]
    public async Task UploadProfilePicture_Unauthenticated_ReturnsUnauthorized()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = app.CreateClient();

        var response = await client.PutAsync("/api/users/current/profile-picture", PngContent());

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task UploadAndDownloadProfilePicture_AuthenticatedUser_StoresImageAndReturnsUrl()
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "alice", "Alice", AppRoles.Standard);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "alice");

        var upload = await client.PutAsync("/api/users/current/profile-picture", PngContent());
        Assert.Equal(HttpStatusCode.OK, upload.StatusCode);

        var updated = await TestResponse.ReadJsonAsync<UserSummaryDto>(upload);
        Assert.Equal(userId, updated.Id);
        Assert.NotNull(updated.ProfilePictureUrl);
        Assert.StartsWith($"/api/users/{userId}/profile-picture?v=", updated.ProfilePictureUrl);

        var current = await TestResponse.ReadJsonAsync<UserSummaryDto>(
            await client.GetAsync("/api/users/current"));
        Assert.Equal(updated.ProfilePictureUrl, current.ProfilePictureUrl);

        var download = await client.GetAsync($"/api/users/{userId}/profile-picture");
        Assert.Equal(HttpStatusCode.OK, download.StatusCode);
        Assert.Equal("image/png", download.Content.Headers.ContentType?.MediaType);
        Assert.Equal(PngBytes, await download.Content.ReadAsByteArrayAsync());
    }

    [Fact]
    public async Task GetProfilePicture_OtherAuthenticatedUser_CanReadImage()
    {
        using var app = new ScrumDoneApiFactory();
        var ownerId = await TestAuth.SeedUserWithPasswordAsync(app, "owner", "Owner", AppRoles.Standard);
        await TestAuth.SeedUserWithPasswordAsync(app, "viewer", "Viewer", AppRoles.Standard);
        using var owner = await TestAuth.CreateLoggedInClientAsync(app, "owner");
        using var viewer = await TestAuth.CreateLoggedInClientAsync(app, "viewer");

        var upload = await owner.PutAsync("/api/users/current/profile-picture", PngContent());
        Assert.Equal(HttpStatusCode.OK, upload.StatusCode);

        var download = await viewer.GetAsync($"/api/users/{ownerId}/profile-picture");
        Assert.Equal(HttpStatusCode.OK, download.StatusCode);
        Assert.Equal(PngBytes, await download.Content.ReadAsByteArrayAsync());
    }

    [Fact]
    public async Task UploadProfilePicture_NonImage_ReturnsBadRequest()
    {
        using var app = new ScrumDoneApiFactory();
        await TestAuth.SeedUserWithPasswordAsync(app, "bob", "Bob", AppRoles.Standard);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "bob");

        using var content = new MultipartFormDataContent();
        var file = new ByteArrayContent("not-an-image"u8.ToArray());
        file.Headers.ContentType = new MediaTypeHeaderValue("text/plain");
        content.Add(file, "File", "notes.txt");

        var response = await client.PutAsync("/api/users/current/profile-picture", content);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task DeleteProfilePicture_RemovesImageAndClearsUrl()
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "carol", "Carol", AppRoles.Standard);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "carol");

        Assert.Equal(HttpStatusCode.OK, (await client.PutAsync("/api/users/current/profile-picture", PngContent())).StatusCode);

        var delete = await client.DeleteAsync("/api/users/current/profile-picture");
        Assert.Equal(HttpStatusCode.NoContent, delete.StatusCode);

        var current = await TestResponse.ReadJsonAsync<UserSummaryDto>(
            await client.GetAsync("/api/users/current"));
        Assert.Null(current.ProfilePictureUrl);

        var download = await client.GetAsync($"/api/users/{userId}/profile-picture");
        Assert.Equal(HttpStatusCode.NotFound, download.StatusCode);
    }

    [Fact]
    public async Task GetProfilePicture_WhenMissing_ReturnsNotFound()
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "dave", "Dave", AppRoles.Standard);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "dave");

        var download = await client.GetAsync($"/api/users/{userId}/profile-picture");
        Assert.Equal(HttpStatusCode.NotFound, download.StatusCode);
    }

    [Fact]
    public async Task UploadProfilePicture_ReplacesPreviousImage()
    {
        using var app = new ScrumDoneApiFactory();
        var userId = await TestAuth.SeedUserWithPasswordAsync(app, "erin", "Erin", AppRoles.Standard);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "erin");

        var first = await TestResponse.ReadJsonAsync<UserSummaryDto>(
            await client.PutAsync("/api/users/current/profile-picture", PngContent()));

        var jpeg = JpegBytes();
        var secondResponse = await client.PutAsync("/api/users/current/profile-picture", ImageContent(jpeg, "image/jpeg", "avatar.jpg"));
        Assert.Equal(HttpStatusCode.OK, secondResponse.StatusCode);
        var second = await TestResponse.ReadJsonAsync<UserSummaryDto>(secondResponse);

        Assert.NotEqual(first.ProfilePictureUrl, second.ProfilePictureUrl);

        var download = await client.GetAsync($"/api/users/{userId}/profile-picture");
        Assert.Equal("image/jpeg", download.Content.Headers.ContentType?.MediaType);
        Assert.Equal(jpeg, await download.Content.ReadAsByteArrayAsync());
    }

    private static MultipartFormDataContent PngContent() =>
        ImageContent(PngBytes, "image/png", "avatar.png");

    private static MultipartFormDataContent ImageContent(byte[] bytes, string contentType, string fileName)
    {
        var content = new MultipartFormDataContent();
        var file = new ByteArrayContent(bytes);
        file.Headers.ContentType = new MediaTypeHeaderValue(contentType);
        content.Add(file, "File", fileName);
        return content;
    }

    // Minimal JPEG: SOI + APP0 marker start is enough for magic-byte detection,
    // plus EOI so the payload is a complete tiny file.
    private static byte[] JpegBytes() =>
    [
        0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01,
        0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xFF, 0xD9
    ];
}
