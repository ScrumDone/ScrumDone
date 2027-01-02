using Bogus.Extensions.UnitedKingdom;
using Microsoft.EntityFrameworkCore;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Assignments;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Projects;
using ScrumDone.Api.DTOs.Sprints;
using ScrumDone.Api.DTOs.Users;
using ScrumDone.Api.Mappers;
using ScrumDone.Api.Exceptions;
using Bogus.DataSets;
using ScrumDone.Api.Utilities;

namespace ScrumDone.Api.Services
{
    public class ProjectsService : IProjectsService
    {
        private readonly AppDbContext _context;
        private readonly INotificationsService _notificationsService;
        private readonly IFilesService _filesService;

        public ProjectsService(AppDbContext context, INotificationsService notificationsService, IFilesService filesService)
        {
            _context = context;
            _notificationsService = notificationsService;
            _filesService = filesService;
        }
        public async Task<PagedResultDto<ProjectListItemDto>> GetProjectsAsync(ProjectQueryDto query, Guid userId, bool isStandardUser) // I could add Guid? standardUserGuid and then filter only their projects
        {
            var baseQuery = _context.Projects
                .AsNoTracking()
                .AsSplitQuery() // members x assignments multiply the rows
                .Include(p => p.TeamMembers)
                .Include(p => p.Assignments)
                    .ThenInclude(a => a.Status)
                .Include(p => p.Company)
                .AsQueryable();

            if (isStandardUser)
            {
                baseQuery = baseQuery.Where(p => p.TeamMembers.Any(tm => tm.UserId == userId));
            }

            if (query.CompanyId.HasValue)
            {
                var companyExists = await _context.Companies.AnyAsync(c => c.Id == query.CompanyId);
                if (!companyExists)
                    throw new NotFoundException(nameof(Data.Company), query.CompanyId.Value);

                baseQuery = baseQuery.Where(p => p.CompanyId == query.CompanyId);
            }
                
            if (query.UserId.HasValue)
            {
                var userExists = await _context.Users.AnyAsync(c => c.Id == query.UserId);
                if (!userExists)
                    throw new NotFoundException(nameof(User), query.UserId.Value);

                baseQuery = baseQuery.Where(p => p.TeamMembers.Any(user => user.UserId == query.UserId));
            }
                
            if (query.IsActive.HasValue)
                baseQuery = baseQuery.Where(p => p.IsActive == query.IsActive);

            var total = await baseQuery.CountAsync();

            var ProjectsFromDb = await baseQuery
                .OrderByDescending(p => p.IsActive)
                .ThenBy(p => p.Name)
                .ThenBy(p => p.Id)
                .Skip((query.Page - 1) * query.Limit)
                .Take(query.Limit)
                .ToArrayAsync();

            var Projects = ProjectsFromDb.Select(p => p.ToListItemDto());

            var ProjectsPaginated = new PagedResultDto<ProjectListItemDto>(Projects, query.Page, query.Limit, total);
        
            return ProjectsPaginated;
        }

        public async Task<ProjectDetailDto> GetProjectByIdAsync(Guid id, Guid userId, bool isStandardUser)
        {
            if (isStandardUser)
            {
                if (!await _context.Projects.AnyAsync(p => p.Id == id && p.TeamMembers.Any(tm => tm.UserId == userId)))
                {
                    throw new UnauthorizedAccessException();
                }
            }
            
            var project = await _context.Projects
                .Include(p => p.Sprints)
                .Include(p => p.Assignments)
                    .ThenInclude(a => a.Status)
                .Include(p => p.TeamMembers)
                    .ThenInclude(tm => tm.User)
                .Include(p => p.Company)
                .AsSplitQuery()
                .FirstOrDefaultAsync(p => p.Id == id)
                ?? throw new NotFoundException(nameof(Project), id);

            return project.ToDetailDto();
        }
    
        public async Task<ProjectDetailDto> CreateProjectAsync(ProjectCreateDto dto, Guid userId)
        {       
            foreach(var memberId in dto.TeamMemberIds)
            {
                if (!await _context.Users.AnyAsync(u => u.Id == memberId))
                    throw new NotFoundException(nameof(User), memberId);
            }

            if (dto.HexColor == null)
            {
                var usedColors = await _context.Projects
                    .Select(p => p.HexColor)
                    .Distinct()
                    .ToListAsync();

                dto.HexColor = ColorHelper.HighlyDistinctColors
                    .FirstOrDefault(c => !usedColors.Contains(c))
                    ?? ColorHelper.HighlyDistinctColors.Shuffle().FirstOrDefault();
            }

            var newProject = new Project
            {
                Id = Guid.NewGuid(),
                CompanyId = dto.CompanyId,
                Name = dto.Name,
                Description = dto.Description,
                HexColor = dto.HexColor!,
                IsActive = true,
                IsSetToScrum = dto.IsSetToScrum,
                StartDate = dto.StartDate,
                ExpectedFinishDate = dto.ExpectedFinishDate,
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow,
                IsDeleted = false
            };

            var currentSprint = new Sprint
                {
                    Id = Guid.NewGuid(),
                    ProjectId = newProject.Id,
                    StartDate = DateTimeOffset.UtcNow,
                    EndDate = DateTimeOffset.UtcNow.AddDays(14),
                    IsKanban = !dto.IsSetToScrum,
                    CreatedAt = DateTimeOffset.UtcNow,
                    UpdatedAt = DateTimeOffset.UtcNow,
                    IsDeleted = false
                };

            newProject.TeamMembers = dto.TeamMemberIds.Select(id => new ProjectUserMTMRelation
            {
                ProjectId = newProject.Id,
                UserId = id
            }).ToList();

            await _context.Projects.AddAsync(newProject);
            await _context.Sprints.AddAsync(currentSprint);
            await _context.SaveChangesAsync();

            var createdProject = await _context.Projects
                .Include(p => p.Company)
                .Include(p => p.Sprints)
                .Include(p => p.Assignments)
                    .ThenInclude(a => a.Status)
                .Include(p => p.TeamMembers)
                    .ThenInclude(tm => tm.User)
                .AsSplitQuery()
                .FirstAsync(p => p.Id == newProject.Id);

            await NotifyAddedToProjectAsync(newProject, dto.TeamMemberIds, userId);

            return createdProject.ToDetailDto();
        }

        public async Task<ProjectDetailDto> UpdateProjectAsync(Guid id, ProjectUpdateDto dto, Guid userId, bool isManager)
        {
            if (isManager)
            {
                if (!await _context.Projects.AnyAsync(p => p.Id == id && p.TeamMembers.Any(tm => tm.UserId == userId)))
                {
                    throw new UnauthorizedAccessException();
                }
            }

            var projectToUpdate = await _context.Projects
                .Include(p => p.Company)
                .Include(p => p.Sprints)
                .Include(p => p.Assignments)
                    .ThenInclude(a => a.Status)
                .Include(p => p.TeamMembers)
                    .ThenInclude(tm => tm.User)
                .AsSplitQuery()
                .FirstOrDefaultAsync(p => p.Id == id)
                ?? throw new NotFoundException(nameof(Project), id);

            if(dto.SetProperties.Contains(nameof(dto.Name))) projectToUpdate.Name = dto.Name!;
            if(dto.SetProperties.Contains(nameof(dto.Description))) projectToUpdate.Description = dto.Description;
            if (dto.SetProperties.Contains(nameof(dto.HexColor))) projectToUpdate.HexColor = dto.HexColor!;
            if(dto.SetProperties.Contains(nameof(dto.IsActive))) projectToUpdate.IsActive = dto.IsActive.Value!;
            if (dto.SetProperties.Contains(nameof(dto.IsSetToScrum)))
            {
                projectToUpdate.IsSetToScrum = dto.IsSetToScrum.Value;

                foreach (var sprint in projectToUpdate.Sprints)
                {
                    sprint.IsKanban = false;
                }

                if (dto.IsSetToScrum.Value == false)
                {  
                    var now = DateTimeOffset.UtcNow;
                    var sprints = projectToUpdate.Sprints;
                    
                    var currentSprint = sprints
                        .FirstOrDefault(s => s.StartDate <= now && s.EndDate >= now);

                    if (currentSprint == null)
                    {
                        currentSprint = sprints
                            .Where(s => s.StartDate <= now)
                            .OrderByDescending(s => s.StartDate)
                            .FirstOrDefault();
                    }

                    if (currentSprint == null)
                    {
                        currentSprint = new Sprint
                        {
                            Id = Guid.NewGuid(),
                            ProjectId = id,
                            StartDate = DateTimeOffset.UtcNow,
                            EndDate = DateTimeOffset.UtcNow.AddDays(14),
                            IsKanban = true,
                            CreatedAt = now,
                            UpdatedAt = now,
                            IsDeleted = false
                        };

                        _context.Sprints.Add(currentSprint);
                    }
                    currentSprint.IsKanban = true;
                }
                else
                {
                    foreach (var sprint in projectToUpdate.Sprints)
                    {
                        sprint.IsKanban = false;
                    }
                }
            }

            if(dto.SetProperties.Contains(nameof(dto.StartDate))) projectToUpdate.StartDate = dto.StartDate;
            if(dto.SetProperties.Contains(nameof(dto.ExpectedFinishDate))) projectToUpdate.ExpectedFinishDate = dto.ExpectedFinishDate;
            
            if(projectToUpdate.StartDate.HasValue 
            && projectToUpdate.ExpectedFinishDate.HasValue 
            && projectToUpdate.StartDate > projectToUpdate.ExpectedFinishDate)
            {
                throw new ConflictException("Start date cannot be after expected finish date");
            }

            if(dto.SetProperties.Contains(nameof(dto.CompanyId)))
            {
                if (! await _context.Companies.AnyAsync(c => c.Id == dto.CompanyId) && dto.CompanyId != null )
                {
                    throw new NotFoundException(nameof(ScrumDone.Api.Data.Company), dto.CompanyId.Value);
                }
                else
                {
                    projectToUpdate.CompanyId = dto.CompanyId;
                }
            }

            await _context.SaveChangesAsync();

            return projectToUpdate.ToDetailDto();
        }

        public async Task DeleteProjectAsync(Guid id)
        {
            var projectToDelete = await _context.Projects.FirstOrDefaultAsync(p => p.Id == id)
                ?? throw new NotFoundException(nameof(Project), id);

            var files = await _context.Files
                .Where(f => f.ProjectId == id
                    || f.Assignment!.ProjectId == id
                    || f.Message!.Assignment.ProjectId == id)
                .ToListAsync();

            _context.Files.RemoveRange(files);
            _context.Projects.Remove(projectToDelete);
            await _context.SaveChangesAsync();

            await _filesService.DeleteObjectsAsync(files);

            return;
        }

        // team members
        public async Task<PagedResultDto<UserSummaryDto>> GetProjectMembersAsync(Guid id, TeamMembersQueryDto query, Guid userId, bool isStandardUser)
        {
            if (isStandardUser)
            {
                if (!await _context.Projects.AnyAsync(p => p.Id == id && p.TeamMembers.Any(tm => tm.UserId == userId)))
                {
                    throw new UnauthorizedAccessException();
                }
            }

            var project = await _context.Projects
                .Include(p => p.TeamMembers)
                    .ThenInclude(tm => tm.User)
                .FirstOrDefaultAsync(p => p.Id == id)
                ?? throw new NotFoundException(nameof(Project), id);

            var total = project.TeamMembers.Count();

            var team = project.TeamMembers
                .OrderBy(tm => tm.User.Name)
                .ThenBy(tm => tm.User.Id)
                .Skip((query.Page - 1) * query.Limit)
                .Take(query.Limit)
                .Select(tm => tm.User.ToSummaryDto())
                .ToList();

            return new PagedResultDto<UserSummaryDto>(team, query.Page, query.Limit, total);

        }
        public async Task<UserSummaryDto> AddUserToProjectAsync(Guid id, Guid addedUserId, Guid userId, bool isManager)
        {
            if (isManager)
            {
                if (!await _context.Projects.AnyAsync(p => p.Id == id && p.TeamMembers.Any(tm => tm.UserId == userId)))
                {
                    throw new UnauthorizedAccessException();
                }
            }

            var project = await _context.Projects
                .Include(p => p.TeamMembers)
                .FirstOrDefaultAsync(p => p.Id == id)
                ?? throw new NotFoundException(nameof(Project), id);

            var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == addedUserId)
                ?? throw new NotFoundException(nameof(User), addedUserId);

            if (project.TeamMembers.Any(tm => tm.UserId == addedUserId))
                throw new ConflictException("User is already a member of this project");

            project.TeamMembers.Add(new ProjectUserMTMRelation {ProjectId = id, UserId = addedUserId});
            await _context.SaveChangesAsync();

            await NotifyAddedToProjectAsync(project, [addedUserId], userId);

            return user.ToSummaryDto();
        }

        private Task NotifyAddedToProjectAsync(Project project, IEnumerable<Guid> memberIds, Guid userId) =>
            _notificationsService.NotifyAsync(
                NotificationTypeNames.ProjectMemberAdded, memberIds, userId, project.Id,
                new NotificationItem { ResourceType = NotificationResourceType.Project, ResourceId = project.Id, Name = project.Name });

        public async Task RemoveUserFromProjectAsync(Guid id, Guid removedUserId, Guid userId, bool isManager)
        {
            if (isManager)
            {
                if (!await _context.Projects.AnyAsync(p => p.Id == id && p.TeamMembers.Any(tm => tm.UserId == userId)))
                {
                    throw new UnauthorizedAccessException();
                }
            }

            var project = await _context.Projects
                .Include(p => p.TeamMembers)
                .FirstOrDefaultAsync(p => p.Id == id)
                ?? throw new NotFoundException(nameof(Project), id);

            if (! await _context.Users.AnyAsync(u => u.Id == removedUserId))
                throw new NotFoundException(nameof(User), removedUserId);

            if (!project.TeamMembers.Any(tm => tm.UserId == removedUserId))
                throw new ConflictException("User is not a member of this project");

            if (project.TeamMembers.Count() == 1)
            {
                throw new ConflictException("Cannot remove the only user");
            }

            var member = project.TeamMembers.FirstOrDefault(m => m.UserId == removedUserId)
                ?? throw new NotFoundException(nameof(User), removedUserId);

            var assignments = await _context.Assignments
                .Include(a => a.Assignees)
                .Where(a => a.ProjectId == id && a.Assignees.Any(au => au.UserId == removedUserId))
                .ToListAsync();
            
            foreach (var assignment in assignments)
            {
                var assigneeLink = assignment.Assignees.First(au => au.UserId == removedUserId);
                assignment.Assignees.Remove(assigneeLink);
            }

            project.TeamMembers.Remove(member);
            await _context.SaveChangesAsync();

            // one notification for the project, none for its tasks. Nothing to open, the access is gone.
            await _notificationsService.NotifyAsync(
                NotificationTypeNames.ProjectMemberRemoved, [removedUserId], userId, null,
                new NotificationItem { ResourceType = NotificationResourceType.Project, Name = project.Name });
            return;
        }

        // sprints

        public async Task<SprintDetailDto?> GetCurrentSprintAsync(Guid id, Guid userId, bool isStandardUser)
        {
            if (isStandardUser)
            {
                if (!await _context.Projects.AnyAsync(p => p.Id == id && p.TeamMembers.Any(tm => tm.UserId == userId)))
                {
                    throw new UnauthorizedAccessException();
                }
            }

            var project = await _context.Projects.FirstOrDefaultAsync(p => p.Id == id)
                ?? throw new NotFoundException(nameof(Project), id);

            var now = DateTimeOffset.UtcNow;
                    
            var currentSprint = await _context.Sprints
                .AsNoTracking()
                .Include(s => s.Assignments)
                    .ThenInclude(a => a.Status)
                .FirstOrDefaultAsync(s => s.ProjectId == id && s.IsKanban == !project.IsSetToScrum && s.StartDate <= now && s.EndDate >= now);

            if (currentSprint == null)
            {
                currentSprint = await _context.Sprints
                    .AsNoTracking()
                    .Include(s => s.Assignments)
                        .ThenInclude(a => a.Status)
                    .Where(s => s.ProjectId == id && s.IsKanban == !project.IsSetToScrum && s.StartDate <= now)
                    .OrderByDescending(s => s.StartDate)
                    .FirstOrDefaultAsync();
            }

            if (currentSprint == null)
            {
                currentSprint = await _context.Sprints
                    .AsNoTracking()
                    .OrderBy(s => s.StartDate)
                    .Include(s => s.Assignments)
                        .ThenInclude(a => a.Status)
                    .Where(s => s.ProjectId == id && s.IsKanban == !project.IsSetToScrum)
                    .FirstOrDefaultAsync();
            }

            return currentSprint?.ToDetailDto();
        }
        public async Task<PagedResultDto<SprintSummaryDto>> GetSprintsAsync(Guid id, SprintQueryDto query, Guid userId, bool isStandardUser)
        {
            if (isStandardUser)
            {
                if (!await _context.Projects.AnyAsync(p => p.Id == id && p.TeamMembers.Any(tm => tm.UserId == userId)))
                {
                    throw new UnauthorizedAccessException();
                }
            }

            var project = await _context.Projects
                .Where(p => p.Id == id)
                .Select(p => new { p.Id, p.IsSetToScrum })
                .FirstOrDefaultAsync() 
                ?? throw new NotFoundException(nameof(Project), id);

            var targetKanban = !project.IsSetToScrum;

            var baseQuery = _context.Sprints
                .AsNoTracking()
                .Include(s => s.Assignments)
                    .ThenInclude(a => a.Status)
                .Where(s => s.ProjectId == id && s.IsKanban == targetKanban)
                .AsSplitQuery();
            
            var total = await baseQuery.CountAsync();

            var sprintsFromDb = await baseQuery

                .OrderBy(s => s.StartDate) // maybe Abs(startDate - DateTimeOffset.UtcNow) would be better?
                .ThenBy(s => s.Id)
                .Skip((query.Page - 1) * query.Limit)
                .Take(query.Limit)
                .ToListAsync();

            var sprints = sprintsFromDb.Select(s => s.ToSummaryDto());

            return new PagedResultDto<SprintSummaryDto>(sprints, query.Page, query.Limit, total);
        }
        public async Task<SprintSummaryDto> CreateSprintAsync(Guid id, SprintCreateDto dto)
        {
            var project = await _context.Projects.FirstOrDefaultAsync(p => p.Id == id);
            if (project == null)
                throw new NotFoundException(nameof(Project), id);
            
            if (!project.IsSetToScrum)
            {
                throw new ConflictException("Sprint is not in Scrum mode, you cannot add new sprints");
            }       

            // date check
            if (await _context.Sprints.AnyAsync(s => s.ProjectId == id && s.EndDate > dto.StartDate && s.StartDate < dto.EndDate))
            {
                throw new ConflictException("Those dates are already taken by another sprint");
            }

            var sprint = new Sprint
            {
                Id = Guid.NewGuid(),
                ProjectId = id,
                Name = dto.Name,
                StartDate = dto.StartDate,
                EndDate = dto.EndDate,
                IsKanban = false,
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow,
                IsDeleted = false
            };

            _context.Sprints.Add(sprint);
            await _context.SaveChangesAsync();

            return sprint.ToSummaryDto();
        }

        // assignments-labels
        // consider adding label counts in the future
        public async Task<IEnumerable<AssignmentLabelDto>> GetAssignmentLabelsAsync(Guid id, Guid? userId = null)
        {
           if (! await _context.Projects.AnyAsync(p => p.Id == id))
                throw new NotFoundException(nameof(Project), id); 

            if (userId is not null && !await _context.Projects.AnyAsync(p => p.Id == id && p.TeamMembers.Any(tm => tm.UserId == userId)))
            {
                throw new UnauthorizedAccessException();
            }

            var labels = await _context.AssignmentLabels
                .OrderBy(l => l.Name)
                .Where(al => al.ProjectId == id)
                .ToListAsync();

            return labels.Select(l => l.ToDto());
        }
        public async Task<AssignmentLabelDto> CreateAssignmentLabelAsync(Guid id, AssignmentLabelCreateDto dto, Guid userId, bool isManager)
        {
            if (isManager)
            {
                if (!await _context.Projects.AnyAsync(p => p.Id == id && p.TeamMembers.Any(tm => tm.UserId == userId)))
                {
                    throw new UnauthorizedAccessException();
                }
            }

            if (! await _context.Projects.AnyAsync(p => p.Id == id))
                throw new NotFoundException(nameof(Project), id);

            if (await _context.AssignmentLabels.Where(l => l.ProjectId == id).CountAsync() >= 50)
                throw new ConflictException("Maximum number of labels reached");

            var normalizedLabelName = dto.Name.Trim();

            if (await _context.AssignmentLabels.AnyAsync(l => l.ProjectId == id && l.Name == normalizedLabelName))
                throw new ConflictException("There is already a label with this name");

            if (dto.HexColor == null)
            {
                var usedColors = await _context.AssignmentLabels
                    .Where(l => l.ProjectId == id)
                    .Select(l => l.HexColor)
                    .Distinct()
                    .ToListAsync();

                dto.HexColor = ColorHelper.HighlyDistinctColors
                    .FirstOrDefault(c => !usedColors.Contains(c))
                    ?? ColorHelper.HighlyDistinctColors.Shuffle().FirstOrDefault();
            }

            var label = new AssignmentLabel
            {
                Id = Guid.NewGuid(),
                ProjectId = id,
                Name = normalizedLabelName,
                HexColor = dto.HexColor!,
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow,
                IsDeleted = false
            };

            await _context.AssignmentLabels.AddAsync(label);
            await _context.SaveChangesAsync();

            return label.ToDto();
        }
        public async Task<AssignmentLabelDto> UpdateAssignmentLabelAsync(Guid id, Guid labelId, AssignmentLabelUpdateDto dto, Guid userId, bool isManager)
        {
            if (isManager)
            {
                if (!await _context.Projects.AnyAsync(p => p.Id == id && p.TeamMembers.Any(tm => tm.UserId == userId)))
                {
                    throw new UnauthorizedAccessException();
                }
            }

            if (! await _context.Projects.AnyAsync(p => p.Id == id))
                throw new NotFoundException(nameof(Project), id); 
            
            var label = await _context.AssignmentLabels.FirstOrDefaultAsync(l => l.Id == labelId && l.ProjectId == id)
                ?? throw new NotFoundException(nameof(AssignmentLabel), labelId);

            if (dto.SetProperties.Contains(nameof(dto.Name)))
            {
                var normalizedName = dto.Name!.Trim();

                if (await _context.AssignmentLabels.AnyAsync(l => l.ProjectId == id && l.Name == normalizedName && l.Id != labelId))
                    throw new ConflictException("There is already a label with this name");

                label.Name = normalizedName;

            }
            if(dto.SetProperties.Contains(nameof(dto.HexColor))) label.HexColor = dto.HexColor!;
            label.UpdatedAt = DateTimeOffset.UtcNow;

            await _context.SaveChangesAsync();
        
            return label.ToDto();
        }
        public async Task DeleteAssignmentLabelAsync(Guid id, Guid labelId, Guid userId, bool isManager)
        {
            if (isManager)
            {
                if (!await _context.Projects.AnyAsync(p => p.Id == id && p.TeamMembers.Any(tm => tm.UserId == userId)))
                {
                    throw new UnauthorizedAccessException();
                }
            }

            if (! await _context.Projects.AnyAsync(p => p.Id == id))
                throw new NotFoundException(nameof(Project), id); 
            
            var label = await _context.AssignmentLabels.FirstOrDefaultAsync(l => l.Id == labelId && l.ProjectId == id)
                ?? throw new NotFoundException(nameof(AssignmentLabel), labelId);

            _context.AssignmentLabels.Remove(label);
            await _context.SaveChangesAsync();

            return;
        }
    }
}
