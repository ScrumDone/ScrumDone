using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Assignments;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Projects;
using ScrumDone.Api.DTOs.Sprints;
using ScrumDone.Api.DTOs.Users;
using ScrumDone.Api.Services;
using ScrumDone.Api.Utilities;

namespace ScrumDone.Api.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class ProjectsController : ControllerBase
    {
        // assignments are created and listed via /projects/{id:guid}/assignments
        // sprints are created via /projects/{id:guid}/sprints
        // labels are scoped per project via /projects/{id:guid}/assignment-labels
        // order by created date desc unless otherwise specified
        // client-side filters (priority, status, assignee, label) applied after load — not query params here //Why not?

        private readonly IProjectsService _projectsService;

        public ProjectsController(IProjectsService projectsService)
        {
            _projectsService = projectsService;
        }

        // /projects
        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet]
        [ProducesResponseType(typeof(PagedResultDto<ProjectListItemDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        public async Task<IActionResult> GetProjects(
            [FromQuery] ProjectQueryDto query,
            [FromServices] IValidator<ProjectQueryDto> validator)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            await validator.ValidateAndThrowAsync(query);
            return Ok(await _projectsService.GetProjectsAsync(query, userId, User.IsInRole(AppRoles.Standard)));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet("{id:guid}")]
        [ProducesResponseType(typeof(ProjectDetailDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetProject([FromRoute] Guid id)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            return Ok(await _projectsService.GetProjectByIdAsync(id, userId, User.IsInRole(AppRoles.Standard)));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpPost]
        [ProducesResponseType(typeof(ProjectDetailDto), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status409Conflict)]
        public async Task<IActionResult> CreateProject(
            [FromBody] ProjectCreateDto dto,
            [FromServices] IValidator<ProjectCreateDto> validator)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            await validator.ValidateAndThrowAsync(dto);
            var result = await _projectsService.CreateProjectAsync(dto, userId);
            return CreatedAtAction(nameof(GetProject), new {id = result.Id}, result);
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpPatch("{id:guid}")]
        [ProducesResponseType(typeof(ProjectDetailDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status409Conflict)]
        public async Task<IActionResult> UpdateProject(
            [FromRoute] Guid id,
            [FromBody] ProjectUpdateDto dto,
            [FromServices] IValidator<ProjectUpdateDto> validator)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            await validator.ValidateAndThrowAsync(dto);
            var result = await _projectsService.UpdateProjectAsync(id, dto, userId, User.IsInRole(AppRoles.Manager));
            return Ok(result);
        }

        [Authorize(Roles = $"{AppRoles.Admin}")]
        [HttpDelete("{id:guid}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> DeleteProject([FromRoute] Guid id)
        {
            await _projectsService.DeleteProjectAsync(id);
            return NoContent();
        }

        // /projects/{id:guid}/members

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet("{id:guid}/members")]
        [ProducesResponseType(typeof(IEnumerable<UserSummaryDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetMembers(
            [FromRoute] Guid id,
            [FromQuery] TeamMembersQueryDto query,
            [FromServices] IValidator<TeamMembersQueryDto> validator)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            await validator.ValidateAndThrowAsync(query);
            var result = await _projectsService.GetProjectMembersAsync(id, query, userId, User.IsInRole(AppRoles.Standard));
            return Ok(result);
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpPost("{id:guid}/members/{addedUserId:guid}")]
        [ProducesResponseType(typeof(IEnumerable<Guid>), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status409Conflict)]
        public async Task<IActionResult> AddMember(
            [FromRoute] Guid id,
            [FromRoute] Guid addedUserId)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            var user = await _projectsService.AddUserToProjectAsync(id, addedUserId, userId, User.IsInRole(AppRoles.Manager));
            return CreatedAtAction(nameof(AddMember), new {id = id, addedUserId = addedUserId}, user);
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpDelete("{id:guid}/members/{removedUserId:guid}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> RemoveMember(
            [FromRoute] Guid id,
            [FromRoute] Guid removedUserId)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            await _projectsService.RemoveUserFromProjectAsync(id, removedUserId, userId, User.IsInRole(AppRoles.Manager));
            return NoContent();
        }

        // /projects/{id:guid}/sprints
        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet("{id:guid}/sprints/current")]
        [ProducesResponseType(typeof(SprintDetailDto), StatusCodes.Status200OK)]  // ← Summary
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetCurrentSprint(
            [FromRoute] Guid id)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            var result = await _projectsService.GetCurrentSprintAsync(id, userId, User.IsInRole(AppRoles.Standard));
            return Ok(result);
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet("{id:guid}/sprints")]
        [ProducesResponseType(typeof(PagedResultDto<SprintSummaryDto>), StatusCodes.Status200OK)]  // ← Summary
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetSprints(
            [FromRoute] Guid id,
            [FromQuery] SprintQueryDto query,
            [FromServices] IValidator<SprintQueryDto> validator)
        {
            await validator.ValidateAndThrowAsync(query);

            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            var result = await _projectsService.GetSprintsAsync(id, query, userId, User.IsInRole(AppRoles.Standard));
            return Ok(result);
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpPost("{id:guid}/sprints")]
        [ProducesResponseType(typeof(SprintSummaryDto), StatusCodes.Status201Created)]  // ← Summary
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> CreateSprint(
            [FromRoute] Guid id,
            [FromBody] SprintCreateDto dto,
            [FromServices] IValidator<SprintCreateDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);
            var result = await _projectsService.CreateSprintAsync(id, dto);
            return CreatedAtAction(nameof(GetSprints), new {id = result.Id}, result);
        }

        // /projects/{id:guid}/assignment-labels
        // labels are scoped per project — not global

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet("{id:guid}/assignment-labels")]
        [ProducesResponseType(typeof(IEnumerable<AssignmentLabelDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetAssignmentLabels([FromRoute] Guid id)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            var result = await _projectsService.GetAssignmentLabelsAsync(id, User.IsInRole(AppRoles.Standard) ? userId : null);
            return Ok(result);
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpPost("{id:guid}/assignment-labels")]
        [ProducesResponseType(typeof(AssignmentLabelDto), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> CreateAssignmentLabel(
            [FromRoute] Guid id,
            [FromBody] AssignmentLabelCreateDto dto,
            [FromServices] IValidator<AssignmentLabelCreateDto> validator)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            await validator.ValidateAndThrowAsync(dto);
            var result = await _projectsService.CreateAssignmentLabelAsync(id, dto, userId, User.IsInRole(AppRoles.Manager));
            return CreatedAtAction(nameof(GetAssignmentLabels), new { id = result.Id }, result);
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpPatch("{id:guid}/assignment-labels/{labelId:guid}")]
        [ProducesResponseType(typeof(AssignmentLabelDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> UpdateAssignmentLabel(
            [FromRoute] Guid id,
            [FromRoute] Guid labelId,
            [FromBody] AssignmentLabelUpdateDto dto,
            [FromServices] IValidator<AssignmentLabelUpdateDto> validator)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            await validator.ValidateAndThrowAsync(dto);
            var result = await _projectsService.UpdateAssignmentLabelAsync(id, labelId, dto, userId, User.IsInRole(AppRoles.Manager));
            return Ok(result);
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpDelete("{id:guid}/assignment-labels/{labelId:guid}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> DeleteAssignmentLabel(
            [FromRoute] Guid id,
            [FromRoute] Guid labelId)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            await _projectsService.DeleteAssignmentLabelAsync(id, labelId, userId, User.IsInRole(AppRoles.Manager));
            return NoContent();
        }
    }

}
