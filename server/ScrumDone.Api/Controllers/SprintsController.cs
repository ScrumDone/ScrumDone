using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.DTOs.Sprints;
using ScrumDone.Api.Services;
using ScrumDone.Api.Utilities;

namespace ScrumDone.Api.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class SprintsController : ControllerBase
    {
                 // sprints are created via POST /projects/{id:guid}/sprints
                 // this controller owns detail, update, delete, and assignment listing
                 // GET /sprints/{id:guid}/assignments loads the full sprint dataset — no pagination
                 // client filters (priority, status, assignee, label) applied locally after load
                 // includeAssignments=true on /projects/{id:guid}/sprints for expand-all

        private readonly ISprintsService _sprintsService;

        public SprintsController(ISprintsService sprintsService)
        {
            _sprintsService = sprintsService;
        }

        // /sprints/{id:guid}
        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet("{id:guid}")]
        [ProducesResponseType(typeof(SprintDetailDto), StatusCodes.Status200OK)]  // ← Detail
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        public async Task<IActionResult> GetSprint([FromRoute] Guid id)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            return Ok(await _sprintsService.GetSprintByIdAsync(id, User.IsInRole(AppRoles.Standard) ? userId : null));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpPatch("{id:guid}")]
        [ProducesResponseType(typeof(SprintDetailDto), StatusCodes.Status200OK)]  // ← Detail
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> UpdateSprint(
            [FromRoute] Guid id,
            [FromBody] SprintUpdateDto dto,
            [FromServices] IValidator<SprintUpdateDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);
            var result = await _sprintsService.UpdateSprintAsync(id, dto);
            return Ok(result);
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpDelete("{id:guid}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> DeleteSprint([FromRoute] Guid id)
        {
            await _sprintsService.DeleteSprintAsync(id);
            return NoContent();
        }

        // /sprints/{id:guid}/assignments
        // returns all assignments for this sprint — no pagination, sprint is the natural bound
        // backlog handled via GET /projects/{id:guid}/assignments?backlog=true instead

        //[HttpGet("{id:guid}/assignments")]
        //[ProducesResponseType(typeof(IEnumerable<AssignmentListItemDto>), StatusCodes.Status200OK)]
        //[ProducesResponseType(StatusCodes.Status404NotFound)]
        //[ProducesResponseType(StatusCodes.Status501NotImplemented)]
        //public async Task<IActionResult> GetAssignments([FromRoute] Guid id)
        //{
        //    return StatusCode(StatusCodes.Status501NotImplemented);
        //}

        // add assignment to sprint and remove from sprint handled through UpdateAssignment
        
    }
}
