using Microsoft.EntityFrameworkCore;
using Microsoft.VisualBasic;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Messages;
using ScrumDone.Api.Exceptions;
using ScrumDone.Api.Mappers;

namespace ScrumDone.Api.Services
{
    public class MessagesService : IMessagesService
    {
        private readonly AppDbContext _context;

        public MessagesService(AppDbContext context)
        {
            _context = context;
        }

        public async Task<MessageDto> UpdateMessageAsync(Guid id, MessageUpdateDto dto)
        {
            var message = await _context.Messages
            .Include(m => m.Author)
            .FirstOrDefaultAsync(m => m.Id == id)
            ?? throw new NotFoundException(nameof(Message), id);

            message.Text = dto.Text;
            message.IsEdited = true;

            await _context.SaveChangesAsync();

            return message.ToDto();
        }

        public async Task DeleteMessageAsync(Guid id)
        {
            var message = await _context.Messages.FirstOrDefaultAsync(m => m.Id == id)
            ?? throw new NotFoundException(nameof(Message), id);

            _context.Messages.Remove(message);
            await _context.SaveChangesAsync();
            return;
        }
    }
}
