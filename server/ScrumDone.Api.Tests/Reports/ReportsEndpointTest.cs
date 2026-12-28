using System.Net;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Reports;
using ScrumDone.Api.Tests.Common;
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

        return user;
    }

    // ─────────────────────────────────────────────────────────
    // GET /api/reports/workload/{projectId}
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task GetWorkloadReport_NonExistentProject_ReturnsNotFoundProblem()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = app.CreateClient();

        var response = await client.GetAsync($"/api/reports/workload/{Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ProblemDetails>(response);
        Assert.Equal(404, problem.Status);
    }

    [Fact]
    public async Task GetWorkloadReport_EmptyTeam_ReturnsEmptyWorkloadsAndProjects()
    {
        using var app = new ScrumDoneApiFactory();
        var projectId = Guid.NewGuid();

        await app.SeedDatabaseAsync(db =>
        {
            db.Projects.Add(CreateProject("Empty Team Project", projectId));
            return Task.CompletedTask;
        });

        using var client = app.CreateClient();
        var response = await client.GetAsync($"/api/reports/workload/{projectId}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var report = await TestResponse.ReadJsonAsync<ReportWorkloadDto>(response);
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
            targetProject.TeamMembers.Add(new ProjectUserMTMRelation { UserId = userOk.Id }); // duplikat do sprawdzenia GroupBy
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
                // 1. userOk: 36h w aktywnym sprincie (granica wiggleRoom: |40 - 36| <= 4 -> "OK")
                // + zadanie z TimeEstimate = null (wlicza się do OpenCount, 0h)
                // + 20h w przeszłym sprincie (ignorowane)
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

                // 2. userOverloaded: 30h (Alpha) + 15h (Beta) w aktywnym sprincie = 45h (> 44h -> "Overloaded")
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

                // 3. userUnderloaded: 10h w aktywnym sprincie (< 36h -> "Underloaded")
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

        using var client = app.CreateClient();
        var response = await client.GetAsync($"/api/reports/workload/{targetProjectId}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var report = await TestResponse.ReadJsonAsync<ReportWorkloadDto>(response);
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
        using var client = app.CreateClient();

        var response = await client.GetAsync($"/api/reports/sprints/{Guid.NewGuid()}?nPastSprints=3");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ProblemDetails>(response);
        Assert.Equal(404, problem.Status);
    }

    [Fact]
    public async Task GetSprintsReport_WithInvalidQuery_ReturnsBadRequestProblem()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = app.CreateClient();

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

        using var client = app.CreateClient();
        var response = await client.GetAsync($"/api/reports/sprints/{sprintId}?nPastSprints=5");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var report = await TestResponse.ReadJsonAsync<ReportSprintsDto>(response);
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
        var projectId = Guid.NewGuid();
        var targetSprintId = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;

        await app.SeedDatabaseAsync(db =>
        {
            var statuses = SeedStatuses(db);
            db.Projects.Add(CreateProject("Core Project", projectId));

            // 3 przeszłe sprinty: 20h, 30h, 40h -> przy nPastSprints=2 weźmie tylko 2 najnowsze (30h i 40h)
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

        using var client = app.CreateClient();
        var response = await client.GetAsync($"/api/reports/sprints/{targetSprintId}?nPastSprints=2");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var report = await TestResponse.ReadJsonAsync<ReportSprintsDto>(response);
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

        using var client = app.CreateClient();
        var response = await client.GetAsync($"/api/reports/sprints/{targetSprintId}?nPastSprints=3");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var report = await TestResponse.ReadJsonAsync<ReportSprintsDto>(response);
        Assert.Equal("OK", report.Status);
    }

    [Fact]
    public async Task GetSprintsReport_WhenPlannedBelowHistoryMin_ReturnsUnderloadedStatus()
    {
        using var app = new ScrumDoneApiFactory();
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

        using var client = app.CreateClient();
        var response = await client.GetAsync($"/api/reports/sprints/{targetSprintId}?nPastSprints=3");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var report = await TestResponse.ReadJsonAsync<ReportSprintsDto>(response);
        Assert.Equal("Underloaded", report.Status);
    }

    // ─────────────────────────────────────────────────────────
    // GET /api/reports/sprints-velocity/{projectId}
    // ─────────────────────────────────────────────────────────

    [Fact]
    public async Task GetSprintsVelocityReport_NonExistentProject_ReturnsNotFoundProblem()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = app.CreateClient();

        var response = await client.GetAsync($"/api/reports/sprints-velocity/{Guid.NewGuid()}?nPastSprints=6");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);

        var problem = await TestResponse.ReadJsonAsync<ProblemDetails>(response);
        Assert.Equal(404, problem.Status);
    }

    [Fact]
    public async Task GetSprintsVelocityReport_WithInvalidQuery_ReturnsBadRequestProblem()
    {
        using var app = new ScrumDoneApiFactory();
        using var client = app.CreateClient();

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
        var projectId = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;
        var lastSprintEnd = now.AddDays(-2);
        var expectedFinish = lastSprintEnd.AddDays(20);

        await app.SeedDatabaseAsync(db =>
        {
            var statuses = SeedStatuses(db);

            db.Projects.Add(CreateProject("Velocity Project", projectId, expectedFinish));

            // 2 zakończone sprinty po 14 dni:
            // Sprint 1: Done = 20h, ToDo = 10h
            // Sprint 2: Done = 30h
            // AvgVelocity = 25h/sprint, Min = 20h, Max = 30h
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

            // Trwający sprint (EndDate > now) - nie powinien trafić do pastSprints
            var activeSprint = new Sprint
            {
                Id = Guid.NewGuid(),
                Name = "Sprint 3 (Active)",
                ProjectId = projectId,
                StartDate = now.AddDays(-1),
                EndDate = now.AddDays(13)
            };

            db.Sprints.AddRange(sprint1, sprint2, activeSprint);

            // Backlog remaining (!= Done): 10h + 55h = 65h
            // SprintsRemaining = Ceiling(65 / 25) = 3 -> 3 * 14 dni = 42 dni od lastSprintEnd
            // DelayDays = (lastSprintEnd + 42d) - (lastSprintEnd + 20d) = +22 dni
            db.Assignments.AddRange(
                new Assignment { Name = "S1 Done", ProjectId = projectId, SprintId = sprint1.Id, StatusId = statuses.DoneStatusId, TimeEstimate = 20m },
                new Assignment { Name = "S1 Open", ProjectId = projectId, SprintId = sprint1.Id, StatusId = statuses.TodoStatusId, TimeEstimate = 10m },
                new Assignment { Name = "S2 Done", ProjectId = projectId, SprintId = sprint2.Id, StatusId = statuses.DoneStatusId, TimeEstimate = 30m },
                new Assignment { Name = "S3 Open", ProjectId = projectId, SprintId = activeSprint.Id, StatusId = statuses.TodoStatusId, TimeEstimate = 55m }
            );

            return Task.CompletedTask;
        });

        using var client = app.CreateClient();
        var response = await client.GetAsync($"/api/reports/sprints-velocity/{projectId}?nPastSprints=6");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var report = await TestResponse.ReadJsonAsync<ReportVelocityDto>(response);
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

        using var client = app.CreateClient();
        var response = await client.GetAsync($"/api/reports/sprints-velocity/{projectId}?nPastSprints=6");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var report = await TestResponse.ReadJsonAsync<ReportVelocityDto>(response);
        Assert.Equal(0m, report.BacklogRemainingHours);
        Assert.Equal(0, report.SprintsRemaining);
        Assert.NotNull(report.ForecastFinishDate);
        Assert.Null(report.DelayDays);
    }

    [Fact]
    public async Task GetSprintsVelocityReport_WhenZeroVelocityAndRemainingBacklog_LeavesForecastNull()
    {
        using var app = new ScrumDoneApiFactory();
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

            // Brak ukończonych zadań -> avgVelocity = 0, ale backlogRemainingHours = 20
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

        using var client = app.CreateClient();
        var response = await client.GetAsync($"/api/reports/sprints-velocity/{projectId}?nPastSprints=6");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var report = await TestResponse.ReadJsonAsync<ReportVelocityDto>(response);
        Assert.Equal(0m, report.AverageVelocityHours);
        Assert.Equal(20m, report.BacklogRemainingHours);
        Assert.Equal(0, report.SprintsRemaining);
        Assert.Null(report.ForecastFinishDate);
        Assert.Null(report.DelayDays);
    }
}