using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Messages;

namespace ScrumDone.Api.Services
{
    public interface IMessagesService
    {
        Task<MessageDto> UpdateMessageAsync(Guid id, MessageUpdateDto dto, Guid userId);
        
        Task RemoveMessageAsync(Guid id, Guid userId, bool isAdmin);
 
        Task<MessageDto> PostReactionAsync(Guid messageId, Guid authorId, ReactionCreateDto dto);

        Task RemoveReactionAsync(Guid id, Guid userId, ReactionRemoveDto dto);
    }
}