using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Assignments;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Messages;
using ScrumDone.Api.DTOs.Users;
using ScrumDone.Api.Middleware;
using ScrumDone.Api.Services;
using ScrumDone.Api.Validators.Messages;
using ScrumDone.Api.Utilities;
using static Microsoft.EntityFrameworkCore.DbLoggerCategory;

namespace ScrumDone.Api.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class AssignmentsController : ControllerBase
    {
        // assignments are created via POST /projects/{id:guid}/assignments
        // GET /assignments is for cross-project views only: home page and calendar
        //   requires onlyMine=true OR (dueFrom + dueTo) to prevent unbounded queries
        // GET /projects/{id:guid}/assignments and GET /sprints/{id:guid}/assignments are the scoped versions
        // subtasks are created via POST /projects/{id:guid}/assignments with parentAssignmentId in body
        // assignees and labels managed via dedicated sub-routes (MTM attach/detach)

        private readonly UserManager<User> _userManager;
        private readonly IAssignmentsService _assignmentsService;

        public AssignmentsController(IAssignmentsService assignmentsService,
            UserManager<User> userManager,
            IMessagesService messagesService)
        {
            _userManager = userManager;
            _assignmentsService = assignmentsService;
        }

        // /assignments
        // cross-project: home page (onlyMine=true&dueOn=today) and calendar (dueFrom+dueTo)
        // requires at least one scope filter — returns 400 if neither onlyMine nor date range provided

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet]
        [ProducesResponseType(typeof(PagedResultDto<AssignmentListItemDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        public async Task<IActionResult> GetAssignments(
            [FromQuery] AssignmentQueryDto query,
            [FromServices] IValidator<AssignmentQueryDto> validator)
        {
            await validator.ValidateAndThrowAsync(query);

            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }
            
            if (User.IsInRole(AppRoles.Standard))
            {
                return Ok(await _assignmentsService.GetAssignmentsAsync(query, userId));
            }
        
            else
            {
                return Ok(await _assignmentsService.GetAssignmentsAsync(query));
            }
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet("{id:guid}")]
        [ProducesResponseType(typeof(AssignmentDetailDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetAssignment([FromRoute] Guid id)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }
            
            if (User.IsInRole(AppRoles.Standard))
            {
                return Ok(await _assignmentsService.GetAssignmentByIdAsync(id, userId));
            }
        
            else
            {
                return Ok(await _assignmentsService.GetAssignmentByIdAsync(id));
            }
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpPost]
        [ProducesResponseType(typeof(AssignmentDetailDto), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> CreateAssignment(
            [FromBody] AssignmentCreateDto dto,
            [FromServices] IValidator<AssignmentCreateDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);

            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            var result = await _assignmentsService.CreateAssignmentAsync(dto, userId);

            return CreatedAtAction(
                nameof(GetAssignment),
                new { id = result.Id },
                result);

        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpPatch("{id:guid}")]
        [ProducesResponseType(typeof(AssignmentDetailDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> UpdateAssignment(
            [FromRoute] Guid id,
            [FromBody] AssignmentUpdateDto dto,
            [FromServices] IValidator<AssignmentUpdateDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);

            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }
            
            if (User.IsInRole(AppRoles.Standard))
            {
                return Ok(await _assignmentsService.MinimalUpdateAssignmentAsync(id, dto, userId));
            }
        
            else
            {
                return Ok(await _assignmentsService.UpdateAssignmentAsync(id, dto, userId));
            }
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpDelete("{id:guid}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> DeleteAssignment([FromRoute] Guid id)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            await _assignmentsService.DeleteAssignmentAsync(id, userId);
            return NoContent();
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet("{id:guid}/family")]
        [ProducesResponseType(typeof(AssignmentFamilyDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetAssignmentFamily([FromRoute] Guid id)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            if (User.IsInRole(AppRoles.Standard))
            {
                return Ok(await _assignmentsService.GetFamilyAsync(id, userId));
            }

            else
            {
                return Ok(await _assignmentsService.GetFamilyAsync(id));
            }
        }

        //[HttpGet("{id:guid}/subtasks")]
        //[ProducesResponseType(typeof(IEnumerable<AssignmentListItemDto>), StatusCodes.Status200OK)]
        //[ProducesResponseType(StatusCodes.Status404NotFound)]
        //[ProducesResponseType(StatusCodes.Status501NotImplemented)]
        //public async Task<IActionResult> GetSubtasks([FromRoute] Guid id)
        //{
        //    return StatusCode(StatusCodes.Status501NotImplemented);
        //}

        // /assignments/{id:guid}/assignees
        // attach/detach users — TaskUserMTMTable
        // no GET: current assignees are embedded in AssignmentListItemDto and AssignmentDetailDto

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpPut("{id:guid}/assignees")]
        [ProducesResponseType(typeof(IEnumerable<UserSummaryDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> UpdateAssignees(
            [FromRoute] Guid id,
            [FromBody] AssignmentAssigneesUpdateDto dto,
            [FromServices] IValidator<AssignmentAssigneesUpdateDto> validator) // add limit on allowed team members
        {
            await validator.ValidateAndThrowAsync(dto);

            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            return Ok(await _assignmentsService.UpdateAssigneesAsync(id, dto, userId));
        }

        // /assignments/{id:guid}/labels
        // attach/detach project-scoped labels — TaskTaskLabelMTMTable
        // no GET: current labels embedded in AssignmentListItemDto and AssignmentDetailDto

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpPut("{id:guid}/labels")]
        [ProducesResponseType(typeof(IEnumerable<AssignmentLabelDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> UpdateLabels(
            [FromRoute] Guid id,
            [FromBody] AssignmentLabelsUpdateDto dto,
            [FromServices] IValidator<AssignmentLabelsUpdateDto> validator) // add limit on allowed team members
        {
            await validator.ValidateAndThrowAsync(dto);

            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            return Ok(await _assignmentsService.UpdateLabelsAsync(id, dto, User.IsInRole(AppRoles.Standard) ? userId : null));
        }

        // /assignment-statuses

        //[HttpGet("statuses")]
        //[ProducesResponseType(typeof(IEnumerable<AssignmentStatusDto>), StatusCodes.Status200OK)]
        //[ProducesResponseType(StatusCodes.Status501NotImplemented)]
        //public async Task<IActionResult> GetStatuses()
        //{
        //    return StatusCode(StatusCodes.Status501NotImplemented);
        //}

        // /assignment-messages

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet("{id:guid}/messages")]
        [ProducesResponseType(typeof(PagedResultDto<MessageDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        public async Task<IActionResult> GetMessages(
            [FromRoute] Guid id,
            [FromQuery] MessagesQueryDto query,
            [FromServices] IValidator<MessagesQueryDto> validator)
        {
            await validator.ValidateAndThrowAsync(query);

            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            return Ok(await _assignmentsService.GetMessagesForAssignmentAsync(id, query, userId, User.IsInRole(AppRoles.Standard)));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpPost("{id:guid}/messages")]
        [Consumes("application/json")]
        [ProducesResponseType(typeof(MessageDto), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> CreateMessage(
            [FromRoute] Guid id,
            [FromBody] MessageCreateDto dto,
            [FromServices] IValidator<MessageCreateDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);

            var userIdString = _userManager.GetUserId(User);
            if (!Guid.TryParse(userIdString, out var authorId))
            {
                return Unauthorized();
            }

            var result = await _assignmentsService.CreateMessageForAssignmentAsync(id, dto, authorId);

            return StatusCode(StatusCodes.Status201Created, result);
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpPost("{id:guid}/messages")]
        [Consumes("multipart/form-data")]
        [EnableRateLimiting(RateLimits.Uploads)]
        [RequestSizeLimit(FilesService.MaxFileSizeBytes * MessageCreateFormDtoValidator.MaxFiles + 1024 * 1024)]
        [ProducesResponseType(typeof(MessageDto), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> CreateMessageWithFiles(
            [FromRoute] Guid id,
            [FromForm] MessageCreateFormDto dto,
            [FromServices] IValidator<MessageCreateFormDto> validator,
            CancellationToken ct)
        {
            BindMessageFiles(dto);
            await validator.ValidateAndThrowAsync(dto);

            var userIdString = _userManager.GetUserId(User);
            if (!Guid.TryParse(userIdString, out var authorId))
            {
                return Unauthorized();
            }

            var result = await _assignmentsService.CreateMessageWithFilesAsync(
                id,
                new MessageCreateDto { Text = dto.Text, ParentMessageId = dto.ParentMessageId },
                dto.Files,
                authorId,
                ct);

            return StatusCode(StatusCodes.Status201Created, result);
        }


        // /assignment-priorities

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet("priorities")]
        [ProducesResponseType(typeof(IEnumerable<AssignmentPriorityDto>), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetPriorities()
        {
            return Ok(await _assignmentsService.GetPrioritiesAsync());
        }

        // multipart clients send Files as repeated form fields; keep every uploaded part
        private void BindMessageFiles(MessageCreateFormDto dto)
        {
            if (!Request.HasFormContentType) return;

            var files = Request.Form.Files
                .Where(f => f.Name.Equals("Files", StringComparison.OrdinalIgnoreCase)
                    || f.Name.Equals("File", StringComparison.OrdinalIgnoreCase))
                .ToList();

            if (files.Count > 0)
                dto.Files = files;
        }

        // statuses

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet("statuses")]
        [ProducesResponseType(typeof(IEnumerable<AssignmentStatusDto>), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetStatuses()
        {
            return Ok(await _assignmentsService.GetStatusesAsync());
        }
    }
}
