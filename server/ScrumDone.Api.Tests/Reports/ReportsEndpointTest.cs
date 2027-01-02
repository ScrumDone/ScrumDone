using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Reports;
using ScrumDone.Api.Tests.Common;
using ScrumDone.Api.DTOs.Auth;
using Xunit;

namespace ScrumDone.Api.Tests.Reports;

public class ReportsEndpointTests
{
    private const string ValidPassword = "StrongPass_1!";

    // ─────────────────────────────────────────────────────────
    // Helpers
    // ─────────────────────────────────────────────────────────

    private record BaseStatuses(Guid TodoStatusId, Guid DoneStatusId);

    private static BaseStatuses SeedStatuses(AppDbContext db)
    {
        var todoId = Guid.NewGuid();
        var doneId = Guid.NewGuid();

        db.AssignmentStatuses.AddRange(
            new AssignmentStatus
            {
                Id = todoId,
                Name = "To Do",
                HexColor = "#808080",
                Order = 0
            },
            new AssignmentStatus
            {
                Id = doneId,
                Name = "Done",
                HexColor = "#00FF00",
                Order = 1
            }
        );

        return new BaseStatuses(todoId, doneId);
    }

    private static Project CreateProject(string name, Guid? id = null, DateTimeOffset? expectedFinishDate = null) =>
        new()
        {
            Id = id ?? Guid.NewGuid(),
            Name = name,
            Description = $"{name} description",
            HexColor = "#AAAAAA",
            ExpectedFinishDate = expectedFinishDate
        };

    private static async Task<User> SeedUser(
        ScrumDoneApiFactory app,
        string userName,
        string email,
        string name)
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

        var result = await userManager.CreateAsync(user, ValidPassword);
        Assert.True(result.Succeeded, string.Join(" ", result.Errors.Select(e => e.Description)));

        // Raporty są dostępne tylko dla Admina i ProjectManagera
        await TestAuth.AddToRoleAsync(app, user.Id, AppRoles.Manager);

        return user;
    }

    private record LoginResponse(string Token);

    /// <summary>
    /// Tworzy zalogowanego klienta HTTP. Jeśli w projekcie masz inny endpoint logowania
    /// lub helper w ScrumDoneApiFactory / TestAuth, podmień tę jedną metodę.
    /// </summary>
    private static async Task<HttpClient> CreateAuthenticatedClientAsync(ScrumDoneApiFactory app, User user)
    {
        var client = app.CreateClient();
        var loginResponse = await client.PostAsJsonAsync("/api/auth/login", new LoginDto
        {
            UserName = user.UserName!,
            Password = ValidPassword
        });

        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);
        return client;
    }

    // ─────────────────────────────────────────────────────────
    // Auth
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task ReportsEndpoints_WithoutAuth_ReturnsUnauthorized()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = app.CreateClient();

        var response = await client.GetAsync($"/api/reports/workload/{Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    // ─────────────────────────────────────────────────────────
    // GET /api/reports/workload/{projectId}
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task GetWorkloadReport_NonExistentProject_ReturnsNotFoundProblem()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "tester", "tester@example.com", "Tester");
        using var client = await CreateAuthenticatedClientAsync(app, user);

        var response = await client.GetAsync($"/api/reports/workload/{Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ProblemDetails>(response);
        Assert.Equal(404, problem.Status);
    }

    [Fact]
    public async Task GetWorkloadReport_EmptyTeam_ReturnsEmptyWorkloadsAndProjects()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "tester", "tester@example.com", "Tester");
        var projectId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            db.Projects.Add(CreateProject("Empty Team Project", projectId));
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClientAsync(app, user);
        var response = await client.GetAsync($"/api/reports/workload/{projectId}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var envelope = await TestResponse.ReadJsonAsync<ReportEnvelopeDto<ReportWorkloadDto>>(response);
        Assert.NotEqual(Guid.Empty, envelope.ReportId);
        Assert.False(envelope.IsSaved);

        var report = envelope.Data;
        Assert.Equal("Empty Team Project", report.ProjectName);
        Assert.Empty(report.UsersWorkloads);
        Assert.Empty(report.Projects);
    }

    [Fact]
    public async Task GetWorkloadReport_WithTeamMembers_CalculatesStatusesDeduplicatesUsersAndGroupsByProject()
    {
        using var app = new ScrumDoneApiFactory();
        var now = DateTimeOffset.UtcNow;

        var targetProjectId = Guid.NewGuid();
        var otherProjectId = Guid.NewGuid();

        var userOk = await SeedUser(app, "userok", "ok@example.com", "Alice OK");
        var userOverloaded = await SeedUser(app, "userover", "over@example.com", "Bob Overloaded");
        var userUnderloaded = await SeedUser(app, "userunder", "under@example.com", "Charlie Underloaded");

        await app.SeedDatabaseAsync(db =>
        {
            var statuses = SeedStatuses(db);

            var targetProject = CreateProject("Alpha Project", targetProjectId);
            targetProject.TeamMembers.Add(new ProjectUserMTMRelation { UserId = userOk.Id });
            targetProject.TeamMembers.Add(new ProjectUserMTMRelation { UserId = userOk.Id });
            targetProject.TeamMembers.Add(new ProjectUserMTMRelation { UserId = userOverloaded.Id });
            targetProject.TeamMembers.Add(new ProjectUserMTMRelation { UserId = userUnderloaded.Id });

            var otherProject = CreateProject("Beta Project", otherProjectId);

            var activeSprint = new Sprint
            {
                Id = Guid.NewGuid(),
                Name = "Active Sprint",
                ProjectId = targetProjectId,
                StartDate = now.AddDays(-5),
                EndDate = now.AddDays(5)
            };

            var pastSprint = new Sprint
            {
                Id = Guid.NewGuid(),
                Name = "Past Sprint",
                ProjectId = targetProjectId,
                StartDate = now.AddDays(-20),
                EndDate = now.AddDays(-10)
            };

            db.Projects.AddRange(targetProject, otherProject);
            db.Sprints.AddRange(activeSprint, pastSprint);

            db.Assignments.AddRange(
                new Assignment
                {
                    Id = Guid.NewGuid(),
                    Name = "OK Active Task",
                    ProjectId = targetProjectId,
                    SprintId = activeSprint.Id,
                    StatusId = statuses.TodoStatusId,
                    TimeEstimate = 36m,
                    Assignees = { new AssignmentUserMTMRelation { UserId = userOk.Id } }
                },
                new Assignment
                {
                    Id = Guid.NewGuid(),
                    Name = "OK Null Estimate Task",
                    ProjectId = targetProjectId,
                    SprintId = activeSprint.Id,
                    StatusId = statuses.TodoStatusId,
                    TimeEstimate = null,
                    Assignees = { new AssignmentUserMTMRelation { UserId = userOk.Id } }
                },
                new Assignment
                {
                    Id = Guid.NewGuid(),
                    Name = "OK Past Task",
                    ProjectId = targetProjectId,
                    SprintId = pastSprint.Id,
                    StatusId = statuses.TodoStatusId,
                    TimeEstimate = 20m,
                    Assignees = { new AssignmentUserMTMRelation { UserId = userOk.Id } }
                },
                new Assignment
                {
                    Id = Guid.NewGuid(),
                    Name = "Over Alpha Task",
                    ProjectId = targetProjectId,
                    SprintId = activeSprint.Id,
                    StatusId = statuses.TodoStatusId,
                    TimeEstimate = 30m,
                    Assignees = { new AssignmentUserMTMRelation { UserId = userOverloaded.Id } }
                },
                new Assignment
                {
                    Id = Guid.NewGuid(),
                    Name = "Over Beta Task",
                    ProjectId = otherProjectId,
                    SprintId = activeSprint.Id,
                    StatusId = statuses.TodoStatusId,
                    TimeEstimate = 15m,
                    Assignees = { new AssignmentUserMTMRelation { UserId = userOverloaded.Id } }
                },
                new Assignment
                {
                    Id = Guid.NewGuid(),
                    Name = "Under Task",
                    ProjectId = targetProjectId,
                    SprintId = activeSprint.Id,
                    StatusId = statuses.TodoStatusId,
                    TimeEstimate = 10m,
                    Assignees = { new AssignmentUserMTMRelation { UserId = userUnderloaded.Id } }
                }
            );

            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClientAsync(app, userOk);
        var response = await client.GetAsync($"/api/reports/workload/{targetProjectId}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var envelope = await TestResponse.ReadJsonAsync<ReportEnvelopeDto<ReportWorkloadDto>>(response);
        Assert.NotEqual(Guid.Empty, envelope.ReportId);
        Assert.False(envelope.IsSaved);

        var report = envelope.Data;
        Assert.Equal("Alpha Project", report.ProjectName);
        Assert.Equal(3, report.UsersWorkloads.Count);
        Assert.Equal(2, report.Projects.Count);

        var okWorkload = report.UsersWorkloads.Single(u => u.UserSummary.Id == userOk.Id);
        Assert.Equal("Alice OK", okWorkload.UserSummary.Name);
        Assert.Equal(36m, okWorkload.OpenHours);
        Assert.Equal(2, okWorkload.OpenCount);
        Assert.Equal("OK", okWorkload.UserStatus);

        var overWorkload = report.UsersWorkloads.Single(u => u.UserSummary.Id == userOverloaded.Id);
        Assert.Equal(45m, overWorkload.OpenHours);
        Assert.Equal(2, overWorkload.OpenCount);
        Assert.Equal("Overloaded", overWorkload.UserStatus);
        Assert.Equal(2, overWorkload.ByProject.Count);

        var underWorkload = report.UsersWorkloads.Single(u => u.UserSummary.Id == userUnderloaded.Id);
        Assert.Equal(10m, underWorkload.OpenHours);
        Assert.Equal(1, underWorkload.OpenCount);
        Assert.Equal("Underloaded", underWorkload.UserStatus);
    }

    // ─────────────────────────────────────────────────────────
    // GET /api/reports/sprints/{sprintId}
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task GetSprintsReport_NonExistentSprint_ReturnsNotFoundProblem()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "tester", "tester@example.com", "Tester");
        using var client = await CreateAuthenticatedClientAsync(app, user);

        var response = await client.GetAsync($"/api/reports/sprints/{Guid.NewGuid()}?nPastSprints=3");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ProblemDetails>(response);
        Assert.Equal(404, problem.Status);
    }

    [Fact]
    public async Task GetSprintsReport_WithInvalidQuery_ReturnsBadRequestProblem()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "tester", "tester@example.com", "Tester");
        using var client = await CreateAuthenticatedClientAsync(app, user);

        var response = await client.GetAsync($"/api/reports/sprints/{Guid.NewGuid()}?nPastSprints=0");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ValidationProblemDetails>(response);
        Assert.Equal(400, problem.Status);
        Assert.True(TestResponse.HasValidationError(problem, "nPastSprints"));
    }

    [Fact]
    public async Task GetSprintsReport_WithoutPastSprints_ReturnsNoHistoricalDataStatus()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "tester", "tester@example.com", "Tester");
        var projectId = Guid.NewGuid();
        var sprintId = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;

        await app.SeedDatabaseAsync(db =>
        {
            var statuses = SeedStatuses(db);
            db.Projects.Add(CreateProject("New Project", projectId));
            db.Sprints.Add(new Sprint
            {
                Id = sprintId,
                Name = "Sprint 1",
                ProjectId = projectId,
                StartDate = now,
                EndDate = now.AddDays(14),
                Assignments =
                [
                    new Assignment { Name = "Task 1", ProjectId = projectId, StatusId = statuses.TodoStatusId, TimeEstimate = 25m },
                    new Assignment { Name = "Task 2", ProjectId = projectId, StatusId = statuses.TodoStatusId, TimeEstimate = 15m }
                ]
            });
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClientAsync(app, user);
        var response = await client.GetAsync($"/api/reports/sprints/{sprintId}?nPastSprints=5");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var envelope = await TestResponse.ReadJsonAsync<ReportEnvelopeDto<ReportSprintsDto>>(response);
        var report = envelope.Data;
        Assert.Equal(sprintId, report.Sprint.Id);
        Assert.Equal("Sprint 1", report.Sprint.Name);
        Assert.Equal(40m, report.PlannedHours);
        Assert.Equal(2, report.PlannedCount);
        Assert.Empty(report.PastSprints);
        Assert.Equal(0m, report.RecommendedMinHours);
        Assert.Equal(0m, report.RecommendedMaxHours);
        Assert.Equal(0m, report.AverageSprintHours);
        Assert.Equal("No Historical Data", report.Status);
    }

    [Fact]
    public async Task GetSprintsReport_WhenPlannedExceedsHistoryMax_ReturnsOverloadedWithOverloadHours()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "tester", "tester@example.com", "Tester");
        var projectId = Guid.NewGuid();
        var targetSprintId = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;

        await app.SeedDatabaseAsync(db =>
        {
            var statuses = SeedStatuses(db);
            db.Projects.Add(CreateProject("Core Project", projectId));

            db.Sprints.AddRange(
                new Sprint
                {
                    Id = Guid.NewGuid(),
                    Name = "Sprint 1 (Older)",
                    ProjectId = projectId,
                    StartDate = now.AddDays(-42),
                    EndDate = now.AddDays(-28),
                    Assignments = [new Assignment { Name = "T1", ProjectId = projectId, StatusId = statuses.TodoStatusId, TimeEstimate = 20m }]
                },
                new Sprint
                {
                    Id = Guid.NewGuid(),
                    Name = "Sprint 2",
                    ProjectId = projectId,
                    StartDate = now.AddDays(-28),
                    EndDate = now.AddDays(-14),
                    Assignments = [new Assignment { Name = "T2", ProjectId = projectId, StatusId = statuses.TodoStatusId, TimeEstimate = 30m }]
                },
                new Sprint
                {
                    Id = Guid.NewGuid(),
                    Name = "Sprint 3",
                    ProjectId = projectId,
                    StartDate = now.AddDays(-14),
                    EndDate = now.AddDays(-1),
                    Assignments = [new Assignment { Name = "T3", ProjectId = projectId, StatusId = statuses.TodoStatusId, TimeEstimate = 40m }]
                },
                new Sprint
                {
                    Id = targetSprintId,
                    Name = "Sprint 4",
                    ProjectId = projectId,
                    StartDate = now,
                    EndDate = now.AddDays(14),
                    Assignments = [new Assignment { Name = "T4", ProjectId = projectId, StatusId = statuses.TodoStatusId, TimeEstimate = 52m }]
                }
            );

            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClientAsync(app, user);
        var response = await client.GetAsync($"/api/reports/sprints/{targetSprintId}?nPastSprints=2");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var envelope = await TestResponse.ReadJsonAsync<ReportEnvelopeDto<ReportSprintsDto>>(response);
        var report = envelope.Data;
        Assert.Equal(2, report.PastSprints.Count);
        Assert.Equal(30m, report.RecommendedMinHours);
        Assert.Equal(40m, report.RecommendedMaxHours);
        Assert.Equal(35m, report.AverageSprintHours);
        Assert.Equal(52m, report.PlannedHours);
        Assert.Equal("Overloaded", report.Status);
        Assert.Equal(12m, report.OverloadHours);
    }

    [Fact]
    public async Task GetSprintsReport_WhenPlannedWithinRange_ReturnsOkStatus()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "tester", "tester@example.com", "Tester");
        var projectId = Guid.NewGuid();
        var targetSprintId = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;

        await app.SeedDatabaseAsync(db =>
        {
            var statuses = SeedStatuses(db);
            db.Projects.Add(CreateProject("Core Project", projectId));
            db.Sprints.AddRange(
                new Sprint
                {
                    Id = Guid.NewGuid(),
                    Name = "Past 1",
                    ProjectId = projectId,
                    StartDate = now.AddDays(-28),
                    EndDate = now.AddDays(-14),
                    Assignments = [new Assignment { Name = "T1", ProjectId = projectId, StatusId = statuses.TodoStatusId, TimeEstimate = 20m }]
                },
                new Sprint
                {
                    Id = Guid.NewGuid(),
                    Name = "Past 2",
                    ProjectId = projectId,
                    StartDate = now.AddDays(-14),
                    EndDate = now.AddDays(-1),
                    Assignments = [new Assignment { Name = "T2", ProjectId = projectId, StatusId = statuses.TodoStatusId, TimeEstimate = 40m }]
                },
                new Sprint
                {
                    Id = targetSprintId,
                    Name = "Current",
                    ProjectId = projectId,
                    StartDate = now,
                    EndDate = now.AddDays(14),
                    Assignments = [new Assignment { Name = "T3", ProjectId = projectId, StatusId = statuses.TodoStatusId, TimeEstimate = 30m }]
                }
            );
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClientAsync(app, user);
        var response = await client.GetAsync($"/api/reports/sprints/{targetSprintId}?nPastSprints=3");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var envelope = await TestResponse.ReadJsonAsync<ReportEnvelopeDto<ReportSprintsDto>>(response);
        Assert.Equal("OK", envelope.Data.Status);
    }

    [Fact]
    public async Task GetSprintsReport_WhenPlannedBelowHistoryMin_ReturnsUnderloadedStatus()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "tester", "tester@example.com", "Tester");
        var projectId = Guid.NewGuid();
        var targetSprintId = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;

        await app.SeedDatabaseAsync(db =>
        {
            var statuses = SeedStatuses(db);
            db.Projects.Add(CreateProject("Core Project", projectId));
            db.Sprints.AddRange(
                new Sprint
                {
                    Id = Guid.NewGuid(),
                    Name = "Past 1",
                    ProjectId = projectId,
                    StartDate = now.AddDays(-14),
                    EndDate = now.AddDays(-1),
                    Assignments = [new Assignment { Name = "T1", ProjectId = projectId, StatusId = statuses.TodoStatusId, TimeEstimate = 40m }]
                },
                new Sprint
                {
                    Id = targetSprintId,
                    Name = "Current",
                    ProjectId = projectId,
                    StartDate = now,
                    EndDate = now.AddDays(14),
                    Assignments = [new Assignment { Name = "T2", ProjectId = projectId, StatusId = statuses.TodoStatusId, TimeEstimate = 15m }]
                }
            );
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClientAsync(app, user);
        var response = await client.GetAsync($"/api/reports/sprints/{targetSprintId}?nPastSprints=3");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var envelope = await TestResponse.ReadJsonAsync<ReportEnvelopeDto<ReportSprintsDto>>(response);
        Assert.Equal("Underloaded", envelope.Data.Status);
    }

    // ─────────────────────────────────────────────────────────
    // GET /api/reports/sprints-velocity/{projectId}
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task GetSprintsVelocityReport_NonExistentProject_ReturnsNotFoundProblem()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "tester", "tester@example.com", "Tester");
        using var client = await CreateAuthenticatedClientAsync(app, user);

        var response = await client.GetAsync($"/api/reports/sprints-velocity/{Guid.NewGuid()}?nPastSprints=6");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ProblemDetails>(response);
        Assert.Equal(404, problem.Status);
    }

    [Fact]
    public async Task GetSprintsVelocityReport_WithInvalidQuery_ReturnsBadRequestProblem()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "tester", "tester@example.com", "Tester");
        using var client = await CreateAuthenticatedClientAsync(app, user);

        var response = await client.GetAsync($"/api/reports/sprints-velocity/{Guid.NewGuid()}?nPastSprints=-1");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ValidationProblemDetails>(response);
        Assert.Equal(400, problem.Status);
        Assert.True(TestResponse.HasValidationError(problem, "nPastSprints"));
    }

    [Fact]
    public async Task GetSprintsVelocityReport_CalculatesVelocityForecastAndDelayDaysCorrectly()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "tester", "tester@example.com", "Tester");
        var projectId = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;
        var lastSprintEnd = now.AddDays(-2);
        var expectedFinish = lastSprintEnd.AddDays(20);

        await app.SeedDatabaseAsync(db =>
        {
            var statuses = SeedStatuses(db);
            db.Projects.Add(CreateProject("Velocity Project", projectId, expectedFinish));

            var sprint1 = new Sprint
            {
                Id = Guid.NewGuid(),
                Name = "Sprint 1",
                ProjectId = projectId,
                StartDate = lastSprintEnd.AddDays(-28),
                EndDate = lastSprintEnd.AddDays(-14)
            };

            var sprint2 = new Sprint
            {
                Id = Guid.NewGuid(),
                Name = "Sprint 2",
                ProjectId = projectId,
                StartDate = lastSprintEnd.AddDays(-14),
                EndDate = lastSprintEnd
            };

            var activeSprint = new Sprint
            {
                Id = Guid.NewGuid(),
                Name = "Sprint 3 (Active)",
                ProjectId = projectId,
                StartDate = now.AddDays(-1),
                EndDate = now.AddDays(13)
            };

            db.Sprints.AddRange(sprint1, sprint2, activeSprint);

            db.Assignments.AddRange(
                new Assignment { Name = "S1 Done", ProjectId = projectId, SprintId = sprint1.Id, StatusId = statuses.DoneStatusId, TimeEstimate = 20m },
                new Assignment { Name = "S1 Open", ProjectId = projectId, SprintId = sprint1.Id, StatusId = statuses.TodoStatusId, TimeEstimate = 10m },
                new Assignment { Name = "S2 Done", ProjectId = projectId, SprintId = sprint2.Id, StatusId = statuses.DoneStatusId, TimeEstimate = 30m },
                new Assignment { Name = "S3 Open", ProjectId = projectId, SprintId = activeSprint.Id, StatusId = statuses.TodoStatusId, TimeEstimate = 55m }
            );

            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClientAsync(app, user);
        var response = await client.GetAsync($"/api/reports/sprints-velocity/{projectId}?nPastSprints=6");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var envelope = await TestResponse.ReadJsonAsync<ReportEnvelopeDto<ReportVelocityDto>>(response);
        var report = envelope.Data;
        Assert.Equal(projectId, report.Project.Id);
        Assert.Equal(2, report.Sprints.Count);
        Assert.Equal("Sprint 1", report.Sprints[0].Name);
        Assert.Equal("Sprint 2", report.Sprints[1].Name);

        Assert.Equal(25m, report.AverageVelocityHours);
        Assert.Equal(20m, report.MinVelocityHours);
        Assert.Equal(30m, report.MaxVelocityHours);
        Assert.Equal(65m, report.BacklogRemainingHours);
        Assert.Equal(14, report.SprintLengthDays);
        Assert.Equal(3, report.SprintsRemaining);
        Assert.NotNull(report.ForecastFinishDate);
        Assert.Equal(22, report.DelayDays);
    }

    [Fact]
    public async Task GetSprintsVelocityReport_WhenBacklogIsZero_SetsForecastToNowAndZeroSprintsRemaining()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "tester", "tester@example.com", "Tester");
        var projectId = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;

        await app.SeedDatabaseAsync(db =>
        {
            var statuses = SeedStatuses(db);
            db.Projects.Add(CreateProject("Finished Project", projectId));

            var sprint = new Sprint
            {
                Id = Guid.NewGuid(),
                Name = "Sprint 1",
                ProjectId = projectId,
                StartDate = now.AddDays(-14),
                EndDate = now.AddDays(-1)
            };
            db.Sprints.Add(sprint);

            db.Assignments.Add(new Assignment
            {
                Name = "Completed Task",
                ProjectId = projectId,
                SprintId = sprint.Id,
                StatusId = statuses.DoneStatusId,
                TimeEstimate = 30m
            });

            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClientAsync(app, user);
        var response = await client.GetAsync($"/api/reports/sprints-velocity/{projectId}?nPastSprints=6");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var envelope = await TestResponse.ReadJsonAsync<ReportEnvelopeDto<ReportVelocityDto>>(response);
        var report = envelope.Data;
        Assert.Equal(0m, report.BacklogRemainingHours);
        Assert.Equal(0, report.SprintsRemaining);
        Assert.NotNull(report.ForecastFinishDate);
        Assert.Null(report.DelayDays);
    }

    [Fact]
    public async Task GetSprintsVelocityReport_WhenZeroVelocityAndRemainingBacklog_LeavesForecastNull()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "tester", "tester@example.com", "Tester");
        var projectId = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;

        await app.SeedDatabaseAsync(db =>
        {
            var statuses = SeedStatuses(db);
            db.Projects.Add(CreateProject("Stalled Project", projectId, now.AddDays(30)));

            var sprint = new Sprint
            {
                Id = Guid.NewGuid(),
                Name = "Sprint 1",
                ProjectId = projectId,
                StartDate = now.AddDays(-14),
                EndDate = now.AddDays(-1)
            };
            db.Sprints.Add(sprint);

            db.Assignments.Add(new Assignment
            {
                Name = "Unfinished Task",
                ProjectId = projectId,
                SprintId = sprint.Id,
                StatusId = statuses.TodoStatusId,
                TimeEstimate = 20m
            });

            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClientAsync(app, user);
        var response = await client.GetAsync($"/api/reports/sprints-velocity/{projectId}?nPastSprints=6");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var envelope = await TestResponse.ReadJsonAsync<ReportEnvelopeDto<ReportVelocityDto>>(response);
        var report = envelope.Data;
        Assert.Equal(0m, report.AverageVelocityHours);
        Assert.Equal(20m, report.BacklogRemainingHours);
        Assert.Equal(0, report.SprintsRemaining);
        Assert.Null(report.ForecastFinishDate);
        Assert.Null(report.DelayDays);
    }

    // ─────────────────────────────────────────────────────────
    // GET /api/reports/completed-report
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task GetCompletedReport_WithInvalidDateRange_ReturnsBadRequestProblem()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "tester", "tester@example.com", "Tester");
        using var client = await CreateAuthenticatedClientAsync(app, user);

        var from = DateTimeOffset.UtcNow.ToString("O");
        var to = DateTimeOffset.UtcNow.AddDays(-5).ToString("O");

        var response = await client.GetAsync(
            $"/api/reports/completed-report?from={Uri.EscapeDataString(from)}&to={Uri.EscapeDataString(to)}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ValidationProblemDetails>(response);
        Assert.Equal(400, problem.Status);
        Assert.True(TestResponse.HasValidationError(problem, "From"));
    }

    [Fact]
    public async Task GetCompletedReport_NonExistentCompany_ReturnsNotFoundProblem()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "tester", "tester@example.com", "Tester");
        using var client = await CreateAuthenticatedClientAsync(app, user);

        var response = await client.GetAsync($"/api/reports/completed-report?companyId={Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task GetCompletedReport_NonExistentProject_ReturnsNotFoundProblem()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "tester", "tester@example.com", "Tester");
        using var client = await CreateAuthenticatedClientAsync(app, user);

        var response = await client.GetAsync($"/api/reports/completed-report?projectId={Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task GetCompletedReport_FiltersByCompanyAndDateRangeAndGroupsByProject()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "tester", "tester@example.com", "Tester");
        var now = DateTimeOffset.UtcNow;
        var companyId = Guid.NewGuid();
        var otherCompanyId = Guid.NewGuid();
        var projectAId = Guid.NewGuid();
        var projectBId = Guid.NewGuid();
        var otherCompanyProjectId = Guid.NewGuid();
        var parentId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            var statuses = SeedStatuses(db);

            db.Companies.AddRange(
                new Company { Id = companyId, Name = "Acme Corp" },
                new Company { Id = otherCompanyId, Name = "Other Corp" }
            );

            db.Projects.AddRange(
                new Project { Id = projectAId, Name = "Alpha", Description = "A", HexColor = "#111111", CompanyId = companyId },
                new Project { Id = projectBId, Name = "Beta", Description = "B", HexColor = "#222222", CompanyId = companyId },
                new Project { Id = otherCompanyProjectId, Name = "Gamma", Description = "C", HexColor = "#333333", CompanyId = otherCompanyId }
            );

            db.Assignments.AddRange(
                new Assignment { Id = parentId, Name = "A Done 1", ProjectId = projectAId, StatusId = statuses.DoneStatusId, TimeEstimate = 5m, CompletedAt = now.AddDays(-2) },
                new Assignment { ParentAssignmentId = parentId, Name = "A Done 2", ProjectId = projectAId, StatusId = statuses.DoneStatusId, TimeEstimate = 3m, CompletedAt = now.AddDays(-1) },
                new Assignment { Name = "B Done 1", ProjectId = projectBId, StatusId = statuses.DoneStatusId, TimeEstimate = 8m, CompletedAt = now.AddDays(-3) },
                new Assignment { Name = "A Done Too Old", ProjectId = projectAId, StatusId = statuses.DoneStatusId, TimeEstimate = 10m, CompletedAt = now.AddDays(-30) },
                new Assignment { Name = "A Todo", ProjectId = projectAId, StatusId = statuses.TodoStatusId, TimeEstimate = 4m, CompletedAt = now.AddDays(-1) },
                new Assignment { Name = "Other Company Done", ProjectId = otherCompanyProjectId, StatusId = statuses.DoneStatusId, TimeEstimate = 12m, CompletedAt = now.AddDays(-1) }
            );

            return Task.CompletedTask;
        });

        var from = Uri.EscapeDataString(now.AddDays(-7).ToString("O"));
        var to = Uri.EscapeDataString(now.ToString("O"));

        using var client = await CreateAuthenticatedClientAsync(app, user);
        var response = await client.GetAsync($"/api/reports/completed-report?companyId={companyId}&from={from}&to={to}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var envelope = await TestResponse.ReadJsonAsync<ReportEnvelopeDto<CompletedReportDto>>(response);
        var report = envelope.Data;
        Assert.Equal(companyId, report.Scope.CompanyId);
        Assert.Equal("Acme Corp", report.Scope.CompanyName);
        Assert.Equal(3, report.Totals.CompletedCount);
        Assert.Equal(16m, report.Totals.EstimateHours);
        Assert.Equal(2, report.Totals.ProjectCount);

        var alpha = report.Projects.Single(p => p.ProjectId == projectAId);
        Assert.Equal(2, alpha.CompletedCount);
        Assert.Equal(8m, alpha.EstimateHours);
        Assert.Equal(1, alpha.Assignments.Single(a => a.Id == parentId).ChildrenCount);

        var beta = report.Projects.Single(p => p.ProjectId == projectBId);
        Assert.Equal(1, beta.CompletedCount);
        Assert.Equal(8m, beta.EstimateHours);
    }

    // ─────────────────────────────────────────────────────────
    // GET /api/reports/burnup-report/{sprintId}
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task GetBurnupReport_NonExistentSprint_ReturnsNotFoundProblem()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "tester", "tester@example.com", "Tester");
        using var client = await CreateAuthenticatedClientAsync(app, user);

        var response = await client.GetAsync($"/api/reports/burnup-report/{Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task GetBurnupReport_CalculatesSummaryStatusBreakdownBurnupAndOverdue()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "tester", "tester@example.com", "Tester");
        var now = DateTimeOffset.UtcNow;
        var startDate = now.Date.AddDays(-2);
        var endDate = now.Date;

        var projectId = Guid.NewGuid();
        var sprintId = Guid.NewGuid();
        var priorityId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            var statuses = SeedStatuses(db);
            db.AssignmentPriorities.Add(new AssignmentPriority
            {
                Id = priorityId,
                Name = "High",
                HexColor = "#FF0000",
                Order = 0
            });

            db.Projects.Add(CreateProject("Burnup Project", projectId));
            db.Sprints.Add(new Sprint
            {
                Id = sprintId,
                Name = "Sprint 7",
                ProjectId = projectId,
                StartDate = startDate,
                EndDate = endDate
            });

            db.Assignments.AddRange(
                new Assignment
                {
                    Name = "Done Task",
                    ProjectId = projectId,
                    SprintId = sprintId,
                    StatusId = statuses.DoneStatusId,
                    PriorityId = priorityId,
                    TimeEstimate = 10m,
                    AddedToSprintAt = startDate,
                    CompletedAt = startDate.AddDays(1)
                },
                new Assignment
                {
                    Name = "Overdue Task",
                    ProjectId = projectId,
                    SprintId = sprintId,
                    StatusId = statuses.TodoStatusId,
                    PriorityId = null,
                    TimeEstimate = 5m,
                    AddedToSprintAt = startDate.AddDays(1),
                    DueDate = now.AddDays(-1)
                }
            );

            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClientAsync(app, user);
        var response = await client.GetAsync($"/api/reports/burnup-report/{sprintId}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var envelope = await TestResponse.ReadJsonAsync<ReportEnvelopeDto<SprintBurnupReportDto>>(response);
        var report = envelope.Data;
        Assert.Equal(sprintId, report.Sprint.Id);
        Assert.Equal("Sprint 7", report.Sprint.Name);
        Assert.Equal("Burnup Project", report.Project.Name);

        Assert.Equal(2, report.Planned.Count);
        Assert.Equal(15m, report.Planned.Hours);
        Assert.Equal(1, report.Done.Count);
        Assert.Equal(10m, report.Done.Hours);
        Assert.Equal(67, report.CompletionPct);
        Assert.Equal(1, report.OverdueCount);
        Assert.Equal(1, report.UnfinishedTotal);
        Assert.True(report.Unfinished.Single().IsOverdue);

        Assert.Equal(2, report.StatusBreakdown.Count);
        Assert.Equal(3, report.Burnup.Count);
        Assert.Equal(10m, report.Burnup[0].ScopeHours);
        Assert.Equal(0m, report.Burnup[0].DoneHours);
        Assert.Equal(15m, report.Burnup[1].ScopeHours);
        Assert.Equal(10m, report.Burnup[1].DoneHours);

        var scopeChange = Assert.Single(report.ScopeChanges);
        Assert.Equal(2, scopeChange.Day);
        Assert.Equal(5m, scopeChange.DeltaHours);
    }

    // ─────────────────────────────────────────────────────────
    // GET /api/reports/risks-report
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task GetProjectsAtRiskReport_ClassifiesStatusesHandlesNoScheduleAndFilters()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "tester", "tester@example.com", "Tester");
        var now = DateTimeOffset.UtcNow.UtcDateTime.Date;
        var companyId = Guid.NewGuid();
        var otherCompanyId = Guid.NewGuid();

        var atRiskId = Guid.NewGuid();
        var onTrackId = Guid.NewGuid();
        var noScheduleId = Guid.NewGuid();
        var inactiveId = Guid.NewGuid();
        var otherCompanyProjectId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            var statuses = SeedStatuses(db);

            db.Companies.AddRange(
                new Company { Id = companyId, Name = "Target Co" },
                new Company { Id = otherCompanyId, Name = "Other Co" }
            );

            db.Projects.AddRange(
                new Project
                {
                    Id = atRiskId,
                    Name = "At Risk Project",
                    Description = "",
                    HexColor = "#FF0000",
                    CompanyId = companyId,
                    IsActive = true,
                    StartDate = now.AddDays(-70),
                    ExpectedFinishDate = now.AddDays(30)
                },
                new Project
                {
                    Id = onTrackId,
                    Name = "On Track Project",
                    Description = "",
                    HexColor = "#00FF00",
                    CompanyId = companyId,
                    IsActive = true,
                    StartDate = now.AddDays(-50),
                    ExpectedFinishDate = now.AddDays(50)
                },
                new Project
                {
                    Id = noScheduleId,
                    Name = "No Schedule Project",
                    Description = "",
                    HexColor = "#CCCCCC",
                    CompanyId = companyId,
                    IsActive = true,
                    StartDate = null,
                    ExpectedFinishDate = null
                },
                new Project
                {
                    Id = inactiveId,
                    Name = "Archived Project",
                    Description = "",
                    HexColor = "#888888",
                    CompanyId = companyId,
                    IsActive = false,
                    StartDate = now.AddDays(-100),
                    ExpectedFinishDate = now.AddDays(-10)
                },
                new Project
                {
                    Id = otherCompanyProjectId,
                    Name = "Other Co Project",
                    Description = "",
                    HexColor = "#0000FF",
                    CompanyId = otherCompanyId,
                    IsActive = true,
                    StartDate = now.AddDays(-50),
                    ExpectedFinishDate = now.AddDays(50)
                }
            );

            db.Assignments.AddRange(
                new Assignment { Name = "AR Done", ProjectId = atRiskId, StatusId = statuses.DoneStatusId, TimeEstimate = 20m },
                new Assignment { Name = "AR Open", ProjectId = atRiskId, StatusId = statuses.TodoStatusId, TimeEstimate = 80m },
                new Assignment { Name = "AR Unestimated", ProjectId = atRiskId, StatusId = statuses.TodoStatusId, TimeEstimate = null },
                new Assignment { Name = "OT Done", ProjectId = onTrackId, StatusId = statuses.DoneStatusId, TimeEstimate = 50m },
                new Assignment { Name = "OT Open", ProjectId = onTrackId, StatusId = statuses.TodoStatusId, TimeEstimate = 50m },
                new Assignment { Name = "NS Open", ProjectId = noScheduleId, StatusId = statuses.TodoStatusId, TimeEstimate = 10m }
            );

            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClientAsync(app, user);
        var response = await client.GetAsync($"/api/reports/risks-report?companyId={companyId}&onlyActive=true");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var envelope = await TestResponse.ReadJsonAsync<ReportEnvelopeDto<ProjectsAtRiskReportDto>>(response);
        var report = envelope.Data;
        Assert.Equal(3, report.Projects.Count);
        Assert.Equal(1, report.Summary.AtRisk);
        Assert.Equal(1, report.Summary.OnTrack);
        Assert.Equal(0, report.Summary.Watch);

        var atRisk = report.Projects.Single(p => p.ProjectId == atRiskId);
        Assert.Equal("AtRisk", atRisk.Status);
        Assert.Equal(1, atRisk.UnestimatedCount);
        Assert.Equal(80m, atRisk.RemainingHours);

        var onTrack = report.Projects.Single(p => p.ProjectId == onTrackId);
        Assert.Equal("OnTrack", onTrack.Status);
        Assert.Equal(0, onTrack.DelayDays);

        var noSchedule = report.Projects.Single(p => p.ProjectId == noScheduleId);
        Assert.Equal("No Schedule", noSchedule.Status);
        Assert.Equal(10m, noSchedule.RemainingHours);
    }

    // ─────────────────────────────────────────────────────────
    // POST /api/reports/save/{reportId}
    // GET  /api/reports/{reportId}
    // GET  /api/reports/all
    // DELETE /api/reports/{reportId}
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task SaveAndGetReport_PromotesTempReportToSavedWithNewName()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "owner", "owner@example.com", "Owner");
        var projectId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            db.Projects.Add(CreateProject("Saved Report Project", projectId));
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClientAsync(app, user);

        var createResponse = await client.GetAsync($"/api/reports/workload/{projectId}");
        Assert.Equal(HttpStatusCode.OK, createResponse.StatusCode);
        var envelope = await TestResponse.ReadJsonAsync<ReportEnvelopeDto<ReportWorkloadDto>>(createResponse);

        var saveResponse = await client.PostAsJsonAsync(
            $"/api/reports/save/{envelope.ReportId}",
            new SaveReportDto { Name = "Raport Q4 2026" });
        Assert.Equal(HttpStatusCode.OK, saveResponse.StatusCode);

        var getResponse = await client.GetAsync($"/api/reports/{envelope.ReportId}");
        Assert.Equal(HttpStatusCode.OK, getResponse.StatusCode);

        var saved = await TestResponse.ReadJsonAsync<ReportDto>(getResponse);
        Assert.Equal(envelope.ReportId, saved.Id);
        Assert.True(saved.IsSaved);
        Assert.Equal("Raport Q4 2026", saved.Name);
        Assert.NotNull(saved.SavedAt);
        Assert.Equal(ReportType.Workload, saved.Type);
        Assert.Equal(projectId, saved.ProjectInfoDto?.Id);
    }

    [Fact]
    public async Task SaveReport_NonExistentReport_ReturnsNotFound()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "owner", "owner@example.com", "Owner");
        using var client = await CreateAuthenticatedClientAsync(app, user);

        var response = await client.PostAsJsonAsync(
            $"/api/reports/save/{Guid.NewGuid()}",
            new SaveReportDto { Name = "Test" });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task GetReport_NonExistentReport_ReturnsNotFound()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "owner", "owner@example.com", "Owner");
        using var client = await CreateAuthenticatedClientAsync(app, user);

        var response = await client.GetAsync($"/api/reports/{Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task GetAvailableReports_FiltersByOnlySavedIsMineAndProjectId()
    {
        using var app = new ScrumDoneApiFactory();
        var userA = await SeedUser(app, "usera", "a@example.com", "User A");
        var userB = await SeedUser(app, "userb", "b@example.com", "User B");
        var project1Id = Guid.NewGuid();
        var project2Id = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            db.Projects.AddRange(
                CreateProject("Project 1", project1Id),
                CreateProject("Project 2", project2Id));

            db.Reports.AddRange(
                new Report
                {
                    Id = Guid.NewGuid(),
                    Name = "User A Saved P1",
                    Type = ReportType.Workload,
                    IsSaved = true,
                    SavedAt = DateTimeOffset.UtcNow,
                    DataJson = "{}",
                    ProjectId = project1Id,
                    AuthorId = userA.Id
                },
                new Report
                {
                    Id = Guid.NewGuid(),
                    Name = "User A Temp P1",
                    Type = ReportType.Workload,
                    IsSaved = false,
                    ExpiresAt = DateTimeOffset.UtcNow.AddHours(24),
                    DataJson = "{}",
                    ProjectId = project1Id,
                    AuthorId = userA.Id
                },
                new Report
                {
                    Id = Guid.NewGuid(),
                    Name = "User B Saved P2",
                    Type = ReportType.Workload,
                    IsSaved = true,
                    SavedAt = DateTimeOffset.UtcNow,
                    DataJson = "{}",
                    ProjectId = project2Id,
                    AuthorId = userB.Id
                }
            );
            return Task.CompletedTask;
        });

        using var clientA = await CreateAuthenticatedClientAsync(app, userA);

        // OnlySaved = true (domyślnie), IsMine = true, ProjectId = project1Id
        var response = await clientA.GetAsync(
            $"/api/reports/all?onlySaved=true&isMine=true&projectId={project1Id}&page=1&limit=10");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var paged = await TestResponse.ReadJsonAsync<PagedResultDto<ReportSummaryDto>>(response);
        var item = Assert.Single(paged.Items);
        Assert.Equal("User A Saved P1", item.Name);
        Assert.True(item.IsSaved);
    }

    [Fact]
    public async Task RemoveReport_OwnerDeletesSuccessfully_AndSubsequentGetReturnsNotFound()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "owner", "owner@example.com", "Owner");
        var reportId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            db.Reports.Add(new Report
            {
                Id = reportId,
                Name = "To Delete",
                Type = ReportType.ProjectsAtRisk,
                IsSaved = true,
                SavedAt = DateTimeOffset.UtcNow,
                DataJson = "{}",
                AuthorId = user.Id
            });
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClientAsync(app, user);

        var deleteResponse = await client.DeleteAsync($"/api/reports/{reportId}");
        Assert.Equal(HttpStatusCode.OK, deleteResponse.StatusCode);

        var getResponse = await client.GetAsync($"/api/reports/{reportId}");
        Assert.Equal(HttpStatusCode.NotFound, getResponse.StatusCode);
    }

    [Fact]
    public async Task RemoveReport_NonExistentReport_ReturnsNotFound()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "owner", "owner@example.com", "Owner");
        using var client = await CreateAuthenticatedClientAsync(app, user);

        var response = await client.DeleteAsync($"/api/reports/{Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task GetTeamWorkloadReport_CoversAllProjectsAndCanBeNarrowedToSelectedUsers()
    {
        using var app = new ScrumDoneApiFactory();
        var anna = await SeedUser(app, "anna", "anna@example.com", "Anna");
        var bartek = await SeedUser(app, "bartek", "bartek@example.com", "Bartek");
        await SeedUser(app, "outsider", "outsider@example.com", "Outsider");

        await app.SeedDatabaseAsync(db =>
        {
            var alpha = CreateProject("Alpha", Guid.NewGuid());
            alpha.TeamMembers.Add(new ProjectUserMTMRelation { UserId = anna.Id });
            var beta = CreateProject("Beta", Guid.NewGuid());
            beta.TeamMembers.Add(new ProjectUserMTMRelation { UserId = anna.Id });
            beta.TeamMembers.Add(new ProjectUserMTMRelation { UserId = bartek.Id });
            db.Projects.AddRange(alpha, beta);
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClientAsync(app, anna);

        var all = await TestResponse.ReadJsonAsync<ReportEnvelopeDto<ReportWorkloadDto>>(
            await client.GetAsync("/api/reports/workload"));
        Assert.Null(all.Data.ProjectName);
        Assert.Equal(["Anna", "Bartek"], all.Data.UsersWorkloads.Select(u => u.UserSummary.Name).Order());

        var selected = await TestResponse.ReadJsonAsync<ReportEnvelopeDto<ReportWorkloadDto>>(
            await client.GetAsync($"/api/reports/workload?userIds={bartek.Id}"));
        Assert.Equal("Bartek", Assert.Single(selected.Data.UsersWorkloads).UserSummary.Name);
    }

    [Fact]
    public async Task GetCompletedReport_WithUser_ReturnsOnlyTheirAssignmentsAndTheirName()
    {
        using var app = new ScrumDoneApiFactory();
        var anna = await SeedUser(app, "anna", "anna@example.com", "Anna");
        var bartek = await SeedUser(app, "bartek", "bartek@example.com", "Bartek");
        var projectId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            var statuses = SeedStatuses(db);
            db.Projects.Add(CreateProject("Alpha", projectId));
            db.Assignments.AddRange(
                new Assignment
                {
                    Name = "Shared", ProjectId = projectId, StatusId = statuses.DoneStatusId, TimeEstimate = 5m, CompletedAt = DateTimeOffset.UtcNow,
                    Assignees = { new AssignmentUserMTMRelation { UserId = anna.Id }, new AssignmentUserMTMRelation { UserId = bartek.Id } }
                },
                new Assignment
                {
                    Name = "Only Bartek", ProjectId = projectId, StatusId = statuses.DoneStatusId, TimeEstimate = 8m, CompletedAt = DateTimeOffset.UtcNow,
                    Assignees = { new AssignmentUserMTMRelation { UserId = bartek.Id } }
                });
            return Task.CompletedTask;
        });

        using var client = await CreateAuthenticatedClientAsync(app, anna);

        var envelope = await TestResponse.ReadJsonAsync<ReportEnvelopeDto<CompletedReportDto>>(
            await client.GetAsync($"/api/reports/completed-report?userId={anna.Id}"));
        Assert.Equal("Anna", envelope.Data.Scope.UserName);
        Assert.Equal(1, envelope.Data.Totals.CompletedCount);
        Assert.Equal(5m, envelope.Data.Totals.EstimateHours);

        var unknown = await client.GetAsync($"/api/reports/completed-report?userId={Guid.NewGuid()}");
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
    }

    [Fact]
    public async Task SavedReport_KeepsApiCasingAndExposesAuthor()
    {
        using var app = new ScrumDoneApiFactory();
        var user = await SeedUser(app, "owner", "owner@example.com", "Owner");
        using var client = await CreateAuthenticatedClientAsync(app, user);

        var envelope = await TestResponse.ReadJsonAsync<ReportEnvelopeDto<ReportWorkloadDto>>(
            await client.GetAsync("/api/reports/workload"));
        await client.PostAsJsonAsync($"/api/reports/save/{envelope.ReportId}", new SaveReportDto { Name = "Zespol" });

        var saved = await TestResponse.ReadJsonAsync<ReportDto>(await client.GetAsync($"/api/reports/{envelope.ReportId}"));
        Assert.Contains("\"usersWorkloads\"", saved.DataJson);
        Assert.Equal("Owner", saved.Author?.Name);

        var list = await TestResponse.ReadJsonAsync<PagedResultDto<ReportSummaryDto>>(await client.GetAsync("/api/reports/all"));
        Assert.Equal(user.Id, Assert.Single(list.Items).Author?.Id);
    }

    [Fact]
    public async Task SaveAndRemoveReport_ByAnotherUser_ReturnForbidden()
    {
        using var app = new ScrumDoneApiFactory();
        var owner = await SeedUser(app, "owner", "owner@example.com", "Owner");
        var other = await SeedUser(app, "other", "other@example.com", "Other");
        using var ownerClient = await CreateAuthenticatedClientAsync(app, owner);
        using var otherClient = await CreateAuthenticatedClientAsync(app, other);

        var envelope = await TestResponse.ReadJsonAsync<ReportEnvelopeDto<ReportWorkloadDto>>(
            await ownerClient.GetAsync("/api/reports/workload"));

        var save = await otherClient.PostAsJsonAsync($"/api/reports/save/{envelope.ReportId}", new SaveReportDto { Name = "X" });
        var remove = await otherClient.DeleteAsync($"/api/reports/{envelope.ReportId}");

        Assert.Equal(HttpStatusCode.Forbidden, save.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, remove.StatusCode);
    }
}
