using ScrumDone.Api.DTOs.Assignments;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Projects;
using ScrumDone.Api.DTOs.Sprints;
using ScrumDone.Api.DTOs.Users;

namespace ScrumDone.Api.Services
{
    public interface IProjectsService
    {
        Task<PagedResultDto<ProjectListItemDto>> GetProjectsAsync(ProjectQueryDto query, Guid userId, bool isStandardUser);

        Task<ProjectDetailDto> GetProjectByIdAsync(Guid id, Guid userId, bool isStandardUser);
    
        Task<ProjectDetailDto> CreateProjectAsync(ProjectCreateDto dto, Guid userId);

        Task<ProjectDetailDto> UpdateProjectAsync(Guid id, ProjectUpdateDto dto, Guid userId, bool isManager);

        Task DeleteProjectAsync(Guid id);

        // team members
        Task<PagedResultDto<UserSummaryDto>> GetProjectMembersAsync(Guid id, TeamMembersQueryDto query, Guid userId, bool isStandardUser);
    
        Task<UserSummaryDto> AddUserToProjectAsync(Guid id, Guid addedUserId, Guid userId, bool isManager);

        Task RemoveUserFromProjectAsync(Guid id, Guid removedUserId, Guid userId, bool isManager);

        // sprints
        Task<SprintDetailDto?> GetCurrentSprintAsync(Guid id, Guid userId, bool isStandardUser);
        Task<PagedResultDto<SprintSummaryDto>> GetSprintsAsync(Guid id, SprintQueryDto query, Guid userId, bool isStandardUser);
        Task<SprintSummaryDto> CreateSprintAsync(Guid id, SprintCreateDto dto);

        // assignments-labels
        Task<IEnumerable<AssignmentLabelDto>> GetAssignmentLabelsAsync(Guid id, Guid? userId = null);
        Task<AssignmentLabelDto> CreateAssignmentLabelAsync(Guid id, AssignmentLabelCreateDto dto, Guid userId, bool isManager);
        Task<AssignmentLabelDto> UpdateAssignmentLabelAsync(Guid id, Guid labelId, AssignmentLabelUpdateDto dto, Guid userId, bool isManager);
        Task DeleteAssignmentLabelAsync(Guid id, Guid labelId, Guid userId, bool isManager);
    }
}
