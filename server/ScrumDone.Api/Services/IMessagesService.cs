using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Messages;

namespace ScrumDone.Api.Services
{
    public interface IMessagesService
    {
        Task<MessageDto> UpdateMessageAsync(Guid id, MessageUpdateDto dto);
        
        Task RemoveMessageAsync(Guid id);
 
        Task PostReactionAsync(Guid messageId, Guid authorId, ReactionCreateDto dto);

        Task RemoveReactionAsync(Guid id);
    }
}