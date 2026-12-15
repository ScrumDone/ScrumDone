using Bogus.Extensions.UnitedKingdom;
using Microsoft.EntityFrameworkCore;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Reports;
using ScrumDone.Api.Migrations;
using ScrumDone.Api.Mappers;
using Bogus.DataSets;
using Microsoft.AspNetCore.Mvc.RazorPages;
using ScrumDone.Api.Exceptions;

namespace ScrumDone.Api.Services
{
    public class ReportsService : IReportsService
    {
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

            var rawData = await _context.Projects
                .AsNoTracking()
                .AsSplitQuery()
                .Where(p => p.Id == id)
                .Select(p => new
                {
                    ProjectId = p.Id,
                    ProjectName = p.Name,
                    Users = p.TeamMembers
                        .GroupBy(tm => tm.UserId)
                        .Select(g => g.First().User)
                        .Select(u => new
                        {
                            User = u,
                            OpenAssignments = u.Assignments
                                .Select(ua => ua.Assignment)
                                .Where(a =>a.Sprint != null && a.Sprint.StartDate <= now && a.Sprint.EndDate >= now)
                                .Select(a => new
                                {
                                    ProjectName = a.Project.Name,
                                    a.ProjectId,
                                    a.TimeEstimate
                                })
                                .ToList()
                        })
                        .ToList()
                })
                .FirstOrDefaultAsync();

            if (rawData == null)
            {
                throw new NotFoundException(nameof(Project), id);
            }

            var reportWorkload = new ReportWorkloadDto
            {
                ProjectName = rawData.ProjectName
            };

            foreach (var user in rawData.Users)
            {
                var userWorkload = new UserWorkload
                {
                    UserSummary = user.User.ToSummaryDto(),
                    OpenHours = user.OpenAssignments.Sum(a => a.TimeEstimate) ?? 0m,
                    OpenCount = user.OpenAssignments.Count()
                };

                var byProject = user.OpenAssignments
                .GroupBy(a => new {a.ProjectId, a.ProjectName})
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

            var projectsBasics = reportWorkload.UsersWorkloads
                .SelectMany(uw => uw.ByProject)
                .DistinctBy(bp => bp.ProjectId)
                .Select(bp => new ProjectsBasics{ProjectName = bp.ProjectName, ProjectId = bp.ProjectId })
                .ToList();

            reportWorkload.Projects = projectsBasics;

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

            return sprintReport;
        }

    }

}
