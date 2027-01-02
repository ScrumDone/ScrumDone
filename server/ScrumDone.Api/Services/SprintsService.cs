using System.Reflection.Metadata.Ecma335;
using Bogus.DataSets;
using Microsoft.EntityFrameworkCore;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Sprints;
using ScrumDone.Api.Exceptions;
using ScrumDone.Api.Mappers;
using ScrumDone.Api.Services;

namespace Scrumdone.Api.Services
{
    public class SprintsService : ISprintsService
    {
        private readonly AppDbContext _context;
        public SprintsService(AppDbContext context)
        {
            _context = context;
        }

        public async Task<SprintDetailDto> GetSprintByIdAsync(Guid id, Guid? userId = null)
        {
            var sprint = await _context.Sprints
                .OrderByDescending(s => s.StartDate)
                .AsNoTracking()
                .AsSingleQuery() // small result, splitting only adds round trips
                .Include(s => s.Assignments)
                    .ThenInclude(a => a.Status) 
                .Include(s => s.Assignments)
                    .ThenInclude(a => a.Priority)
                .Include(s => s.Assignments)
                    .ThenInclude(a => a.Assignees)
                        .ThenInclude(r => r.User)
                .Include(s => s.Assignments)
                    .ThenInclude(a => a.Labels)
                        .ThenInclude(l => l.AssignmentLabel)
                .Include(s => s.Assignments)
                    .ThenInclude(a => a.SubAssignments)
                .Include(s => s.Assignments)
                    .ThenInclude(a => a.Project)
                .FirstOrDefaultAsync(s => s.Id == id)
                ?? throw new NotFoundException(nameof(Sprint), id);

            if (userId is not null && !await _context.Projects.AnyAsync(p => p.Id == sprint.ProjectId && p.TeamMembers.Any(tm => tm.UserId == userId)))
            {
                throw new UnauthorizedAccessException();
            }

            return sprint.ToDetailDto();
        }

        public async Task<SprintDetailDto> UpdateSprintAsync(Guid id, SprintUpdateDto dto)
        {
            var sprint = await _context.Sprints
                .FirstOrDefaultAsync(s => s.Id == id)
                ?? throw new NotFoundException(nameof(Sprint), id);

            if (dto.StartDate.HasValue || dto.EndDate.HasValue)
            {
                var targetStartDate = dto.StartDate ?? sprint.StartDate;
                var targetEndDate = dto.EndDate ?? sprint.EndDate;

                bool isDateTaken = await _context.Sprints
                    .AnyAsync(sp => sp.ProjectId == sprint.ProjectId 
                                    && sp.Id != id 
                                    && targetStartDate < sp.EndDate 
                                    && targetEndDate > sp.StartDate);

                if (isDateTaken)
                {
                    throw new ConflictException("Those dates are already taken by another sprint");
                }
            }

            if (dto.SetProperties.Contains(nameof(dto.Name))) sprint.Name = dto.Name;
            if (dto.SetProperties.Contains(nameof(dto.StartDate))) sprint.StartDate = dto.StartDate.Value;
            if (dto.SetProperties.Contains(nameof(dto.EndDate))) sprint.EndDate = dto.EndDate.Value;

            if (sprint.StartDate > sprint.EndDate)
            {
                throw new ConflictException("Start date cannot be after end date");
            }

            await _context.SaveChangesAsync();

            sprint = await _context.Sprints
                .AsNoTracking()
                .Include(s => s.Assignments)
                    .ThenInclude(a => a.Status) 
                .Include(s => s.Assignments)
                    .ThenInclude(a => a.Labels)
                        .ThenInclude(l => l.AssignmentLabel)
                .AsSplitQuery()
                .FirstOrDefaultAsync(s => s.Id == id)
                ?? throw new NotFoundException(nameof(Sprint), id);

            return sprint.ToDetailDto();
        }

        public async Task DeleteSprintAsync(Guid id)
        {
            var sprint = await _context.Sprints
                .Include(s => s.Project)
                .FirstOrDefaultAsync(s => s.Id == id)
                ?? throw new NotFoundException(nameof(Sprint), id);

            if (!sprint.Project.IsSetToScrum)
            {
                throw new ConflictException("Sprints cannot be removed from Kanban projects");
            }

            var relatedAssignments =  _context.Assignments
                .Where(a => a.SprintId == sprint.Id).ToList();

            foreach (var assignment in relatedAssignments)
            {
                assignment.SprintId = null;
            }


            _context.Sprints.Remove(sprint);
            await _context.SaveChangesAsync();

            return;
        }
    }
}