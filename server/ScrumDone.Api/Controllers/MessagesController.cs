using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Messages;
using ScrumDone.Api.Services;
using ScrumDone.Api.Utilities;

namespace ScrumDone.Api.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class MessagesController : ControllerBase
    {
        private readonly UserManager<User> _userManager;
        private readonly IMessagesService _messagesService;

        public MessagesController(UserManager<User> userManager, IMessagesService messagesService)
        {
            _userManager = userManager;
            _messagesService = messagesService;
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpPatch("{id:guid}")]
        [ProducesResponseType(typeof(MessageDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> UpdateMessage(
            [FromRoute] Guid id,
            [FromBody] MessageUpdateDto dto,
            [FromServices] IValidator<MessageUpdateDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);
            if (User.GetUserId() is not Guid userId)

            {
                return Unauthorized();
            }

            return Ok(await _messagesService.UpdateMessageAsync(id, dto, userId));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpDelete("{id:guid}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> RemoveMessage([FromRoute] Guid id)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }   

            await _messagesService.RemoveMessageAsync(id, userId, User.IsInRole(AppRoles.Admin));
            return NoContent();
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpPost("{id:guid}/reactions")]
        [ProducesResponseType(typeof(MessageDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> ReactToMessage(
            [FromRoute] Guid id,
            [FromBody] ReactionCreateDto dto,
            [FromServices] IValidator<ReactionCreateDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);
            
            if (User.GetUserId() is not Guid authorId)
            {
                return Unauthorized();
            }
            
            return Ok(await _messagesService.PostReactionAsync(id, authorId, dto));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpDelete("{id:guid}/reactions")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> RemoveReactionToMessage(
            [FromRoute] Guid id, 
            [FromQuery] ReactionRemoveDto dto,
            [FromServices] IValidator<ReactionRemoveDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);

            if (User.GetUserId() is not Guid authorId)
            {
                return Unauthorized();
            }

            await _messagesService.RemoveReactionAsync(id, authorId, dto);
            return NoContent();
        }
    }
}
