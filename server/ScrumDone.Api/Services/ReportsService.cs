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
            if (!await _context.Projects.AnyAsync(p => p.Id == id))
                throw new NotFoundException(nameof(Project), id);

            var rawData = await _context.Projects
                .AsNoTracking()
                .Where(p => p.Id == id)
                .Select(p => new
                {
                    ProjectId = p.Id,
                    ProjectName = p.Name,
                    Users = p.TeamMembers
                        .Select(tm => tm.User)
                        .Distinct()
                        .Select(u => new
                        {
                            User = u,
                            OpenAssignments = u.Assignments
                                .Select(ua => ua.Assignment)
                                .Where(a =>a.Sprint != null && a.Sprint.StartDate < DateTimeOffset.UtcNow && a.Sprint.EndDate > DateTimeOffset.UtcNow)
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
                .Select(bp => new ProjectsBasics{ProjectName = bp.ProjectName, ProjectId = bp.ProjectId })
                .Distinct()
                .ToList();

            reportWorkload.Projects = projectsBasics;

            return reportWorkload;
        }

    }

}
