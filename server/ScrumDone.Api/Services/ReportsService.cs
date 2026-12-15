using Microsoft.EntityFrameworkCore;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Reports;
using ScrumDone.Api.Mappers;
using ScrumDone.Api.Exceptions;

namespace ScrumDone.Api.Services
{
    public class ReportsService : IReportsService
    {
        private const string DoneStatus = "Done";
        private readonly AppDbContext _context;

        private static decimal capacityHours = 40m; 
        private static decimal wiggleRoom = 4m;

        public ReportsService(AppDbContext context)
        {
            _context = context;
        }
        public async Task<ReportWorkloadDto> CreateWorkloadReport(Guid id)
        {
            var now = DateTimeOffset.UtcNow;

            var project = await _context.Projects
                .AsNoTracking()
                .Where(p => p.Id == id)
                .Select(p => new { p.Id, p.Name })
                .FirstOrDefaultAsync();

            if (project == null)
            {
                throw new NotFoundException(nameof(Project), id);
            }

            var usersData = await _context.Users
                .AsNoTracking()
                .Where(u => u.Projects.Any(tm => tm.ProjectId == id))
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
                ProjectName = project.Name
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

            return reportWorkload;
        }

        public async Task<ReportSprintsDto> CreateSprintReport(Guid id, int nPastSprints)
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

            return sprintReport;
        }

        public async Task<ReportVelocityDto> CreateVelocityReport(Guid projectId, int nPastSprints = 6)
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

            return new ReportVelocityDto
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
        }

        public async Task<CompletedReportDto> CompletedReport(CompletedReportQuery query)
        {
            var assignments = _context.Assignments
                .Where(a => a.Status.Name == DoneStatus)
                .AsQueryable();

            string? companyName = null;
            string? projectName = null;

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

            if (query.From.HasValue)
            {
                assignments = assignments.Where(a => a.CompletedAt >= query.From.Value);
            }

            if (query.To.HasValue)
            {
                assignments = assignments.Where(a => a.CompletedAt <= query.To.Value);
            }

            var rawAssignments = await assignments
                .OrderBy(a => a.Project.Name)
                .ThenByDescending(a => a.CompletedAt)
                .Select(a => a.ToListItemDto())
                .ToListAsync();

            var projectGroups = rawAssignments
                .GroupBy(x => new { x.ProjectId, x.ProjectName })
                .Select(g => new ProjectReportDto
                {
                    ProjectId = g.Key.ProjectId,
                    Name = g.Key.ProjectName,
                    CompletedCount = g.Count(),
                    EstimateHours = g.Sum(x => x.EstimateHours ?? 0),
                    Assignments = g.Select(x => x).ToList()
                })
                .ToList();

            return new CompletedReportDto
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
                    ProjectName = projectName
                },
                Totals = new ReportTotalsDto
                {
                    CompletedCount = projectGroups.Sum(p => p.CompletedCount),
                    EstimateHours = projectGroups.Sum(p => p.EstimateHours),
                    ProjectCount = projectGroups.Count
                },
                Projects = projectGroups
            };
        }

    }

}
