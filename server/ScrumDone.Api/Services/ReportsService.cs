using Microsoft.EntityFrameworkCore;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Reports;
using ScrumDone.Api.Mappers;
using ScrumDone.Api.Exceptions;
using ScrumDone.Api.DTOs.Common;
using System.Text.Json;

namespace ScrumDone.Api.Services
{
    public class ReportsService : IReportsService
    {
        private const string DoneStatus = "Done";
        // Same casing as API responses, so a saved report reads exactly like a fresh one.
        private static readonly JsonSerializerOptions ReportJsonOptions = new(JsonSerializerDefaults.Web);
        private readonly AppDbContext _context;

        private static decimal capacityHours = 40m; 
        private static decimal wiggleRoom = 4m;

        public ReportsService(AppDbContext context)
        {
            _context = context;
        }

        public async Task<Guid> AddTempReportAsync(string reportData, string? parametersData, ReportType type, Guid userId, Guid? projectId)
        {
            var report = new Report
            {
                Id = Guid.NewGuid(),
                Name = $"Report from {DateTimeOffset.UtcNow}",
                Type = type,
                IsSaved = false,

                DataJson = reportData,
                ParametersJson = parametersData,

                ExpiresAt = DateTimeOffset.UtcNow.AddDays(1),

                ProjectId = projectId,
                AuthorId = userId
            };

            await _context.Reports.AddAsync(report);
            await _context.SaveChangesAsync();

            return report.Id;
        }

        public async Task SaveReportAsync(Guid id, SaveReportDto dto, Guid userId)
        {
            var report = await _context.Reports.FirstOrDefaultAsync(r => r.Id == id) ?? throw new NotFoundException(nameof(Report), id);
            var now = DateTimeOffset.UtcNow;

            if (report.AuthorId != userId)
            {
                throw new UnauthorizedAccessException();
            }

            if (!report.IsSaved)
            {
                if (!string.IsNullOrWhiteSpace(dto.Name))
                {
                    report.Name = dto.Name.Trim();
                }
                    
                report.IsSaved = true;
                report.SavedAt = now;
                report.ExpiresAt = null;
            }

            await _context.SaveChangesAsync();
        }

        public async Task<ReportDto> GetReportAsync(Guid id)
        {
            var report = await _context.Reports.Include(r => r.Project).Include(r => r.Author).FirstOrDefaultAsync(r => r.Id == id) ?? throw new NotFoundException(nameof(Report), id);

            var dto = report.ToDto();

            return dto;
        }

        public async Task<PagedResultDto<ReportSummaryDto>> GetAvailableReportsAsync(GetReportsQuery query, Guid userId)
        {
            var baseQuery = _context.Reports
                .AsNoTracking()
                .AsQueryable();

            if (query.OnlySaved)
            {
                baseQuery = baseQuery.Where(r => r.IsSaved);
            }

            if (query.IsMine)
            {
                baseQuery = baseQuery.Where(r => r.AuthorId == userId);
            }

            if (query.ProjectId.HasValue)
            {
                baseQuery = baseQuery.Where(r => r.ProjectId == query.ProjectId.Value);
            }

            if (query.CreatedAtFrom.HasValue)
            {
                baseQuery = baseQuery.Where(r => r.CreatedAt >= query.CreatedAtFrom.Value);
            }

            if (query.CreatedAtTo.HasValue)
            {
                baseQuery = baseQuery.Where(r => r.CreatedAt <= query.CreatedAtTo.Value);
            }

            var totalCount = await baseQuery.CountAsync();

            var reportsFromDb = await baseQuery
                .Include(r => r.Project)
                .Include(r => r.Author)
                .OrderByDescending(r => r.CreatedAt)
                .ThenBy(r => r.Id)
                .Skip((query.Page - 1) * query.Limit)
                .Take(query.Limit)
                .ToArrayAsync();

            var items = reportsFromDb
                .Select(r => r.ToSummaryDto())
                .ToList();

            return new PagedResultDto<ReportSummaryDto>(items, query.Page, query.Limit, totalCount);
        }

        public async Task RemoveReportAsync(Guid id, Guid userId)
        {
            var report =await _context.Reports.Include(r => r.Project).FirstOrDefaultAsync(r => r.Id == id) ?? throw new NotFoundException(nameof(Report), id);
           
           if (report.AuthorId != userId)
            {
                throw new UnauthorizedAccessException();
            }

            _context.Reports.Remove(report);

            await _context.SaveChangesAsync();
            return;
        }

        private async Task<ReportEnvelopeDto<T>> SaveAsTempAsync<T>(T data, object? parameters, ReportType type, Guid userId, Guid? projectId = null)
        {
            var dataJson = JsonSerializer.Serialize(data, ReportJsonOptions);
            var parametersJson = parameters is null ? null : JsonSerializer.Serialize(parameters, ReportJsonOptions);

            var reportId = await AddTempReportAsync(dataJson, parametersJson, type, userId, projectId);

            return new ReportEnvelopeDto<T>
            {
                ReportId = reportId,
                IsSaved = false,
                Data = data
            };
        }
        public async Task<ReportEnvelopeDto<ReportWorkloadDto>> CreateWorkloadReportAsync(Guid? projectId, Guid[] userIds, Guid userId)
        {
            var now = DateTimeOffset.UtcNow;

            string? projectName = null;

            if (projectId.HasValue)
            {
                projectName = await _context.Projects
                    .Where(p => p.Id == projectId.Value)
                    .Select(p => p.Name)
                    .FirstOrDefaultAsync() ?? throw new NotFoundException(nameof(Project), projectId.Value);
            }

            // Without projectId: members of every project that is not deleted.
            var users = _context.Users
                .AsNoTracking()
                .Where(u => _context.Projects.Any(p =>
                    (projectId == null || p.Id == projectId) &&
                    p.TeamMembers.Any(tm => tm.UserId == u.Id)));

            if (userIds.Length > 0)
            {
                users = users.Where(u => userIds.Contains(u.Id));
            }

            var usersData = await users
                .Select(u => new
                {
                    User = u,
                    OpenAssignments = u.Assignments
                        .Select(ua => ua.Assignment)
                        .Where(a => a.Sprint != null && a.Sprint.StartDate <= now && a.Sprint.EndDate >= now)
                        .Select(a => new
                        {
                            ProjectName = a.Project.Name,
                            a.ProjectId,
                            a.TimeEstimate
                        })
                        .ToList()
                })
                .ToListAsync();

            var reportWorkload = new ReportWorkloadDto
            {
                ProjectName = projectName
            };

            foreach (var user in usersData)
            {
                var userWorkload = new UserWorkload
                {
                    UserSummary = user.User.ToSummaryDto(),
                    OpenHours = user.OpenAssignments.Sum(a => a.TimeEstimate) ?? 0m,
                    OpenCount = user.OpenAssignments.Count
                };

                var byProject = user.OpenAssignments
                    .GroupBy(a => new { a.ProjectId, a.ProjectName })
                    .Select(g => new WorkloadPerProject
                    {
                        ProjectId = g.Key.ProjectId,
                        ProjectName = g.Key.ProjectName,
                        Hours = g.Sum(x => x.TimeEstimate) ?? 0m,
                        Count = g.Count()
                    })
                    .ToList();

                if (Math.Abs(capacityHours - userWorkload.OpenHours) <= wiggleRoom)
                {
                    userWorkload.UserStatus = "OK";
                }
                else if (userWorkload.OpenHours > capacityHours)
                {
                    userWorkload.UserStatus = "Overloaded";
                }
                else
                {
                    userWorkload.UserStatus = "Underloaded";
                }

                userWorkload.ByProject = byProject;

                reportWorkload.UsersWorkloads.Add(userWorkload);
            }

            reportWorkload.Projects = reportWorkload.UsersWorkloads
                .SelectMany(uw => uw.ByProject)
                .DistinctBy(bp => bp.ProjectId)
                .Select(bp => new ProjectsBasics { ProjectName = bp.ProjectName, ProjectId = bp.ProjectId })
                .ToList();

            return await SaveAsTempAsync(
                reportWorkload,
                new { projectId, userIds },
                ReportType.Workload,
                userId,
                projectId: projectId);
        }

        public async Task<ReportEnvelopeDto<ReportSprintsDto>> CreateSprintReportAsync(Guid id, int nPastSprints, Guid userId)
        {
            var sprintReport = new ReportSprintsDto();

            var sprint = await _context.Sprints.AsNoTracking().AsSplitQuery().Include(s => s.Project).Include(s => s.Assignments).FirstOrDefaultAsync(s => s.Id == id) ?? throw new NotFoundException(nameof(Sprint), id);
            var sprintSummary = new MiniSprintSummary { Id = sprint.Id, Name = sprint.Name };
            sprintReport.Sprint = sprintSummary;

            var project = sprint.Project.ToShortSummary();
            sprintReport.Project = project;
            
            var plannedHours = sprint.Assignments.Sum(a => a.TimeEstimate);
            sprintReport.PlannedHours = plannedHours ?? 0m;

            var plannedCount = sprint.Assignments.Count();
            sprintReport.PlannedCount = plannedCount;

            var pastSprints = await _context.Sprints
                .AsNoTracking()
                .Where(s => s.EndDate < sprint.EndDate && s.ProjectId == project.Id)
                .OrderByDescending(s => s.EndDate)
                .Take(nPastSprints)
                .Select(s => new PastSprintSummary
                {
                    Id = s.Id,
                    Name = s.Name,
                    TotalHours = s.Assignments.Sum(a => a.TimeEstimate) ?? 0m
                })
                .ToListAsync();
            
            sprintReport.PastSprints = pastSprints;

            sprintReport.RecommendedMinHours = pastSprints.Select(e => e.TotalHours).DefaultIfEmpty(0m).Min();
            sprintReport.RecommendedMaxHours = pastSprints.Select(e => e.TotalHours).DefaultIfEmpty(0m).Max();
            sprintReport.AverageSprintHours = pastSprints.Select(e => e.TotalHours).DefaultIfEmpty(0m).Average();

            if (!pastSprints.Any())
            {
                sprintReport.Status = "No Historical Data";
            }
            else if (sprintReport.PlannedHours > sprintReport.RecommendedMaxHours)
            {
                sprintReport.OverloadHours = sprintReport.PlannedHours - sprintReport.RecommendedMaxHours;
                sprintReport.Status = "Overloaded";
            }
            else if (sprintReport.PlannedHours < sprintReport.RecommendedMinHours)
            {
                sprintReport.Status = "Underloaded";
            }
            else
            {
                sprintReport.Status = "OK";
            }

            sprintReport.CreatedAt = DateTimeOffset.UtcNow;

            return await SaveAsTempAsync(
                sprintReport,
                new { sprintId = id, nPastSprints },
                ReportType.Sprints,
                userId,
                projectId: sprint.ProjectId);
        }

        public async Task<ReportEnvelopeDto<ReportVelocityDto>> CreateVelocityReportAsync(Guid projectId, int nPastSprints, Guid userId)
        {
            var now = DateTimeOffset.UtcNow;

            var project = await _context.Projects
                .AsNoTracking()
                .FirstOrDefaultAsync(p => p.Id == projectId)
                ?? throw new NotFoundException(nameof(Project), projectId);

            var pastSprints = await _context.Sprints
                .AsNoTracking()
                .Where(s => s.ProjectId == projectId && s.EndDate <= now)
                .OrderByDescending(s => s.EndDate)
                .Take(nPastSprints)
                .Select(s => new SprintVelocitySummary
                {
                    Id = s.Id,
                    Name = s.Name,
                    StartDate = s.StartDate,
                    EndDate = s.EndDate,

                    PlannedHours = s.Assignments.Sum(a => a.TimeEstimate) ?? 0m,
                    DoneHours = s.Assignments
                        .Where(a => a.Status.Name == DoneStatus)
                        .Sum(a => a.TimeEstimate) ?? 0m
                })
                .ToListAsync();

            pastSprints.Reverse();

            var avgVelocity = pastSprints.Select(s => s.DoneHours).DefaultIfEmpty(0m).Average();
            var minVelocity = pastSprints.Select(s => s.DoneHours).DefaultIfEmpty(0m).Min();
            var maxVelocity = pastSprints.Select(s => s.DoneHours).DefaultIfEmpty(0m).Max();

            var backlogRemainingHours = await _context.Assignments
                .AsNoTracking()
                .Where(a => a.ProjectId == projectId && a.Status.Name != DoneStatus)
                .SumAsync(a => a.TimeEstimate) ?? 0m;

            int sprintLengthDays = 14;
            if (pastSprints.Any())
            {
                sprintLengthDays = pastSprints
                    .Select(s => (int)Math.Round((s.EndDate - s.StartDate).TotalDays))
                    .Where(days => days > 0)
                    .GroupBy(days => days)
                    .OrderByDescending(g => g.Count())
                    .Select(g => g.Key)
                    .FirstOrDefault(14);
            }

            int sprintsRemaining = 0;
            DateTimeOffset? forecastEndDate = null;
            int? delayDays = null;

            if (backlogRemainingHours == 0m)
            {
                forecastEndDate = now;
            }
            else if (avgVelocity > 0m)
            {
                sprintsRemaining = (int)Math.Ceiling(backlogRemainingHours / avgVelocity);

                var baseDate = pastSprints.Any() ? pastSprints.Last().EndDate : now;
                forecastEndDate = baseDate.AddDays(sprintsRemaining * sprintLengthDays);
            }

            if (project.ExpectedFinishDate.HasValue && forecastEndDate.HasValue)
            {
                delayDays = (forecastEndDate.Value.Date - project.ExpectedFinishDate.Value.Date).Days;
            }

            var velocityReport =  new ReportVelocityDto
            {
                CreatedAt = now,
                Project = project.ToShortSummary(),
                ExpectedFinishDate = project.ExpectedFinishDate,
                Sprints = pastSprints,
                AverageVelocityHours = Math.Round(avgVelocity, 2),
                MinVelocityHours = minVelocity,
                MaxVelocityHours = maxVelocity,
                BacklogRemainingHours = backlogRemainingHours,
                SprintsRemaining = sprintsRemaining,
                SprintLengthDays = sprintLengthDays,
                ForecastFinishDate = forecastEndDate,
                DelayDays = delayDays
            };

            return await SaveAsTempAsync(
                velocityReport,
                new { projectId, nPastSprints },
                ReportType.SprintsVelocity,
                userId,
                projectId: projectId);
        }

        public async Task<ReportEnvelopeDto<CompletedReportDto>> CreateCompletedReportAsync(CompletedReportQuery query, Guid userId)
        {
            var assignments = _context.Assignments
                .Where(a => a.Status.Name == DoneStatus)
                .AsQueryable();

            string? companyName = null;
            string? projectName = null;
            string? userName = null;

            if (query.CompanyId.HasValue)
            {
                assignments = assignments.Where(a => a.Project.CompanyId == query.CompanyId.Value);
                companyName = await _context.Companies
                    .Where(c => c.Id == query.CompanyId.Value)
                    .Select(c => c.Name)
                    .FirstOrDefaultAsync() ?? throw new NotFoundException(nameof(Company), query.CompanyId.Value);
            }

            if (query.ProjectId.HasValue)
            {
                assignments = assignments.Where(a => a.ProjectId == query.ProjectId.Value);
                projectName = await _context.Projects
                    .Where(p => p.Id == query.ProjectId.Value)
                    .Select(p => p.Name)
                    .FirstOrDefaultAsync() ?? throw new NotFoundException(nameof(Project), query.ProjectId.Value);
            }

            if (query.UserId.HasValue)
            {
                assignments = assignments.Where(a => a.Assignees.Any(au => au.UserId == query.UserId.Value));
                userName = await _context.Users
                    .Where(u => u.Id == query.UserId.Value)
                    .Select(u => u.Name)
                    .FirstOrDefaultAsync() ?? throw new NotFoundException(nameof(User), query.UserId.Value);
            }

            if (query.From.HasValue)
            {
                assignments = assignments.Where(a => a.CompletedAt >= query.From.Value);
            }

            if (query.To.HasValue)
            {
                assignments = assignments.Where(a => a.CompletedAt <= query.To.Value);
            }

            var assignmentEntities = await assignments
                .AsNoTracking()
                .AsSplitQuery()
                .Include(a => a.Project)
                .Include(a => a.Status)
                .Include(a => a.Priority)
                .Include(a => a.Sprint)
                .Include(a => a.Assignees)
                    .ThenInclude(au => au.User)
                .Include(a => a.Labels)
                    .ThenInclude(al => al.AssignmentLabel)
                .Include(a => a.SubAssignments)
                .OrderBy(a => a.Project.Name)
                .ThenByDescending(a => a.CompletedAt)
                .ToListAsync();

            var rawAssignments = assignmentEntities
                .Select(a => a.ToListItemDto())
                .ToList();

            var projectGroups = rawAssignments
                .GroupBy(x => new { x.ProjectId, x.ProjectName })
                .Select(g => new ProjectReportDto
                {
                    ProjectId = g.Key.ProjectId,
                    Name = g.Key.ProjectName,
                    CompletedCount = g.Count(),
                    EstimateHours = g.Sum(x => x.TimeEstimate ?? 0),
                    Assignments = g.Select(x => x).ToList()
                })
                .ToList();

            var completedReport =  new CompletedReportDto
            {
                CreatedAt = DateTimeOffset.UtcNow,
                Period = new ReportPeriodDto
                {
                    From = query.From,
                    To = query.To
                },
                Scope = new ReportScopeDto
                {
                    CompanyId = query.CompanyId,
                    CompanyName = companyName,
                    ProjectId = query.ProjectId,
                    ProjectName = projectName,
                    UserId = query.UserId,
                    UserName = userName
                },
                Totals = new ReportTotalsDto
                {
                    CompletedCount = projectGroups.Sum(p => p.CompletedCount),
                    EstimateHours = projectGroups.Sum(p => p.EstimateHours),
                    ProjectCount = projectGroups.Count
                },
                Projects = projectGroups
            };

            return await SaveAsTempAsync(
                completedReport,
                query,
                ReportType.Completed,
                userId,
                projectId: query.ProjectId);
        }

        public async Task<ReportEnvelopeDto<SprintBurnupReportDto>> CreateSprintBurnupReportAsync(Guid sprintId, Guid userId)
        {
            var now = DateTimeOffset.UtcNow;

            var sprint = await _context.Sprints
                .Where(s => s.Id == sprintId)
                .Select(s => new
                {
                    s.Id,
                    s.Name,
                    s.StartDate,
                    s.EndDate,
                    ProjectId = s.Project.Id,
                    ProjectName = s.Project.Name
                })
                .FirstOrDefaultAsync() ?? throw new NotFoundException(nameof(Sprint), sprintId);

            var assignments = await _context.Assignments
                .Where(a => a.SprintId == sprintId)
                .Select(a => new
                {
                    a.Id,
                    a.Name,
                    StatusId = a.Status.Id,
                    StatusName = a.Status.Name,
                    StatusHexColor = a.Status.HexColor,
                    PriorityName = a.Priority != null ? a.Priority.Name : null,
                    PriorityHexColor = a.Priority != null ? a.Priority.HexColor : null,
                    EstimateHours = a.TimeEstimate ?? 0,
                    a.DueDate,
                    a.CompletedAt,
                    AddedAt = a.AddedToSprintAt ?? a.CreatedAt
                })
                .ToListAsync();

            var doneAssignments = assignments
                .Where(a => a.StatusName == DoneStatus)
                .ToList();

            var plannedCount = assignments.Count;
            var plannedHours = assignments.Sum(a => a.EstimateHours);
            var doneCount = doneAssignments.Count;
            var doneHours = doneAssignments.Sum(a => a.EstimateHours);

            var completionPct = plannedHours > 0
                ? (int)Math.Round((double)doneHours / (double)plannedHours * 100)
                : (plannedCount > 0 ? (int)Math.Round((double)doneCount / plannedCount * 100) : 0);

            var statusBreakdown = assignments
                .GroupBy(a => new { a.StatusId, a.StatusName, a.StatusHexColor })
                .Select(g => new StatusBreakdownDto
                {
                    StatusId = g.Key.StatusId,
                    Name = g.Key.StatusName,
                    HexColor = g.Key.StatusHexColor,
                    Count = g.Count()
                })
                .ToList();

            var unfinished = assignments
                .Where(a => a.StatusName != DoneStatus)
                .Select(a => new UnfinishedAssignmentDto
                {
                    Id = a.Id,
                    Name = a.Name,
                    Status = new BadgeDto { Name = a.StatusName, HexColor = a.StatusHexColor },
                    Priority = a.PriorityName is null
                        ? null
                        : new BadgeDto
                        {
                            Name = a.PriorityName,
                            HexColor = a.PriorityHexColor ?? string.Empty
                        },
                    DueDate = a.DueDate,
                    IsOverdue = a.DueDate.HasValue && a.DueDate.Value < now
                })
                .OrderByDescending(a => a.IsOverdue)
                .ThenBy(a => a.DueDate)
                .ToList();

            var overdueCount = unfinished.Count(a => a.IsOverdue);

            var burnup = new List<BurnupPointDto>();
            var scopeChanges = new List<ScopeChangeDto>();

            var startDay = sprint.StartDate.Date;
            var endDay = sprint.EndDate.Date;
            var totalDays = (endDay - startDay).Days + 1;

            decimal previousScopeHours = 0;

            for (int i = 0; i < totalDays; i++)
            {
                var currentDay = startDay.AddDays(i);
                var dayNumber = i + 1;

                var scopeHours = assignments
                    .Where(a => a.AddedAt.Date <= currentDay)
                    .Sum(a => a.EstimateHours);

                var doneHoursUpToDay = doneAssignments
                    .Where(a => a.CompletedAt.HasValue && a.CompletedAt.Value.Date <= currentDay)
                    .Sum(a => a.EstimateHours);

                burnup.Add(new BurnupPointDto
                {
                    Day = dayNumber,
                    Date = currentDay,
                    ScopeHours = scopeHours,
                    DoneHours = doneHoursUpToDay
                });

                if (i > 0 && scopeHours != previousScopeHours)
                {
                    scopeChanges.Add(new ScopeChangeDto
                    {
                        Day = dayNumber,
                        DeltaHours = scopeHours - previousScopeHours
                    });
                }

                previousScopeHours = scopeHours;
            }

            var burnupReport = new SprintBurnupReportDto
            {
                Sprint = new SprintInfoDto
                {
                    Id = sprint.Id,
                    Name = sprint.Name,
                    StartDate = sprint.StartDate,
                    EndDate = sprint.EndDate
                },
                Project = new ProjectInfoDto
                {
                    Id = sprint.ProjectId,
                    Name = sprint.ProjectName
                },
                GeneratedAt = now,
                Planned = new MetricSummaryDto
                {
                    Count = plannedCount,
                    Hours = plannedHours
                },
                Done = new MetricSummaryDto
                {
                    Count = doneCount,
                    Hours = doneHours
                },
                CompletionPct = completionPct,
                OverdueCount = overdueCount,
                StatusBreakdown = statusBreakdown,
                Burnup = burnup,
                ScopeChanges = scopeChanges,
                Unfinished = unfinished,
                UnfinishedTotal = unfinished.Count
            };

            return await SaveAsTempAsync(
                burnupReport,
                new { sprintId },
                ReportType.SprintBurnup,
                userId,
                projectId: sprint.ProjectId);
        }

        public async Task<ReportEnvelopeDto<ProjectsAtRiskReportDto>> CreateProjectsAtRiskReportAsync(Guid? companyId, bool onlyActive, Guid userId)
        {
            var today = DateTime.UtcNow.Date;

            var projectsQuery = _context.Projects.AsQueryable();

            if (companyId.HasValue)
            {
                projectsQuery = projectsQuery.Where(p => p.CompanyId == companyId.Value);
            }

            if (onlyActive)
            {
                projectsQuery = projectsQuery.Where(p => p.IsActive);
            }

            var rawProjects = await projectsQuery
                .Select(p => new
                {
                    p.Id,
                    p.Name,
                    p.HexColor,
                    p.StartDate,
                    PlannedEndDate = p.ExpectedFinishDate,
                    TotalHours = p.Assignments.Sum(a => a.TimeEstimate ?? 0),
                    DoneHours = p.Assignments
                        .Where(a => a.Status.Name == DoneStatus)
                        .Sum(a => a.TimeEstimate ?? 0),
                    UnestimatedCount = p.Assignments.Count(a => a.TimeEstimate == null || a.TimeEstimate == 0),
                    // Kiedy skończono ostatnie zadanie. Starsze dane nie mają CompletedAt, wtedy ostatnia zmiana zadania.
                    LastCompletedAt = p.Assignments
                        .Where(a => a.Status.Name == DoneStatus)
                        .Max(a => (DateTimeOffset?)(a.CompletedAt ?? a.UpdatedAt))
                })
                .ToListAsync();

            var projectItems = new List<ProjectAtRiskItemDto>();

            foreach (var p in rawProjects)
            {
                if (!p.StartDate.HasValue || !p.PlannedEndDate.HasValue)
                {
                    var remaining = Math.Max(0, p.TotalHours - p.DoneHours);
                    var donePct = p.TotalHours > 0
                        ? (int)Math.Round((double)p.DoneHours / (double)p.TotalHours * 100)
                        : 0;

                    projectItems.Add(new ProjectAtRiskItemDto
                    {
                        ProjectId = p.Id,
                        Name = p.Name,
                        HexColor = p.HexColor,
                        StartDate = p.StartDate.HasValue ? DateOnly.FromDateTime(p.StartDate.Value.UtcDateTime.Date) : default,
                        PlannedEndDate = p.PlannedEndDate.HasValue ? DateOnly.FromDateTime(p.PlannedEndDate.Value.UtcDateTime.Date) : default,
                        WorkDonePct = donePct,
                        DoneHours = p.DoneHours,
                        TotalHours = p.TotalHours,
                        RemainingHours = remaining,
                        Status = "No Schedule",
                        UnestimatedCount = p.UnestimatedCount
                    });
                    continue;
                }

                var startDate = p.StartDate.Value.UtcDateTime.Date;
                var plannedEndDate = p.PlannedEndDate.Value.UtcDateTime.Date;
                var totalDurationDays = Math.Max(1, (plannedEndDate - startDate).TotalDays);
                var elapsedDays = Math.Max(0, (today - startDate).TotalDays);

                var timeElapsedPct = (int)Math.Round(Math.Clamp(elapsedDays / totalDurationDays * 100, 0, 100));

                var remainingHours = Math.Max(0, p.TotalHours - p.DoneHours);
                var workDonePct = p.TotalHours > 0
                    ? (int)Math.Round((double)p.DoneHours / (double)p.TotalHours * 100)
                    : 0;

                DateTime? forecastEndDate = null;
                int delayDays = 0;

                if (p.TotalHours > 0 && remainingHours == 0)
                {
                    // Projekt skończony: koniec to dzień ukończenia ostatniego zadania, a nie „dziś”.
                    // Z „dziś” opóźnienie rosłoby codziennie i po 14 dniach skończony projekt stałby się zagrożony.
                    var finishedAt = p.LastCompletedAt?.UtcDateTime.Date ?? today;
                    forecastEndDate = finishedAt;
                    delayDays = Math.Max(0, (finishedAt - plannedEndDate).Days);
                }
                else if (p.DoneHours > 0 && elapsedDays > 0)
                {
                    var velocityHoursPerDay = (double)p.DoneHours / elapsedDays;
                    var estimatedDaysLeft = (double)remainingHours / velocityHoursPerDay;
                    forecastEndDate = today.AddDays(Math.Ceiling(estimatedDaysLeft));
                    delayDays = Math.Max(0, (forecastEndDate.Value - plannedEndDate).Days);
                }

                string status;
                var pctGap = timeElapsedPct - workDonePct;

                if (delayDays > 14 || pctGap >= 20)
                {
                    status = "AtRisk";
                }
                else if (delayDays > 0 || pctGap >= 10)
                {
                    status = "Watch";
                }
                else
                {
                    status = "OnTrack";
                }

                projectItems.Add(new ProjectAtRiskItemDto
                {
                    ProjectId = p.Id,
                    Name = p.Name,
                    HexColor = p.HexColor,
                    StartDate = DateOnly.FromDateTime(startDate),
                    PlannedEndDate = DateOnly.FromDateTime(plannedEndDate),
                    TimeElapsedPct = timeElapsedPct,
                    WorkDonePct = workDonePct,
                    DoneHours = p.DoneHours,
                    TotalHours = p.TotalHours,
                    RemainingHours = remainingHours,
                    ForecastEndDate = forecastEndDate.HasValue ? DateOnly.FromDateTime(forecastEndDate.Value) : null,
                    DelayDays = delayDays,
                    Status = status,
                    UnestimatedCount = p.UnestimatedCount
                });
            }

            var risksReport = new ProjectsAtRiskReportDto
            {
                GeneratedAt = DateOnly.FromDateTime(today),
                Summary = new ProjectsAtRiskSummaryDto
                {
                    AtRisk = projectItems.Count(p => p.Status == "AtRisk"),
                    Watch = projectItems.Count(p => p.Status == "Watch"),
                    OnTrack = projectItems.Count(p => p.Status == "OnTrack")
                },
                Projects = projectItems
                    .OrderByDescending(p => p.DelayDays)
                    .ThenByDescending(p => p.TimeElapsedPct - p.WorkDonePct)
                    .ToList()
            };

            return await SaveAsTempAsync(
                risksReport,
                new { CompanyId = companyId, onlyActive = onlyActive },
                ReportType.ProjectsAtRisk,
                userId,
                projectId: null);
        }
    }
}
