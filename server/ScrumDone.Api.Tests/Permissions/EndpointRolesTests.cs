using System.Net;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.Tests.Common;
using Xunit;

namespace ScrumDone.Api.Tests.Permissions;

// The permission matrix: which role may call which endpoint.
// Rules that depend on data (project membership, authorship) are in the other files of this folder.
public class EndpointRolesTests
{
    private enum Access { Anonymous, LoggedIn, Everyone, Managers, AdminOnly }

    // MembershipRule: an allowed role can still get 403 for a project it does not belong to
    private sealed record Rule(string Method, string Route, Access Access, bool MembershipRule = false)
    {
        public string Key => $"{Method} {Route}";
    }

    private static readonly Rule[] Matrix =
    [
        new("GET", "api/utils/health", Access.Anonymous),
        new("GET", "api/utils/default-colors", Access.Anonymous),

        new("POST", "api/auth/register/{id}", Access.Anonymous),
        new("POST", "api/auth/forgot-password", Access.Anonymous),
        new("POST", "api/auth/reset-password", Access.Anonymous),
        new("POST", "api/auth/login", Access.Anonymous),
        new("GET", "api/auth/roles", Access.Anonymous),
        new("POST", "api/auth/invite", Access.AdminOnly),

        new("GET", "api/users", Access.Everyone),
        new("GET", "api/users/{id}", Access.Everyone),
        new("GET", "api/users/{id}/roles", Access.Everyone),
        new("GET", "api/users/current", Access.Everyone),
        new("PATCH", "api/users/current", Access.Everyone),
        new("PUT", "api/users/current/profile-picture", Access.Everyone),
        new("DELETE", "api/users/current/profile-picture", Access.Everyone),
        new("GET", "api/users/{id}/profile-picture", Access.Everyone),
        new("PATCH", "api/users/{id}", Access.AdminOnly),
        new("PUT", "api/users/{id}/block", Access.AdminOnly),
        new("PUT", "api/users/{id}/unblock", Access.AdminOnly),
        new("PUT", "api/users/{id}/roles", Access.AdminOnly),

        new("GET", "api/companies", Access.Managers),
        new("GET", "api/companies/{id}", Access.Managers),
        new("POST", "api/companies", Access.Managers),
        new("PATCH", "api/companies/{id}", Access.Managers),
        new("DELETE", "api/companies/{id}", Access.AdminOnly),
        new("GET", "api/companies/{id}/notes", Access.Managers),
        new("POST", "api/companies/{id}/notes", Access.Managers),
        new("PATCH", "api/companies/{id}/notes/{noteId}", Access.Managers),
        new("DELETE", "api/companies/{id}/notes/{noteId}", Access.Managers),
        new("GET", "api/companies/{id}/contacts", Access.Managers),
        new("POST", "api/companies/{id}/contacts", Access.Managers),
        new("PATCH", "api/companies/{id}/contacts/{contactId}", Access.Managers),
        new("DELETE", "api/companies/{id}/contacts/{contactId}", Access.Managers),
        new("GET", "api/companies/{id}/logs", Access.Managers),
        new("POST", "api/companies/{id}/logs", Access.Managers),
        new("PATCH", "api/companies/{id}/logs/{logId}", Access.Managers),
        new("DELETE", "api/companies/{id}/logs/{logId}", Access.Managers),

        new("GET", "api/projects", Access.Everyone),
        new("GET", "api/projects/{id}", Access.Everyone, MembershipRule: true),
        new("POST", "api/projects", Access.Managers),
        new("PATCH", "api/projects/{id}", Access.Managers, MembershipRule: true),
        new("DELETE", "api/projects/{id}", Access.AdminOnly),
        new("GET", "api/projects/{id}/members", Access.Everyone, MembershipRule: true),
        new("POST", "api/projects/{id}/members/{addedUserId}", Access.Managers, MembershipRule: true),
        new("DELETE", "api/projects/{id}/members/{removedUserId}", Access.Managers, MembershipRule: true),
        new("GET", "api/projects/{id}/sprints/current", Access.Everyone, MembershipRule: true),
        new("GET", "api/projects/{id}/sprints", Access.Everyone, MembershipRule: true),
        new("POST", "api/projects/{id}/sprints", Access.Managers),
        new("GET", "api/projects/{id}/assignment-labels", Access.Everyone),
        new("POST", "api/projects/{id}/assignment-labels", Access.Managers, MembershipRule: true),
        new("PATCH", "api/projects/{id}/assignment-labels/{labelId}", Access.Managers, MembershipRule: true),
        new("DELETE", "api/projects/{id}/assignment-labels/{labelId}", Access.Managers, MembershipRule: true),

        new("GET", "api/sprints/{id}", Access.Everyone),
        new("PATCH", "api/sprints/{id}", Access.Managers),
        new("DELETE", "api/sprints/{id}", Access.Managers),

        new("GET", "api/assignments", Access.Everyone),
        new("GET", "api/assignments/{id}", Access.Everyone, MembershipRule: true),
        new("POST", "api/assignments", Access.Managers),
        new("PATCH", "api/assignments/{id}", Access.Everyone, MembershipRule: true),
        new("DELETE", "api/assignments/{id}", Access.Managers),
        new("GET", "api/assignments/{id}/family", Access.Everyone, MembershipRule: true),
        new("PUT", "api/assignments/{id}/assignees", Access.Managers),
        new("PUT", "api/assignments/{id}/labels", Access.Everyone),
        new("GET", "api/assignments/{id}/messages", Access.Everyone),
        new("POST", "api/assignments/{id}/messages", Access.Everyone),
        new("GET", "api/assignments/priorities", Access.Everyone),
        new("GET", "api/assignments/statuses", Access.Everyone),

        new("PATCH", "api/messages/{id}", Access.Everyone),
        new("DELETE", "api/messages/{id}", Access.Everyone),
        new("POST", "api/messages/{id}/reactions", Access.Everyone),
        new("DELETE", "api/messages/{id}/reactions", Access.Everyone),

        new("GET", "api/notifications", Access.Everyone),
        new("PUT", "api/notifications/{id}/read", Access.Everyone),
        new("PUT", "api/notifications/read-all", Access.Everyone),

        new("POST", "api/files", Access.Everyone),
        new("GET", "api/files", Access.Everyone),
        new("GET", "api/files/{id}", Access.Everyone),
        new("GET", "api/files/{id}/thumbnail", Access.Everyone),
        new("PATCH", "api/files/{id}", Access.Everyone),
        new("DELETE", "api/files/{id}", Access.Everyone),
        new("PUT", "api/files/{id}/labels", Access.Everyone),
        new("GET", "api/files/{id}/access", Access.Everyone),
        new("PATCH", "api/files/{id}/access", Access.Everyone),

        new("GET", "api/file-labels", Access.Everyone),
        new("POST", "api/file-labels", Access.Everyone),
        new("PATCH", "api/file-labels/{id}", Access.Everyone),
        new("DELETE", "api/file-labels/{id}", Access.Everyone),

        new("POST", "api/reports/save/{reportId}", Access.Managers),
        new("GET", "api/reports/{reportId}", Access.Managers),
        new("GET", "api/reports/all", Access.Managers),
        new("DELETE", "api/reports/{reportId}", Access.Managers),
        new("GET", "api/reports/workload", Access.Managers),
        new("GET", "api/reports/workload/{projectId}", Access.Managers),
        new("GET", "api/reports/sprints/{projectId}", Access.Managers),
        new("GET", "api/reports/sprints-velocity/{projectId}", Access.Managers),
        new("GET", "api/reports/completed-report", Access.Managers),
        new("GET", "api/reports/burnup-report/{sprintId}", Access.Managers),
        new("GET", "api/reports/risks-report", Access.Managers),

        // Last, because it ends the session the test is using
        new("POST", "api/auth/logout", Access.LoggedIn)
    ];

    private static bool IsAllowed(Access access, string? role) => access switch
    {
        Access.Anonymous or Access.LoggedIn => true,
        Access.Everyone => role is not null,
        Access.Managers => role is AppRoles.Admin or AppRoles.Manager,
        _ => role is AppRoles.Admin
    };

    private static Task<HttpResponseMessage> SendAsync(HttpClient client, Rule rule)
    {
        // Random ids: the role is checked before anything is looked up
        var url = Regex.Replace(rule.Route, @"\{\w+\}", _ => Guid.NewGuid().ToString());
        var request = new HttpRequestMessage(new HttpMethod(rule.Method), "/" + url);
        if (rule.Key is "POST api/files" or "PUT api/users/current/profile-picture"
            or "POST api/assignments/{id}/messages")
        {
            request.Content = new MultipartFormDataContent { { new StringContent("x"), "description" } };
        }
        else if (rule.Method is not ("GET" or "DELETE"))
        {
            request.Content = PermissionSeed.Json("{}");
        }
        return client.SendAsync(request);
    }

    // A new endpoint must be added to the matrix above, otherwise nobody checks who can call it
    [Fact]
    public void Matrix_CoversEveryEndpoint()
    {
        using var app = new ScrumDoneApiFactory();

        var actual = app.Services.GetRequiredService<EndpointDataSource>().Endpoints
            .OfType<RouteEndpoint>()
            .Where(e => e.Metadata.GetMetadata<ControllerActionDescriptor>() is not null)
            .SelectMany(e => e.Metadata.GetMetadata<HttpMethodMetadata>()!.HttpMethods
                .Select(m => $"{m} {Regex.Replace(e.RoutePattern.RawText!, @":\w+\}", "}")}".ToLowerInvariant()))
            .Distinct()
            .Order();

        Assert.Equal(actual, Matrix.Select(r => r.Key.ToLowerInvariant()).Order());
    }

    [Fact]
    public async Task WithoutSession_OnlyAnonymousEndpointsAreAvailable()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = app.CreateClient();
        var problems = new List<string>();

        foreach (var rule in Matrix)
        {
            using var response = await SendAsync(client, rule);
            if ((response.StatusCode == HttpStatusCode.Unauthorized) == (rule.Access == Access.Anonymous))
            {
                problems.Add($"{rule.Key}: {(int)response.StatusCode}");
            }
        }

        Assert.Empty(problems);
    }

    [Theory]
    [InlineData(AppRoles.Admin)]
    [InlineData(AppRoles.Manager)]
    [InlineData(AppRoles.Standard)]
    [InlineData(null)] // logged in, but without any role
    public async Task Role_CanCallOnlyItsEndpoints(string? role)
    {
        using var app = new ScrumDoneApiFactory();
        await TestAuth.SeedUserWithPasswordAsync(app, "caller", "Caller", role);
        using var client = await TestAuth.CreateLoggedInClientAsync(app, "caller");
        var problems = new List<string>();

        foreach (var rule in Matrix)
        {
            using var response = await SendAsync(client, rule);
            var forbidden = response.StatusCode == HttpStatusCode.Forbidden;
            var allowed = IsAllowed(rule.Access, role);

            var asExpected = allowed
                ? response.StatusCode != HttpStatusCode.Unauthorized
                    && (!forbidden || (rule.MembershipRule && role != AppRoles.Admin))
                : forbidden;

            if (!asExpected)
            {
                problems.Add($"{rule.Key}: {(int)response.StatusCode}, expected {(allowed ? "access" : "403")}");
            }
        }

        Assert.Empty(problems);
    }
}
