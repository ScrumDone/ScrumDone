using Bogus.Extensions.UnitedKingdom;
using Microsoft.EntityFrameworkCore;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Reports;
using ScrumDone.Api.Migrations;
using ScrumDone.Api.Mappers;
using Bogus.DataSets;

namespace ScrumDone.Api.Services
{
    public class ReportsService : IReportsService
    {
        private readonly AppDbContext _context;

        private static decimal capacityHours = 40; 

        public ReportsService(AppDbContext context)
        {
            _context = context;
        }
        public async Task<ReportWorkloadDto> CreateWorkloadReport(Guid id)
        {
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

            var reportWorkload = new ReportWorkloadDto();

            reportWorkload.ProjectName = rawData.ProjectName;

            foreach (var user in rawData.Users)
            {
                var userWorkload = new UserWorkload();

                userWorkload.UserSummary = user.User.ToSummaryDto();
                userWorkload.OpenHours = user.OpenAssignments.Sum(a => a.TimeEstimate) ?? 0m;
                userWorkload.OpenCount = user.OpenAssignments.Count();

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

                userWorkload.ByProject = byProject;

                reportWorkload.UsersWorkloads.Add(userWorkload);
            }

            return reportWorkload;
        }

    }

}
