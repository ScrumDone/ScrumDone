using FluentValidation;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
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

        [HttpPatch("{id}")]
        [ProducesResponseType(typeof(MessageDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> UpdateMessage(
            [FromRoute] Guid id,
            [FromBody] MessageUpdateDto dto,
            [FromServices] IValidator<MessageUpdateDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);
            return Ok(await _messagesService.UpdateMessageAsync(id, dto));
        }

        [HttpDelete("{id}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> RemoveMessage([FromRoute] Guid id)
        {
            await _messagesService.RemoveMessageAsync(id);
            return NoContent();
        }

        [HttpPost("{id}/reactions")]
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
            
            await _messagesService.PostReactionAsync(id, authorId, dto);
            return Ok();
        }

        [HttpDelete("/reactions/{reactionId}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> RemoveReactionToMessage([FromRoute] Guid reactionId)
        {
            await _messagesService.RemoveReactionAsync(reactionId);
            return NoContent();
        }
    }
}
