using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Notifications;
using ScrumDone.Api.Services;
using ScrumDone.Api.Utilities;

namespace ScrumDone.Api.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class NotificationsController : ControllerBase
    {
        // users only see and mark their own notifications
        // new ones are also pushed through LiveHub (/hubs/live)

        private readonly INotificationsService _notificationsService;

        public NotificationsController(INotificationsService notificationsService)
        {
            _notificationsService = notificationsService;
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet]
        [ProducesResponseType(typeof(PagedResultDto<NotificationDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        public async Task<IActionResult> GetNotifications(
            [FromQuery] NotificationQueryDto query,
            [FromServices] IValidator<NotificationQueryDto> validator)
        {
            await validator.ValidateAndThrowAsync(query);

            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            return Ok(await _notificationsService.GetNotificationsAsync(query, userId));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpPut("{id:guid}/read")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> MarkAsRead([FromRoute] Guid id)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            await _notificationsService.MarkAsReadAsync(id, userId);
            return NoContent();
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpPut("read-all")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        public async Task<IActionResult> MarkAllAsRead()
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            await _notificationsService.MarkAllAsReadAsync(userId);
            return NoContent();
        }
    }
}
