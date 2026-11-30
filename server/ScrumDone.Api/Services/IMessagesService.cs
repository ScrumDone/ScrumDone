using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Messages;

namespace ScrumDone.Api.Services
{
    public interface IMessagesService
    {
        Task<MessageDto> UpdateMessageAsync(Guid id, MessageUpdateDto dto);
        
        Task DeleteMessageAsync(Guid id);
    }
}